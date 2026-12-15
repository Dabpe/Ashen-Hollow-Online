import {test, expect, devices} from "@playwright/test";

for (const outcome of ["guard_save", "unprotected"] as const) {
  test(`desktop and phone share a room; ${outcome} reaches Day 2`, async ({page, browser, baseURL}, testInfo) => {
    const phoneContext = await browser.newContext({...devices["Pixel 7"], baseURL});
    const phone = await phoneContext.newPage();
    try {
      await page.goto("/");
      await page.getByLabel("Display name").fill("Moss");
      await page.getByRole("button", {name:"Host a table"}).click();
      const code = (await page.locator(".room-label b").innerText()).trim();
      await phone.goto(`/?room=${code}`);
      await phone.getByLabel("Display name").fill("Fern");
      const actionLog = phone.getByRole("complementary",{name:"Public action log"});
      const frames: string[] = [];
      phone.on("websocket", ws => ws.on("framereceived", f => frames.push(String(f.payload))));
      await phone.getByRole("button", {name:"Join table"}).click();
      await expect(phone.getByText("Connected", {exact:true})).toBeVisible();
      await page.getByLabel("Playtest mode").selectOption("scripted");
      await page.getByLabel("Scripted Guard outcome").selectOption(outcome);
      await page.getByRole("button", {name:"Start prototype"}).click();
      await expect(page.getByRole("heading", {name:"Your turn"})).toBeVisible();
      await expect(phone.getByRole("heading", {name:"Moss’s turn"})).toBeVisible();
      const shell = (viewer: typeof page) => viewer.locator(".art-draft");
      await expect(shell(page)).toHaveClass(/(?:^| )at-day(?: |$)/);
      const scene = page.locator(".stage-landscape");
      await expect(scene).toHaveCSS("background-image", /sunleaf-clearing\.webp/);
      const warm = await scene.evaluate(el => getComputedStyle(el).filter);
      await expect(page.locator(".forest-clearing")).toHaveAttribute("data-light", "day");
      for (const art of ["evidence", "accusation", "alibi"]) {
        await expect(page.locator(`.hand-cards .relic-illustration[data-art="${art}"]`))
          .toHaveCSS("background-image", /sunleaf-moves-a\.webp/);
      }
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1")
        await page.screenshot({path: testInfo.outputPath("s12-table-day.png"),fullPage:true,animations:"disabled"});
      await expect(phone.getByTestId("turn-owner")).toHaveText("Moss is taking the turn");
      await expect(page.getByTestId("turn-owner")).toHaveText("You’re taking the turn");
      await expect(phone.getByTestId("seat-0").getByText("Active turn",{exact:true})).toBeVisible();
      await expect(phone.getByTestId("seat-1").getByText("Active turn",{exact:true})).toHaveCount(0);
      await actionLog.getByRole("button",{name:"Targeted moves"}).tap();
      await expect(actionLog.getByText("No targeted moves in the recent log yet.")).toBeVisible();
      const actions: string[] = [];
      page.on("request", req => { if (req.url().endsWith("/actions")) actions.push(req.url()); });
      phone.on("request", req => { if (req.url().endsWith("/actions")) actions.push(req.url()); });
      const phoneCard = phone.getByRole("button", {name:/^Inspect /}).first();
      await phoneCard.tap();
      const phonePreview = phone.getByRole("dialog");
      await expect(phonePreview).toBeVisible();
      await expect(phonePreview.locator(".relic-illustration")).toHaveCSS("background-image", /sunleaf-moves-a\.webp/);
      await expect(phonePreview.getByText("You can read your cards while waiting for your turn.")).toBeVisible();
      await expect(phonePreview.getByRole("button", {name:"Choose a target"})).toBeDisabled();
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1")
        await phone.screenshot({path: testInfo.outputPath("s12-inspector-phone.png"),animations:"disabled"});
      await phonePreview.getByRole("button", {name:"Close card"}).tap();

      const evidence = page.getByRole("button", {name:"Inspect Evidence",exact:true});
      await evidence.focus();
      await evidence.press("Enter");
      const preview = page.getByRole("dialog", {name:"Evidence",exact:true});
      await expect(preview.getByText("Add 3 accusations.")).toBeVisible();
      await expect(preview.getByRole("button", {name:"Close card"})).toBeFocused();
      await expect(phone.getByRole("dialog")).toHaveCount(0);
      await expect(phone.getByText("Add 3 accusations.",{exact:true})).not.toBeVisible();
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1")
        await page.screenshot({path: testInfo.outputPath("desktop-card-inspector.png")});
      await page.keyboard.press("Escape");
      await expect(preview).toHaveCount(0);
      await expect(evidence).toBeFocused();
      await expect(page.getByRole("button", {name:"Select Fern"})).toHaveCount(0);
      expect(actions).toHaveLength(0);
      await evidence.click();
      await preview.getByRole("button", {name:"Choose a target"}).click();
      await page.getByRole("button", {name:"Select Fern"}).click();
      expect(actions).toHaveLength(0);
      await expect(phone.getByText(/Preview:/)).toHaveCount(0);
      await expect(actionLog.getByText("No targeted moves in the recent log yet.")).toBeVisible();
      await page.getByRole("button", {name:"Confirm play"}).click();
      await expect(actionLog.getByText(/Moss played Evidence on Fern: 4 → 7/)).toBeVisible();
      const firstMove=phone.locator("#public-log li").first();
      await expect(firstMove).toContainText("Card played");
      await expect(firstMove).toContainText("By Moss");
      await expect(firstMove).toContainText("To Fern");
      await expect(phone.getByText(/Latest public event: Moss played Evidence on Fern/)).toBeVisible();
      await expect(phone.getByTestId("turn-owner")).toHaveText("Moss is resolving the Tryal");
      await expect(phone.getByTestId("seat-0").getByText("Resolving Tryal",{exact:true})).toBeVisible();
      const publicTryals = phone.getByRole("dialog",{name:"Fern’s Tryals"});
      await expect(publicTryals).toBeVisible();
      await expect(publicTryals.locator('[data-face="down"]')).toHaveCount(2);
      await expect(publicTryals.getByRole("button",{name:/^Tryal|^Reveal selected/})).toHaveCount(0);
      await expect(page.getByRole("dialog",{name:"Fern’s Tryals"}).getByRole("button",{name:"Reveal selected Tryal"})).toBeDisabled();
      await page.getByRole("button",{name:"Tryal 1",exact:true}).click();
      await page.getByRole("button",{name:"Reveal selected Tryal"}).click();
      await expect(phone.getByTestId("public-tryal-flip")).toContainText("Not a Witch");
      await expect(actionLog.getByText(/Moss revealed Fern/)).toBeVisible();
      await expect(firstMove).toContainText("Tryal revealed");
      await expect(actionLog.getByRole("listitem")).toHaveCount(2);
      await actionLog.getByRole("button",{name:"All events"}).tap();
      await expect(actionLog.getByText("Fern took a seat.",{exact:true})).toBeVisible();
      await phone.reload();
      await expect(phone.getByText("Your seat: Fern")).toBeVisible();
      await expect(actionLog.getByText(/Moss revealed Fern/)).toBeVisible();
      await expect(phone.getByLabel("Public table")).toBeVisible();
      expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(420);
      expect(frames.length).toBeGreaterThan(1);
      for (const raw of frames) {
        const frame = JSON.parse(raw);
        expect(frame.you.seat).toBe(1);
        expect(frame.players.every((p: object) => !("hand" in p) && !("token" in p))).toBeTruthy();
        expect(raw).not.toContain('"id":"1-1"');
      }
      await page.getByRole("button",{name:"End turn",exact:true}).click();
      await expect(phone.getByText("Waiting for morning. Keep watching the table.")).toBeVisible();
      await expect(phone.getByTestId("turn-owner")).toHaveText("Night choices are private");
      await expect(shell(phone)).toHaveClass(/(?:^| )at-night(?: |$)/);
      expect(await phone.locator(".stage-landscape").evaluate(el => getComputedStyle(el).filter)).not.toEqual(warm);
      await expect(phone.locator(".forest-clearing")).toHaveAttribute("data-light","night");
      await expect(phone.locator(".forest-scene")).toHaveCSS("background-image", /sunleaf-clearing\.webp/);
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1") {
        await page.evaluate(() => window.scrollTo(0,0));
        await page.screenshot({path: testInfo.outputPath("s12-table-night.png"),animations:"disabled"});
      }
      const report = (viewer: typeof page)=>viewer.getByRole("status",{name:"Dawn report"});
      await expect(report(phone)).toHaveCount(0);
      const verdict = outcome === "guard_save" ? "Fern survived" : "Fern was eliminated";
      await expect(report(phone).getByRole("heading",{name:verdict,exact:true})).toBeVisible();
      await expect(report(page).getByRole("heading",{name:verdict,exact:true})).toBeVisible();
      await expect(shell(phone)).toHaveClass(/(?:^| )at-dawn(?: |$)/);
      await expect(phone.locator(".forest-clearing")).toHaveAttribute("data-light","dawn");
      await expect(report(phone)).not.toContainText(/Rowan|Bramble/);
      if(process.env.ASHEN_CAPTURE === "1" && outcome === "guard_save")
        await phone.screenshot({path:testInfo.outputPath("sprint9-phone-dawn.png"),fullPage:true});
      const stream = frames.map(raw=>JSON.parse(raw));
      for (const frame of stream.filter(frame=>frame.phase==="night")) {
        expect(frame.outcome).toBeNull();
        expect(frame.log.find((e: {kind: string})=>e.kind==="dawn")).toBeUndefined();
      }
      const resolved = stream.find(frame=>frame.phase==="morning");
      expect(resolved.log.at(-1)).toMatchObject({kind:"dawn",day:1});
      expect(resolved.log.at(-1)).not.toHaveProperty("actor");
      expect(resolved.log.at(-1)).not.toHaveProperty("target");
      if (outcome === "unprotected") await expect(phone.getByText("Your private hand and actions are closed.",{exact:false})).toBeVisible();
      await page.getByRole("button",{name:"Continue to Day 2"}).click();
      await expect(phone.getByRole("heading",{name:"Prototype round complete"})).toBeVisible();
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1") {
        await page.screenshot({path: testInfo.outputPath("desktop-day-2.png"), fullPage:true});
        await phone.screenshot({path: testInfo.outputPath("phone-day-2.png"), fullPage:true});
      }
    } finally {
      await phoneContext.close();
    }
  });
}
