import { type ReactNode, useEffect, useRef, useState } from "react";
import { characterPreviews } from "./character-preview";
import { roleHelp } from "./first-dawn";
import "./match-opening.css";

type Shared = { seconds: number; enabled: boolean; error: string; renderArt: (id: string) => ReactNode };
function OpeningDialog({variant, label, children}: {variant: string; label: string; children: ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className={`match-opening ${variant}`} aria-labelledby={label} onCancel={e => e.preventDefault()}>
    <div className="opening-paper">{children}</div>
  </dialog>;
}
export function CharacterPick({options, locked, seconds, enabled, error, renderArt, onPick, match}: Shared & {
  options: string[]; locked: string | null; onPick: (character: string) => void; match: boolean;
}) {
  const [selected, select] = useState<string | null>(null);
  if (!options.length) return <OpeningDialog variant="character-pick-dialog" label="character-pick-title">
    <div className="opening-meta"><span>1 of 2 · Private character draw</span><span>{seconds}s</span></div>
    <h1 id="character-pick-title">{locked ? "Character locked in" : "Waiting for your character cards"}</h1>
    {locked && <div className="opening-character">{renderArt(locked)}<span>Playing as <strong>{characterPreviews[locked]?.name ?? locked}</strong></span></div>}
    <p className="opening-wait" role="status">{locked
      ? "You’re all set. Your secret role comes after everyone picks."
      : "This table deals in rounds so players don’t get the same choices. Your two cards will appear here when it’s your turn."}</p>
  </OpeningDialog>;
  return <OpeningDialog variant="character-pick-dialog" label="character-pick-title">
    <div className="opening-meta"><span>1 of 2 · Private character draw</span><span aria-label="Seconds left to pick">{seconds}s</span></div>
    <h1 id="character-pick-title">Choose your character</h1>
    <p>You drew two characters. Pick one to play. Your secret role is dealt separately afterward.</p>
    <div className="character-offer" role="group" aria-label="Your two character cards">
      {options.map(id => {
        const c = characterPreviews[id];
        return <button key={id} type="button" aria-label={`Pick ${c?.name ?? id}`} aria-pressed={(locked ?? selected) === id}
          className="character-choice" disabled={!!locked || !enabled || seconds === 0} onClick={() => select(id)}>
          <span className="character-art">{renderArt(id)}</span>
          <span className="character-caption"><strong>{c?.name ?? id}</strong><small>{c?.job}</small></span>
        </button>;
      })}
    </div>
    {selected && !locked && characterPreviews[selected] && <p className="character-effect">
      <strong>{characterPreviews[selected]?.ability}</strong> · {characterPreviews[selected]?.description}
      <small>{selected === "reed" && match ? "Active in this match" : "Design preview only. This power is not active in this match."}</small>
    </p>}
    {error && <p role="alert">{error}</p>}
    {locked ? <p className="opening-wait" role="status"><strong>{characterPreviews[locked]?.name} locked in.</strong> Waiting for the others.</p> :
      seconds === 0 ? <p className="opening-wait" role="status">Time’s up. One of your two characters will be picked for you.</p> :
      <><button type="button" className="gold opening-confirm" disabled={!selected || !enabled}
        onClick={() => selected && onPick(selected)}>Lock character</button>
      <small className="opening-foot">If time runs out, one of your two cards is picked for you.</small></>}
  </OpeningDialog>;
}

const roleMarks: Record<string, string> = {"Villager": "✦", "Witch": "☾", "Guard": "⛨", "Witch and Guard": "☾ ⛨"};
export function RoleReveal({role, character, acknowledged, seconds, enabled, error, renderArt, onReady}: Shared & {
  role: string; character?: string; acknowledged: boolean; onReady: () => void;
}) {
  return <OpeningDialog variant={role.includes("Witch") ? "role-reveal-dialog witch-reveal" : "role-reveal-dialog"} label="role-reveal-title">
    <div className="opening-meta"><span>2 of 2 · Only you can see this</span><span aria-label="Seconds until First Dawn">{seconds}s</span></div>
    {character && <div className="opening-character">{renderArt(character)}<span>Playing as <strong>{characterPreviews[character]?.name}</strong></span></div>}
    <div className="opening-role-mark" aria-hidden="true">{roleMarks[role] ?? "✦"}</div>
    <h1 id="role-reveal-title">You are {role === "Witch and Guard" ? "a Witch and a Guard" : `a ${role}`}</h1>
    <p>{roleHelp(role)}</p>
    {role.includes("Witch") && <p className="opening-action-hint">Up next: choose a player for the Black Cat at First Dawn.</p>}
    {error && <p role="alert">{error}</p>}
    {acknowledged ? <p className="opening-wait" role="status">Ready. First Dawn begins when everyone is ready or the timer runs out.</p> :
      <button type="button" className="gold opening-confirm" disabled={!enabled || seconds === 0} onClick={onReady}>Continue to First Dawn</button>}
    <small className="opening-foot">Keep this role to yourself. You can check it again above the table.</small>
  </OpeningDialog>;
}
