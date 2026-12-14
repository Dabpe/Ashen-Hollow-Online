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
      const actions: string[] = [];
      page.on("request", req => { if (req.url().endsWith("/actions")) actions.push(req.url()); });
      phone.on("request", req => { if (req.url().endsWith("/actions")) actions.push(req.url()); });
      const phoneCard = phone.getByRole("button", {name:/^Inspect /}).first();
      await phoneCard.tap();
      const phonePreview = phone.getByRole("dialog");
      await expect(phonePreview).toBeVisible();
      await expect(phonePreview.getByText("You can read your cards while waiting for your turn.")).toBeVisible();
      await expect(phonePreview.getByRole("button", {name:"Choose a target"})).toBeDisabled();
      if (outcome === "guard_save" && process.env.ASHEN_CAPTURE === "1")
        await phone.screenshot({path: testInfo.outputPath("phone-card-inspector.png")});
      await phonePreview.getByRole("button", {name:"Close card"}).tap();

      const evidence = page.getByRole("button", {name:"Inspect Evidence",exact:true});
      await evidence.focus();
      await evidence.press("Enter");
      const preview = page.getByRole("dialog", {name:"Evidence",exact:true});
      await expect(preview.getByText("Add 3 accusations.")).toBeVisible();
      await expect(preview.getByRole("button", {name:"Close card"})).toBeFocused();
      await expect(phone.getByRole("dialog")).toHaveCount(0);
      await expect(phone.getByText("Add 3 accusations.",{exact:true})).toHaveCount(0);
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
      await page.getByRole("button", {name:"Confirm play"}).click();
      await expect(actionLog.getByText(/Moss played Evidence on Fern: 4 → 7/)).toBeVisible();
      await page.getByRole("button",{name:"Tryal 1",exact:true}).click();
      await page.getByRole("button",{name:"Reveal selected Tryal"}).click();
      await expect(actionLog.getByText(/Moss revealed Fern/)).toBeVisible();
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
      await expect(phone.getByText(outcome === "guard_save" ? /Fern survived/ : /Fern was eliminated/).first()).toBeVisible();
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
