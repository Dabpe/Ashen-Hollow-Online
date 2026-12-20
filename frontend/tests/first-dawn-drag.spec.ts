import {devices, expect, test, type Locator} from "@playwright/test";
import {enterDawn} from "./setup-flow";

for (const touch of [false, true]) {
  test(`First Dawn Black Cat drag is private (${touch ? "touch" : "mouse"})`, async ({browser,baseURL},info) => {
    const names = ["Reed","Fern","Rowan","Bramble"];
    const contexts = await Promise.all(names.map((_,i) => browser.newContext(
      i === 3 && touch ? {...devices["iPhone 13"],baseURL} : {baseURL})));
    const pages = await Promise.all(contexts.map(c => c.newPage()));
    const [host, observer, target, witch] = pages;
    const midpoint = async (locator: Locator) => {
      const b = await locator.boundingBox();
      expect(b).not.toBeNull();
      return {x:b!.x+b!.width/2,y:b!.y+b!.height/2};
    };
    try {
      await host.goto("/");
      await host.getByLabel("Display name").fill(names[0]);
      await host.getByRole("button",{name:"Host a table"}).click();
      const code = await host.locator(".room-label b").innerText();
      for (const [i,p] of pages.entries()) if (i) {
        await p.goto("/?room="+code);
        await p.getByLabel("Display name").fill(names[i]);
        await p.getByRole("button",{name:"Join table",exact:true}).click();
        await expect(p.getByText("Your seat: "+names[i],{exact:true})).toBeVisible();
      }
      await host.getByRole("button",{name:"Start character selection"}).click();
      await enterDawn(pages);
      const label = "Black Cat placement card";
      const stage = witch.locator(".forest-clearing");
      const card = witch.getByRole("button",{name:label,exact:true});
      const lock = witch.getByRole("button",{name:"Lock Black Cat placement",exact:true});
      await expect(card).toBeVisible();
      await expect(lock).toBeDisabled();
      const end = witch.getByRole("button",{name:"End turn",exact:true});
      await expect(end).toHaveCount(0);
      await Promise.all(pages.slice(0,3).map(p => expect(p.getByRole("button",{name:label,exact:true})).toHaveCount(0)));
      await stage.evaluate(el=>el.scrollIntoView({block:"center"}));
      if (process.env.ASHEN_CAPTURE === "1") await stage.screenshot({path:info.outputPath("cat-before.png"),animations:"disabled"});
      const a = await midpoint(card);
      const b = await midpoint(witch.getByRole("button",{name:"Choose Rowan for the Black Cat",exact:true}));
      if (touch) {
        const session = await contexts[3].newCDPSession(witch);
        const t = (x:number,y:number) => [{id:1,x,y}];
        await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:t(a.x,a.y)});
        for (let i=1;i<=12;i++) await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:t(a.x+(b.x-a.x)*i/12,a.y+(b.y-a.y)*i/12)});
        await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      } else {
        // A drop outside any seat must not stage a choice.
        await witch.mouse.move(a.x,a.y); await witch.mouse.down();
        await witch.mouse.move(a.x+4, a.y+40,{steps:6}); await witch.mouse.up();
        await expect(lock).toBeDisabled();
        await expect(witch.locator(".dawn-cat-preview")).toHaveCount(0);
        const own = await midpoint(witch.getByRole("button",{name:"Choose Bramble for the Black Cat",exact:true}));
        await witch.mouse.move(a.x,a.y); await witch.mouse.down();
        await witch.mouse.move(own.x,own.y,{steps:12}); await witch.mouse.up();
        await expect(witch.getByTestId("seat-3").locator(".dawn-cat-preview")).toBeVisible();
        await witch.mouse.move(a.x,a.y); await witch.mouse.down();
        await witch.mouse.move(b.x,b.y,{steps:12}); await witch.mouse.up();
        await expect(witch.getByTestId("seat-3").locator(".dawn-cat-preview")).toHaveCount(0);
      }
      await expect(witch.getByTestId("seat-2").locator(".dawn-cat-preview")).toBeVisible();
      await expect(lock).toBeEnabled();
      await expect(observer.locator(".dawn-cat-preview")).toHaveCount(0);
      await expect(observer.getByRole("button",{name:"Black Cat",exact:true})).toHaveCount(0);
      if (process.env.ASHEN_CAPTURE === "1") await stage.screenshot({path:info.outputPath("cat-preview.png"),animations:"disabled"});
      if (touch) await lock.tap(); else await lock.click();
      await expect(witch.getByText(/Placement locked for Rowan/)).toBeVisible();
      await expect(end).toBeEnabled();
      await expect(observer.getByRole("button",{name:"End turn",exact:true})).toHaveCount(0);
      await expect(observer.getByRole("button",{name:"Black Cat",exact:true})).toHaveCount(0);
      if (touch && process.env.ASHEN_CAPTURE === "1")
        await witch.getByRole("region",{name:"Public table"}).screenshot({path:info.outputPath("dawn-end-turn.png"),animations:"disabled"});
      if (!touch) {
        const committed = witch.waitForResponse(res => res.url().endsWith("/actions") &&
          res.request().postDataJSON().type === "end_dawn");
        await end.click();
        const response = await committed;
        expect(response.ok()).toBe(true);
        const first = await response.json();
        expect(first.phase).toBe("day");
        expect(first.active).toBe(2);
      }
      // The touch case leaves the new button unused to verify the timer fallback.
      await expect(target.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
      await expect(end).toHaveCount(0);
      for (const p of pages) await expect(p.getByTestId("seat-2").getByRole("button",{name:"Black Cat",exact:true})).toBeVisible();
    } finally { await Promise.all(contexts.map(c=>c.close())); }
  });
}
