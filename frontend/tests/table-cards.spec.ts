import {enterDawn} from "./setup-flow";
import {expect, test, devices, type Page} from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button",{name,exact:true});
const title = (page: Page, name: string) => page.getByRole("heading",{name,exact:true});

async function inspectForPlay(page: Page, card: string, choose = "Choose a target") {
  await button(page,`Inspect ${card}`).click();
  await page.getByRole("dialog",{name:card,exact:true}).getByRole("button",{name:choose,exact:true}).click();
}

async function play(page: Page, card: string, target: string) {
  await inspectForPlay(page,card);
  await button(page,`Select ${target}`).click();
  await button(page,"Confirm play").click();
}
async function handoff(page: Page, card: string) {
  await button(page,card).click();
}

test("four-seat table cards: protections, move Cat, remove Cat, Night and second Conspiracy", async ({browser,baseURL}) => {
  test.setTimeout(80000);
  const names = ["Alder", "Fern", "Rowan", "Bramble"];
  const contexts = await Promise.all(names.map((_,i)=>browser.newContext(i===2 ? {...devices["Pixel 7"],baseURL,reducedMotion:"reduce"}:{baseURL})));
  try {
    const pages = await Promise.all(contexts.map(c=>c.newPage()));
    const [alder,fern,rowan,bramble] = pages;
    await alder.goto("/");
    await alder.getByLabel("Display name").fill(names[0]);
    await button(alder,"Host a table").click();
    const room = await alder.locator(".room-label b").innerText();
    for (let i=1;i<4;i++){
      await pages[i].goto(`/?room=${room}`);
      await pages[i].getByLabel("Display name").fill(names[i]);
      await button(pages[i],"Join table").click();
      await expect(pages[i].getByText(`Your seat: ${names[i]}`,{exact:true})).toBeVisible();
    }
    const publicSeat = (page: Page, i: number) => page.getByTestId(`seat-${i}`);
    await handoff(alder,"Start character selection");
    await enterDawn(pages);
    await button(rowan,"Place by Fern").click();
    await button(rowan,"Lock Black Cat placement").click();
    await expect(title(fern,"Your turn")).toBeVisible({timeout:9000});

    await play(fern,"Asylum","Alder");
    await play(fern,"Piety","Alder");
    await expect(publicSeat(bramble,0).getByRole("button",{name:"Asylum",exact:true})).toBeVisible();
    await expect(publicSeat(bramble,0).getByRole("button",{name:"Piety",exact:true})).toBeVisible();
    await handoff(fern,"End turn");

    await expect(title(rowan,"Your turn")).toBeVisible();
    await inspectForPlay(rowan,"Accusation");
    await expect(button(rowan,"Select Alder")).toHaveCount(0);
    await expect(button(rowan,"Select Fern")).toBeVisible();
    await button(rowan,"Cancel preview").click();
    await inspectForPlay(rowan,"Scapegoat","Choose a source");
    await expect(button(rowan,"Move from Rowan")).toHaveCount(0);
    await button(rowan,"Move from Fern").click();
    await expect(button(rowan,"Move to Fern")).toHaveCount(0);
    await expect(button(rowan,"Move to Rowan")).toHaveCount(0);
    await button(rowan,"Move to Bramble").click();
    await expect(rowan.getByText("Preview: move Black Cat from Fern to Bramble.",{exact:true})).toBeVisible();
    await expect(publicSeat(alder,1).getByRole("button",{name:"Black Cat",exact:true})).toBeVisible();
    await button(rowan,"Confirm play").click();
    for(const page of pages)
      await expect(publicSeat(page,3).getByRole("button",{name:"Black Cat",exact:true})).toBeVisible();
    await handoff(rowan,"End turn");

    await expect(title(bramble,"Your turn")).toBeVisible();
    await button(bramble,"Draw 2 and end").click();
    await expect(title(bramble,"The Black Cat calls for a Tryal")).toBeVisible();
    await expect(bramble.getByText("The Black Cat sits with Bramble.",{exact:false})).toBeVisible();
    await Promise.all(pages.map(async (page,i)=>{
      await expect(page.getByTestId("conspiracy-fx")).toHaveCount(1);
      const cat=page.getByTestId("conspiracy-cat");
      await expect(cat).toHaveAttribute("data-holder","3");
      await expect(publicSeat(page,3)).toHaveClass(/conspiracy-cat-holder/);
      const anchor=await publicSeat(page,3).locator(".seat-anchor").boundingBox(), bounds=await cat.boundingBox();
      expect(anchor && bounds).toBeTruthy();
      const separation=Math.hypot(anchor!.x+anchor!.width/2-bounds!.x-bounds!.width/2,
        anchor!.y+anchor!.height/2-bounds!.y-bounds!.height/2);
      expect(separation).toBeGreaterThan(20);
      expect(separation).toBeLessThan(135);
      if(i===2) expect(await cat.locator(".cat-jump").evaluate(el=>getComputedStyle(el).animationName)).toBe("none");
      const popup=page.getByRole("dialog",{name:"Bramble’s Tryals"});
      await expect(popup).toBeVisible();
      await expect(popup.locator('[data-face="up"]')).toContainText("Not a Witch");
      await expect(popup.locator('[data-face="down"]')).toHaveCount(4);
      if(i!==3) await expect(popup.getByRole("button",{name:/^Tryal|Reveal to the table/})).toHaveCount(0);
    }));
    const centered=await rowan.getByRole("dialog",{name:"Bramble’s Tryals"}).boundingBox();
    const view=rowan.viewportSize()!;
    expect(Math.abs(centered!.x + centered!.width/2 - view.width/2)).toBeLessThan(14);
    expect(Math.abs(centered!.y + centered!.height/2 - view.height/2)).toBeLessThan(14);
    await expect(button(bramble,"Reveal to the table")).toBeDisabled();
    await button(bramble,"Tryal 1").click();
    await expect(bramble.getByRole("dialog").locator('[data-face="down"][aria-pressed="true"]')).toHaveCount(1);
    await expect(rowan.getByRole("dialog").locator('[aria-pressed="true"]')).toHaveCount(0);
    await button(bramble,"Reveal to the table").click();
    await Promise.all(pages.map(page=>expect(page.getByTestId("public-tryal-flip")).toContainText("Constable")));
    await Promise.all(pages.map(async page=>{
      await expect(title(page,"Take a Tryal from your left")).toBeVisible();
      await button(page,"Tryal 2").click();
      await button(page,"Lock my Tryal pick").click();
    }));
    await expect(title(alder,"Your turn")).toBeVisible({timeout:11000});
    await inspectForPlay(alder,"Curse");
    await button(alder,"Select Bramble").click();
    await expect(button(alder,"Confirm play")).toBeDisabled();
    await button(alder,"Discard Black Cat").click();
    await button(alder,"Confirm play").click();
    for(const page of pages) {
      await expect(publicSeat(page,3).getByRole("button",{name:"Black Cat",exact:true})).toHaveCount(0);
      await expect(publicSeat(page,0).getByRole("button",{name:"Asylum",exact:true})).toBeVisible();
    }
    await handoff(alder,"End turn");

    await expect(title(fern,"Your turn")).toBeVisible();
    await button(fern,"Draw 2 and end").click();
    await expect(title(rowan,"The village sleeps")).toBeVisible();
    await button(rowan,"Select Alder").click();
    await button(rowan,"Lock target").click();
    await Promise.all(pages.map(async page=>{
      const silent = button(page,"Stay silent");
      await expect(silent).toBeVisible({timeout:16000});
      await silent.click();
    }));
    for(const page of pages)
      await expect(page.getByText("Alder survived: Asylum stopped the attack.",{exact:true}).first()).toBeVisible({timeout:9000});
    await button(alder,"Continue to Day 2").click();

    // Conspiracy will be among the four cards before the next Night after refill.
    const pass = title(alder,"Take a Tryal from your left");
    for(let step=0;step<2;step++){
      const player = pages[(2+step)%4];
      await title(player,"Your turn").or(title(player,"Take a Tryal from your left")).waitFor();
      if(await title(player,"Take a Tryal from your left").isVisible()) break;
      await button(player,"Draw 2 and end").click();
      await expect(title(player,"Your turn")).toHaveCount(0);
    }
    await expect(pass).toBeVisible();
    await expect(alder.getByTestId("conspiracy-fx")).toHaveCount(1);
    await expect(alder.getByTestId("conspiracy-cat")).toHaveCount(0);
    await expect(alder.getByRole("dialog")).toHaveCount(0);
    await expect(button(alder,"Reveal to the table")).toHaveCount(0);
    await expect(alder.getByText("Day 2 begins.",{exact:true})).toBeVisible();
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
});
