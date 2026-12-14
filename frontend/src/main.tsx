import { type FormEvent, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type Phase = "lobby" | "day" | "tryal" | "night" | "morning" | "complete";
type SeatKey = { code: string; token: string };
type Card = { id: string; name: string; effect: number; detail: string };
type Player = { id: number; name: string; bot: boolean; alive: boolean; count: number; accusations: number; tryals: (string | null)[] };
type Snapshot = {
  code: string; phase: Phase; revision: number; active: number | null;
  players: Player[]; log: {id: number; text: string}[];
  tryalTarget: number | null; deadlineMs: number | null;
  outcome: {kind: "saved" | "eliminated" | "quiet"; target: number | null; text: string} | null;
  you: {seat: number; host: boolean; role: string | null; hand: Card[]; tryals: string[];
    canDraw: boolean; canEnd: boolean; canPlay: boolean; canReveal: boolean;
    night: {kind: "choose" | "protect"; selected: number | null; locked: boolean; targets: number[]} | null};
};
type Action = { type: "start" | "play" | "reveal" | "draw" | "end" | "night" | "continue";
  target?: number; card_id?: string; slot?: number; fill?: boolean; preset?: string };
const storageKey = "ashen-first-playable-seat";
const marks = ["✧", "☘", "❋", "☾"];
const friendlyPhase: Record<Phase, string> = {lobby: "The lobby", day: "Day 1", tryal: "Tryal", night: "Night", morning: "Morning", complete: "Day 2"};

class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function api<T>(path: string, body?: unknown, token?: string): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(body === undefined ? {} : {"Content-Type": "application/json"}), ...(token ? {Authorization: "Bearer " + token} : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const value = await res.json();
  if (!res.ok) {
    const message = res.status === 422 ? "Check the input and try again." : (value?.detail || "Can’t reach the table.");
    throw new ApiError(message, res.status);
  }
  return value as T;
}
function initialKey(): SeatKey | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    return typeof saved?.code === "string" && typeof saved?.token === "string" ? saved : null;
  } catch { return null; }
}
function actionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}
function friendlyError(e: unknown) { return e instanceof Error ? e.message : "Something went wrong. Try again."; }

function App() {
  const [seat, setSeat] = useState<SeatKey | null>(initialKey);
  const [table, setTable] = useState<Snapshot | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState((new URLSearchParams(location.search).get("room") || "").slice(0, 5).toUpperCase());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const [online, setOnline] = useState(false);
  const [fill, setFill] = useState(true);
  const [preset, setPreset] = useState("guard_save");
  const [pickedCard, setPickedCard] = useState<string | null>(null);
  const [pickedSeat, setPickedSeat] = useState<number | null>(null);
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);

  function accept(next: Snapshot) {
    setTable(old => {
      if (old?.code !== next.code || !old) return next;
      if (old.revision > next.revision) return old;
      if (old.revision === next.revision && old.you.night?.locked && !next.you.night?.locked) return old;
      return next;
    });
  }
  function saveSeat(key: SeatKey) {
    sessionStorage.setItem(storageKey, JSON.stringify(key));
    setSeat(key);
  }
  function leave() {
    sessionStorage.removeItem(storageKey);
    setSeat(null); setTable(null); setOnline(false);
    setPickedCard(null); setPickedSeat(null); setPickedSlot(null); setCopied(false);
  }
  useEffect(() => {
    if (!seat) return;
    let stopped = false;
    let attempt = 0;
    let retry: number | undefined;
    let socket: WebSocket | undefined;
    const address = "/api/rooms/" + seat.code;
    function connect() {
      if (stopped || !seat) return;
      const endpoint = new URL("/ws/" + seat.code, location.href);
      endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(endpoint);
      socket.onopen = () => socket?.send(JSON.stringify({token: seat.token}));
      socket.onmessage = e => {
        if (stopped) return;
        accept(JSON.parse(e.data) as Snapshot);
        setOnline(true);
        attempt = 0;
      };
      socket.onclose = () => {
        if (stopped) return;
        setOnline(false);
        const wait = Math.min(1000 * 2 ** attempt, 5000);
        attempt += 1;
        retry = window.setTimeout(connect, wait);
      };
    }
    api<Snapshot>(address, undefined, seat.token).then(next => {
      if (!stopped) { accept(next); connect(); }
    }).catch(e => {
      if (stopped) return;
      if (e instanceof ApiError && [401, 404].includes(e.status)) leave();
      else connect();
      setError(friendlyError(e));
    });
    return () => { stopped = true; window.clearTimeout(retry); socket?.close(); };
  }, [seat]);
  useEffect(() => {
    if (!table?.deadlineMs) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, [table?.deadlineMs]);
  useEffect(() => { setPickedCard(null); setPickedSeat(null); setPickedSlot(null); }, [table?.phase, table?.code]);

  async function entry(mode: "host" | "join") {
    if (locked.current) return;
    const roomCode = code.trim().toUpperCase();
    if (name.trim().length < 2) return setError("Enter a name with at least two characters.");
    if (mode === "join" && !/^[A-Z2-9]{5}$/.test(roomCode)) return setError("Enter the five-character room code.");
    locked.current = true; setPending(true); setError("");
    try {
      const result = await api<{code: string; token: string; state: Snapshot}>(
        mode === "host" ? "/api/rooms" : `/api/rooms/${roomCode}/join`, {name},
      );
      accept(result.state);
      saveSeat({code: result.code, token: result.token});
    } catch (e) { setError(friendlyError(e)); }
    finally { locked.current = false; setPending(false); }
  }
  async function run(action: Action) {
    if (!seat || !table || locked.current) return;
    locked.current = true; setPending(true); setError("");
    try {
      const next = await api<Snapshot>("/api/rooms/" + seat.code + "/actions", {
        ...action, id: actionId(), revision: table.revision,
      }, seat.token);
      accept(next); setPickedCard(null); setPickedSeat(null); setPickedSlot(null);
    } catch (e) { setError(friendlyError(e)); }
    finally { locked.current = false; setPending(false); }
  }
  async function copyRoom() {
    if (!table) return;
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set("room", table.code);
    try { await navigator.clipboard.writeText(url.toString()); setCopied(true); }
    catch { setError("Couldn’t copy the link. Share the room code instead."); }
  }

  const frame = (content: React.ReactNode, theme = "") => (
    <div className={`shell ${theme}`}>
      <header className="brand"><span aria-hidden="true">✦</span><div>Ashen Hollow<small>FIRST PLAYABLE · v0.1</small></div>
        {table && <span className="room-label">Room <b>{table.code}</b></span>}
      </header>
      <main>{content}</main>
      <footer>Friends-only prototype • One scripted Day-to-Night round</footer>
    </div>
  );
  if (seat && !table) return frame(<section className="hero panel" aria-live="polite"><h1>Finding your seat…</h1>
    {error && <p role="alert">{error}</p>}<button onClick={leave}>Back to entrance</button></section>);
  if (!table) return frame(
    <section className="hero panel">
      <div className="moon" aria-hidden="true">✷</div>
      <p className="overline">A woodland village after dusk</p><h1>Take a seat.</h1>
      <p>Watch the table. Read your friends. Keep your cards close.</p>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void entry("join"); }}>
        <label>Display name<input required minLength={2} maxLength={24} autoComplete="nickname" value={name} onChange={e => setName(e.target.value)} placeholder="Moss"/></label>
        <button type="button" className="gold" onClick={() => void entry("host")} disabled={pending}>Host a table</button>
        <div className="or">or join a friend</div>
        <label>Room code<input maxLength={5} autoCapitalize="characters" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="ABCDE"/></label>
        <button type="submit" disabled={pending}>Join table</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
  );
  const me = table.players[table.you.seat];
  const card = table.you.hand.find(c => c.id === pickedCard);
  const selected = table.players.find(p => p.id === pickedSeat);
  const active = table.players.find(p => p.id === table.active);
  const tryal = table.players.find(p => p.id === table.tryalTarget);
  const n = table.you.night;
  const isNight = table.phase === "night";
  const seconds = Math.max(0, Math.ceil(((table.deadlineMs || now) - now) / 1000));
  const seatsVisible = Array.from({length: 4}, (_, i) => table.players[i]);
  const canTarget = (p: Player) => p.alive && ((!!card && table.you.canPlay && p.id !== table.you.seat) || (!!n && !n.locked && n.targets.includes(p.id)));
  const heading = table.phase === "lobby" ? "Gather your friends" :
    isNight ? "The village sleeps" :
    table.phase === "tryal" ? "Reveal a Tryal" :
    table.phase === "morning" ? "The bell rings" :
    table.phase === "complete" ? "Prototype round complete" :
    table.you.seat === table.active ? "Your turn" : `${active?.name || "Another player"}’s turn`;
  return frame(<>
    <div className="status"><div><div className="overline">{friendlyPhase[table.phase]}</div><h1>{heading}</h1></div>
      <div className="status-right"><span className={online ? "connection live" : "connection"}>{online ? "Connected" : "Reconnecting…"}</span>
      {isNight && <span className="timer" aria-label="Seconds until morning">{seconds}s</span>}</div>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="game-grid">
      <div className="game-main">
        <section className="table panel" aria-label="Public table">
          <div className="tabletitle"><h2>Public table</h2><span>{table.players.length}/4 seats</span></div>
          <div className="seats">
            {seatsVisible.map((p, i) => p ? <div key={i} data-testid={`seat-${i}`} className={`seat ${table.active === i ? "active" : ""} ${!p.alive ? "out" : ""} ${p.id === pickedSeat ? "selected" : ""}`}>
              <div className="seat-mark" aria-hidden="true">{marks[i]}</div><strong>{p.name}{i === table.you.seat ? " (you)" : ""}</strong>
              <small>{!p.alive ? "Eliminated" : p.bot ? "Demo seat" : table.active === i ? "Taking a turn" : "Seated"}</small>
              {table.phase !== "lobby" && <><small>{p.count} cards · {p.accusations} accusations</small><div className="tryal-backs">{p.tryals.map((face,j) => <span key={j} title={face || "Face-down Tryal"}>{face || "▧"}</span>)}</div></>}
              {canTarget(p) && <button className="target" aria-pressed={p.id === pickedSeat} onClick={() => setPickedSeat(p.id)} disabled={pending}>{n?.kind === "protect" ? "Protect" : "Select"} {p.name}</button>}
            </div> : <div className="seat empty" key={i}>Empty seat</div>)}
          </div>
          {table.phase === "lobby" && <div className="moment">
            <p>Invite friends with <strong>{table.code}</strong>. Start with four humans or fill the remaining seats for the demo.</p>
            <button onClick={() => void copyRoom()}>{copied ? "Invite copied" : "Copy invite link"}</button>
            {table.you.host && <div className="setup">
              <label><input type="checkbox" checked={fill} onChange={e => setFill(e.target.checked)}/> Fill empty seats with demo players</label>
              {fill && <label>Scripted Guard outcome<select value={preset} onChange={e => setPreset(e.target.value)}>
                <option value="guard_save">Guard saves the target</option><option value="unprotected">Attack goes unprotected</option>
              </select></label>}
              <button className="gold" disabled={pending || (!fill && table.players.length !== 4)} onClick={() => void run({type:"start",fill,preset})}>Start prototype</button>
            </div>}
            {!table.you.host && <p>Waiting for the host to start.</p>}
          </div>}
          {table.phase === "day" && <p className="moment">{table.you.canPlay ? "Pick a card below, then choose another seat, or draw two to end your turn." : "Watch confirmed actions in the log. Private previews aren’t shown to other players."}</p>}
          {table.phase === "tryal" && tryal && <div className="moment">
            <p>{tryal.name} reached the threshold. {table.you.canReveal ? "Choose a face-down Tryal." : "Wait for the active player to choose a Tryal."}</p>
            {table.you.canReveal && <div className="buttons">
              {tryal.tryals.map((face, i) => <button key={i} disabled={!!face || pending} aria-pressed={pickedSlot === i} onClick={() => setPickedSlot(i)}>{face || `Tryal ${i+1}`}</button>)}
              <button className="gold" disabled={pending || pickedSlot === null} onClick={() => pickedSlot !== null && void run({type:"reveal",slot:pickedSlot})}>Reveal selected Tryal</button>
            </div>}
          </div>}
          {isNight && <div className="moment night-moment"><span aria-hidden="true">☾</span>
            <p>Secret choices stay private until the bell.</p>
            {!n && <p>Waiting for morning. Keep watching the table.</p>}
            {n && <><p><strong>Only you:</strong> {n.locked ? "Choice locked. Wait for morning." : n.kind === "protect" ? "Choose another living seat to protect." : "Choose a seat to target."}</p>
              {!n.locked && <button className="gold" disabled={pending || !selected || seconds === 0} onClick={() => selected && void run({type:"night",target:selected.id})}>Lock {n.kind === "protect" ? "protection" : "target"}</button>}</>}
          </div>}
          {(table.phase === "morning" || table.phase === "complete") && <div className="moment result" role="status">
            <span className="overline">{table.outcome?.kind === "saved" ? "Saved" : table.outcome?.kind === "eliminated" ? "Eliminated" : "Quiet night"}</span>
            <p>{table.outcome?.text}</p>
            {table.phase === "morning" && (table.you.host ? <button className="gold" disabled={pending} onClick={() => void run({type:"continue"})}>Continue to Day 2</button> : <p>Waiting for the host to continue.</p>)}
            {table.phase === "complete" && <p>Back to daylight. This demo stops here, before a full match or final victory.</p>}
          </div>}
        </section>
        {table.phase !== "lobby" && <section className="hand panel" aria-label="Your private cards">
          <h2>Only you <span>{table.you.role || "Spectating"}</span></h2>
          {me?.alive ? <><p className="tryals-own">Your Tryals: {table.you.tryals.join(" · ")}</p>
            <div className="hand-cards">
              {table.you.hand.map(c => <button key={c.id} className="card" aria-pressed={pickedCard === c.id}
                disabled={pending || !table.you.canPlay} onClick={() => {setPickedCard(c.id); setPickedSeat(null);}}>
                <strong>{c.name}</strong><small>{c.detail}</small>
              </button>)}
            </div>
            {table.you.canPlay && <div className="hand-actions">
              {card && <p>{selected ? `Preview: ${card.name} → ${selected.name} (${selected.accusations} → ${Math.max(0,selected.accusations+card.effect)})` : `${card.name} is selected. Choose another seat.`}</p>}
              <div className="buttons">
                {card && <button disabled={pending} onClick={() => {setPickedCard(null);setPickedSeat(null);}}>Cancel preview</button>}
                {card && <button className="gold" disabled={pending || !selected} onClick={() => selected && void run({type:"play",card_id:card.id,target:selected.id})}>Confirm play</button>}
                {table.you.canDraw && <button disabled={pending} onClick={() => void run({type:"draw"})}>Draw 2 and end</button>}
                {table.you.canEnd && <button disabled={pending} onClick={() => void run({type:"end"})}>End turn</button>}
              </div>
            </div>}
          </> : <p>You can watch the public table. Your private hand and actions are closed.</p>}
        </section>}
      </div>
      <aside className="panel log" aria-label="Public action log">
        <h2>Action log</h2>
        <ol aria-live="polite">{[...table.log].reverse().map(e => <li key={e.id}>{e.text}</li>)}</ol>
        <div className="seat-note"><small>Your seat: {me?.name}</small><button className="quiet" onClick={leave}>Forget this seat</button></div>
      </aside>
    </div>
  </>,isNight ? "at-night" : "");
}
createRoot(document.getElementById("root")!).render(<App/>);
