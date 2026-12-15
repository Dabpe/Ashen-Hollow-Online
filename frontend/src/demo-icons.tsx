import type { ReactElement } from "react";

/** Original symbols from the approved offline design preview. Decorative; label the containing control. */
const markerPaths: Readonly<Record<string, ReactElement>> = {
  accusation: <><path d="m12 3 6 4v8l-6 5-6-5V7l6-4Z"/><path d="M12 8v5m0 3h.01"/></>,
  evidence: <><circle cx="10" cy="10" r="5"/><path d="m14 14 5 5m-11-8 2-3 2 2"/></>,
  witness: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/></>,
  piety: <><path d="M12 3 20 6v5c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z"/><path d="m12 7 1.4 3.6L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.4L12 7Z"/></>,
  asylum: <><path d="M4 20V9l8-6 8 6v11H4Zm5 0v-6a3 3 0 0 1 6 0v6M8 9h8"/></>,
  matchmaker: <><path d="m9 14 6-6M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 8a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1"/></>,
  stocks: <><circle cx="12" cy="12" r="8"/><path d="M9 9v6m5-6v6"/></>,
  black_cat: <><path d="M5 12 4 4l6 4h4l6-4-1 8c0 5-3 7-7 7s-7-2-7-7Z"/><path d="m8 13 2-1m4 0 2 1m-5 3 1 1 1-1"/></>,
  reed: <><path d="M9 8V6a3 3 0 0 1 6 0v2M7 8h10l1 10H6l1-10Zm0 11h10m-5-9c2 3 3 4 3 5a3 3 0 0 1-6 0c0-1 1-3 3-5Z"/></>,
  moss: <><path d="m12 3 7 4v5c0 4-3 7-7 9-4-2-7-5-7-9V7l7-4Zm-4 8 2 2 5-5"/></>,
  fern: <><circle cx="10" cy="10" r="5"/><path d="m14 14 5 5m-11-9 2 2 3-4"/></>,
  rowan: <><path d="M4 7 12 3l8 4v10l-8 4-8-4V7Zm0 0 8 4 8-4m-8 4v10m-3-15 8 4v4"/></>,
  bramble: <><path d="M4 5h16v14H4zM7 8h10m-10 4h10m-10 4h5"/></>,
  hazel: <><path d="m5 4 15 15M4 12l8-8m0 16 8-8M8 12l4 4m0-8 4 4"/></>,
  alder: <><path d="M3 17h18M5 17v-3a7 7 0 0 1 14 0v3M3 13h18M12 6v4"/></>,
  juniper: <><path d="M3 6c4-2 7-1 9 2 2-3 5-4 9-2v12c-4-1-7 0-9 2-2-2-5-3-9-2V6Zm9 2v12"/></>,
  clover: <><path d="M4 9 12 4l8 5v11H4V9Zm5 11v-6h6v6m-8-9h10"/></>,
  pip: <><path d="M4 16h16l-2-2v-4a6 6 0 0 0-12 0v4l-2 2Zm6 3a2 2 0 0 0 4 0"/></>,
  sage: <><path d="M12 20S4 15 4 9c2-4 6-4 8 0 2-4 6-4 8 0 0 6-8 11-8 11Z"/></>,
  willow: <><path d="M3 15c2 0 3-2 6-2s4 2 7 2 4-2 5-2M3 19c2 0 3-2 6-2s4 2 7 2 4-2 5-2M6 9h12l-2 3h-8L6 9Zm6 0V4"/></>,
};

export const DEMO_CARD_TONES: Readonly<Record<string, string>> = {
  accusation: "red", evidence: "red", witness: "red", piety: "blue", asylum: "blue",
  matchmaker: "teal", stocks: "green", black_cat: "violet",
};

export function DemoIcon({ kind, className }: { kind: string; className?: string }) {
  const key = kind.trim().toLowerCase().replace(/[ -]+/g, "_");
  switch (key) {
    case "book":
      return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 6c-2.5-2.5-5.6-3-9-2v14c3.4-.9 6.5-.5 9 2 2.5-2.5 5.6-2.9 9-2V4c-3.4-1-6.5-.5-9 2Zm0 0v14M5.5 8.5c1.65-.15 2.75.12 4 .8m5-0.8c1.24-.66 2.35-.93 4-.8M5.5 12c1.65-.15 2.75.12 4 .8m5-0.8c1.24-.66 2.35-.93 4-.8"/></svg>;
    case "quiet_lantern": case "lantern":
      return <svg className={className ? "lantern-svg " + className : "lantern-svg"} viewBox="0 0 44 54" fill="none" aria-hidden="true"><path d="M17 13V8a5 5 0 0 1 10 0v5" stroke="#ffe2a1" strokeWidth="2.6"/><path d="m10 17 5-5h14l5 5-3 4H13l-3-4Z" fill="#c47e47" stroke="#ffe4a6" strokeWidth="2.1" strokeLinejoin="round"/><path d="M13 21h18l3 23H10l3-23Z" fill="#825b44" stroke="#fff0b2" strokeWidth="2"/><path d="M17 24h10l2 16H15l2-16Z" fill="#f0ac67"/><path className="wick" d="M22 25c.8 3 5 5.6 5 9 0 2.8-2.3 5-5 5s-5-2.2-5-5c0-2.4 2-5.3 5-9Z"/><path d="M8 45h28v4a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-4Z" fill="#bc7d4e" stroke="#ffdd9c" strokeWidth="2" strokeLinejoin="round"/><path d="m5 22 3 2M38 24l3-2M2 35h5m30 0h5" stroke="#ffda91" strokeWidth="1.5" strokeLinecap="round"/></svg>;
    case "carving":
      return <svg className={className ? "wood-detail " + className : "wood-detail"} viewBox="0 0 60 62" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M12 2H48M12 60H48" stroke="#ffe0a4" strokeOpacity=".47" strokeLinecap="round"/><path d="M2 12v38m56-38v38" stroke="#5d3b2e" strokeOpacity=".64" strokeLinecap="round"/><path d="m9 4-5 5 5 1 1-1-1-5Zm42 0 5 5-5 1-1-1 1-5ZM9 58l-5-5 5-1 1 1-1 5Zm42 0 5-5-5-1-1 1 1 5Z" fill="#f5d092" fillOpacity=".8"/></svg>;
    case "rune":
      return <svg className={className} width="35" height="35" viewBox="0 0 60 60" fill="none" aria-hidden="true"><path d="M42 9a23 23 0 1 0 9 32A21 21 0 0 1 42 9Z" stroke="currentColor" strokeWidth="2.3"/><path d="m43 19 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="currentColor"/></svg>;
    case "cat":
      return <svg className={className ? "cat-drawing " + className : "cat-drawing"} viewBox="0 0 100 100" fill="none" aria-hidden="true"><path d="M66 83c19 8 32-6 25-18-5-9-18-6-14 2" stroke="#d99cf2" strokeWidth="11" strokeLinecap="round"/><path d="M66 83c19 8 32-6 25-18-5-9-18-6-14 2" stroke="#231b37" strokeWidth="7" strokeLinecap="round"/><path d="M28 77c-11-13-15-25-8-38l-3-20c0-4 3-5 6-3l16 11c8-2 13-2 21 0l15-11c3-2 6-1 6 3l-3 20c4 7 6 14 2 24-4 8-11 12-15 14l2 9c-8 5-16 3-19 0-5 2-14 4-23-1l3-8Z" fill="#211b36" stroke="#e1abf0" strokeWidth="3" strokeLinejoin="round"/><path d="m21 22 5 14 7-5-12-9Zm55 0-4 14-7-5 11-9Z" fill="#9868af"/><path d="M31 50c3-4 8-5 13 0m11 0c4-5 10-4 13 0" stroke="#ffe39c" strokeWidth="3.7" strokeLinecap="round"/><path d="m46 57 4 3 4-3" stroke="#feb8d9" strokeWidth="2.4" strokeLinecap="round"/><path d="m17 56 11 3m-12 4 11 1m48-5 10-3m-9 8 11-1" stroke="#f4cbf4" strokeWidth="1.5" strokeLinecap="round"/><path d="M54 30a8 8 0 0 0 1 11c-7 0-9-9-1-11Z" fill="#eac0ff"/></svg>;
    case "draw": case "draw_deck":
      return <svg aria-hidden="true" className={className} width="17" height="20" viewBox="0 0 24 26" fill="none"><path d="M12 1 22 7v12l-10 6L2 19V7L12 1zM12 7l5 6-5 6-5-6 5-6z" stroke="currentColor" strokeWidth="1.4"/></svg>;
    case "brand":
      return <svg className={className} width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 2v28M12 6l4-4 4 4M10 27h12m-15-8v-7l9-4 9 4v7l-9 6-9-6Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="m16 12 3 5-3 3-3-3z" fill="currentColor"/></svg>;
    default:
      return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {Object.prototype.hasOwnProperty.call(markerPaths, key) ? markerPaths[key] : <path d="m12 3 8 9-8 9-8-9 8-9Z"/>}
      </svg>;
  }
}
