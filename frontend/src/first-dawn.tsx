import { useEffect, useId, useRef, useState } from "react";
import { DemoIcon } from "./demo-icons";

export function roleHelp(role: string) {
  switch (role) {
    case "Witch": return "You’re on the Witch side. At Night, the Witch side chooses a player to attack.";
    case "Guard": return "You’re on the Village side. At Night, you can protect another player while your Constable card is hidden.";
    case "Witch and Guard": return "You’re on the Witch side and also have the Guard’s protection ability while your Constable card is hidden.";
    default: return "You’re on the Village side. Watch how others play and use your cards to uncover the Witches.";
  }
}

const tryalDetails: Record<string, {mark: string; detail: string}> = {
  "Witch": {mark: "☾", detail: "Having this card makes you Witch-aligned. If it changes hands, you stay on the Witch side. If it’s revealed, the player holding it is eliminated."},
  "Constable": {mark: "⛨", detail: "While this card is hidden in front of you, you’re the Guard and can protect another player at Night. If it’s revealed, that ability is lost."},
  "Not a Witch": {mark: "◇", detail: "This card has no special power. Revealing it does not prove that the player is on the Village side."},
};

export function OwnTryals({faces, revealed, onClose}: {
  faces: string[]; revealed: (string | null)[]; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<number | null>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const face = slot === null ? undefined : faces[slot];
  return <dialog ref={ref} className="discard-inspector own-tryals-dialog" aria-labelledby="own-tryals-title"
    onClick={e => { if (e.target === e.currentTarget) ref.current?.close(); }} onClose={onClose}>
    <section className="discard-body">
      <header><div><small>Only you can see the hidden faces</small><h2 id="own-tryals-title">My Tryals</h2></div>
        <button type="button" aria-label="Close My Tryals" onClick={() => ref.current?.close()}>Close</button></header>
      <p>Tap or click any card for its rules. Looking never reveals it to the table.</p>
      <div className="own-tryal-cards" role="group" aria-label="Your Tryal cards">
        {faces.map((name, i) => <button key={i} type="button" aria-pressed={slot === i} onClick={() => setSlot(i)}>
          <span aria-hidden="true">{tryalDetails[name]?.mark ?? "◇"}</span>
          <small>Tryal {i + 1}</small><strong className="tryal-face">{name}</strong>
          <small>{revealed[i] != null ? "Revealed to the table" : "Hidden from the table"}</small>
        </button>)}
      </div>
      {face && <div className="own-tryal-detail" aria-live="polite"><h3>{face}</h3>
        <p>{tryalDetails[face]?.detail ?? "This is one of your Tryal cards."}</p></div>}
    </section>
  </dialog>;
}

export function BlackCatGuide({choices, selected, locked, canEnd, disabled, expired, onSelect}: {
  choices: {id: number; name: string}[]; selected: number | null; locked: boolean;
  canEnd: boolean; disabled: boolean; expired: boolean; onSelect: (id: number | null) => void;
}) {
  const selectId = useId();
  const name = choices.find(p => p.id === selected)?.name;
  return <div className="cat-guide">
    <div><DemoIcon kind="black_cat"/><strong>First task: Place the Black Cat</strong></div>
    {expired ? <p role="status">Time’s up. Waiting for the Black Cat reveal.</p> :
      locked ? <div className="cat-locked-status"><p role="status">Placement locked{name ? ` for ${name}` : ""}. {canEnd
        ? "Use End turn to reveal the Cat and start the first turn."
        : "The Cat stays secret until First Dawn ends."}</p>
        {canEnd && <a className="cat-table-link" href="#public-table">Back to the table ↓</a>}
      </div> :
      <>
        <p>Drag the Black Cat from the center of the table onto any portrait, even yours. Lock your placement, then use End turn to start the game. The Cat’s holder goes first.</p>
        <div className="cat-controls">
          <div className="cat-field"><label htmlFor={selectId}>Choose a player</label>
            <select id={selectId} value={selected ?? ""} disabled={disabled} onChange={e => onSelect(e.target.value === "" ? null : Number(e.target.value))}>
              <option value="">Select a seat…</option>
              {choices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <a className="cat-table-link" href="#dawn-cat-card">Go to the Black Cat card ↓</a>
        </div>
        <small>Tap a portrait or use the list instead of dragging. If no Witch locks a choice in time, the game picks a seat.</small>
      </>}
  </div>;
}
