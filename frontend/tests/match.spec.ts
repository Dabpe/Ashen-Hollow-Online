import {enterDawn} from "./setup-flow";
import {test, expect, devices} from "@playwright/test";

for (const scenario of ["guard-save", "elimination", "town-victory", "conspiracy"] as const) {
  const save = scenario === "guard-save";
  test(`small-deck match: ${scenario}`, async ({browser,baseURL},info) => {
    const extractedKit=Boolean(process.env.ASHEN_WIFI_TEST_URL);
    test.setTimeout(extractedKit ? 135000 : 75000);
    const phaseWait = extractedKit ? 27000 : 11000;
    const names=["Moss","Fern","Rowan","Bramble"];
    const checkHomeKit = scenario === "town-victory";
    const phone = devices[checkHomeKit ? "iPhone 13" : "Pixel 7"];
    const contexts=await Promise.all(names.map((_,i)=>browser.newContext(i===1?{...phone,baseURL}:{baseURL})));
    const pages=await Promise.all(contexts.map(c=>c.newPage()));
    try {
      const host=pages[0];
      if (checkHomeKit)
        await contexts[0].addInitScript(() => Object.defineProperty(navigator, "clipboard", {value: undefined}));
      await host.goto("/");
      await host.getByLabel("Display name").fill(names[0]);
      await host.getByRole("button",{name:"Host a table",exact:true}).click();
      const room=await host.locator(".room-label b").innerText();
      let joinUrl = `/?room=${room}`;
      if (checkHomeKit) {
        await host.getByRole("button",{name:"Copy invite link",exact:true}).click();
        joinUrl = await host.getByLabel("Shareable room link").inputValue();
        const invite = new URL(joinUrl);
        expect(invite.origin).toBe(new URL(host.url()).origin);
        expect(invite.searchParams.get("room")).toBe(room);
      }
      for(let i=1;i<4;i++){
        const p=pages[i];
        await p.goto(joinUrl);
        if (checkHomeKit) await expect(p.getByLabel("Room code")).toHaveValue(room);
        await p.getByLabel("Display name").fill(names[i]);
        await p.getByRole("button",{name:"Join table",exact:true}).click();
        await expect(p.getByText(`Your seat: ${names[i]}`,{exact:true})).toBeVisible();
      }
      await expect(host.getByLabel("Playtest mode")).toHaveValue("match");
      await host.getByRole("button",{name:"Start character selection",exact:true}).click();
      await enterDawn(pages);
      await Promise.all(pages.map(p=>expect(p.getByRole("heading",{name:"The lanterns are low",exact:true})).toBeVisible()));
      const namesForRoles=await Promise.all(pages.map(p=>p.getByRole("heading",{name:/Only you/}).innerText()));
      const witch=namesForRoles.findIndex(x=>x.includes("Witch"));
      const guard=namesForRoles.findIndex(x=>x.includes("Guard"));
      const target=names.findIndex((_,i)=>i!==witch&&i!==guard);
      const observer=names.findIndex((_,i)=>i!==witch&&i!==guard&&i!==target);
      expect(witch).toBeGreaterThanOrEqual(0);
      expect(guard).toBeGreaterThanOrEqual(0);
      const checkTransfer = scenario === "conspiracy";
      const first = checkTransfer ? target : observer;
      let sawConspiracy = false;
      let nightDrawer = -1;
      const choice=pages[witch].getByRole("button",{name:`Place by ${names[first]}`,exact:true});
      await choice.click();
      await pages[witch].getByRole("button",{name:"Lock Black Cat placement",exact:true}).click();
      await expect(pages[first].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:phaseWait});
      const rows = await Promise.all(pages.map(async p => {
        await p.getByRole("button",{name:"View My Tryals",exact:true}).click();
        const faces = await p.getByRole("dialog",{name:"My Tryals"}).locator(".tryal-face").allTextContents();
        await p.getByRole("button",{name:"Close My Tryals",exact:true}).click();
        return faces;
      }));
      const safeCatSlot = rows[first].indexOf("Not a Witch");
      if (checkHomeKit) {
        const fern = pages[1];
        const hand = fern.getByRole("region",{name:"Your private cards"});
        const inspector = fern.getByRole("dialog");
        const owner = fern.getByTestId("turn-owner");
        await expect(owner).toHaveText(first === 1 ? "You’re taking the turn" : `${names[first]} is taking the turn`);
        const keptHand = await hand.innerText();
        const keptRole = await fern.getByRole("heading",{name:/Only you/}).innerText();
        const layout = await fern.evaluate(() => ({page:document.documentElement.scrollWidth, viewport:innerWidth}));
        expect(layout.page).toBeLessThanOrEqual(layout.viewport);
        await hand.getByRole("button",{name:/^Inspect /}).first().tap();
        await expect(inspector).toBeVisible();
        await inspector.getByRole("button",{name:"Close card",exact:true}).tap();
        await expect(inspector).toHaveCount(0);

        await contexts[1].setOffline(true);
        await expect(fern.getByText(/Reconnecting to your seat/)).toBeVisible();
        await contexts[1].setOffline(false);
        const retry = fern.getByRole("button",{name:"Try reconnecting",exact:true});
        if (await retry.isVisible()) await retry.click();
        await expect(fern.getByText("Connected",{exact:true})).toBeVisible();
        await fern.reload();
        await expect(fern.getByText("Your seat: Fern",{exact:true})).toBeVisible();
        await expect(fern.getByText("Connected",{exact:true})).toBeVisible();
        await expect(hand).toHaveText(keptHand,{useInnerText:true});
        await expect(fern.getByRole("heading",{name:/Only you/})).toHaveText(keptRole);
        await expect(owner).toHaveText(first === 1 ? "You’re taking the turn" : `${names[first]} is taking the turn`);
      }
      for(let j=0;j<10;j++){
        const p=pages[(first+j)%4];
        await expect(p.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
        await p.getByRole("button",{name:"Draw 2 and end",exact:true}).click();
        await expect(p.getByRole("heading",{name:"Your turn",exact:true})).toHaveCount(0);
        const revealHeading = p.getByRole("heading",{name:"The Black Cat calls for a Tryal",exact:true});
        if (await revealHeading.isVisible()) {
          sawConspiracy = true;
          const panel = (which: number) => pages[which].getByRole("region",{name:"Conspiracy choice"});
          const spectator=pages[(first+j+1)%4].getByRole("dialog",{name:`${names[first]}’s Tryals`});
          await expect(spectator).toBeVisible();
          await expect(spectator.getByRole("button",{name:"Reveal to the table"})).toHaveCount(0);
          await p.getByRole("button",{name:`Tryal ${safeCatSlot+1}`,exact:true}).click();
          await p.getByRole("button",{name:"Reveal to the table",exact:true}).click();
          await Promise.all(pages.map(async (viewer, i) => {
            const neighbor=(i+1)%4;
            await expect(viewer.getByRole("heading",{name:"Take a Tryal from your left",exact:true})).toBeVisible();
            await expect(viewer.getByTestId(`seat-${neighbor}`).getByText("Your left neighbor")).toBeVisible();
            await expect(viewer.getByTestId(`seat-${first}`).locator(".tryal-backs").getByText("Not a Witch",{exact:true})).toBeVisible();
            await expect(panel(i).getByRole("button",{name:/Witch|Guard|Constable/})).toHaveCount(0);
            if (neighbor === first)
              await expect(panel(i).getByRole("button",{name:`Tryal ${safeCatSlot+1}`,exact:true})).toHaveCount(0);
          }));
          // Reserve from original rows, then lock in parallel. Regressions keep the old
          // roles; the Conspiracy-specific scenario intentionally moves Witch and Guard.
          const reserve = (neighbor: number) => {
            const role = checkTransfer && neighbor === witch ? "Witch"
              : checkTransfer && neighbor === guard ? "Constable" : "Not a Witch";
            return rows[neighbor].findIndex((face, i) => face === role && (neighbor !== first || i !== safeCatSlot));
          };
          await Promise.all(pages.map(async (viewer,i) => {
            const slot=reserve((i+1)%4);
            expect(slot).toBeGreaterThanOrEqual(0);
            await panel(i).getByRole("button",{name:`Tryal ${slot+1}`,exact:true}).click();
            await panel(i).getByRole("button",{name:"Lock my Tryal pick",exact:true}).click();
            await expect(panel(i).getByRole("status")).toHaveText(new RegExp(`Tryal ${slot+1} is locked`));
            if (i===1 && checkTransfer) {
              await viewer.reload();
              await expect(panel(i).getByRole("status")).toHaveText(new RegExp(`Tryal ${slot+1} is locked`));
              if (process.env.ASHEN_CAPTURE==="1")
                await viewer.screenshot({path:info.outputPath("private-tryal-locked.png"),fullPage:true});
            }
          }));
          await expect(pages[observer].locator(".conspiracy-receipt")).toHaveCount(0);
          await Promise.all(pages.map(viewer => expect(viewer.getByText(
            "The Tryals have changed hands. Check your own cards in private.",{exact:true})).toBeVisible({timeout:phaseWait})));
          if (checkTransfer) {
            const receivedWitch = (witch+3)%4, receivedGuard = (guard+3)%4;
            await expect(pages[receivedWitch].locator(".conspiracy-receipt")).toContainText("You received Witch.");
            if (guard !== witch)
              await expect(pages[receivedGuard].locator(".conspiracy-receipt")).toContainText("You received Constable.");
            else
              await expect(pages[witch].getByRole("heading",{name:/Only you Witch and Guard/})).toBeVisible();
            await expect(pages[witch].getByRole("heading",{name:/Only you Witch/})).toBeVisible();
            await pages[witch].getByRole("button",{name:"View My Tryals",exact:true}).click();
            expect(await pages[witch].getByRole("dialog",{name:"My Tryals"}).locator(".tryal-face").allTextContents()).not.toContain("Witch");
            await pages[witch].getByRole("button",{name:"Close My Tryals",exact:true}).click();
            await expect(pages[0].getByTestId(`seat-${receivedWitch}`).getByText(/^Witch$/)).toHaveCount(0);
            await expect(pages[0].getByRole("complementary",{name:"Public action log"})).not.toContainText(/received Witch|received Constable/);
            const next=(first+j+1)%4;
            const nextTurn = pages[next].getByRole("heading",{name:"Your turn",exact:true});
            const night = pages[next].getByRole("heading",{name:"The village sleeps",exact:true});
            await expect(nextTurn.or(night)).toBeVisible();
            if (process.env.ASHEN_CAPTURE==="1")
              await pages[receivedWitch].screenshot({path:info.outputPath("private-witch-receipt.png"),fullPage:true});
            return;
          }
        }
        if (await p.getByRole("heading",{name:"The village sleeps",exact:true}).isVisible()) {
          nightDrawer = (first+j)%4;
          break;
        }
      }
      expect(nightDrawer).toBeGreaterThanOrEqual(0);
      expect(sawConspiracy).toBe(true);
      expect(checkTransfer).toBe(false);
      await expect(pages[observer].getByRole("heading",{name:"The village sleeps",exact:true})).toBeVisible();
      await expect(pages[observer].getByRole("button",{name:"Lock target",exact:true})).toHaveCount(0);
      await pages[witch].getByRole("button",{name:`Select ${names[target]}`,exact:true}).click();
      await pages[witch].getByRole("button",{name:"Lock target",exact:true}).click();
      await pages[witch].reload();
      await expect(pages[witch].getByText("Choice locked. Wait for morning.",{exact:false})).toBeVisible();
      const protectedSeat=save?target:names.findIndex((_,i)=>i!==target&&i!==guard);
      await expect(pages[guard].getByRole("button",{name:"Lock protection",exact:true})).toBeVisible({timeout:phaseWait});
      await pages[guard].getByRole("button",{name:`Protect ${names[protectedSeat]}`,exact:true}).click();
      await pages[guard].getByRole("button",{name:"Lock protection",exact:true}).click();
      await expect(pages[observer].getByRole("heading",{name:"Confess or stay silent?",exact:true})).toBeVisible({timeout:phaseWait});
      if(scenario==="town-victory"){
        const witchView=pages[witch];
        await witchView.getByRole("button",{name:/^Tryal \d+: Witch$/}).click();
        await witchView.getByRole("button",{name:"Confess with selected Tryal",exact:true}).click();
        await expect(pages[target].getByText(new RegExp(`${names[witch]} confessed`))).toHaveCount(0);
        for(const p of pages){
          await expect(p.getByRole("heading",{name:"The town wins",exact:true})).toBeVisible({timeout:phaseWait});
          await expect(p.getByRole("status").getByText("Every Witch Tryal was revealed.",{exact:true})).toBeVisible();
          await expect(p.getByRole("button",{name:/Continue to Day/})).toHaveCount(0);
        }
        if(process.env.ASHEN_CAPTURE==="1")
          await host.screenshot({path:info.outputPath("town-victory.png"),fullPage:false});
        return;
      }
      await pages[observer].getByRole("button",{name:/^Tryal [1-5]: Not a Witch$/}).first().click();
      await pages[observer].getByRole("button",{name:"Confess with selected Tryal",exact:true}).click();
      await expect(pages[target].getByText(new RegExp(`${names[observer]} confessed`))).toHaveCount(0);
      await pages[target].getByRole("button",{name:"Stay silent",exact:true}).click();
      const expected=save?`${names[target]} survived: Guard protection stopped the attack.`:
                          `${names[target]} was eliminated. Their remaining Tryals are revealed.`;
      await expect(host.getByRole("heading",{name:"The bell rings",exact:true})).toBeVisible({timeout:phaseWait});
      for(const p of pages) await expect(p.getByRole("status",{name:"Dawn report"}).getByText(expected,{exact:true})).toBeVisible();
      if(process.env.ASHEN_CAPTURE==="1"&&save)
        await pages[1].screenshot({path:info.outputPath("morning-result.png"),fullPage:false});
      await host.getByRole("button",{name:"Continue to Day 2",exact:true}).click();
      let following = (nightDrawer+1)%4;
      if (!save && following === target) following = (following+1)%4;
      const nextTurn = pages[following].getByRole("heading",{name:"Your turn",exact:true});
      const interruptedAgain = pages[following].getByRole("heading",{name:"The Black Cat calls for a Tryal",exact:true});
      await expect(nextTurn.or(interruptedAgain)).toBeVisible();
      if (await interruptedAgain.isVisible()) {
        // If Night was the first draw, the remaining draw can pull Conspiracy
        // from the recycled deck before the next seat takes its normal turn.
        await expect(pages[nightDrawer].getByRole("button",{name:"Reveal to the table",exact:true})).toBeVisible();
      }
      await expect(host.getByText("Day 2 begins.",{exact:true})).toBeVisible();
    }finally{
      await Promise.all(contexts.map(c=>c.close()));
    }
  });
}
