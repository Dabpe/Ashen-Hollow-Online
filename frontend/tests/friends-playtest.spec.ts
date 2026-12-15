import {enterDawn} from "./setup-flow";
import {devices, expect, test, type Page} from "@playwright/test";

const button = (p: Page, name: string) => p.getByRole("button",{name,exact:true});
const heading = (p: Page, name: string) => p.getByRole("heading",{name,exact:true});

test("plain Wi-Fi invite stays copyable without clipboard access", async ({browser, baseURL}) => {
  const host = await browser.newContext({baseURL});
  const phone = await browser.newContext({...devices["Pixel 7"],baseURL});
  try {
    await host.addInitScript(() => Object.defineProperty(navigator, "clipboard", {value: undefined}));
    const p = await host.newPage();
    await p.goto("/");
    await p.getByLabel("Display name").fill("Alder");
    await button(p,"Host a table").click();
    await expect(heading(p,"Gather your friends")).toBeVisible();
    await button(p,"Copy invite link").click();
    const displayed = p.getByLabel("Shareable room link");
    await expect(displayed).toBeVisible();
    const link = new URL(await displayed.inputValue());
    expect(link.origin).toBe(baseURL);
    expect(link.searchParams.get("room")).toMatch(/^[A-Z2-9]{5}$/);
    const guest = await phone.newPage();
    await guest.goto(link.href);
    await expect(guest.getByLabel("Room code")).toHaveValue(link.searchParams.get("room")!);
    await guest.getByLabel("Display name").fill("Fern");
    await button(guest,"Join table").click();
    await expect(guest.getByText("Your seat: Fern",{exact:true})).toBeVisible();
    await expect(p.getByText("2/4 seats",{exact:true})).toBeVisible();
  } finally {
    await Promise.all([host.close(),phone.close()]);
  }
});

test("private HTTPS invite joins four seats, restores a phone seat, and reaches victory", async ({browser}) => {
  test.setTimeout(45000);
  const origin = "https://127.0.0.1:8012";
  const demoKey = "test-only-playtest-key-change-before-use";
  const contexts = await Promise.all(["Alder","Fern","Rowan","Bramble"].map((_,i)=>
    browser.newContext({...(i===1?devices["Pixel 7"]:{}),baseURL:origin,ignoreHTTPSErrors:true})));
  try {
    const [alder,fern,rowan,bramble] = await Promise.all(contexts.map(c=>c.newPage()));
    await alder.goto("/");
    await expect(heading(alder,"Open your invitation")).toBeVisible();
    await alder.getByLabel("Playtest key").fill("wrong invite");
    await button(alder,"Unlock playtest").click();
    await expect(alder.getByRole("alert")).toContainText("doesn’t match");
    await alder.goto(`/#invite=${demoKey}`);
    await expect(heading(alder,"Take a seat.")).toBeVisible();
    expect(new URL(alder.url()).hash).toBe("");
    await alder.getByLabel("Display name").fill("Alder");
    await button(alder,"Host a table").click();
    await button(alder,"Copy invite link").click();
    const roomLink = await alder.getByLabel("Shareable room link").inputValue();
    const share = new URL(roomLink);
    expect(share.origin).toBe(origin);
    expect(new URLSearchParams(share.hash.slice(1)).get("invite")).toBe(demoKey);
    for (const [page,name] of [[fern,"Fern"],[rowan,"Rowan"],[bramble,"Bramble"]] as const) {
      await page.goto(roomLink);
      await expect(heading(page,"Take a seat.")).toBeVisible();
      expect(new URL(page.url()).hash).toBe("");
      await page.getByLabel("Display name").fill(name);
      await button(page,"Join table").click();
      await expect(page.getByText(`Your seat: ${name}`,{exact:true})).toBeVisible();
    }
    await expect(alder.getByText("4/4 seats",{exact:true})).toBeVisible();
    await button(alder,"Start character selection").click();
    await enterDawn([alder,fern,rowan,bramble]);
    await button(rowan,"Place by Rowan").click();
    await button(rowan,"Lock Black Cat placement").click();
    await expect(heading(rowan,"Your turn")).toBeVisible({timeout:11000});
    const keptHand = await fern.getByRole("region",{name:"Your private cards"}).innerText();
    const phoneWidth = await fern.evaluate(()=>({page:document.documentElement.scrollWidth, viewport:innerWidth}));
    expect(phoneWidth.page).toBeLessThanOrEqual(phoneWidth.viewport);
    await contexts[1].setOffline(true);
    await expect(fern.getByText(/Reconnecting to your seat/)).toBeVisible();
    await button(rowan,"Draw 2 and end").click();
    await expect(heading(rowan,"The Black Cat calls for a Tryal")).toBeVisible();
    await contexts[1].setOffline(false);
    if (await button(fern,"Try reconnecting").isVisible()) await button(fern,"Try reconnecting").click();
    await expect(heading(fern,"The Black Cat calls for a Tryal")).toBeVisible();
    await fern.reload();
    await expect(fern.getByText("Your seat: Fern",{exact:true})).toBeVisible();
    await expect(heading(fern,"The Black Cat calls for a Tryal")).toBeVisible();
    // Waiting-hand copy does not change just because the connection resumed.
    await expect(fern.getByRole("region",{name:"Your private cards"})).toHaveText(keptHand,{useInnerText:true});
    await button(rowan,"Tryal 1").click();
    await button(rowan,"Reveal to the table").click();
    for (const p of [alder,fern,rowan,bramble])
      await expect(heading(p,"The town wins")).toBeVisible();
  } finally { await Promise.all(contexts.map(c=>c.close())); }
});
