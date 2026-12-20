"""HTTP commands and authenticated WebSocket updates for the in-memory prototype."""
import asyncio
import os
from dataclasses import dataclass, field
from pathlib import Path
import secrets
import time
from typing import Annotated, Literal

from fastapi import FastAPI, Header, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from .access import COOKIE, MAX_AGE, PlaytestAccess
from .game import Mode, Preset, RuleError, Table

playtest_access = PlaytestAccess.from_env()
app = FastAPI(title="Ashen Hollow", docs_url=None, redoc_url=None, openapi_url=None)
NIGHT_MS = max(400, int(os.environ.get("ASHEN_NIGHT_MS", "24000")))
DAWN_MS = max(400, int(os.environ.get("ASHEN_DAWN_MS", "40000")))
CHARACTER_MS = max(400, int(os.environ.get("ASHEN_CHARACTER_MS", "45000")))
ROLE_MS = max(400, int(os.environ.get("ASHEN_ROLE_MS", "25000")))
MATCH_SLOT_MS = max(400, int(os.environ.get("ASHEN_MATCH_SLOT_MS", "12000")))
CONFESSION_MS = max(400, int(os.environ.get("ASHEN_CONFESSION_MS", "18000")))
CONSPIRACY_MS = max(400, int(os.environ.get("ASHEN_CONSPIRACY_MS", "24000")))
ROOM_AGE = 2 * 60 * 60
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_PATTERN = set(ALPHABET)
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=24)]
TokenHeader = Annotated[str | None, Header(alias="Authorization")]


class StrictBody(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Invite(StrictBody):
    key: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class Identity(StrictBody):
    name: Name


class CreateRoom(Identity):
    capacity: Annotated[int, Field(strict=True, ge=4, le=12)] = 4


class Action(StrictBody):
    type: Literal["start", "pick_character", "ready_role", "dawn", "end_dawn", "play", "reveal", "conspiracy_reveal", "conspiracy_take", "draw", "end", "pass", "night", "confess", "continue"]
    id: Annotated[str, StringConstraints(min_length=8, max_length=80)]
    revision: Annotated[int, Field(ge=0)]
    target: Annotated[int, Field(ge=0, le=11)] | None = None
    source: Annotated[int, Field(ge=0, le=11)] | None = None
    table_card_id: Annotated[str, StringConstraints(max_length=48)] | None = None
    slot: Annotated[int, Field(ge=0, le=8)] | None = None
    card_id: Annotated[str, StringConstraints(max_length=48)] | None = None
    character: Annotated[str, StringConstraints(max_length=24)] | None = None
    use_skill: Annotated[bool, Field(strict=True)] = False
    fill: bool = False
    preset: Preset = "guard_save"
    mode: Mode = "scripted"


@dataclass
class Room:
    code: str
    table: Table = field(default_factory=Table)
    sinks: dict[asyncio.Queue, int] = field(default_factory=dict)
    touched: float = field(default_factory=time.monotonic)
    phase_task: asyncio.Task | None = None

    def packet(self, seat: int) -> dict:
        return {"code": self.code, **self.table.snapshot(seat)}

    def publish(self, seat: int | None = None) -> None:
        for queue, viewer in list(self.sinks.items()):
            if seat is None or viewer == seat:
                if queue.full():
                    queue.get_nowait()
                queue.put_nowait(self.packet(viewer))


rooms: dict[str, Room] = {}


def now_ms() -> int:
    return int(time.time() * 1000)


def get_room(code: str) -> Room:
    code = code.upper()
    if len(code) != 5 or not set(code) <= CODE_PATTERN or code not in rooms:
        raise HTTPException(404, "Room not found. Double-check the code.")
    return rooms[code]


def find_seat(room: Room, token: object) -> int | None:
    if not isinstance(token, str) or not token.isascii() or len(token) != 43:
        return None
    for i, seat in enumerate(room.table.seats):
        if seat.token is not None and secrets.compare_digest(seat.token, token):
            room.touched = time.monotonic()
            return i
    return None


def auth(room: Room, authorization: str | None) -> int:
    seat = find_seat(room, authorization[7:]) if authorization and authorization.startswith("Bearer ") else None
    if seat is None:
        raise HTTPException(401, "Your seat key is missing or invalid.")
    return seat


def claim(room: Room, name: str) -> dict:
    if not name.isprintable():
        raise HTTPException(422, "Use a printable display name.")
    token = secrets.token_urlsafe(32)
    try:
        seat = room.table.add_seat(name, token)
    except RuleError as exc:
        raise HTTPException(409, str(exc)) from exc
    room.touched = time.monotonic()
    room.publish()
    return {"code": room.code, "token": token, "state": room.packet(seat)}


async def phase_clock(room: Room) -> None:
    """Drive public deadlines without publishing hidden role handoffs."""
    while (due := room.table.deadline()) is not None:
        await asyncio.sleep(max(0, due - now_ms()) / 1000)
        table = room.table
        if table.deadline() != due or now_ms() < due:
            continue
        if table.phase == "character_pick":
            now = now_ms()
            table.finish_character_round(now + CHARACTER_MS, now + ROLE_MS)
            room.publish()
        elif table.phase == "role_reveal":
            table.finish_role_reveal(now_ms() + DAWN_MS)
            room.publish()
        elif table.phase == "dawn":
            table.finish_dawn()
            room.publish()
        elif table.phase == "night" and table.mode == "match":
            recipients = table.tick_match_secret(CONFESSION_MS)
            if recipients is None:
                room.publish()
            else:
                for seat in recipients:
                    room.publish(seat)
        elif table.phase == "night":
            table.finish_night()
            room.publish()
        elif table.phase in ("conspiracy_reveal", "conspiracy_pass"):
            table.tick_conspiracy(now_ms(), MATCH_SLOT_MS, CONSPIRACY_MS)
            room.publish()
        elif table.phase == "confession":
            table.resolve_match_night()
            room.publish()


@app.middleware("http")
async def gate_rooms(request: Request, call_next):
    path = request.url.path
    if (path == "/api/rooms" or path.startswith("/api/rooms/")) and not playtest_access.allowed(request.cookies.get(COOKIE)):
        return JSONResponse({"detail": "Open the playtest invite first."}, status_code=401,
                            headers={"Cache-Control": "no-store"})
    response = await call_next(request)
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/access")
async def access_status(request: Request):
    return {"required": playtest_access.required, "allowed": playtest_access.allowed(request.cookies.get(COOKIE)),
            "inviteBase": playtest_access.public_origin or playtest_access.lan_origin}


@app.post("/api/access")
async def admit_playtester(data: Invite, response: Response):
    if playtest_access.required:
        if not playtest_access.accepts_key(data.key):
            raise HTTPException(403, "That playtest key doesn’t match. Check the invite.")
        response.set_cookie(COOKIE, playtest_access.issue(), secure=True, httponly=True,
                            samesite="lax", max_age=MAX_AGE, path="/")
    return {"required": playtest_access.required, "allowed": True,
            "inviteBase": playtest_access.public_origin or playtest_access.lan_origin}


@app.get("/api/health")
async def health():
    return {"ok": True}


@app.post("/api/rooms", status_code=201)
async def create_room(data: CreateRoom):
    stale = [code for code, r in rooms.items() if not r.sinks and time.monotonic() - r.touched > ROOM_AGE]
    for code in stale:
        rooms.pop(code)
    if len(rooms) >= 64:
        raise HTTPException(503, "The prototype is at room capacity.")
    code = "".join(secrets.choice(ALPHABET) for _ in range(5))
    while code in rooms:
        code = "".join(secrets.choice(ALPHABET) for _ in range(5))
    room = Room(code, table=Table(capacity=data.capacity))
    response = claim(room, data.name)
    rooms[code] = room
    return response


@app.post("/api/rooms/{code}/join", status_code=201)
async def join_room(code: str, data: Identity):
    return claim(get_room(code), data.name)


@app.get("/api/rooms/{code}")
async def state(code: str, authorization: TokenHeader = None):
    room = get_room(code)
    return room.packet(auth(room, authorization))


@app.post("/api/rooms/{code}/actions")
async def act(code: str, action: Action, authorization: TokenHeader = None):
    room = get_room(code)
    seat = auth(room, authorization)
    before = room.table.phase
    try:
        public = room.table.apply(seat, action, now_ms(), NIGHT_MS, DAWN_MS, MATCH_SLOT_MS, CONSPIRACY_MS, CHARACTER_MS, ROLE_MS)
    except RuleError as exc:
        raise HTTPException(409, str(exc)) from exc
    after = room.table.phase
    if before != after:
        if room.phase_task is not None and not room.phase_task.done():
            room.phase_task.cancel()
        room.phase_task = asyncio.create_task(phase_clock(room)) if room.table.deadline() is not None else None
    if public:
        room.publish()
    else:
        for viewer in room.table.private_audience(seat, action.type):
            room.publish(viewer)
    return room.packet(seat)


@app.websocket("/ws/{code}")
async def watch(socket: WebSocket, code: str):
    if not playtest_access.socket_allowed(socket.headers.get("origin"), socket.cookies.get(COOKIE)):
        await socket.close(code=1008)
        return
    await socket.accept()
    try:
        room = get_room(code)
        hello = await asyncio.wait_for(socket.receive_json(), timeout=5)
        seat = find_seat(room, hello.get("token")) if isinstance(hello, dict) else None
        if seat is None or len(room.sinks) >= room.table.capacity * 5 or sum(s == seat for s in room.sinks.values()) >= 5:
            await socket.close(code=1008)
            return
    except (HTTPException, TimeoutError, ValueError):
        await socket.close(code=1008)
        return
    except WebSocketDisconnect:
        return
    queue: asyncio.Queue = asyncio.Queue(maxsize=1)
    room.sinks[queue] = seat
    queue.put_nowait(room.packet(seat))

    async def send():
        while True:
            await socket.send_json(await queue.get())

    async def await_disconnect():
        while True:
            if (await socket.receive())["type"] == "websocket.disconnect":
                return

    tasks = {asyncio.create_task(send()), asyncio.create_task(await_disconnect())}
    try:
        _, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in pending:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    except asyncio.CancelledError:
        # Some ASGI servers cancel the handler just after the peer disconnects.
        pass
    finally:
        room.sinks.pop(queue, None)
        for task in tasks:
            task.cancel()


# Serve the compiled UI from the same origin when it exists. In development
# Vite proxies /api and /ws. Start a single worker for this in-memory design.
dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")
