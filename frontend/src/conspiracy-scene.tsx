import {type CSSProperties, type RefObject, useLayoutEffect, useState} from "react";
import "./conspiracy-scene.css";
import { DemoIcon } from "./demo-icons";

type Point = {x: number; y: number};
const center = (r: DOMRect): Point => ({x:r.left + r.width / 2, y:r.top + r.height / 2});
const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(value, hi));

/** Public-only animation. Never moves the actual Black Cat marker or gates a choice. */
export function ConspiracyScene({stageRef, holder}: {stageRef:RefObject<HTMLDivElement | null>; holder:number|null}) {
  const [placement, setPlacement] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || holder === null) { setPlacement(null); return; }
    const seat = stage.querySelector(`[data-testid="seat-${holder}"]`);
    const symbol = seat?.querySelector('[data-effect="black_cat"]');
    const portrait = seat?.querySelector(".seat-anchor");
    if (!symbol || !portrait) { setPlacement(null); return; }

    function measure() {
      if (!stage || !symbol || !portrait) return;
      const board=stage.getBoundingClientRect(), avatar=portrait.getBoundingClientRect();
      const source=center(symbol.getBoundingClientRect()), from=center(avatar);
      const middle=center(board);
      const dx=middle.x-from.x, dy=middle.y-from.y, distance=Math.hypot(dx,dy)||1;
      const ux=dx/distance, uy=dy/distance;
      const size=board.width<520?42:56;
      const inset=avatar.width/2+size*.52+6;
      // For upper seats move slightly sideways so the seated Cat doesn't cover the name or Tryal tally.
      const shoulder=uy>.58 ? size*.52 : 0;
      const x=clamp(from.x-board.left+ux*inset+shoulder,size*.6,board.width-size*.6);
      const y=clamp(from.y-board.top+uy*inset,size*.6,board.height-size*.6);
      const startX=source.x-board.left-x, startY=source.y-board.top-y;
      setPlacement({"--cat-x":`${x}px`,"--cat-y":`${y}px`,"--cat-size":`${size}px`,
        "--cat-from-x":`${startX}px`,"--cat-from-y":`${startY}px`,
        "--cat-arc-x":`${startX*.45}px`,"--cat-arc-y":`${Math.min(startY*.48-22,-24)}px`} as CSSProperties);
    }
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(portrait);
    return () => observer.disconnect();
  },[stageRef,holder]);
  return <div className="conspiracy-scene" data-testid="conspiracy-fx" aria-hidden="true">
    <div className="conspiracy-wash"/><div className="conspiracy-ripple"/><div className="conspiracy-ripple second"/>
    <div className="conspiracy-sparks">{Array.from({length:10},(_,i)=><i key={i} style={{
      "--spark-angle":`${i*36+9}deg`,"--spark-delay":`${(i%3)*50}ms`
    } as CSSProperties}/>)}</div>
    {holder !== null && placement && <div className="conspiracy-cat" style={placement} data-testid="conspiracy-cat" data-holder={holder}>
      <span className="cat-perch"/><span className="cat-jump"><DemoIcon kind="cat"/></span>
    </div>}
  </div>;
}
