import {useEffect, useRef, useState} from "react";
import {DemoIcon} from "./demo-icons";
import "./tryal-reveal.css";

type Flip = {id:number; target:number; tryalSlot:number; tryalFace:string};
function Face({face}:{face:string}) {
  const id = face === "Witch" ? "witch" : face === "Constable" ? "guard" : face === "Not a Witch" ? "town" : null;
  return <>{id ? <img alt="" src={`/art/card-guide/${id}.webp`}/> : <DemoIcon kind="rune"/>}<strong>{face}</strong></>;
}
export function PublicTryalDialog({name, chooser, cards, selectable, canChoose, selected, ready, fromCat, seconds, onPick, onReveal, onClose}: {
  name:string; chooser?:string; cards:(string|null)[]; selectable:number[]; canChoose:boolean;
  selected:number|null; ready:boolean; fromCat:boolean; seconds?:number;
  onPick:(slot:number)=>void; onReveal:()=>void; onClose:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ dialog.current?.showModal(); },[]);
  return <dialog className="public-tryal-dialog" ref={dialog} onClose={onClose} aria-labelledby="public-tryal-title">
    <div className="tryal-dialog-paper">
      <header>
        <div><small>{fromCat ? "Conspiracy · Black Cat" : "Accusation threshold · Tryal"}</small>
        <h2 id="public-tryal-title">{name}’s Tryals</h2></div>
        <button type="button" onClick={()=>dialog.current?.close()}>Back to table</button>
      </header>
      <p>{canChoose ? "Choose one face-down Tryal, then confirm. Everyone will see the card you turn over."
        : chooser ? `Waiting for ${chooser} to reveal a Tryal.` : "Waiting for the authorized player to reveal a Tryal."}</p>
      <div className="public-tryal-cards" role="group" aria-label="Public Tryal layout">
        {cards.map((face,i)=>face !== null
          ? <div className="public-tryal-card face-up" data-face="up" key={i}><Face face={face}/><small>Tryal {i+1} · Revealed</small></div>
          : canChoose && selectable.includes(i)
            ? <button type="button" aria-pressed={selected===i} className="public-tryal-card face-down"
                data-face="down" key={i} disabled={!ready} onClick={()=>onPick(i)}>
                <DemoIcon kind="draw_deck"/><span>Tryal {i+1}</span>
              </button>
            : <div className="public-tryal-card face-down" data-face="down" key={i}><DemoIcon kind="draw_deck"/><span>Tryal {i+1}</span></div>)}
      </div>
      {seconds !== undefined && <small className="reveal-clock">{seconds}s left · A face-down card is picked if time runs out.</small>}
      {canChoose && <button type="button" className="gold reveal-confirm" disabled={!ready || selected===null} onClick={onReveal}>
        {fromCat ? "Reveal to the table" : "Reveal selected Tryal"}
      </button>}
    </div>
  </dialog>;
}

/** Show only a committed public reveal. Spare other controls from being blocked by the shared flip. */
export function PublicTryalFlip({event, targetName, room, revision}: {
  event:Flip | undefined; targetName:string | undefined; room:string; revision:number;
}) {
  const seen=useRef<{room:string;rev:number}|null>(null);
  const [shown, setShown]=useState<Flip | null>(null);
  useEffect(()=>{
    const last=seen.current;
    seen.current={room,rev:revision};
    if (last?.room!==room) { setShown(null); return; }
    if (!event || event.id<=last.rev) return;
    setShown(event);
  },[event?.id,room,revision]); // Public log IDs identify a confirmed move.
  useEffect(()=>{
    if (!shown) return;
    const timer=window.setTimeout(()=>setShown(null),2650);
    return ()=>window.clearTimeout(timer);
  },[shown]);
  if (!shown || shown.id!==event?.id) return null;
  return <aside className="public-tryal-flip" key={shown.id} role="status" data-testid="public-tryal-flip">
    <div className="tryal-flip-paper">
      <small>{targetName || "Player"} · Tryal {shown.tryalSlot+1} revealed</small>
      <div className="flip-card-shell">
        <div className="flip-card-back" aria-hidden="true"><DemoIcon kind="draw_deck"/></div>
        <div className="flip-card-front"><Face face={shown.tryalFace}/></div>
      </div>
    </div>
  </aside>;
}
