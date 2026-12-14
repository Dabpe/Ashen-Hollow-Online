import {devices, expect, test} from "@playwright/test";

test("phone portrait shows only the public profile, ability preview and hidden Tryal backs", async ({browser, baseURL}) => {
  const ctx = await browser.newContext({...devices["Pixel 7"], viewport:{width:360,height:650}, baseURL});
  const page = await ctx.newPage();
  try {
    await page.goto("/");
    await page.getByLabel("Display name").fill("Reed");
    await page.getByRole("button", {name:"Host a table"}).tap();
    await page.getByLabel("Playtest mode").selectOption("scripted");
    await page.getByRole("button", {name:"Start prototype"}).tap();
    const actions: string[] = [];
    page.on("request", req => { if (req.url().endsWith("/actions")) actions.push(req.method()); });
    await page.getByRole("button", {name:"View profile: Fern"}).tap();
    const profile = page.getByRole("dialog", {name:"Fern", exact:true});
    await expect(profile.getByText("Read the Clue")).toBeVisible();
    await expect(profile.getByText("Ability not active in this playtest.")).toBeVisible();
    await expect(profile.getByText("Tryals · 0 revealed / 2 hidden")).toBeVisible();
    await expect(profile.locator("[data-face=hidden]")).toHaveCount(2);
    await expect(profile.locator("[data-face=hidden]").first()).toContainText("Face down");
    await expect(profile.getByText(/Not a Witch|Add 3 accusations/)).toHaveCount(0);
    expect(actions).toEqual([]);
    const box = await profile.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    expect(box!.y + box!.height).toBeLessThanOrEqual(650);
    await profile.getByRole("button", {name:"Close player profile"}).tap();
    await expect(profile).toHaveCount(0);
    await page.getByRole("button", {name:"View profile: Reed"}).tap();
    await expect(page.getByRole("dialog", {name:"Reed", exact:true}).getByText("Quiet Lantern")).toBeVisible();
  } finally {
    await ctx.close();
  }
});
