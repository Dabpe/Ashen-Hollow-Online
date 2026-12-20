import {expect, test, devices} from "@playwright/test";

test("small touch screen: inspect, cancel, pick a target, then explicitly confirm", async ({browser,baseURL})=>{
  const context = await browser.newContext({...devices["Pixel 7"],viewport:{width:320,height:590},screen:{width:320,height:590},baseURL});
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.getByLabel("Display name").fill("Alder");
    await page.getByRole("button",{name:"Host a table"}).tap();
    await page.getByLabel("Playtest mode").selectOption("scripted");
    await page.getByRole("button",{name:"Start prototype"}).tap();
    await expect(page.getByRole("heading",{name:"Your turn"})).toBeVisible();
    const posts: string[] = [];
    page.on("request", req=>{ if(req.url().endsWith("/actions")) posts.push(req.method()); });
    const hand = page.getByRole("group",{name:"Cards in your hand"});
    const evidence = hand.getByRole("button",{name:"Inspect Evidence"});
    await evidence.tap();
    const details = page.getByRole("dialog",{name:"Evidence",exact:true});
    await expect(details.getByText("Add 3 accusations.")).toBeVisible();
    await expect(details.getByText(/Piety blocks direct Red cards/)).toBeVisible();
    const box = await details.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    expect(box!.y + box!.height).toBeLessThanOrEqual(590);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.touchscreen.tap(2,2);
    await expect(details).toHaveCount(0);
    await expect(evidence).toHaveCount(1);
    expect(posts).toHaveLength(0);

    await evidence.tap();
    await details.getByRole("button",{name:"Choose a target"}).tap();
    await expect(page.getByRole("button",{name:"Confirm play"})).toBeDisabled();
    await page.getByRole("button",{name:"Select Fern"}).tap();
    await expect(hand.getByText("Chosen",{exact:true})).toBeVisible();
    await expect(page.getByText(/Preview: Evidence.*4 → 7/)).toBeVisible();
    expect(posts).toHaveLength(0);
    await page.getByRole("button",{name:"Confirm play"}).tap();
    await expect(page.getByRole("complementary",{name:"Public action log"}).getByText(/Alder played Evidence on Fern/)).toBeVisible();
    expect(posts).toEqual(["POST"]);
    await expect(evidence).toHaveCount(0);
  }finally{
    await context.close();
  }
});

test("the phone keeps End turn visible after confirming a card", async ({browser,baseURL},info)=>{
  const context = await browser.newContext({...devices["iPhone 13"],viewport:{width:320,height:590},screen:{width:320,height:590},baseURL});
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.getByLabel("Display name").fill("Alder");
    await page.getByRole("button",{name:"Host a table"}).tap();
    await page.getByLabel("Playtest mode").selectOption("scripted");
    await page.getByRole("button",{name:"Start prototype"}).tap();
    const end = page.getByRole("button",{name:"End turn",exact:true});
    const draw = page.getByRole("button",{name:"Draw 2 and end",exact:true});
    const selectEvidence = async () => {
      await page.getByRole("button",{name:"Inspect Evidence",exact:true}).tap();
      await page.getByRole("button",{name:"Choose a target",exact:true}).tap();
      await page.getByRole("button",{name:"Select Rowan",exact:true}).tap();
      await page.getByRole("button",{name:"Confirm play",exact:true}).tap();
    };
    await expect(draw).toBeVisible();
    await expect(end).toHaveCount(0);
    await selectEvidence();
    await expect(end).toBeEnabled();
    await expect(draw).toHaveCount(0);
    await expect(page.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
    await page.evaluate(()=>window.scrollTo(0,0));
    await expect(end).toBeInViewport({ratio:1});
    if(process.env.ASHEN_CAPTURE==="1") await page.screenshot({path:info.outputPath("end-turn-phone.png"),animations:"disabled"});
    await end.tap();
    await expect(end).toHaveCount(0);
    await expect(page.getByRole("heading",{name:"The village sleeps",exact:true})).toBeVisible();
  } finally { await context.close(); }
});
