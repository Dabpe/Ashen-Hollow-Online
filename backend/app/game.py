"""Server-owned rules for one deterministic Ashen Hollow prototype round."""
from dataclasses import dataclass, field
from typing import Literal

Phase = Literal["lobby", "day", "tryal", "night", "morning", "complete"]
Preset = Literal["guard_save", "unprotected"]
ROLE_NAMES = ("Villager", "Villager", "Guard", "Witch")
SEAT_NAMES = ("Moss", "Fern", "Rowan", "Bramble")
CARDS = {
    "evidence": ("Evidence", 3, "Add 3 accusations."),
    "accusation": ("Accusation", 1, "Add 1 accusation."),
    "alibi": ("Alibi", -3, "Remove up to 3 accusations."),
}


class RuleError(Exception):
    pass


@dataclass
class Seat:
    name: str
    token: str | None
    bot: bool = False
    alive: bool = True
    accusations: int = 0
    hand: list[tuple[str, str]] = field(default_factory=list)
    tryals: list[str] = field(default_factory=list)
    revealed: set[int] = field(default_factory=set)


@dataclass
class Table:
    seats: list[Seat] = field(default_factory=list)
    phase: Phase = "lobby"
    preset: Preset = "guard_save"
    revision: int = 0
    trial_target: int | None = None
    attack: int | None = None
    protection: int | None = None
    deadline_ms: int | None = None
    outcome: dict | None = None
    log: list[dict] = field(default_factory=list)
    played: bool = False
    accepted: dict[tuple[int, str], None] = field(default_factory=dict)

    def event(self, text: str) -> None:
        self.revision += 1
        self.log.append({"id": self.revision, "text": text})

    def add_seat(self, name: str, token: str) -> int:
        if self.phase != "lobby" or len(self.seats) >= 4:
            raise RuleError("This room is full or has already started.")
        if name.casefold() in {s.name.casefold() for s in self.seats}:
            raise RuleError("Choose a different name for this room.")
        self.seats.append(Seat(name, token))
        self.event(f"{name} took a seat.")
        return len(self.seats) - 1

    def start(self, fill: bool, preset: Preset) -> None:
        if len(self.seats) < 4 and not fill:
            raise RuleError("Invite more players or fill the empty seats.")
        self.preset = preset
        while len(self.seats) < 4:
            name = SEAT_NAMES[len(self.seats)]
            if any(s.name.casefold() == name.casefold() for s in self.seats):
                name += " (demo)"
            self.seats.append(Seat(name, None, bot=True))
        for i, s in enumerate(self.seats):
            s.hand = [(f"{i+1}-{j+1}", kind) for j, kind in enumerate(
                ("evidence", "accusation", "alibi") if i % 2 == 0 else ("alibi", "evidence")
            )]
            first = "Not a Witch" if i < 2 else ("Constable" if i == 2 else "Witch")
            s.tryals = [first, "Not a Witch"]
        self.seats[1].accusations = 4
        self.phase = "day"
        self.event(f"Day 1. {self.seats[0].name} goes first. The fixture begins with four accusations on {self.seats[1].name}.")

    def begin_night(self, deadline_ms: int) -> None:
        self.phase = "night"
        self.deadline_ms = deadline_ms
        if self.seats[3].bot:
            self.attack = 1
        if self.seats[2].bot:
            self.protection = 1 if self.preset == "guard_save" else 0
        self.event("The village sleeps. Secret choices close when the bell rings.")

    def finish_night(self) -> None:
        if self.phase != "night":
            return
        self.phase = "morning"
        self.deadline_ms = None
        if self.attack is None:
            self.outcome = {"kind": "quiet", "target": None, "text": "No attack was locked in. Everyone survives."}
        else:
            target = self.seats[self.attack]
            if self.attack == self.protection:
                kind, text = "saved", f"{target.name} survived: Guard protection stopped the attack."
            else:
                target.alive = False
                target.hand.clear()
                target.revealed = set(range(len(target.tryals)))
                kind, text = "eliminated", f"{target.name} was eliminated. Their remaining Tryals are revealed."
            self.outcome = {"kind": kind, "target": self.attack, "text": text}
        self.event(self.outcome["text"])

    def apply(self, seat_id: int, action, now_ms: int, night_ms: int) -> bool:
        """Return True only for a public update. A private choice changes no public revision."""
        key = (seat_id, action.id)
        if key in self.accepted:
            return False
        if self.phase == "night" and self.deadline_ms is not None and now_ms >= self.deadline_ms:
            raise RuleError("Night choices have closed. Wait for the bell.")
        if action.revision != self.revision:
            raise RuleError("The table changed. Review the current state first.")
        who = self.seats[seat_id]
        if not who.alive and not (seat_id == 0 and self.phase == "morning" and action.type == "continue"):
            raise RuleError("That seat is spectating.")
        public = True
        if action.type == "start" and self.phase == "lobby" and seat_id == 0:
            self.start(action.fill, action.preset)
        elif action.type == "play" and self.phase == "day" and seat_id == 0:
            if action.target is None or action.target == seat_id or not self.seats[action.target].alive:
                raise RuleError("Choose another living seat.")
            card = next((c for c in who.hand if c[0] == action.card_id), None)
            if card is None:
                raise RuleError("That card is not in your hand.")
            target = self.seats[action.target]
            name, change, _ = CARDS[card[1]]
            before = target.accusations
            who.hand.remove(card)
            self.played = True
            target.accusations = max(0, before + change)
            if target.accusations >= 7:
                self.phase, self.trial_target = "tryal", action.target
            self.event(f"{who.name} played {name} on {target.name}: {before} → {target.accusations} accusations.")
        elif action.type == "reveal" and self.phase == "tryal" and seat_id == 0:
            assert self.trial_target is not None
            target = self.seats[self.trial_target]
            slot = action.slot
            if slot is None or slot >= len(target.tryals) or slot in target.revealed:
                raise RuleError("Choose a face-down Tryal.")
            target.revealed.add(slot)
            face = target.tryals[slot]
            target.accusations = 0
            self.trial_target, self.phase = None, "day"
            self.event(f"{who.name} revealed {target.name}’s Tryal {slot + 1}: {face}. Accusations cleared.")
        elif action.type in ("draw", "end") and self.phase == "day" and seat_id == 0:
            if action.type == "draw" and self.played:
                raise RuleError("You already played a card. End your turn instead.")
            if action.type == "end" and not self.played:
                raise RuleError("Play at least one card or choose Draw 2.")
            if action.type == "draw":
                who.hand += [("draw-1", "alibi"), ("draw-2", "accusation")]
                self.event(f"{who.name} drew two cards.")
            self.begin_night(now_ms + night_ms)
        elif action.type == "night" and self.phase == "night" and seat_id in (2, 3):
            target = action.target
            if target is None or not self.seats[target].alive or (seat_id == 2 and target == seat_id):
                raise RuleError("Choose an eligible seat.")
            if seat_id == 2 and self.protection is None:
                self.protection = target
            elif seat_id == 3 and self.attack is None:
                self.attack = target
            else:
                raise RuleError("Your choice is already locked.")
            public = False
        elif action.type == "continue" and self.phase == "morning" and seat_id == 0:
            self.phase = "complete"
            self.event("Day 2. The prototype round is complete.")
        else:
            raise RuleError("This move is not available to your seat right now.")
        if len(self.accepted) >= 128:
            self.accepted.pop(next(iter(self.accepted)))
        self.accepted[key] = None
        return public

    def snapshot(self, seat_id: int) -> dict:
        """Return only fields this viewer is allowed to receive."""
        own = self.seats[seat_id]
        active = 0 if self.phase in ("day", "tryal") else None
        night = None
        if self.phase == "night" and own.alive and seat_id in (2, 3):
            selected = self.protection if seat_id == 2 else self.attack
            night = {
                "kind": "protect" if seat_id == 2 else "choose",
                "locked": selected is not None,
                "selected": selected,
                "targets": [i for i, s in enumerate(self.seats) if s.alive and (i != seat_id or seat_id == 3)],
            }
        seats = [
            {"id": i, "name": s.name, "bot": s.bot, "alive": s.alive,
             "count": len(s.hand), "accusations": s.accusations,
             "tryals": [face if j in s.revealed else None for j, face in enumerate(s.tryals)]}
            for i, s in enumerate(self.seats)
        ]
        return {
            "phase": self.phase, "revision": self.revision, "active": active,
            "players": seats, "log": self.log[-15:],
            "tryalTarget": self.trial_target, "deadlineMs": self.deadline_ms, "outcome": self.outcome,
            "you": {
                "seat": seat_id, "host": seat_id == 0,
                "role": ROLE_NAMES[seat_id] if self.phase != "lobby" and own.alive else None,
                "tryals": own.tryals if own.alive else [],
                "hand": [{"id": cid, "name": CARDS[k][0], "effect": CARDS[k][1], "detail": CARDS[k][2]}
                         for cid, k in own.hand],
                "canDraw": self.phase == "day" and seat_id == 0 and not self.played,
                "canEnd": self.phase == "day" and seat_id == 0 and self.played,
                "canPlay": self.phase == "day" and seat_id == 0 and own.alive,
                "canReveal": self.phase == "tryal" and seat_id == 0,
                "night": night,
            },
        }
