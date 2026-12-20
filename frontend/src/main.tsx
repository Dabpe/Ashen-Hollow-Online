import { type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import "./art-pass.css";
import "./table-sprint.css";
import "./approved-table.css";
import "./demo-parity.css";
import "./first-dawn.css";
import { BlackCatGuide, OwnTryals, roleHelp } from "./first-dawn";
import { DemoIcon } from "./demo-icons";
import { GripCard, PublicFlight } from "./card-motion";
import { characterPreviews } from "./character-preview";
import { CharacterPick, RoleReveal } from "./match-opening";
import { CardBook } from "./card-guide";
import { guideEntry } from "./guide-catalog";
import { ConspiracyScene } from "./conspiracy-scene";
import { PublicTryalDialog, PublicTryalFlip } from "./tryal-reveal";

type Phase = "lobby" | "character_pick" | "role_reveal" | "dawn" | "day" | "tryal" | "conspiracy_reveal" | "conspiracy_pass" | "night" | "confession" | "morning" | "complete" | "match_over";
type Mode = "match" | "opening" | "scripted";
type SeatKey = { code: string; token: string };
type AccessStatus = {required: boolean; allowed: boolean; inviteBase: string | null};
type Card = { id: string; kind: string; name: string; effect: number; detail: string; targets: number[] };
type DiscardPile = {total: number; cards: {kind: string; name: string; count: number}[]};
type TableCard = {id: string; kind: string; name: string; color: "red" | "blue" | "green"; points?: number; linkedSeat?: number};
type Player = { id: number; name: string; character?: string; bot: boolean; alive: boolean; count: number; accusations: number; skill?: {id: "quiet_lantern"; remaining: number; maximum: number}; tryals: (string | null)[]; tableCards: TableCard[] };
type PublicEvent = {
  id: number; text: string; day: number;
  kind: "table" | "turn" | "card" | "draw" | "reveal" | "cat" | "night" | "dawn";
  actor?: number; target?: number; source?: number; cardKind?: string; cardName?: string; tryalSlot?: number; tryalFace?: string;
};
type Snapshot = {
  code: string; capacity?: number; phase: Phase; revision: number; active: number | null;
  mode: Mode | null; blackCat: number | null; turnsFinished: number[]; day: number; deckCount: number;
  winner: {team: "town" | "witches"; title: string; reason: string} | null;
  finalSides: {id: number; team: "town" | "witches"}[] | null;
  players: Player[]; log: PublicEvent[]; discardPile?: DiscardPile | null; tryalsPerPlayer?: number | null;
  tryalTarget: number | null; deadlineMs: number | null;
  outcome: {kind: "saved" | "eliminated" | "quiet"; target: number | null; linkedTarget?: number; text: string} | null;
  you: {seat: number; host: boolean; role: string | null; hand: Card[]; tryals: string[];
    characterPick: {options: string[]; selected: string | null; round: number} | null; roleReady: boolean | null;
    canDraw: boolean; canEnd: boolean; canPlay: boolean; canReveal: boolean; canPass: boolean;
    night: {kind: "choose" | "protect"; selected: number | null; locked: boolean; targets: number[]; privateDeadlineMs?: number} | null;
    dawn: {selected: number | null; locked: boolean; canEnd: boolean; allies?: number[]} | null;
    confession: {locked: boolean; slot: number | null; slots: number[]; canUseSkill?: boolean; usingSkill?: boolean} | null;
    conspiracy: {target: number; slots: number[]; selected: number | null} | null;
    conspiracyReceived: string | null; viewRevision: number};
};
type Action = { type: "start" | "pick_character" | "ready_role" | "dawn" | "end_dawn" | "play" | "reveal" | "conspiracy_reveal" | "conspiracy_take" | "draw" | "end" | "pass" | "night" | "confess" | "continue";
  target?: number; source?: number; table_card_id?: string; card_id?: string; character?: string; slot?: number; fill?: boolean; use_skill?: boolean; preset?: string; mode?: Mode };
const storageKey = "ashen-first-playable-seat";
const inviteStorageKey = "ashen-invite-key";
function readSession(key: string) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function writeSession(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch { /* The current tab can still play with its in-memory seat. */ }
}
const cast = ["moss", "fern", "rowan", "bramble", "hazel", "alder", "juniper", "clover", "pip", "sorrel", "sage", "reed", "thistle", "willow", "ash"];
const castIds = new Set([...cast, "cat"]);
const portraitFor = (p: Player) => p.character ?? (cast.includes(p.name.trim().toLowerCase()) ? p.name.trim().toLowerCase() : cast[p.id % cast.length]);
const powerFor = (p: Player) => characterPreviews[portraitFor(p)];
function seatPosition(index: number, count: number): CSSProperties {
  const angle = Math.PI/2 + 2*Math.PI*index/count;
  return {"--sx":`${50+39*Math.cos(angle)}%`, "--sy":`${49+37*Math.sin(angle)}%`,
          "--smx":`${50+37*Math.cos(angle)}%`, "--smy":`${49+38*Math.sin(angle)}%`} as CSSProperties;
}
function Art({id, className = ""}: {id: string; className?: string}) {
  if (castIds.has(id)) return <img className={`approved-portrait ${className}`} src={`/art/table-cast/${id === "cat" ? "black-cat" : id}.webp`} alt="" draggable={false} />;
  return <svg className={className} viewBox="0 0 96 80" aria-hidden="true" focusable="false">
    <use href={`/woodland.svg#${id}`} />
  </svg>;
}
function PlayerProfile({player, hasCat, onClose}: {player: Player; hasCat: boolean; onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const actor = powerFor(player);
  const revealed = player.tryals.filter(face => face !== null).length;
  const stocks = player.tableCards.filter(c => c.kind === "stocks").length;
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="profile-inspector" aria-labelledby="profile-heading"
    onClose={onClose} onClick={e => { if (e.target === e.currentTarget) ref.current?.close(); }}>
    <section className="profile-body">
      <button className="profile-close" aria-label="Close player profile" onClick={() => ref.current?.close()}>Close</button>
      <div className="profile-header"><Art id={portraitFor(player)} />
        <div><h2 id="profile-heading">{player.name}</h2>
          {actor && <p>{actor.name} · {actor.job}</p>}</div></div>
      {actor && <section className="profile-power">
        <small>{player.skill ? `Public ability · ${player.skill.remaining}/${player.skill.maximum} uses left` : "Public ability · Design preview"}</small>
        <h3>{actor.ability}</h3><p><b>{actor.timing}</b> · {actor.description}</p>
        {!player.skill && <small>Ability not active in this playtest.</small>}</section>}
      <section><h3>Tryals · {revealed} revealed / {player.tryals.length - revealed} hidden</h3>
        <ol className="profile-slots" aria-label="Public Tryal cards">
          {player.tryals.map((face, i) => <li key={i} data-face={face ? "revealed" : "hidden"}>
            <span aria-hidden="true">{face ? "✧" : "◇"}</span>{face ?? "Face down"}
          </li>)}</ol></section>
      <section><h3>Cards on the table</h3>
        <p>{[...(hasCat ? ["Black Cat"] : []), ...player.tableCards.filter(c => c.kind !== "black_cat" && c.kind !== "stocks").map(c => c.name), ...(stocks ? [`Stocks ×${stocks}`] : [])]
          .join(" · ") || "None"}</p>
        {stocks > 0 && <p>Next {stocks === 1 ? "turn is skipped" : `${stocks} turns are skipped`}.</p>}</section>
      <p>{player.count} {player.count === 1 ? "card" : "cards"} in hand · faces private</p>
    </section>
  </dialog>;
}
const illustratedCards = new Set(["evidence", "accusation", "witness", "alibi", "piety", "asylum", "curse", "scapegoat", "black_cat", "stocks", "matchmaker"]);
function CardArt({kind, className}: {kind: string; className: string}) {
  return illustratedCards.has(kind)
    ? <span className={`relic-illustration ${className}`} data-art={kind} aria-hidden="true" />
    : <Art id={kind === "black_cat" ? "cat" : kind} className={className} />;
}
function DiscardInspector({pile, onClose}: {pile: DiscardPile; onClose: () => void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="discard-inspector" aria-labelledby="discard-title"
    onClose={onClose} onClick={e => { if (e.target === e.currentTarget) ref.current?.close(); }}>
    <section className="discard-body">
      <header><div><small>Face-up cards · Public</small><h2 id="discard-title">Discard pile</h2></div>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close discard pile">Close</button></header>
      <p role="status" aria-live="polite"><strong>{pile.total}</strong> {pile.total === 1 ? "card" : "cards"} in the discard pile</p>
      {pile.cards.length > 0 ? <ul aria-label="Discarded card types">
        {pile.cards.map(c => <li key={c.kind} data-testid="discard-row">
          {illustratedCards.has(c.kind) ? <CardArt kind={c.kind} className="discard-card-art"/> :
            <span className="discard-card-art discard-event" aria-hidden="true">◇</span>}
          <strong>{c.name}</strong><span aria-label={`${c.count} ${c.count === 1 ? "copy" : "copies"}`}>×{c.count}</span>
        </li>)}</ul> : <p>The pile is empty.</p>}
      <p className="discard-hint">This shows the current pile, not the game history. Cards leave it when they go back into the draw deck.</p>
    </section>
  </dialog>;
}
const cardGuide: Record<string, {tone: string; label: string; target: string}> = {
  accusation: {tone:"red", label:"Red · Accusation", target:"Choose another living player. Piety blocks direct Red cards."},
  evidence: {tone:"red", label:"Red · Accusation", target:"Choose another living player. Piety blocks direct Red cards."},
  witness: {tone:"red", label:"Red · Accusation", target:"Choose another living player. Piety blocks direct Red cards."},
  alibi: {tone:"green", label:"Green · Action", target:"Choose another living player."},
  piety: {tone:"blue", label:"Blue · Protection", target:"Choose another living player. It doesn’t stop cards moved by Scapegoat."},
  asylum: {tone:"blue", label:"Blue · Protection", target:"Choose another living player."},
  stocks: {tone:"green", label:"Green · Skip turn", target:"Choose another living player. Each copy skips one of their turns."},
  curse: {tone:"green", label:"Green · Action", target:"Choose another player, then one of their face-up Blue cards."},
  scapegoat: {tone:"green", label:"Green · Action", target:"Choose a source with table cards, then a different living player to receive them. Neither seat can be yours."},
  matchmaker: {tone:"blue", label:"Blue · Linked players", target:"Choose two different living players other than yourself, then confirm the pair."},
  black_cat: {tone:"blue", label:"Blue · Table marker", target:"Choose another living player when this card can be played."},
};
function guideFor(card: Card) {
  return cardGuide[card.kind] ?? {tone:"green", label:"Action card", target:"Choose one of the highlighted seats when playing this card."};
}

function CardInspector({card, ready, blocked, count, onClose, onChoose}: {
  card: Card; ready: boolean; blocked: string | null; count: number; onClose: () => void; onChoose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const details = guideFor(card);
  const backdropPressed = useRef(false);
  const dialogPointer = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="card-inspector" aria-labelledby="card-inspector-title"
    aria-describedby="card-inspector-effect card-inspector-target card-inspector-state"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onPointerDownCapture={event => {
      dialogPointer.current = true;
      backdropPressed.current = event.target === event.currentTarget;
    }}
    onClickCapture={event => {
      // Touch release opens this dialog from the hand. Its compatibility
      // click must not also select a target or close the just-opened card.
      if (event.detail > 0 && !dialogPointer.current) {
        event.preventDefault();
        event.stopPropagation();
      }
      dialogPointer.current = false;
    }}
    onClick={event => { if (backdropPressed.current && event.target === event.currentTarget) onClose(); backdropPressed.current = false; }}>
    <div className="card-inspector-inner">
      <div className="inspect-top">
        <span className="overline">From your hand · Only you</span>
        <button type="button" className="quiet" onClick={onClose}>Close card</button>
      </div>
      <article className={`inspect-face card-tone-${details.tone}`}>
        <p className="inspect-kind">{details.label}</p>
        <div className="inspect-art-field"><CardArt kind={card.kind} className="inspect-art" /></div>
        <h2 id="card-inspector-title">{card.name}</h2>
        <p id="card-inspector-effect">{card.detail}</p>
      </article>
      <p id="card-inspector-target">{details.target}</p>
      <p id="card-inspector-state" className={ready ? "inspect-ready" : ""}>{blocked ?? `${count} eligible ${card.kind === "scapegoat" ? (count === 1 ? "source" : "sources") : (count === 1 ? "seat" : "seats")}. Nothing is played yet.`}</p>
      <button type="button" className="gold inspect-choose" disabled={!ready} onClick={onChoose}>
        {card.kind === "scapegoat" ? "Choose a source" : card.kind === "matchmaker" ? "Choose two players" : "Choose a target"}
      </button>
    </div>
  </dialog>;
}

const eventLabels: Record<PublicEvent["kind"], string> = {
  table:"Table", turn:"Turn change", card:"Card played", draw:"Draw", reveal:"Tryal revealed",
  cat:"Black Cat", night:"Night", dawn:"Dawn",
};
function targetedMove(entry: PublicEvent) {
  return (entry.kind === "card" || entry.kind === "reveal") && entry.actor !== undefined && entry.target !== undefined;
}
function PublicLog({entries, players, seatName, onLeave}: {
  entries: PublicEvent[]; players: Player[]; seatName?: string; onLeave: () => void;
}) {
  const [onlyTargets, setOnlyTargets] = useState(false);
  const nameFor = (id?: number) => players.find(p => p.id === id)?.name;
  const rows = [...entries].reverse().filter(entry => !onlyTargets || targetedMove(entry));
  return <aside className="panel log move-feed" id="public-log" aria-label="Public action log">
    <h2>Table log</h2>
    <p className="feed-description">Confirmed moves only · newest first</p>
    <div className="feed-filters" role="group" aria-label="Action log filter">
      <button type="button" aria-pressed={!onlyTargets} onClick={() => setOnlyTargets(false)}>All events</button>
      <button type="button" aria-pressed={onlyTargets} onClick={() => setOnlyTargets(true)}>Targeted moves</button>
    </div>
    {rows.length ? <ol aria-label="Confirmed public events" aria-live="polite" aria-relevant="additions">{rows.map(e => {
      const actor = nameFor(e.actor), target = nameFor(e.target), source = nameFor(e.source);
      return <li key={e.id} className={`feed-entry feed-${e.kind}`}>
        <div className="feed-meta"><span>{e.actor !== undefined && players[e.actor] && <Art id={portraitFor(players[e.actor])} className="feed-portrait"/>}{eventLabels[e.kind] || "Table"}</span><small>Day {e.day || 1}</small></div>
        {targetedMove(e) && actor && target && <div className="feed-route">
          <span><small>By</small> <b>{actor}</b></span>
          {source && <span><small>From</small> <b>{source}</b></span>}
          <span><small>To</small> <b>{target}</b></span>
        </div>}
        <p>{e.text}</p>
      </li>;
    })}</ol> : <p className="feed-empty" aria-live="polite">{onlyTargets ? "No targeted moves in the recent log yet." : "No public moves yet."}</p>}
    <div className="seat-note"><small>Your seat: {seatName}</small><button className="quiet" onClick={onLeave}>Forget this seat</button></div>
  </aside>;
}

const friendlyPhase: Record<Phase, string> = {lobby: "The lobby", character_pick: "Character selection", role_reveal: "Private role", dawn: "First Dawn", day: "Day 1", tryal: "Tryal", conspiracy_reveal: "Conspiracy · 1 of 2", conspiracy_pass: "Conspiracy · Tryal exchange", night: "Night", confession: "Before the bell", morning: "Morning", complete: "Playtest complete", match_over: "Match over"};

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
    const saved = JSON.parse(readSession(storageKey) || "null");
    const invitedRoom = new URLSearchParams(location.search).get("room")?.toUpperCase();
    return typeof saved?.code === "string" && typeof saved?.token === "string"
      && (!invitedRoom || invitedRoom === saved.code) ? saved : null;
  } catch { return null; }
}
function actionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}
function friendlyError(e: unknown) { return e instanceof Error ? e.message : "Something went wrong. Try again."; }

function App() {
  const [seat, setSeat] = useState<SeatKey | null>(initialKey);
  const [table, setTable] = useState<Snapshot | null>(null);
  const [access, setAccess] = useState<AccessStatus | null>(null);
  const [accessRetry, retryAccess] = useState(0);
  const [gateError, setGateError] = useState("");
  const [gateBusy, setGateBusy] = useState(false);
  const [gateInput, setGateInput] = useState("");
  const [inviteSecret, setInviteSecret] = useState(() => readSession(inviteStorageKey) || "");
  const incomingInvite = useRef(new URLSearchParams(location.hash.slice(1)).get("invite"));
  const [connectRetry, retryConnection] = useState(0);
  const [capacity, setCapacity] = useState(4);
  const [guideOpen, setGuideOpen] = useState(false);
  const [marker, setMarker] = useState<{seat: number; kind: string; context?: string} | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState((new URLSearchParams(location.search).get("room") || "").slice(0, 5).toUpperCase());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const forestStage = useRef<HTMLDivElement>(null);
  const decisionTouch = useRef<{id: number; el: HTMLButtonElement; x: number; y: number} | null>(null);
  const [online, setOnline] = useState(false);
  const [mode, setMode] = useState<Mode>("match");
  const [fill, setFill] = useState(true);
  const [preset, setPreset] = useState("guard_save");
  const [pickedCard, setPickedCard] = useState<string | null>(null);
  const [catGrip, setCatGrip] = useState(false);
  const [grippedCard, setGrippedCard] = useState<string | null>(null);
  const [profileSeat, setProfileSeat] = useState<number | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [ownTryalsOpen, setOwnTryalsOpen] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<string | null>(null);
  const [pickedSeat, setPickedSeat] = useState<number | null>(null);
  const [pickedSource, setPickedSource] = useState<number | null>(null);
  const [pickedTableCard, setPickedTableCard] = useState<string | null>(null);
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [tryalDelayed, setTryalDelayed] = useState<string | null>(null);
  const [tryalDismissed, setTryalDismissed] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const [shownInvite, setShownInvite] = useState<string | null>(null);

  function accept(next: Snapshot) {
    setTable(old => {
      if (old?.code !== next.code || !old) return next;
      if (old.revision > next.revision) return old;
      if (old.revision === next.revision && old.you.viewRevision > next.you.viewRevision) return old;
      return next;
    });
  }
  function saveSeat(key: SeatKey) {
    writeSession(storageKey, JSON.stringify(key));
    const url = new URL(location.href);
    url.searchParams.set("room", key.code);
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    setSeat(key);
  }
  function resetPreview() {
    setGrippedCard(null); setPickedCard(null); setPickedSeat(null); setPickedSource(null); setPickedTableCard(null); setPickedSlot(null);
  }
  function leave() {
    writeSession(storageKey, null);
    setSeat(null); setTable(null); setOnline(false);
    resetPreview(); setInspectedCard(null); setProfileSeat(null); setDiscardOpen(false); setOwnTryalsOpen(false); setCopied(false); setShownInvite(null);
  }
  function rememberInvite(key: string) {
    writeSession(inviteStorageKey, key);
    setInviteSecret(key);
  }

  useEffect(() => {
    function inviteChanged() {
      const key = new URLSearchParams(location.hash.slice(1)).get("invite");
      if (!key) return;
      incomingInvite.current = key;
      retryAccess(n=>n+1);
    }
    window.addEventListener("hashchange", inviteChanged);
    return () => window.removeEventListener("hashchange", inviteChanged);
  }, []);
  useEffect(() => {
    let stopped = false;
    const key = incomingInvite.current;
    if (key && new URLSearchParams(location.hash.slice(1)).has("invite"))
      history.replaceState(history.state, "", location.pathname + location.search);
    setGateError("");
    void (async () => {
      try {
        const status = await api<AccessStatus>("/api/access");
        if (stopped) return;
        if (status.required && key) {
          try {
            const accepted = await api<AccessStatus>("/api/access", {key});
            if (stopped) return;
            rememberInvite(key);
            incomingInvite.current = null;
            setAccess(accepted);
          } catch (e) {
            if (!stopped) {
              setAccess(status);
              setGateError(friendlyError(e));
            }
          }
        } else {
          setAccess(status);
        }
      } catch (e) {
        if (!stopped) setGateError(friendlyError(e));
      }
    })();
    return () => { stopped = true; };
  }, [accessRetry]);

  async function unlock(event: FormEvent) {
    event.preventDefault();
    const key = gateInput.trim();
    if (!key || gateBusy) return;
    setGateBusy(true); setGateError("");
    try {
      const status = await api<AccessStatus>("/api/access", {key});
      rememberInvite(key);
      incomingInvite.current = null;
      setGateInput(""); setAccess(status);
    } catch (e) { setGateError(friendlyError(e)); }
    finally { setGateBusy(false); }
  }

  useEffect(() => {
    if (!seat || !access?.allowed) return;
    let stopped = false;
    let attempt = 0;
    let timer: number | undefined;
    let socket: WebSocket | undefined;
    const activeSeat = seat;
    setOnline(false);
    function schedule() {
      if (stopped) return;
      setOnline(false);
      window.clearTimeout(timer);
      const wait = Math.min(1000 * 2 ** attempt, 5000);
      attempt += 1;
      timer = window.setTimeout(connect, wait);
    }
    async function connect() {
      if (stopped) return;
      try {
        const next = await api<Snapshot>("/api/rooms/" + activeSeat.code, undefined, activeSeat.token);
        if (stopped) return;
        accept(next);
        const endpoint = new URL("/ws/" + activeSeat.code, location.href);
        endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
        const connection = new WebSocket(endpoint);
        socket = connection;
        socket.onopen = () => connection.send(JSON.stringify({token: activeSeat.token}));
        socket.onmessage = e => {
          if (stopped) return;
          accept(JSON.parse(e.data) as Snapshot);
          setOnline(true);
          if (attempt > 0) setError("");
          attempt = 0;
        };
        socket.onclose = schedule;
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && [401, 404].includes(e.status)) {
          try {
            const status = await api<AccessStatus>("/api/access");
            if (stopped) return;
            if (!status.allowed) {
              setGateInput(readSession(inviteStorageKey) || "");
              setGateError("The invitation expired. Unlock again to return to your seat.");
              setAccess(status);
            } else {
              leave();
              setError(e.status === 404 ? "This room has ended. Ask the host for a new room code." : "This saved seat is no longer available.");
            }
            return;
          } catch { /* If the server is unreachable, keep the local seat. */ }
        }
        schedule();
      }
    }
    function disconnected() {
      if (stopped) return;
      setOnline(false);
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    }
    window.addEventListener("offline", disconnected);
    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("offline", disconnected);
      socket?.close();
    };
  }, [seat, access?.allowed, connectRetry]);
  useEffect(() => {
    if (!table?.deadlineMs) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, [table?.deadlineMs]);
  useEffect(() => { resetPreview(); setInspectedCard(null); }, [table?.phase, table?.code, table?.active]);
  useEffect(() => {
    if (table?.phase !== "conspiracy_reveal") return;
    const id = `${table.code}:${table.blackCat}:${table.deadlineMs}`;
    // Let the Cat land before opening the public cards. Reduced-motion users see them immediately.
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 850;
    const timer = window.setTimeout(() => setTryalDelayed(id), ms);
    return () => clearTimeout(timer);
  }, [table?.code, table?.phase, table?.blackCat, table?.deadlineMs]);

  async function entry(mode: "host" | "join") {
    if (locked.current) return;
    const roomCode = code.trim().toUpperCase();
    if (name.trim().length < 2) return setError("Enter a name with at least two characters.");
    if (mode === "join" && !/^[A-Z2-9]{5}$/.test(roomCode)) return setError("Enter the five-character room code.");
    locked.current = true; setPending(true); setError("");
    try {
      const result = await api<{code: string; token: string; state: Snapshot}>(
        mode === "host" ? "/api/rooms" : `/api/rooms/${roomCode}/join`, mode === "host" ? {name, capacity} : {name},
      );
      accept(result.state);
      saveSeat({code: result.code, token: result.token});
    } catch (e) { setError(friendlyError(e)); }
    finally { locked.current = false; setPending(false); }
  }
  async function run(action: Action) {
    if (!seat || !table || locked.current) return;
    if (!online) { setError("Wait for your seat to reconnect, then try again."); return; }
    locked.current = true; setPending(true); setError("");
    try {
      const next = await api<Snapshot>("/api/rooms/" + seat.code + "/actions", {
        ...action, id: actionId(), revision: table.revision,
      }, seat.token);
      accept(next); resetPreview();
    } catch (e) { setError(friendlyError(e)); }
    finally { locked.current = false; setPending(false); }
  }
  async function copyRoom() {
    if (!table) return;
    const url = new URL("/", access?.inviteBase || location.origin);
    url.searchParams.set("room", table.code);
    if (access?.required && inviteSecret) url.hash = new URLSearchParams({invite: inviteSecret}).toString();
    const link = url.toString();
    setShownInvite(link);
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { setCopied(false); }
  }

  const frame = (content: React.ReactNode, theme = "") => (
    <div className={`shell art-draft round-table ${theme}`}>
      <header className="brand"><span className="brand-mark" aria-hidden="true">
        <DemoIcon kind="brand"/>
      </span><div>Ashen Hollow<small>FRIENDS PLAYTEST</small></div>
        {table && <span className="room-label">Room <b>{table.code}</b></span>}
        <button type="button" className="guide-button" aria-label="Card guide" title="Card guide" onClick={() => setGuideOpen(true)}><DemoIcon kind="book"/></button>
      </header>
      <main>{content}</main>
      {table?.phase !== "character_pick" && table?.phase !== "role_reveal" && (guideOpen || marker) && <CardBook focus={marker?.kind} context={marker?.context} onClose={() => {setGuideOpen(false);setMarker(null);}} />}
      <footer>Friends-only prototype • {table?.mode === "scripted" ? "Scripted Day-to-Night round" : table?.mode === "opening" ? "Opening playtest" : "4–12 player small-deck match"}</footer>
    </div>
  );
  if (!access) return frame(<section className="hero panel" aria-live="polite">
    <h1>Finding the table…</h1>
    {gateError && <><p role="alert">{gateError}</p><button onClick={() => retryAccess(n=>n+1)}>Try again</button></>}
  </section>);
  if (!access.allowed) return frame(<section className="hero panel">
    <p className="overline">Ashen Hollow playtest</p>
    <h1>Open your invitation</h1>
    <p>Use the link your host shared, or enter the playtest key below.</p>
    <form onSubmit={unlock}>
      <label>Playtest key<input type="password" value={gateInput} onChange={e=>setGateInput(e.target.value)}
        maxLength={128} autoComplete="off" spellCheck={false} required/></label>
      <button type="submit" className="gold" disabled={gateBusy}>Unlock playtest</button>
    </form>
    {gateError && <p role="alert">{gateError}</p>}
  </section>);
  if (seat && !table) return frame(<section className="hero panel" aria-live="polite"><h1>Finding your seat…</h1>
    <p>Keep this tab open to return to the same seat.</p>
    {error && <p role="alert">{error}</p>}
    <button onClick={()=>retryConnection(n=>n+1)}>Try reconnecting</button>
    <button onClick={leave}>Back to entrance</button></section>);
  if (!table) return frame(
    <section className="hero panel">
      <div className="moon" aria-hidden="true">✷</div>
      <p className="overline">A woodland village after dusk</p><h1>Take a seat.</h1>
      <p>Watch the table. Read your friends. Keep your cards close.</p>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void entry("join"); }}>
        <label>Display name<input required minLength={2} maxLength={24} autoComplete="nickname" value={name} onChange={e => setName(e.target.value)} placeholder="Moss"/></label>
        <label>Players at your table<select value={capacity} onChange={e => setCapacity(Number(e.target.value))}>{Array.from({length:9}, (_, i) => <option key={i+4} value={i+4}>{i+4}</option>)}</select></label>
        <button type="button" className="gold" onClick={() => void entry("host")} disabled={pending}>Host a table</button>
        <div className="or">or join a friend</div>
        <label>Room code<input maxLength={5} autoCapitalize="characters" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="ABCDE"/></label>
        <button type="submit" disabled={pending}>Join table</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
  );
  const me = table.players[table.you.seat];
  if (table.phase === "character_pick" || table.phase === "role_reveal") {
    const openingProps = {seconds: Math.max(0, Math.ceil(((table.deadlineMs ?? now) - now) / 1000)),
      enabled: online && !pending, error, renderArt: (id: string) => <Art id={id} />};
    return frame(<><div className="hero panel" aria-hidden="true"><h1>The cast gathers</h1><p>First Dawn is coming.</p></div>
      {table.phase === "character_pick" && table.you.characterPick &&
        <CharacterPick key={table.code + ":cast:" + table.you.characterPick.round} {...openingProps} match={table.mode === "match"}
          options={table.you.characterPick.options} locked={table.you.characterPick.selected}
          onPick={character => void run({type:"pick_character",character})}/>}
      {table.phase === "role_reveal" && table.you.role &&
        <RoleReveal key={table.code + ":role"} {...openingProps} role={table.you.role} character={me?.character}
          acknowledged={table.you.roleReady === true} onReady={() => void run({type:"ready_role"})}/>}
    </>, "at-dawn");
  }
  const card = table.you.hand.find(c => c.id === pickedCard);
  const gripped = table.you.hand.find(c => c.id === grippedCard);
  const inspecting = me?.alive ? table.you.hand.find(c => c.id === inspectedCard) : undefined;
  const blocked = !table.you.canPlay ? "You can read your cards while waiting for your turn."
    : !online ? "Wait for the table to reconnect before playing."
    : pending ? "Wait for your last move to finish."
    : inspecting?.targets.length ? null : "No legal target for this card right now.";
  function beginCardChoice(next: Card) {
    if (blocked !== null || !next.targets.length) return;
    resetPreview(); setPickedCard(next.id); setInspectedCard(null);
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(
      next.kind === "matchmaker" ? "#public-table [data-link-eligible=true] .seat-anchor" : "#public-table .target:not(:disabled)",
    )?.focus());
  }
  const selected = table.players.find(p => p.id === pickedSeat);
  const source = table.players.find(p => p.id === pickedSource);
  const curse = card?.kind === "curse";
  const scapegoat = card?.kind === "scapegoat";
  const linking = card?.kind === "matchmaker";
  const pairPlay = scapegoat || linking;
  const blueChoices = selected?.tableCards.filter(c => c.color === "blue") ?? [];
  const bluePick = blueChoices.find(c => c.id === pickedTableCard);
  const moving = source?.tableCards.map(c=>c.name).join(", ") ?? "";
  const active = table.players.find(p => p.id === table.active);
  const tryal = table.players.find(p => p.id === table.tryalTarget);
  const n = table.you.night;
  const dawn = table.you.dawn;
  const confession = table.you.confession;
  const conspiracy = table.you.conspiracy;
  const catReveal = table.phase === "conspiracy_reveal";
  const cardPass = table.phase === "conspiracy_pass";
  const conspiracyDraw = (catReveal || cardPass) ? [...table.log].reverse().find(e =>
    e.kind === "draw" && e.cardKind === "conspiracy") : undefined;
  const conspiracyDrawer = table.players.find(p => p.id === conspiracyDraw?.actor);
  const publicCatHolder = catReveal ? table.blackCat : null;
  const publicRevealTarget = catReveal ? table.players.find(p => p.id === publicCatHolder) : table.phase === "tryal" ? tryal : undefined;
  const revealKey = publicRevealTarget ? catReveal ? `${table.code}:${table.blackCat}:${table.deadlineMs}`
    : `${table.code}:tryal:${table.revision}` : null;
  const canRevealHere = catReveal ? !!conspiracy : table.you.canReveal;
  const revealSlots = !canRevealHere ? [] : catReveal ? conspiracy?.slots ?? []
    : publicRevealTarget?.tryals.flatMap((face,i)=>face === null ? [i] : []) ?? [];
  const revealSlot = pickedSlot !== null && revealSlots.includes(pickedSlot) ? pickedSlot : null;
  const lastReveal = [...table.log].reverse().find((e): e is PublicEvent & {target:number;tryalSlot:number;tryalFace:string} =>
    e.kind === "reveal" && e.target !== undefined && e.tryalSlot !== undefined && e.tryalFace !== undefined);
  const conspiracyTarget = table.players.find(p => p.id === (catReveal ? table.blackCat : conspiracy?.target));
  const chosenConspiracySlot = pickedSlot !== null && conspiracy?.slots.includes(pickedSlot) ? pickedSlot : null;
  const isDawn = table.phase === "dawn";
  const isNight = table.phase === "night";
  const seconds = Math.max(0, Math.ceil(((table.deadlineMs || now) - now) / 1000));
  const catPlacement = isDawn && !!dawn && !dawn.locked && seconds > 0;
  const catReady = catPlacement && online && !pending;
  const privateSeconds = n?.privateDeadlineMs ? Math.max(0, Math.ceil((n.privateDeadlineMs - now) / 1000)) : seconds;
  const profilePlayer = table.players.find(p => p.id === profileSeat);
  const roomSize = table.capacity ?? 4;
  const seatCount = table.phase === "lobby" ? roomSize : table.players.length;
  const seatsVisible = Array.from({length: seatCount}, (_, i) => table.players[i]);
  const canStart = mode === "scripted" ? roomSize === 4 && (fill || table.players.length === 4) : table.players.length === roomSize;
  const canTarget = (p: Player) => p.alive && (
    (!!card && table.you.canPlay && (pairPlay && source
      ? p.id !== table.you.seat && p.id !== source.id && (!linking || card.targets.includes(p.id)) : card.targets.includes(p.id)))
    || (!!n && !n.locked && n.targets.includes(p.id)) || catPlacement
  );
  const matchChoice = linking && table.you.canPlay;
  const canConfirm = !!selected && canTarget(selected) && (!curse || !!bluePick) && (!pairPlay || !!source);
  function confirmPlay() {
    if (!card || !selected || !canConfirm || pending || !online) return;
    void run({type:"play",card_id:card.id,target:selected.id,source:source?.id,table_card_id:bluePick?.id});
  }
  function beginTouch(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "touch") decisionTouch.current={id:e.pointerId,el:e.currentTarget,x:e.clientX,y:e.clientY};
  }
  function finishTouch(e: ReactPointerEvent<HTMLButtonElement>, action: () => void) {
    // Handle a new explicit tap even while the browser suppresses compatibility clicks
    // from a completed drag. Ending a drag or scroll over a button is not a tap.
    if (e.pointerType !== "touch") return;
    const start=decisionTouch.current;
    decisionTouch.current=null;
    if (!start || start.id!==e.pointerId || start.el!==e.currentTarget || e.currentTarget.disabled ||
      Math.hypot(start.x-e.clientX,start.y-e.clientY)>10 ||
      !e.currentTarget.contains(document.elementFromPoint(e.clientX,e.clientY))) return;
    e.preventDefault();
    action();
  }
  const endBlocked = pending || !online || !!card || !!gripped;
  function endTurn() {
    if (!table?.you.canEnd || endBlocked) return;
    void run({type:"end"});
  }
  const stagedSeat = table.you.canPlay && card ? (selected ?? (pairPlay ? source : undefined)) : undefined;
  function legalDrop(next: Card, id: number) {
    if (!table?.you.canPlay || pending || !online || !table.players.some(p => p.id === id && p.alive)) return false;
    if ((next.kind === "scapegoat" || next.kind === "matchmaker") && next.id === pickedCard && source)
      return id !== table.you.seat && id !== source.id && (next.kind !== "matchmaker" || next.targets.includes(id));
    return next.targets.includes(id);
  }
  function dropCard(next: Card, id: number | null): boolean {
    setGrippedCard(null);
    if (id === null || !legalDrop(next,id)) return false;
    setInspectedCard(null);
    const pair = next.kind === "scapegoat" || next.kind === "matchmaker";
    if (pair && pickedCard === next.id && source) {
      setPickedSeat(id);
    } else {
      setPickedCard(next.id);
      setPickedSource(pair ? id : null);
      setPickedSeat(pair ? null : id);
    }
    setPickedTableCard(null);
    return true;
  }
  const lastPlay = [...table.log].reverse().find(e => e.day === table.day && e.kind === "card" && e.cardKind);
  const wasPlayedBy = table.players.find(p => p.id === lastPlay?.actor);
  const clearingLight = isNight || table.phase === "confession" ? "night" : isDawn || dawnReportLike() ? "dawn" : "day";
  function dawnReportLike() {
    return table?.phase === "morning" || (table?.mode === "scripted" && table?.phase === "complete");
  }
  function chooseSeat(id: number) {
    if (pairPlay && !source) { setPickedSource(id); setPickedSeat(null); }
    else { setPickedSeat(id); setPickedTableCard(null); }
  }
  function preview(): string | null {
    if (!card) return null;
    if (linking) return !source ? "Choose the first seat to link."
      : !selected ? `Choose a partner for ${source.name}.` : `Preview: link ${source.name} and ${selected.name}.`;
    if (scapegoat) return !source ? "Scapegoat is selected. Choose the seat to move cards from."
      : !selected ? `Move ${moving} from ${source.name}. Choose another seat to receive them.`
      : `Preview: move ${moving} from ${source.name} to ${selected.name}.`;
    if (!selected) return `${card.name} is selected. Choose another seat.`;
    if (curse) return bluePick ? `Preview: discard ${bluePick.name} from ${selected.name}.`
      : `Choose one Blue card to discard from ${selected.name}.`;
    if (!card.effect) return `Preview: place ${card.name} with ${selected.name}.`;
    return `Preview: ${card.name} → ${selected.name} (${selected.accusations} → ${Math.max(0,selected.accusations+card.effect)})`;
  }
  const publicBeat = [...table.log].reverse().find(e => e.day === table.day && e.kind !== "turn" && e.kind !== "table") ?? table.log.at(-1);
  const dawnReport = (table.phase === "morning" || (table.mode === "scripted" && table.phase === "complete")) && table.outcome;
  const dawnSeat = dawnReport && dawnReport.kind !== "quiet" ? table.players.find(p => p.id === dawnReport.target) : undefined;
  const publicStatus = active ? table.phase === "tryal" ? `${active.name} is resolving the Tryal`
    : active.id === table.you.seat ? "You’re taking the turn" : `${active.name} is taking the turn`
    : isDawn ? "Waiting for the Black Cat reveal" : catReveal ? "Black Cat reveal" : cardPass ? "Tryals are changing hands"
    : isNight ? "Night choices are private" : table.phase === "confession" ? "Choices are private until the bell"
    : table.phase === "morning" ? "The Dawn report is in" : "The table is at rest";
  const turnHint = table.you.canPlay ? table.you.canEnd ? "Play another card or choose End turn." : "Play a card, or choose Draw 2 and end to pass automatically."
    : table.you.canReveal ? "Choose one face-down Tryal." : null;
  const heading = table.phase === "lobby" ? "Gather your friends" :
    isDawn ? "The lanterns are low" :
    catReveal ? "The Black Cat calls for a Tryal" :
    cardPass ? "Take a Tryal from your left" :
    isNight ? "The village sleeps" :
    table.phase === "confession" ? "Confess or stay silent?" :
    table.phase === "match_over" ? (table.winner?.title || "Match over") :
    table.phase === "tryal" ? "Reveal a Tryal" :
    table.phase === "morning" ? "The bell rings" :
    table.phase === "complete" ? (table.mode === "opening" ? "First Day complete" : "Prototype round complete") :
    table.you.seat === table.active ? "Your turn" : `${active?.name || "Another player"}’s turn`;
  return frame(<>
    <div className="status art-stage">
      <div className="stage-landscape" aria-hidden="true" />
      <div className="stage-title"><div className="overline">{table.phase === "day" ? `Day ${table.day}` : table.mode === "scripted" && table.phase === "complete" ? "Day 2" : friendlyPhase[table.phase]}</div><h1>{heading}</h1></div>
      <div className="status-right"><span className={online ? "connection live" : "connection"}>{online ? "Connected" : "Reconnecting…"}</span>
      {(isDawn || isNight || catReveal || cardPass || table.phase === "confession") && <span className="timer" aria-label={isDawn ? "Seconds until the Black Cat reveal" : isNight ? "Seconds until confession" : catReveal || cardPass ? "Seconds left to choose a Tryal" : "Seconds until the Night result"}>{seconds}s</span>}</div>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    {!online && <section className="connection-help panel" role="status">
      <p>Reconnecting to your seat. Keep this tab open; the table may still be playing.</p>
      <button onClick={()=>retryConnection(n=>n+1)}>Try reconnecting</button>
    </section>}
    {me?.alive && table.you.role && table.phase !== "lobby" && <section className="private-start panel" aria-label="Your private role and Tryals">
      <div className="private-start-top">
        <div className="private-role">
          <small>YOUR ROLE · PRIVATE</small>
          <strong>{table.you.role}</strong>
          {isDawn && <p>{roleHelp(table.you.role)}</p>}
        </div>
        <button type="button" className="my-tryals-trigger" aria-haspopup="dialog" onClick={() => setOwnTryalsOpen(true)}>
          <span aria-hidden="true">◇</span> My Tryals <small>{table.you.tryals.length}</small>
        </button>
      </div>
      {isDawn && (dawn ? <>
        <BlackCatGuide choices={table.players.filter(p => p.alive)} selected={dawn.locked ? dawn.selected : selected?.id ?? null}
          locked={dawn.locked} canEnd={dawn.canEnd} expired={seconds === 0} disabled={pending || !online}
          onSelect={setPickedSeat}/>
        {!!dawn.allies?.length && <p className="dawn-allies"><strong>Fellow Witches:</strong> {dawn.allies.map(id => table.players.find(p => p.id === id)?.name).filter(Boolean).join(", ")}.</p>}
      </> : <p className="dawn-wait"><strong>What to do now:</strong> Check My Tryals, then wait for Dawn. The player who gets the Black Cat takes the first turn.</p>)}
    </section>}
    {table.phase !== "lobby" && <section className="turn-guide" aria-label="Table at a glance">
      <div className="turn-readout">
        {active && <Art id={portraitFor(active)} className="turn-portrait" />}
        <div>
          <span className="turn-caption">{active ? "Turn in progress" : "Table status"}</span>
          <strong data-testid="turn-owner" aria-live="polite">{publicStatus}</strong>
          {turnHint && <p>{turnHint}</p>}
        </div>
      </div>
      <nav className="turn-links" aria-label="Quick actions">
        {me?.alive && table.you.hand.length > 0 && <a href="#private-hand">Your hand</a>}
        <a href="#public-table">Table</a><a href="#public-log">Action log</a>
      </nav>
      {publicBeat && <p className="latest-move">{`Latest public event: ${publicBeat.text}`}</p>}
    </section>}
    <div className="game-grid">
      <div className="game-main">
        <section className={`table panel${table.phase === "lobby" ? "" : " seated-table"}`} id="public-table" aria-label="Public table">
          <div className="tabletitle"><h2>Public table</h2><span>{table.mode === "match" ? `${table.deckCount} in deck` : table.mode === "opening" && table.blackCat !== null ? `${table.turnsFinished.length} turns finished` : `${table.players.length}/${seatCount} seats`}</span></div>
          {dawnReport && <div className={`dawn-report dawn-${dawnReport.kind}`} role="status" aria-label="Dawn report">
            <div className="dawn-report-head">
              {dawnSeat && <Art id={portraitFor(dawnSeat)} className="dawn-portrait" />}
              <div><p className="overline">Dawn report</p>
                <h3>{dawnReport.kind === "quiet" ? "Quiet night" :
                  `${dawnSeat?.name ?? "Player"} ${dawnReport.kind === "saved" ? "survived" : "was eliminated"}`}</h3>
              </div>
            </div>
            <p>{dawnReport.text}</p>
            {table.phase === "morning" && (table.you.host ? <button className="gold" disabled={pending || !online}
              onClick={() => void run({type:"continue"})}>Continue to Day {table.mode === "match" ? table.day+1 : 2}</button> : <p>Waiting for the host to continue.</p>)}
            {table.phase === "complete" && <p>Back to daylight. This demo stops here, before a full match or final victory.</p>}
          </div>}
          {matchChoice && <section className="matchmaker-steps" aria-label="Matchmaker placement" data-gripping={!!gripped}>
            <div aria-live="polite">
              <small>Matchmaker · {selected ? "Confirm" : source ? "Step 2 of 2" : "Step 1 of 2"}</small>
              <strong>{selected ? `Link ${source?.name} and ${selected.name}?`
                : source ? "Choose a second player" : "Choose the first player"}</strong>
              <p>{selected ? "Only you see this preview." : source
                ? `First: ${source.name}. Tap another highlighted portrait, or drag the card again.`
                : "Tap a highlighted portrait, or drag the card onto one."}</p>
            </div>
            <div className="matchmaker-controls">
              <button type="button" disabled={pending} onClick={resetPreview}
                onPointerDown={beginTouch} onPointerUp={e=>finishTouch(e,resetPreview)}>Cancel preview</button>
              {source && <button type="button" disabled={pending || !online}
                onClick={()=>{setPickedSource(null);setPickedSeat(null);}}>Change first</button>}
              {selected && <button type="button" className="gold" disabled={pending || !online || !canConfirm}
                onClick={confirmPlay} onPointerDown={beginTouch} onPointerUp={e=>finishTouch(e,confirmPlay)}>Confirm link</button>}
            </div>
          </section>}
          <div ref={forestStage} className="seats forest-clearing" data-light={clearingLight} data-large={seatCount > 4}
            data-conspiracy={!!conspiracyDraw}>
            <div className="forest-scene" aria-hidden="true" />
            <div className="forest-light" aria-hidden="true"><i className="forest-moon"/><i className="forest-lamp left"/><i className="forest-lamp right"/></div>
            {table.phase !== "lobby" && <>
              <div className="playmat" aria-hidden="true">
                <svg className="felt-inlay" viewBox="0 0 320 150" fill="none"><path d="M105 30q-50 30-50 46t50 45m110-91q50 30 50 46t-50 45M66 43q5 15-10 24-10-17 10-24Zm-15 28q10 21 23 21-5-24-23-21Zm13 29q9 18 31 15-14-14-31-15ZM254 43q-5 15 10 24 10-17-10-24Zm15 28q-10 21-23 21 5-24 23-21Zm-13 29q-9 18-31 15 14-14 31-15Z" stroke="currentColor" strokeWidth="2"/><path d="m160 10 35 65-35 65-35-65 35-65Z" stroke="currentColor"/></svg>
              </div>
              {catPlacement ? <div className="dawn-cat-center" id="dawn-cat-card">
                <span className="dawn-cat-label">Only Witches can see this</span>
                <GripCard className="dawn-cat-card" ready={catReady} label="Black Cat placement card"
                  chosen={!!selected} tone="blue" opensDialog={false} scrollBoth
                  onInspect={() => forestStage.current?.querySelector<HTMLButtonElement>(".target:not(:disabled)")?.focus()}
                  onLift={() => setCatGrip(true)} onRelease={id => {
                    setCatGrip(false);
                    if (id === null || !catReady || !table.players.some(p => p.id === id && p.alive)) return false;
                    setPickedSeat(id);
                    return true;
                  }}>
                  <CardArt kind="black_cat" className="dawn-cat-art"/><strong>Black Cat</strong>
                </GripCard>
                <span className="dawn-cat-instruction">{selected ? "Drag again to move it" : "Drag onto a portrait"}</span>
              </div> : <div className="clearing-center"><span>{conspiracyDraw ? (catReveal ? "The Black Cat stirs" : "Tryals change hands")
                : clearingLight === "night" ? "The village sleeps" : "The village gathers"}</span>
                <strong>{conspiracyDraw ? "Conspiracy" : clearingLight === "night" ? "Nightfall" : "The Clearing"}</strong></div>}
              {!catPlacement && <div className="table-decks" aria-label="Deck and discard">
                <div>{table.you.canDraw && !matchChoice ? <button className="deck-back draw-trigger" type="button" disabled={pending || !online} aria-label="Draw 2 and end" title="Draw 2 and end your turn" onClick={() => void run({type:"draw"})}><DemoIcon kind="draw_deck"/><span className="deck-action-label" aria-hidden="true">Draw 2 &amp; end</span></button> : <span aria-hidden="true" className="deck-back"><DemoIcon kind="draw_deck"/></span>}<small>{table.mode === "match" || table.mode === "opening" ? `${table.deckCount} in deck` : "Draw deck"}</small></div>
                {table.discardPile ? <button className="discard-trigger" type="button" aria-haspopup="dialog"
                  aria-label={`Inspect discard pile: ${table.discardPile.total} ${table.discardPile.total === 1 ? "card" : "cards"}`}
                  onClick={() => setDiscardOpen(true)}>
                  <span className="deck-discard" aria-hidden="true">{table.discardPile.total}</span><small>Discard</small>
                </button> : <div><span aria-hidden="true" className="deck-discard"><DemoIcon kind="discard"/></span><small>Discard</small></div>}
              </div>}
            </>}
            {seatsVisible.map((p, i) => {
              const stocks = p?.tableCards.filter(c => c.kind === "stocks").length ?? 0;
              const playedCards = p?.tableCards.filter(c => c.kind !== "black_cat" && c.kind !== "stocks" && c.color !== "red") ?? [];
              const pos = (i - table.you.seat + seatCount) % seatCount;
              const revealedCount = p?.tryals.filter(face => face !== null).length ?? 0;
              const hiddenCount = (p?.tryals.length ?? 0) - revealedCount;
              const ability = p && powerFor(p);
              const markerButton = (kind: string, label: string, context?: string) => {
                const detail = guideEntry(kind)?.effect ?? "";
                return <button className="effect-chip" data-effect={kind} type="button" aria-label={label}
                  onClick={() => setMarker({seat:i,kind,context})}><DemoIcon kind={kind}/>
                  <span className="detail-tip" role="tooltip"><b>{label}</b><span>{context ?? detail}</span></span></button>;
              };
              const linkEligible = !!p && matchChoice && canTarget(p);
              const linkStep = matchChoice && p ? (p.id === source?.id ? 1 : p.id === selected?.id ? 2 : null) : null;
              const pickPortrait = !!p && (linkEligible && !pending && online || catReady && p.alive);
              return p ? <div key={i} data-testid={`seat-${i}`}
              data-position={pos}
              data-link-step={linkStep ?? undefined}
              data-link-eligible={linkEligible || undefined}
              style={table.phase !== "lobby" ? seatPosition(pos,seatCount) : undefined}
              data-drop-seat={table.phase === "day" || (catReady && p.alive) ? p.id : undefined}
              className={`seat ${table.active === i ? "active" : ""} ${!p.alive ? "out" : ""} ${p.id === pickedSeat || p.id === pickedSource ? "selected" : ""} ${cardPass && p.id === conspiracyTarget?.id ? "conspiracy-neighbor" : ""} ${p.id === publicCatHolder ? "conspiracy-cat-holder" : ""} ${(gripped && legalDrop(gripped,p.id)) || (catReady && catGrip && p.alive) ? "drop-ready" : ""}`}>
              <div className="table-avatar">{table.phase === "lobby" ? <span className="seat-anchor"><Art id={portraitFor(p)} className="seat-portrait" /></span>
                : <button className="seat-anchor profile-trigger" aria-label={linkEligible ? `Choose ${p.name} as ${source ? "second" : "first"} Matchmaker player`
                      : catReady && p.alive ? `Choose ${p.name} for the Black Cat` : `View profile: ${p.name}`}
                    aria-haspopup={pickPortrait ? undefined : "dialog"}
                    onPointerDown={linkEligible ? beginTouch : undefined}
                    onPointerUp={linkEligible ? e=>finishTouch(e,()=>{if(pickPortrait) chooseSeat(p.id);}) : undefined}
                    onClick={() => pickPortrait ? chooseSeat(p.id) : setProfileSeat(p.id)}><Art id={portraitFor(p)} className="seat-portrait" /></button>}
                {linkStep && <span className="matchmaker-seat-step" aria-label={linkStep === 1 ? "First player selected" : "Second player selected"}>{linkStep}</span>}
                {table.phase !== "lobby" && <><span className="acc-badge" aria-label={`${p.accusations} accusations`}>{p.accusations}</span>
                  {ability && <button className="role-badge" type="button" title={`${ability.ability} · ${ability.description} ${p.skill ? `(${p.skill.remaining}/${p.skill.maximum} left)` : "(preview)"}`} aria-label={`View ${p.name}’s skill`} onClick={() => setProfileSeat(p.id)}><DemoIcon kind={portraitFor(p)}/><span className="detail-tip" role="tooltip"><b>{ability.ability}</b><span>{ability.description}</span></span>{p.skill && <small>{p.skill.remaining}/{p.skill.maximum}</small>}</button>}</>}
              </div>
              <strong className="seat-name">{p.name}{i === table.you.seat && <em> YOU</em>}</strong>
              {cardPass && conspiracyTarget?.id === p.id && <span className="left-neighbor">Your left neighbor</span>}

              {p.alive && table.active === i && <span className="turn-seat-tag">{table.phase === "tryal" ? "Resolving Tryal" : "Active turn"}</span>}
              <small className="seat-status">{!p.alive ? "Eliminated" : p.bot ? "Demo seat" : table.active === i ? "In play" : table.turnsFinished.includes(i) ? "Turn finished" : "Seated"}</small>
              {table.phase !== "lobby" && <>
                <small className="tryal-tally" aria-label={`${p.count} in hand; ${revealedCount} Tryals revealed; ${hiddenCount} hidden`}><span>⧉ {p.count}</span><span className="tally-sep">|</span><span>{revealedCount} ↑</span><span>{hiddenCount} ◆</span></small>
                {revealedCount > 0 && cardPass && <div className="tryal-backs">{p.tryals.filter(Boolean).map((face,j) => <span key={j}>{face}</span>)}</div>}
              </>}
              {(table.blackCat === p.id || playedCards.length > 0 || stocks > 0) && <ul className="table-cards" aria-label={`Cards on ${p.name}’s table`}>
                {table.blackCat === p.id && <li className="table-card blue black-cat">{markerButton("black_cat", "Black Cat")}</li>}
                {playedCards.map(c => <li key={c.id} className={`table-card ${c.color}`}>{markerButton(c.kind,c.name,c.linkedSeat === undefined ? undefined : `Linked to ${table.players[c.linkedSeat]?.name}.`)}</li>)}
                {stocks > 0 && <li className="table-card green stocks-count" data-testid="stocks-count">
                  {markerButton("stocks",`Stocks ×${stocks}`,`This seat has ${stocks} ${stocks === 1 ? "turn" : "turns"} to skip.`)}<small aria-hidden="true">×{stocks}</small></li>}
              </ul>}
              {lastPlay?.target === p.id && wasPlayedBy && <span className="seat-result">
                {lastPlay.cardName} from {wasPlayedBy.name}
              </span>}
              {!matchChoice && stagedSeat?.id === p.id && card && <aside className={`parked-card card-tone-${guideFor(card).tone}`}
                data-testid="parked-card" aria-label={`Private preview: ${card.name} by ${p.name}`}>
                <span className="parked-caption">Only you · Preview</span>
                <CardArt kind={card.kind} className="parked-art" /><strong>{card.name}</strong>
                <small>{selected ? "Waiting for confirmation" : "Choose a destination"}</small>
              </aside>}
              {catPlacement && !catGrip && selected?.id === p.id && <span className="dawn-cat-preview"
                aria-label={`Private Black Cat preview by ${p.name}`}><CardArt kind="black_cat" className="dawn-cat-art"/></span>}
              {!matchChoice && canTarget(p) && <button className="target" aria-pressed={p.id === pickedSeat} onClick={() => chooseSeat(p.id)} disabled={pending || !online}>{dawn ? "Place by" : n?.kind === "protect" ? "Protect" : scapegoat ? (source ? "Move to" : "Move from") : linking ? (source ? "Link with" : "Link") : "Select"} {p.name}</button>}
            </div> : <div className="seat empty" key={i}>Empty seat</div>;})}
            {conspiracyDraw && <ConspiracyScene key={`${table.code}:${conspiracyDraw.id}`} stageRef={forestStage} holder={publicCatHolder}/>}
          </div>
          {catPlacement && <div className="dawn-cat-lock">
            <span role="status">{selected ? `Private preview: ${selected.name}` : "Choose where the Black Cat goes."}</span>
            <button type="button" className="gold" disabled={!catReady || !selected}
              onPointerDown={beginTouch}
              onPointerUp={e => finishTouch(e, () => { if (selected) void run({type:"dawn",target:selected.id}); })}
              onClick={() => { if (selected) void run({type:"dawn",target:selected.id}); }}>Lock Black Cat placement</button>
          </div>}
          {dawn?.canEnd && isDawn && seconds > 0 && <div className="dawn-cat-lock" aria-label="Finish Black Cat placement">
            <span>Placement locked. Ready to start the first turn?</span>
            <button type="button" className="gold" disabled={pending || !online}
              onPointerDown={beginTouch} onPointerUp={e => finishTouch(e, () => void run({type:"end_dawn"}))}
              onClick={() => void run({type:"end_dawn"})}>End turn</button>
          </div>}
          {table.phase !== "lobby" && <PublicFlight room={table.code} events={table.log} online={online} viewerSeat={table.you.seat}
            drawFace={kind => <CardArt kind={kind} className="flight-art"/>} />}
          {table.phase === "lobby" && <div className="moment">
            <p>Invite friends with <strong>{table.code}</strong>. This table has {roomSize} seats.</p>
            <button onClick={() => void copyRoom()}>{copied ? "Invite copied" : "Copy invite link"}</button>
            {shownInvite && <div className="invite-box">
              <label>Shareable room link<input type="text" value={shownInvite} readOnly onFocus={e=>e.currentTarget.select()}/></label>
              <small>{copied ? "Copied. Share it only with the people you want at the table." : "Select and copy this link, or share the room code."}</small>
              {!access.required && !access.inviteBase && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
                && <small>This address only works on this computer. Use the Wi-Fi address printed by the host launcher for other devices.</small>}
              {access.required && !inviteSecret && <small>This link has no playtest key. Use the original invitation, or share the key separately.</small>}
            </div>}
            {table.you.host && <div className="setup">
              <label>Playtest mode<select value={mode} onChange={e => setMode(e.target.value as Mode)}>
                <option value="match">{roomSize === 4 ? "Four-player small-deck match" : `${roomSize}-player small-deck match`}</option><option value="opening">Opening round</option>{roomSize === 4 && <option value="scripted">Scripted training round</option>}
              </select></label>
              {mode !== "scripted" && table.tryalsPerPlayer != null && <p role="status">
                {roomSize} players · {table.tryalsPerPlayer} starting Tryals each · set automatically
              </p>}
              {mode === "scripted" && <label><input type="checkbox" checked={fill} onChange={e => setFill(e.target.checked)}/> Fill empty seats with demo players</label>}
              {mode === "scripted" && fill && <label>Scripted Guard outcome<select value={preset} onChange={e => setPreset(e.target.value)}>
                <option value="guard_save">Guard saves the target</option><option value="unprotected">Attack goes unprotected</option>
              </select></label>}
              <button className="gold" disabled={pending || !online || !canStart}
                onClick={() => void run({type:"start",mode,fill,preset})}>{mode !== "scripted" ? "Start character selection" : "Start prototype"}</button>
              {mode !== "scripted" && table.players.length < roomSize && <p>Waiting for {roomSize - table.players.length} more. {roomSize === 4 && "Training can fill empty seats."}</p>}
            </div>}
            {!table.you.host && <p>Waiting for the host to start.</p>}
          </div>}
          {table.phase === "day" && !matchChoice && <p className="moment">{table.you.canPass ? "No legal play or draw is available. Pass to the next living seat." :
            scapegoat && card ? (source ? `Now choose where to move ${source.name}’s cards.` : "Choose a seat to move cards from.") : table.you.canPlay ? (table.you.canDraw ? "Inspect a card in your hand, or draw two to end your turn." : "Play another card if you can, or end your turn.") :
            "Watch the card travel to its target. Private choices stay hidden."}</p>}
          {table.phase === "tryal" && tryal && <div className="moment">
            <p>{tryal.name} reached the threshold. {table.you.canReveal ? "Choose a face-down Tryal." : "Wait for the active player to choose a Tryal."}</p>
            {revealKey && tryalDismissed === revealKey && <button onClick={()=>setTryalDismissed(null)}>Open Tryals</button>}
          </div>}
          {catReveal && <section className="moment conspiracy-moment" aria-label="Conspiracy choice">
            <p className="overline">Public reveal</p>
            <p>The Black Cat sits with <strong>{publicRevealTarget?.name}</strong>. One of their Tryals will be revealed to the table.</p>
            <p>{canRevealHere ? "You drew Conspiracy. Choose which Tryal to reveal."
              : conspiracyDrawer ? `Waiting for ${conspiracyDrawer.name} to choose a Tryal.` : "Waiting for the player who drew Conspiracy."}</p>
            {revealKey && tryalDismissed === revealKey && <button onClick={()=>setTryalDismissed(null)}>Open Tryals</button>}
          </section>}
          {cardPass && <section className="moment conspiracy-moment" aria-label="Conspiracy choice">
            <p className="overline">Private exchange</p>
            <p>Everyone who is still in the game takes one face-down Tryal from the next living seat to their left.</p>
            {conspiracy && conspiracyTarget ? conspiracy.selected !== null
              ? <p role="status"><strong>Only you:</strong> Tryal {conspiracy.selected + 1} is locked. The card faces stay hidden until the exchange.</p>
              : <>
                <p>Your left neighbor is <strong>{conspiracyTarget.name}</strong>. Choose one of their face-down Tryals.</p>
                <div className="buttons conspiracy-options" role="group" aria-label="Face-down Tryals">
                  {conspiracy.slots.map(slot => <button key={slot} disabled={pending || !online || seconds === 0}
                    aria-pressed={chosenConspiracySlot === slot} onClick={() => setPickedSlot(slot)}>Tryal {slot + 1}</button>)}
                </div>
                <button className="gold" disabled={pending || !online || seconds === 0 || chosenConspiracySlot === null}
                  onClick={() => chosenConspiracySlot !== null && void run({
                    type:"conspiracy_take",slot:chosenConspiracySlot,target:conspiracyTarget.id,
                  })}>Lock my Tryal pick</button>
                <p className="window-note">If time runs out, the table picks a face-down card at random. All exchanges happen at the bell.</p>
              </>
              : <p>You can watch. Eliminated players do not exchange Tryals.</p>}
          </section>}
          {isNight && <div className="moment night-moment"><span aria-hidden="true">☾</span>
            <p>Secret choices stay private until the bell.</p>
            {!n && <p>{table.mode === "match" ? "Wait for the next phase. No targets or choices are shown." : "Waiting for morning. Keep watching the table."}</p>}
            {n && <><p><strong>Only you:</strong> {n.locked ? "Choice locked. Wait for morning." : n.kind === "protect" ? "Choose another living seat to protect." : table.mode === "match" ? "Lock one target for the Witch side." : "Choose a seat to target."}</p>
              {!n.locked && <><p>{table.mode === "match" ? `Your private window: ${privateSeconds}s` : null}</p>
                <button className="gold" disabled={pending || !online || !selected || privateSeconds === 0} onClick={() => selected && void run({type:"night",target:selected.id})}>Lock {n.kind === "protect" ? "protection" : "target"}</button></>}</>}
          </div>}
          {table.phase === "confession" && <div className="moment night-moment">
            <p>The attack target is hidden. Revealing one of your own Tryals protects you from the direct Night attack. The effects of a revealed Tryal still apply.</p>
            {confession ? (confession.locked ? <p><strong>Only you:</strong> {confession.usingSkill ? "Quiet Lantern is locked." : confession.slot === null ? "Your choice is locked." : "Your reveal is locked."} Wait for the bell.</p> :
              <div className="buttons confession-actions">
                {confession.slots.map(slot => <button key={slot} aria-pressed={pickedSlot === slot} disabled={pending || !online || seconds === 0} onClick={()=>setPickedSlot(slot)}>Tryal {slot+1}: {table.you.tryals[slot]}</button>)}
                <button className="gold" disabled={pending || !online || seconds === 0 || pickedSlot === null} onClick={()=>pickedSlot !== null && void run({type:"confess",slot:pickedSlot})}>Confess with selected Tryal</button>
                {confession.canUseSkill && <button disabled={pending || !online || seconds === 0} onClick={()=>void run({type:"confess",use_skill:true})}>Use Quiet Lantern without revealing</button>}
                <button disabled={pending || !online || seconds === 0} onClick={()=>void run({type:"confess"})}>Stay silent</button>
              </div>) : <p>Watch the public table. You have no confession action.</p>}
          </div>}
          {table.phase === "match_over" && table.winner && <div className="moment result" role="status">
            <span className="overline">Final verdict</span><p>{table.winner.reason}</p>
            <ul className="final-sides">{table.finalSides?.map(s => <li key={s.id}>{table.players[s.id]?.name}: {s.team === "town" ? "Town" : "Witches"}</li>)}</ul>
            <p>This test ends here. Start a new room to try another match.</p>
          </div>}
          {table.mode === "opening" && table.phase === "complete" && <div className="moment result" role="status">
            <span className="overline">Day one is done</span>
            <p>Every remaining player took one turn. The opening playtest stops here, before a full game.</p>
          </div>}
        </section>
        {table.phase !== "lobby" && <section className="hand panel" id="private-hand" aria-label="Your private cards">
          <div className="private-hand-heading"><h2>Only you <span>{table.you.role || "Spectating"}</span></h2>
            {me?.alive && <button type="button" aria-haspopup="dialog" onClick={() => setOwnTryalsOpen(true)}>View My Tryals</button>}
          </div>
          {me?.alive ? <>
            {table.you.conspiracyReceived && <p className="conspiracy-receipt"><strong>Last Conspiracy:</strong> You received {table.you.conspiracyReceived}.</p>}
            {table.you.hand.length > 0 && <p className="hand-hint">Drag to a seat or tap to inspect. Nothing is played until you confirm.</p>}
            {table.you.canEnd && !matchChoice && <div className="turn-finish-bar" data-gripping={!!gripped}>
              <span role="status">{card ? "Confirm or cancel your next card first." : "Card played. You can play another or end your turn."}</span>
              <button type="button" className="gold" disabled={endBlocked}
                onPointerDown={beginTouch} onPointerUp={e=>finishTouch(e,endTurn)} onClick={endTurn}>End turn</button>
            </div>}
            {table.you.canPlay && !matchChoice && <div className="hand-actions">
              {card && <p>{preview()} {!selected && <a className="preview-link" href="#public-table">Go to the table</a>}</p>}
              {curse && selected && <div className="buttons curse-options" role="group" aria-label="Choose a Blue card to discard">
                {blueChoices.map(c=><button key={c.id} disabled={pending || !online} aria-pressed={c.id===bluePick?.id}
                  onClick={()=>setPickedTableCard(c.id)}>Discard {c.name}</button>)}
              </div>}
              <div className="buttons">
                {card && <button disabled={pending} onPointerDown={beginTouch} onPointerUp={e=>finishTouch(e,resetPreview)} onClick={resetPreview}>Cancel preview</button>}
                {pairPlay && source && <button disabled={pending || !online} onClick={()=>{setPickedSource(null);setPickedSeat(null);}}>Change source</button>}
                {card && <button className="gold" disabled={pending || !online || !canConfirm}
                  onPointerDown={beginTouch} onPointerUp={e=>finishTouch(e,confirmPlay)} onClick={confirmPlay}>Confirm play</button>}
                {table.you.canPass && !table.you.canEnd && <button disabled={pending || !online} onClick={() => void run({type:"pass"})}>Pass turn</button>}
              </div>
            </div>}
            <div className="private-spread"><aside className="private-avatar"><small>{table.you.hand.length} in hand · {table.you.tryals.length} Tryals</small><div className="wood-avatar-frame"><button type="button" className="wood-portrait" aria-label="View your character" onClick={() => setProfileSeat(me.id)}><Art id={portraitFor(me)} /><DemoIcon kind="carving"/></button>
              {powerFor(me) && <button className="role-badge own-skill" type="button" aria-label="View your skill" onClick={() => setProfileSeat(me.id)}><DemoIcon kind={portraitFor(me) === "reed" ? "lantern" : portraitFor(me)}/><span className="detail-tip" role="tooltip"><b>{powerFor(me)?.ability}</b><span>{powerFor(me)?.description}</span></span>{me.skill && <small>{me.skill.remaining}/{me.skill.maximum}</small>}</button>}</div></aside>
            <div className={`hand-cards${table.you.hand.length <= 6 ? " fanned" : " wide-hand"}`} role="group" aria-label="Cards in your hand">
              {table.you.hand.map(c => {
                const ready = table.you.canPlay && online && !pending && c.targets.length > 0;
                return <GripCard key={c.id} ready={ready} label={`Inspect ${c.name}`} tone={guideFor(c).tone}
                  chosen={pickedCard === c.id} onInspect={() => setInspectedCard(c.id)}
                  onLift={() => {
                    if (pickedCard && !((c.kind === "scapegoat" || c.kind === "matchmaker") && pickedCard === c.id && source && !selected))
                      resetPreview();
                    setGrippedCard(c.id);
                  }} onRelease={id => dropCard(c,id)}>
                  <CardArt kind={c.kind} className="card-art" />
                  <strong>{c.name}</strong>
                  <small>{pickedCard === c.id ? "Chosen" : ready ? "Playable" : "Inspect"}</small>
                  <span className="detail-tip hand-tip" role="tooltip"><b>{c.name}</b><span>{c.detail}</span></span>
                </GripCard>;
              })}
            </div></div>
          </> : <p>You can watch the public table. Your private hand and actions are closed.</p>}
        </section>}
      </div>
      <PublicLog key={table.code} entries={table.log} players={table.players} seatName={me?.name} onLeave={leave} />
    </div>
    {publicRevealTarget && revealKey && tryalDismissed !== revealKey && (!catReveal || tryalDelayed === revealKey) &&
      <PublicTryalDialog key={revealKey} fromCat={catReveal} seconds={catReveal ? seconds : undefined} name={publicRevealTarget.name}
        chooser={catReveal ? conspiracyDrawer?.name : active?.name} cards={publicRevealTarget.tryals}
        selectable={revealSlots} canChoose={canRevealHere} selected={revealSlot} ready={!pending && online && (!catReveal || seconds > 0)}
        onPick={setPickedSlot} onClose={()=>setTryalDismissed(revealKey)}
        onReveal={()=>revealSlot !== null && void run(catReveal
          ? {type:"conspiracy_reveal",slot:revealSlot,target:publicRevealTarget.id}
          : {type:"reveal",slot:revealSlot})}/>}
    <PublicTryalFlip room={table.code} revision={table.revision} event={lastReveal}
      targetName={table.players.find(p=>p.id===lastReveal?.target)?.name}/>
    {ownTryalsOpen && me?.alive && table.phase !== "lobby" && <OwnTryals key={table.code}
      faces={table.you.tryals} revealed={me.tryals} onClose={() => setOwnTryalsOpen(false)} />}
    {discardOpen && table.discardPile && <DiscardInspector key={table.code} pile={table.discardPile} onClose={() => setDiscardOpen(false)} />}
    {table.phase !== "lobby" && profilePlayer && <PlayerProfile key={table.code} player={profilePlayer} hasCat={table.blackCat === profilePlayer.id} onClose={() => setProfileSeat(null)} />}
    {inspecting && <CardInspector key={inspecting.id} card={inspecting} ready={blocked === null} blocked={blocked}
      count={inspecting.targets.length} onClose={() => setInspectedCard(null)} onChoose={() => beginCardChoice(inspecting)} />}
  </>,`at-${clearingLight}${table.phase === "lobby" ? " in-lobby" : ""}`);
}
createRoot(document.getElementById("root")!).render(<App/>);
