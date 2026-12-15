import {lockCharacter, offers, readyRole} from "./setup-flow";
import {test, expect, devices, type Page} from "@playwright/test";

test("four independent seats finish the opening in Cat-first clockwise order", async ({browser,baseURL},info) => {
  test.setTimeout(45_000);
  const names = ["Moss", "Fern", "Rowan", "Bramble"];
  const contexts = await Promise.all(names.map((_, i) =>
    browser.newContext({...devices["Pixel 7"],baseURL, viewport: i === 2 ? {width:1180,height:870} : devices["Pixel 7"].viewport})));
  const pages = await Promise.all(contexts.map(ctx=>ctx.newPage()));
  const visibleFrames: unknown[][] = names.map(()=>[]);
  pages.forEach((page,i)=>page.on("websocket", socket=>socket.on("framereceived", frame=>{
    visibleFrames[i].push(JSON.parse(String(frame.payload)));
  })));
  async function fill(page: Page,i: number){
    await page.getByLabel("Display name").fill(names[i]);
  }
  try {
    const host=pages[0];
    await host.goto("/");
    await fill(host,0);
    await host.getByRole("button",{name:"Host a table"}).click();
    const room=(await host.locator(".room-label b").innerText()).trim();
    await host.getByLabel("Playtest mode").selectOption("opening");
    await expect(host.getByRole("button",{name:"Start character selection"})).toBeDisabled();
    // Join sequentially so the seat IDs and the expected clockwise order match.
    for (let i=1;i<4;i++) {
      await pages[i].goto(`/?room=${room}`);
      await fill(pages[i],i);
      await pages[i].getByRole("button",{name:"Join table"}).click();
      await expect(host.getByText(`${names[i]} took a seat.`,{exact:true})).toBeVisible();
    }
    await expect(host.getByText("4 players · 5 starting Tryals each · set automatically")).toBeVisible();
    await host.getByRole("button",{name:"Start character selection"}).click();
    await expect(offers(pages[1])).toHaveCount(2);
    const options = await offers(pages[1]).evaluateAll(items => items.map(n => n.getAttribute("aria-label")));
    expect(new Set(options).size).toBe(2);
    expect(await pages[1].getByRole("dialog",{name:/^You are/}).count()).toBe(0);
    await lockCharacter(pages[1],1);
    const picked = options[1]!.slice("Pick ".length);
    await expect(pages[1].getByText(`${picked} locked in.`,{exact:true})).toBeVisible();
    await pages[1].reload();
    await expect(pages[1].getByText(`${picked} locked in.`,{exact:true})).toBeVisible();
    await Promise.all([pages[0],pages[2],pages[3]].map(p=>lockCharacter(p)));
    const roleModal = pages[1].getByRole("dialog",{name:/^You are/});
    await expect(roleModal.getByText(picked,{exact:true})).toBeVisible();
    const bounds = await roleModal.boundingBox();
    expect(bounds).not.toBeNull();
    expect(Math.abs(bounds!.y + bounds!.height / 2 - (pages[1].viewportSize()?.height ?? 0) / 2)).toBeLessThan(12);
    await Promise.all(pages.map(p=>readyRole(p)));
    await expect(roleModal).toHaveCount(0);
    await Promise.all(pages.map(async (p)=>await expect(p.getByRole("heading",{name:"The lanterns are low"})).toBeVisible()));
    let totalDawnControls=0;
    let witch:Page|undefined;
    for (const p of pages) {
      const input=p.getByRole("button",{name:"Lock Black Cat placement"});
      const count=await input.count();
      totalDawnControls+=count;
      if(count) witch=p;
    }
    expect(totalDawnControls).toBe(1);
    await expect(witch).toBeTruthy();
    const reference=pages.find(p=>p!==witch)!;
    const roleArea = witch!.getByRole("region",{name:"Your private role and Tryals"});
    await expect(roleArea.getByText(/^Witch(?: and Guard)?$/)).toBeVisible();
    await expect(reference.getByLabel("Choose a player",{exact:true})).toHaveCount(0);
    const lock = witch!.getByRole("button",{name:"Lock Black Cat placement"});
    await expect(lock).toBeDisabled();
    await roleArea.getByRole("button",{name:/My Tryals/}).tap();
    const inspect = witch!.getByRole("dialog",{name:"My Tryals"});
    await expect(inspect.locator(".tryal-face")).toHaveCount(5);
    const ownWitch = inspect.getByRole("button",{name:/Tryal \d+ Witch Hidden/});
    await ownWitch.tap();
    await expect(inspect.getByText(/Having this card makes you Witch-aligned/)).toBeVisible();
    await expect(reference.getByRole("dialog",{name:"My Tryals"})).toHaveCount(0);
    await inspect.getByRole("button",{name:"Close My Tryals"}).tap();
    await witch!.getByRole("combobox",{name:"Choose a player",exact:true}).selectOption("2",{timeout:3500});
    await expect(reference.getByRole("button",{name:"Black Cat",exact:true})).toHaveCount(0);
    await expect(lock).toBeEnabled();
    await lock.tap();
    await expect(roleArea.getByText(/Placement locked for Rowan/)).toBeVisible();
    if (process.env.ASHEN_CAPTURE === "1") await witch!.screenshot({path:info.outputPath("witch-dawn-phone.png")});
    await expect(reference.getByRole("button",{name:"Black Cat",exact:true})).toHaveCount(0);
    await expect(pages[2].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
    await expect(pages[1].getByRole("heading",{name:"Rowan’s turn",exact:true})).toBeVisible();
    for (const p of pages) await expect(p.getByTestId("seat-2").getByRole("button",{name:"Black Cat",exact:true})).toBeVisible();
    await pages[1].reload();
    await expect(pages[1].getByText("Your seat: Fern",{exact:true})).toBeVisible();
    await expect(pages[1].getByRole("heading",{name:"Rowan’s turn",exact:true})).toBeVisible();
    if (process.env.ASHEN_CAPTURE === "1") {
      await pages[2].screenshot({path:info.outputPath("active-day-desktop.png"),fullPage:true});
      await pages[1].screenshot({path:info.outputPath("watching-day-phone.png"),fullPage:true});
    }
    for (const i of [2,3,0,1]) {
      const active=pages[i];
      await expect(active.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
      const spectator = pages[(i+1)%4];
      await expect(spectator.getByTestId("turn-owner")).toHaveText(`${names[i]} is taking the turn`);
      await expect(spectator.getByTestId(`seat-${i}`).getByText("Active turn",{exact:true})).toBeVisible();
      await expect(active.getByRole("button",{name:"Draw 2 and end",exact:true})).toBeVisible();
      await expect(pages[(i+1)%4].getByRole("button",{name:"Draw 2 and end",exact:true})).toHaveCount(0);
      await active.getByRole("button",{name:"Draw 2 and end",exact:true}).click();
    }
    const privateIds=new Set<string>();
    for (const [i, frames] of visibleFrames.entries()) {
      await expect(pages[i].getByRole("heading",{name:"First Day complete",exact:true})).toBeVisible();
      const packets=frames as {phase:string; blackCat:number|null; you:{seat:number;hand:{id:string}[]}; players:object[]}[];
      expect(packets.length).toBeGreaterThan(3);
      const dawn=packets.find(f=>f.phase==="dawn")!;
      expect(dawn.you.seat).toBe(i);
      expect(dawn.blackCat).toBeNull();
      expect(dawn.you.hand).toHaveLength(3);
      for(const card of dawn.you.hand){ expect(privateIds.has(card.id)).toBe(false);privateIds.add(card.id); }
      for(const f of packets) expect(f.players.every(p=>!("hand" in p) && !("role" in p) && !("token" in p))).toBe(true);
    }
    const mobileWidth = await pages[1].evaluate(() => ({content:document.documentElement.scrollWidth, viewport:innerWidth}));
    expect(mobileWidth.content).toBeLessThanOrEqual(mobileWidth.viewport);
  } finally {
    await Promise.all(contexts.map(ctx=>ctx.close()));
  }
});
