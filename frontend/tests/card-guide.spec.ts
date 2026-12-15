import {devices, expect, test} from "@playwright/test";

for (const compact of [false, true]) {
  test(`illustrated Card Guide searches and filters on ${compact ? "phone" : "desktop"}`, async ({browser,baseURL}, info) => {
    const context = await browser.newContext(compact ? {...devices["iPhone 13"],baseURL} : {viewport:{width:1300,height:820},baseURL});
    try {
      const page = await context.newPage();
      const missingArt: string[] = [];
      page.on("response", response=>{if (response.url().includes("/art/card-guide/") && !response.ok()) missingArt.push(response.url());});
      await page.goto("/");
      const opener = page.getByRole("button",{name:"Card guide",exact:true});
      await opener.click();
      const dialog = page.getByRole("dialog",{name:"Card Guide",exact:true});
      const close = dialog.getByRole("button",{name:"Close",exact:true});
      await expect(close).toBeFocused();
      await expect(dialog.getByRole("status")).toHaveText("33 cards");
      await expect(dialog.getByRole("article")).toHaveCount(33);
      await expect(dialog.getByRole("article").first().getByRole("heading")).toHaveText("Accusation");
      await expect.poll(()=>dialog.getByRole("article").first().locator("img").evaluate((img: HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
      if (process.env.ASHEN_CAPTURE === "1") await dialog.screenshot({path:info.outputPath("illustrated-guide.png")});
      const search = dialog.getByRole("searchbox",{name:"Search cards"});
      await expect(search).toHaveAttribute("placeholder","Try Asylum, Stocks, or Reed");
      const results = dialog.getByRole("region",{name:"Card guide results"});
      await results.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await expect(dialog.getByRole("button",{name:"Playing",exact:true})).toBeInViewport();
      await dialog.getByRole("button",{name:"Playing",exact:true}).click();
      await expect(dialog.getByRole("status")).toHaveText("15 cards");
      expect(await results.evaluate(el=>el.scrollTop)).toEqual(0);
      const robbery = dialog.getByRole("article").filter({has:page.getByRole("heading",{name:"Robbery",exact:true})});
      await expect(robbery.getByText("Design preview", {exact:true})).toBeVisible();
      await dialog.getByRole("button",{name:"Tryals",exact:true}).click();
      await expect(dialog.getByRole("status")).toHaveText("3 cards");
      await search.fill("constable protect");
      await expect(dialog.getByRole("status")).toHaveText("1 card");
      await expect(dialog.getByRole("heading",{name:"Guard (Constable)"})).toBeVisible();
      await search.fill("matchmaker");
      await expect(dialog.getByRole("status")).toHaveText("0 cards");
      await expect(dialog.getByText(/No cards match/)).toBeVisible();
      await search.fill("");
      await dialog.getByRole("button",{name:"Characters",exact:true}).click();
      await expect(dialog.getByRole("status")).toHaveText("15 cards");
      await search.fill("reed lantern");
      await expect(dialog.getByRole("status")).toHaveText("1 card");
      await expect(dialog.getByText("Small-deck match only",{exact:true})).toBeVisible();
      expect(missingArt).toEqual([]);
      if(compact) await close.tap();
      else await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    } finally { await context.close(); }
  });
}
