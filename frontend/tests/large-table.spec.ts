import {offers, lockCharacter, readyRole} from "./setup-flow";
import {devices,expect,test,type Page} from "@playwright/test";

test("twelve independent browsers fill the room and render the approved table",async ({browser,baseURL},info)=>{
  test.setTimeout(65000);
  const contexts = await Promise.all(Array.from({length:12},(_,i)=>browser.newContext(i===11 ? {...devices["iPhone 13"],baseURL} : {baseURL})));
  try {
    const pages=await Promise.all(contexts.map(c=>c.newPage()));
    const host=pages[0];
    await host.goto("/");
    await host.getByLabel("Display name").fill("Host");
    await host.getByLabel("Players at your table").selectOption("12");
    await host.getByRole("button",{name:"Host a table"}).click();
    const code=await host.locator(".room-label b").innerText();
    for (const [i,p] of pages.entries()) {
      if (!i) continue;
      await p.goto(`/?room=${code}`);
      await p.getByLabel("Display name").fill(`Player ${i+1}`);
      await p.getByRole("button",{name:"Join table",exact:true}).click();
      await expect(p.getByText(`Your seat: Player ${i+1}`,{exact:true})).toBeVisible();
    }
    await expect(host.getByText("12/12 seats",{exact:true})).toBeVisible();
    await host.getByRole("button",{name:"Start character selection"}).click();
    const unpicked = new Set(pages);
    const picked = new Set<string>();
    for (const count of [7, 4, 1]) {
      const choosing: Page[] = [];
      await expect.poll(async () => {
        const waiting = [...unpicked];
        const displayed = await Promise.all(waiting.map(p => offers(p).count()));
        choosing.splice(0, choosing.length, ...waiting.filter((_, i) => displayed[i] === 2));
        return choosing.length;
      }).toBe(count);
      const labels = await Promise.all(choosing.map(p => offers(p).evaluateAll(
        buttons => buttons.map(b => b.getAttribute("aria-label")!))));
      const flat = labels.flat();
      expect(new Set(flat).size).toBe(count * 2);
      expect(flat.some(label => picked.has(label))).toBeFalsy();
      if (count === 7) {
        const waiting = [...unpicked].find(p => !choosing.includes(p))!;
        await expect(waiting.getByRole("dialog",{name:"Waiting for your character cards"})).toBeVisible();
        await waiting.reload();
        await expect(waiting.getByRole("dialog",{name:"Waiting for your character cards"})).toBeVisible();
      }
      await Promise.all(choosing.map(p => lockCharacter(p)));
      choosing.forEach((p, i) => { unpicked.delete(p); picked.add(labels[i][0]); });
    }
    expect(picked.size).toBe(12);
    await Promise.all(pages.map(p => readyRole(p)));
    await Promise.all(pages.map(p => expect(p.getByRole("heading",{name:"The lanterns are low"})).toBeVisible()));
    const locks=pages.map(p=>p.getByRole("button",{name:"Lock Black Cat placement"}));
    await expect.poll(async()=>(await Promise.all(locks.map(l=>l.isVisible()))).filter(Boolean).length).toBe(2);
    const witch=(await Promise.all(locks.map(l=>l.isVisible()))).indexOf(true);
    await pages[witch].getByRole("button",{name:"Place by Player 12",exact:true}).click();
    await locks[witch].click();
    const phone=pages[11];
    await expect(phone.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
    const arena=phone.locator(".forest-clearing");
    await expect(arena.locator("[data-position]")).toHaveCount(12);
    await expect(arena.getByRole("button",{name:"Black Cat",exact:true})).toBeVisible();
    expect(await phone.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    if(process.env.ASHEN_CAPTURE==="1") {
      await arena.screenshot({path:info.outputPath("12-player-phone-table.png"),animations:"disabled"});
      await host.locator(".forest-clearing").screenshot({path:info.outputPath("12-player-desktop-table.png"),animations:"disabled"});
    }
    await phone.getByRole("button",{name:"Card guide",exact:true}).click();
    const guide=phone.getByRole("dialog");
    await guide.getByLabel("Search cards").fill("stocks");
    await expect(guide.getByText(/each copy skips/i)).toBeVisible();
    await guide.getByRole("button",{name:"Close",exact:true}).click();
    await phone.getByRole("button",{name:"Draw 2 and end",exact:true}).click();
    // The real shuffled deck may draw Conspiracy before passing the turn.
    await expect(host.getByRole("heading",{name:/^(Your turn|The Black Cat calls for a Tryal)$/})).toBeVisible();
    if (await host.getByRole("heading",{name:"The Black Cat calls for a Tryal",exact:true}).isVisible())
      await expect(phone.getByText("You drew Conspiracy. Choose which Tryal to reveal.",{exact:true})).toBeVisible();
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
});
