import {enterDawn} from "./setup-flow";
import {test, expect, devices, type Locator, type Page} from "@playwright/test";

async function midpoint(target: Locator) {
  const b = await target.boundingBox();
  if (!b) throw new Error("Missing card or target");
  return {x:b.x+b.width/2,y:b.y+b.height/2};
}
async function mouseDrag(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const a=await midpoint(from), b=await midpoint(to);
  await page.mouse.move(a.x,a.y);
  await page.mouse.down();
  await page.mouse.move(b.x,b.y,{steps:13});
  await page.mouse.up();
}

test("four separate seats see only the confirmed card and finish a Day round",async({browser,baseURL},info) => {
  const names=["Reed","Fern","Rowan","Bramble"];
  const contexts=await Promise.all(names.map((_,i)=>browser.newContext(i===1 ?
    {...devices["Pixel 7"],baseURL} : {viewport:{width:1250,height:920},baseURL})));
  const pages=await Promise.all(contexts.map(c=>c.newPage()));
  const posts:string[]=[];
  const packets:string[][]=names.map(()=>[]);
  pages.forEach((p,i)=>p.on("websocket",ws=>ws.on("framereceived",f=>packets[i].push(String(f.payload)))));
  try {
    const [owner,witness]=pages;
    await owner.goto("/");
    await owner.getByLabel("Display name").fill(names[0]);
    await owner.getByRole("button",{name:"Host a table",exact:true}).click();
    const code=await owner.locator(".room-label b").innerText();
    for (let i=1;i<4;i++){
      await pages[i].goto(`/?room=${code}`);
      await pages[i].getByLabel("Display name").fill(names[i]);
      await pages[i].getByRole("button",{name:"Join table",exact:true}).click();
      await expect(pages[i].getByText("Connected",{exact:true})).toBeVisible();
    }
    await owner.getByRole("button",{name:"Start character selection"}).click();
    await enterDawn(pages);
    await pages[3].getByRole("button",{name:"Place by Reed",exact:true}).click();
    await pages[3].getByRole("button",{name:"Lock Black Cat placement",exact:true}).click();
    await expect(owner.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:12000});
    await expect(witness.getByTestId("turn-owner")).toHaveText("Reed is taking the turn");
    await expect(owner.getByRole("button",{name:"End turn",exact:true})).toHaveCount(0);
    await expect(owner.getByRole("button",{name:"Draw 2 and end",exact:true})).toBeVisible();
    owner.on("request", req => {if(req.url().endsWith("/actions"))posts.push(req.method());});
    const localHand=owner.getByRole("group",{name:"Cards in your hand"});
    const evidence=localHand.getByRole("button",{name:"Inspect Evidence",exact:true});
    const seat=(p:Page,i:number)=>p.getByTestId(`seat-${i}`);
    const park=(p:Page)=>p.getByTestId("parked-card");
    const publicLog=(p:Page)=>p.getByRole("complementary",{name:"Public action log"});
    const played=/Reed played Evidence on Rowan: 0 → 3/;
    await mouseDrag(owner,evidence,owner.locator(".table-decks"));
    await expect(park(owner)).toHaveCount(0);
    await expect(evidence).toBeVisible();
    expect(posts).toHaveLength(0);
    await mouseDrag(owner,evidence,seat(owner,2).locator(".seat-anchor"));
    await expect(seat(owner,2).getByTestId("parked-card")).toContainText("Waiting for confirmation");
    await expect(owner.getByRole("button",{name:"Confirm play"})).toBeEnabled();
    await expect(seat(owner,2).locator('[aria-label="0 accusations"]')).toBeVisible();
    for (const p of pages.slice(1)) {
      await expect(park(p)).toHaveCount(0);
      await expect(publicLog(p).getByText(played)).toHaveCount(0);
    }
    expect(posts).toHaveLength(0);
    if (process.env.ASHEN_CAPTURE==="1")
      await owner.screenshot({path:info.outputPath("s12-private-parked.png"),fullPage:true,animations:"disabled"});
    await owner.getByRole("button",{name:"Cancel preview"}).click();
    await expect(park(owner)).toHaveCount(0);
    await expect(evidence).toBeVisible();
    expect(posts).toHaveLength(0);
    // Re-stage then use a fast double-click; the client must emit one action only.
    await mouseDrag(owner,evidence,seat(owner,2).locator(".seat-anchor"));
    const confirm=owner.getByRole("button",{name:"Confirm play"});
    await confirm.scrollIntoViewIfNeeded();
    const c=await midpoint(confirm);
    await owner.mouse.dblclick(c.x,c.y);
    await Promise.all(pages.map(async p=>{
      await expect(publicLog(p).getByText(played)).toHaveCount(1);
      await expect(seat(p,2).locator('[aria-label="3 accusations"]')).toBeVisible();
      await expect(seat(p,2)).toContainText("Evidence from Reed");
      await expect(park(p)).toHaveCount(0);
    }));
    expect(posts).toEqual(["POST"]);
    await expect(pages[2].getByTestId("public-card-flight")).toHaveAttribute("data-kind","evidence");
    await expect(evidence).toHaveCount(0);
    await expect(localHand.getByRole("button",{name:/^Inspect /})).toHaveCount(2);
    await expect(owner.getByRole("button",{name:"Draw 2 and end"})).toHaveCount(0);
    await expect(owner.getByTestId("turn-owner")).toHaveText("You’re taking the turn");
    await expect(witness.getByTestId("turn-owner")).toHaveText("Reed is taking the turn");
    await expect(witness.getByRole("button",{name:"End turn",exact:true})).toHaveCount(0);
    await owner.getByRole("button",{name:"End turn",exact:true}).click();
    await expect(owner.getByRole("button",{name:"End turn",exact:true})).toHaveCount(0);
    for (let i=1;i<4;i++) {
      const mover=pages[i];
      await expect(mover.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
      await mover.getByRole("button",{name:"Draw 2 and end",exact:true}).click();
      await expect(mover.getByRole("group",{name:"Cards in your hand"}).getByRole("button",{name:/^Inspect /})).toHaveCount(5);
      await expect(mover.getByRole("button",{name:"End turn",exact:true})).toHaveCount(0);
      await expect(pages[(i+1)%4].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
    }
    await expect(owner.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
    await expect(witness.getByTestId("turn-owner")).toHaveText("Reed is taking the turn");
    expect(await witness.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
    for(let i=0;i<4;i++){
      expect(packets[i].length).toBeGreaterThan(5);
      for(const raw of packets[i]){
        const packet=JSON.parse(raw);
        expect(packet.you.seat).toBe(i);
        expect(packet.players.every((p:object)=>!("hand" in p)&&!("role" in p))).toBe(true);
        expect(packet.log.every((e:object)=>!("card_id" in e))).toBe(true);
        if (i>0) {
          expect(packet.you.hand.every((c:{id:string})=>c.id!=="round-only-0-0")).toBe(true);
          expect(JSON.stringify(packet.log)).not.toContain("round-only-0-0");
          if (!packet.log.some((e:{cardKind?:string})=>e.cardKind==="evidence"))
            expect(raw).not.toContain('"id":"round-only-0-0"');
        }
      }
    }
  }finally{ await Promise.all(contexts.map(c=>c.close())); }
});

test("touch drag on a compact screen parks the card and cancel returns it",async({browser,baseURL})=>{
  const ctx=await browser.newContext({...devices["iPhone 13"],baseURL});
  const p=await ctx.newPage();
  try {
    await p.goto("/");
    await p.getByLabel("Display name").fill("Reed");
    await p.getByRole("button",{name:"Host a table"}).tap();
    await p.getByLabel("Playtest mode").selectOption("scripted");
    await p.getByRole("button",{name:"Start prototype"}).tap();
    await expect(p.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
    const card=p.getByRole("button",{name:"Inspect Evidence",exact:true});
    await p.evaluate(()=>window.scrollTo(0,0));
    const first=await midpoint(card);
    await p.evaluate(y=>window.scrollBy(0,Math.max(0,y-window.innerHeight*.81)),first.y);
    const a=await midpoint(card);
    const b=await midpoint(p.getByTestId("seat-1").locator(".seat-anchor"));
    expect(a.y).toBeLessThan(await p.evaluate(()=>window.innerHeight));
    expect(b.y).toBeGreaterThanOrEqual(0);
    const session=await ctx.newCDPSession(p);
    const t=(x:number,y:number)=>[{x,y,id:1}];
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:t(a.x,a.y)});
    for(let i=1;i<=11;i++)
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:t(a.x+(b.x-a.x)*i/11,a.y+(b.y-a.y)*i/11)});
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    const parked=p.getByTestId("seat-1").getByTestId("parked-card");
    await expect(parked).toBeVisible();
    await expect(p.getByRole("button",{name:"Confirm play"})).toBeEnabled();
    // Finish the visible settling transition before the next independent touch.
    await parked.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    // Use the same touch stream for releasing the card and tapping Cancel.
    const cancel=p.getByRole("button",{name:"Cancel preview"});
    await cancel.scrollIntoViewIfNeeded();
    const end=await midpoint(cancel);
    await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:t(end.x,end.y)});
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(p.getByTestId("parked-card")).toHaveCount(0);
    await expect(card).toBeVisible();
    await expect(p.getByTestId("seat-1").locator('[aria-label="4 accusations"]')).toBeVisible();
  }finally{ await ctx.close(); }
});
