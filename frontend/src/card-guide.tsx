import {useEffect, useRef, useState} from "react";
import {guideEntries, type GuideEntry, type GuideFamily} from "./guide-catalog";
import "./card-guide.css";

const labels: Record<GuideFamily, string> = {
  red: "Red · Accusation", blue: "Blue · Stays in play", green: "Green · Action",
  event: "Black · Event", tryal: "Tryal", character: "Public character ability"
};
const filters = [["all","All cards"],["playing","Playing"],["tryal","Tryals"],["character","Characters"]] as const;
type Filter = typeof filters[number][0];
function matchCategory(family: GuideFamily, filter: Filter) {
  return filter === "all" || (filter === "playing" ? family !== "tryal" && family !== "character" : family === filter);
}
function CatalogRow({entry}: {entry: GuideEntry}) {
  return <article className="field-guide-item" data-family={entry.family}>
    <img className="field-guide-art" alt="" src={`/art/card-guide/${entry.id.replaceAll("_","-")}.webp`}
      width="48" height="48" loading="lazy" />
    <div className="field-guide-text">
      <h3>{entry.name}</h3>
      <small className="field-guide-tag">{labels[entry.family]}{entry.timing && ` · ${entry.timing}`}
        {entry.preview && <span className="field-guide-status">Design preview</span>}
        {entry.matchOnly && <span className="field-guide-status active">Small-deck match only</span>}
      </small>
      <p>{entry.effect}</p>
    </div>
  </article>;
}

export function CardBook({focus,context,onClose}: {focus?:string;context?:string;onClose:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  useEffect(() => {
    dialog.current?.showModal();
    close.current?.focus({preventScroll:true});
  }, []);
  useEffect(() => { if (results.current) results.current.scrollTop = 0; }, [filter,query]);
  const tokens = query.toLowerCase().trim().split(/\s+/u).filter(Boolean);
  const rows = guideEntries.filter(entry => focus ? entry.id === focus : matchCategory(entry.family,filter)
    && tokens.every(token => `${entry.name} ${entry.effect} ${labels[entry.family]} ${entry.timing ?? ""}`.toLowerCase().includes(token)));
  return <dialog ref={dialog} className={`field-guide${focus ? " field-guide-single" : ""}`} aria-labelledby="card-book-title"
    onClose={onClose} onKeyDown={e => {
      if (e.key === "Escape") { e.preventDefault(); dialog.current?.close(); }
    }} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <section className="field-guide-panel">
      <header className="field-guide-top">
        <div className="field-guide-heading"><div>
          <small>ASHEN HOLLOW · {focus ? "TABLE EFFECT" : "REFERENCE"}</small>
          <h2 id="card-book-title">{focus ? "Card on the table" : "Card Guide"}</h2>
        </div><button ref={close} type="button" onClick={() => dialog.current?.close()}>Close</button></div>
        {!focus && <>
          <p className="field-guide-intro">Card effects and character abilities. Some are design previews, not active playtest rules.</p>
          <label htmlFor="field-guide-query">Search cards</label>
          <input id="field-guide-query" type="search" value={query} placeholder="Try Asylum, Stocks, or Reed"
            autoComplete="off" onChange={e=>setQuery(e.target.value)}/>
          <nav className="field-guide-filters" aria-label="Card categories">
            {filters.map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id}
              onClick={() => setFilter(id)}>{label}</button>)}
          </nav>
        </>}
      </header>
      <div ref={results} role="region" aria-label="Card guide results" tabIndex={0} className="field-guide-results">
        {!focus && <p className="field-guide-count" role="status">{rows.length} {rows.length === 1 ? "card" : "cards"}</p>}
        {context && <p className="field-guide-context">{context}</p>}
        {rows.length ? rows.map(entry => <CatalogRow key={entry.id} entry={entry}/>) :
          <p className="field-guide-context">No cards match. Try a name or a different category.</p>}
      </div>
    </section>
  </dialog>;
}
