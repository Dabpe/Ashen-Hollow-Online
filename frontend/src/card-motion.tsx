import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useRef } from "react";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pose = (x: number, y: number, tilt = 0, scale = 1) =>
  `translate3d(${x}px,${y}px,0) rotate(${tilt}deg) scale(${scale})`;
const limit = (v: number, size: number) => Math.max(-size, Math.min(size, v));

type Grip = {
  ghost: HTMLElement; slot: HTMLButtonElement; pid: number; frame: number; moved: boolean;
  x0: number; y0: number; x: number; y: number; aimX: number; aimY: number; ox: number; oy: number;
};

export function GripCard({ready, label, chosen, tone, onInspect, onLift, onRelease, children, className = "", opensDialog = true, scrollBoth = false}: {
  ready: boolean; label: string; chosen: boolean; tone: string; onInspect: () => void;
  className?: string; opensDialog?: boolean; scrollBoth?: boolean;
  onLift: () => void; onRelease: (seat: number | null) => boolean; children: ReactNode;
}) {
  const grip = useRef<Grip | null>(null);
  const suppressPointerClick = useRef(0);
  const stop = useRef<() => void>(() => {});
  useEffect(() => {
    function abort() { stop.current(); }
    function escape(e: KeyboardEvent) { if (e.key === "Escape" && grip.current) { e.preventDefault(); abort(); } }
    window.addEventListener("blur", abort);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("blur", abort); window.removeEventListener("keydown", escape);
      const g = grip.current;
      if (g) { cancelAnimationFrame(g.frame); g.ghost.remove(); grip.current = null; }
    };
  }, []);
  useEffect(() => { if (!ready) stop.current(); }, [ready]);

  function begin(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!ready || !e.isPrimary || e.button !== 0 || grip.current) return;
    const slot = e.currentTarget;
    try { slot.setPointerCapture(e.pointerId); } catch { return; }
    e.preventDefault();
    const box = slot.getBoundingClientRect();
    const ghost = slot.cloneNode(true) as HTMLButtonElement;
    ghost.removeAttribute("aria-label"); ghost.removeAttribute("aria-haspopup");
    ghost.setAttribute("aria-hidden", "true"); ghost.tabIndex = -1; ghost.classList.add("lifted-card");
    ghost.style.width = `${slot.offsetWidth}px`; ghost.style.height = `${slot.offsetHeight}px`;
    document.body.append(ghost);
    const ox = ((e.clientX-box.left)/box.width)*slot.offsetWidth;
    const oy = ((e.clientY-box.top)/box.height)*slot.offsetHeight;
    const g: Grip = {ghost, slot, pid:e.pointerId, frame:0, moved:false, x0:e.clientX, y0:e.clientY,
      x:e.clientX-ox, y:e.clientY-oy, aimX:e.clientX-ox, aimY:e.clientY-oy, ox, oy};
    grip.current = g;
    function follow() {
      if (g !== grip.current) return;
      const fast = reduced(), blend = fast ? 1 : .39;
      // The targets can sit above the viewport on a short display.
      const pointerY=g.aimY+g.oy;
      if (g.moved && pointerY<53 && window.scrollY>0)
        window.scrollBy({top:-Math.ceil((53-pointerY)*.19),behavior:"instant"});
      if (scrollBoth && g.moved && pointerY>window.innerHeight-54)
        window.scrollBy({top:Math.ceil((pointerY-window.innerHeight+54)*.19),behavior:"instant"});
      g.x += (g.aimX-g.x)*blend; g.y += (g.aimY-g.y)*blend;
      g.ghost.style.transform=pose(g.x,g.y-(fast?0:6),fast?0:limit((g.aimX-g.x)*.24,14),fast?1:1.04);
      g.frame = requestAnimationFrame(follow);
    }
    follow(); slot.classList.add("in-grip"); onLift();
  }

  function finish(e?: ReactPointerEvent<HTMLButtonElement>) {
    const g = grip.current;
    if (!g || (e && e.pointerId !== g.pid)) return;
    grip.current = null; cancelAnimationFrame(g.frame);
    if (g.slot.hasPointerCapture(g.pid)) g.slot.releasePointerCapture(g.pid);
    suppressPointerClick.current = performance.now()+440;
    const cell = e && g.moved ? document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-drop-seat]") : null;
    const id = cell?.dataset.dropSeat;
    const accepted = onRelease(id === undefined ? null : Number(id));
    const b = g.slot.getBoundingClientRect();
    const remove = () => { g.ghost.remove(); g.slot.classList.remove("in-grip"); };
    if (accepted || !g.moved || reduced()) remove();
    else {
      const motion = g.ghost.animate([{transform:g.ghost.style.transform,opacity:1},
        {transform:pose(b.left,b.top,0,.94),opacity:0}],
        {duration:210,easing:"cubic-bezier(.18,.78,.25,1)",fill:"forwards"});
      void motion.finished.catch(()=>{}).finally(remove);
    }
    if (e && !g.moved) onInspect();
  }
  stop.current = () => finish();
  return <button type="button" className={`card card-tone-${tone}${ready?" is-playable":""} ${className}`}
    aria-label={label} aria-haspopup={opensDialog ? "dialog" : undefined} data-chosen={chosen}
    onClick={e => { if (e.detail === 0 || performance.now() >= suppressPointerClick.current) onInspect(); }}
    onPointerDown={begin}
    onPointerMove={e => {
      const g = grip.current;
      if (!g || e.pointerId !== g.pid) return;
      if (Math.hypot(e.clientX-g.x0,e.clientY-g.y0)>7) g.moved=true;
      g.aimX=e.clientX-g.ox; g.aimY=e.clientY-g.oy;
    }}
    onPointerUp={e => finish(e)} onPointerCancel={() => finish()} onLostPointerCapture={() => finish()}>
    {children}
  </button>;
}

export type FlightEvent = {
  id: number; kind: string; actor?: number; target?: number; cardKind?: string; cardName?: string;
};

/** Animate only a server-committed public move, never a local pick or stale/replayed history. */
export function PublicFlight({room, events, online, viewerSeat, drawFace}: {
  room: string; events: FlightEvent[]; online: boolean; viewerSeat: number; drawFace: (kind: string) => ReactNode;
}) {
  const cursor = useRef<{room: string; id: number; online:boolean} | null>(null);
  const node = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const displayed = useRef<(kind: string) => ReactNode>(drawFace);
  displayed.current=drawFace;
  // Public card faces are rebuilt from only their public card kind. This prebuilt palette
  // lives inside the stage (nothing about a current player’s hand is passed in).
  const palette = ["accusation","evidence","witness","alibi","piety","asylum","curse","scapegoat","black_cat","stocks","matchmaker"];
  useEffect(() => () => animation.current?.cancel(), []);
  useEffect(() => {
    const last = cursor.current;
    const end=events.at(-1)?.id??0;
    cursor.current={room,id:last?.room===room?Math.max(last.id,end):end,online};
    if (!last || last.room!==room || !online || !last.online || reduced()) return;
    const move=[...events].reverse().find(e => e.id>last.id && e.kind==="card" && e.actor!==undefined &&
      e.target!==undefined && e.cardKind && palette.includes(e.cardKind));
    const flyer=node.current;
    if (!move || !flyer) return;
    const a=document.querySelector(`[data-testid="seat-${move.actor}"] .seat-anchor`);
    const b=document.querySelector(`[data-testid="seat-${move.target}"] .seat-anchor`);
    const t=document.querySelector("#public-table .table-decks");
    if (!a || !b || !t) return;
    animation.current?.cancel();
    flyer.dataset.kind=move.cardKind!;
    flyer.textContent="";
    // Clone a known public icon, not a private hand instance.
    const icon=document.querySelector(`#public-flight-icons [data-flight-kind="${move.cardKind}"]`)?.firstElementChild;
    if(icon) flyer.append(icon.cloneNode(true));
    const name=document.createElement("strong");name.textContent=move.cardName??"Played card";flyer.append(name);
    const spot=(e:Element) => {const r=e.getBoundingClientRect();return [r.x+r.width/2-37,r.y+r.height/2-45];};
    const [x1,y1]=spot(a),[x2,y2]=spot(t),[x3,y3]=spot(b);
    flyer.hidden=false;
    // The actor already placed the preview. Settle it at the seat; only observers
    // need the full path across the table. Both animations use the same commit.
    const own=move.actor===viewerSeat;
    const frames=own ? [
      {transform:pose(x3,y3-9,1,.81),opacity:1},
      {transform:pose(x3,y3,0,.72),opacity:1,offset:.7},
      {transform:pose(x3,y3,0,.68),opacity:0},
    ] : [
      {transform:pose(x1,y1,-9,.8),opacity:.75},
      {transform:pose(x2,y2,3,1.18),opacity:1,offset:.46},
      {transform:pose(x3,y3,0,.69),opacity:1,offset:.89},
      {transform:pose(x3,y3,0,.64),opacity:0},
    ];
    const anim=flyer.animate(frames,{duration:own?260:650,easing:"cubic-bezier(.18,.74,.29,1)",fill:"forwards"});
    animation.current=anim;
    void anim.finished.catch(()=>{}).finally(()=>{if(animation.current===anim){flyer.hidden=true;animation.current=null;}});
    // No cleanup on ordinary snapshots: a new connection or card cancels only its own animation.
  },[room,events,online,viewerSeat]);
  return <>
    <div ref={node} className="public-card-flight" data-testid="public-card-flight" aria-hidden="true" hidden/>
    <div id="public-flight-icons" hidden>{palette.map(kind=><span key={kind} data-flight-kind={kind}>{displayed.current(kind)}</span>)}</div>
  </>;
}
