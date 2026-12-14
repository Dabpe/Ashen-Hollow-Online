import {test, expect, devices} from "@playwright/test";

for (const scenario of ["guard-save", "elimination", "town-victory"] as const) {
  const save = scenario === "guard-save";
  test(`small-deck match: ${scenario}`, async ({browser,baseURL},info) => {
    test.setTimeout(60000);
    const names=["Moss","Fern","Rowan","Bramble"];
    const contexts=await Promise.all(names.map((_,i)=>browser.newContext(i===1?{...devices["Pixel 7"],baseURL}:{baseURL})));
    const pages=await Promise.all(contexts.map(c=>c.newPage()));
    try {
      const host=pages[0];
      await host.goto("/");
      await host.getByLabel("Display name").fill(names[0]);
      await host.getByRole("button",{name:"Host a table",exact:true}).click();
      const room=await host.locator(".room-label b").innerText();
      for(let i=1;i<4;i++){
        const p=pages[i];
        await p.goto(`/?room=${room}`);
        await p.getByLabel("Display name").fill(names[i]);
        await p.getByRole("button",{name:"Join table",exact:true}).click();
        await expect(p.getByText(`Your seat: ${names[i]}`,{exact:true})).toBeVisible();
      }
      await expect(host.getByLabel("Playtest mode")).toHaveValue("match");
      await host.getByRole("button",{name:"Start first Dawn",exact:true}).click();
      await Promise.all(pages.map(p=>expect(p.getByRole("heading",{name:"The lanterns are low",exact:true})).toBeVisible()));
      const namesForRoles=await Promise.all(pages.map(p=>p.getByRole("heading",{name:/Only you/}).innerText()));
      const witch=namesForRoles.findIndex(x=>x.includes("Witch"));
      const guard=namesForRoles.findIndex(x=>x.includes("Guard"));
      const target=names.findIndex((_,i)=>i!==witch&&i!==guard);
      const observer=names.findIndex((_,i)=>i!==witch&&i!==guard&&i!==target);
      expect(witch).toBeGreaterThanOrEqual(0);
      expect(guard).toBeGreaterThanOrEqual(0);
      const first=(target+1)%4;
      const choice=pages[witch].getByRole("button",{name:`Place by ${names[first]}`,exact:true});
      await choice.click();
      await pages[witch].getByRole("button",{name:"Lock Black Cat placement",exact:true}).click();
      await expect(pages[first].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:11000});
      for(let j=0;j<4;j++){
        const p=pages[(first+j)%4];
        await expect(p.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
        await p.getByRole("button",{name:"Draw 2 and end",exact:true}).click();
      }
      await expect(pages[observer].getByRole("heading",{name:"The village sleeps",exact:true})).toBeVisible();
      await expect(pages[observer].getByRole("button",{name:"Lock target",exact:true})).toHaveCount(0);
      await pages[witch].getByRole("button",{name:`Select ${names[target]}`,exact:true}).click();
      await pages[witch].getByRole("button",{name:"Lock target",exact:true}).click();
      await pages[witch].reload();
      await expect(pages[witch].getByText("Choice locked. Wait for morning.",{exact:false})).toBeVisible();
      const protectedSeat=save?target:names.findIndex((_,i)=>i!==target&&i!==guard);
      await expect(pages[guard].getByRole("button",{name:"Lock protection",exact:true})).toBeVisible({timeout:9500});
      await pages[guard].getByRole("button",{name:`Protect ${names[protectedSeat]}`,exact:true}).click();
      await pages[guard].getByRole("button",{name:"Lock protection",exact:true}).click();
      await expect(pages[observer].getByRole("heading",{name:"Confess or stay silent?",exact:true})).toBeVisible({timeout:9500});
      if(scenario==="town-victory"){
        const witchView=pages[witch];
        await witchView.getByRole("button",{name:/^Tryal \d+: Witch$/}).click();
        await witchView.getByRole("button",{name:"Confess with selected Tryal",exact:true}).click();
        await expect(pages[target].getByText(new RegExp(`${names[witch]} confessed`))).toHaveCount(0);
        for(const p of pages){
          await expect(p.getByRole("heading",{name:"The town wins",exact:true})).toBeVisible({timeout:9000});
          await expect(p.getByRole("status").getByText("Every Witch Tryal was revealed.",{exact:true})).toBeVisible();
          await expect(p.getByRole("button",{name:/Continue to Day/})).toHaveCount(0);
        }
        if(process.env.ASHEN_CAPTURE==="1")
          await host.screenshot({path:info.outputPath("town-victory.png"),fullPage:false});
        return;
      }
      await pages[observer].getByRole("button",{name:"Tryal 1: Not a Witch",exact:true}).click();
      await pages[observer].getByRole("button",{name:"Confess with selected Tryal",exact:true}).click();
      await expect(pages[target].getByText(new RegExp(`${names[observer]} confessed`))).toHaveCount(0);
      await pages[target].getByRole("button",{name:"Stay silent",exact:true}).click();
      const expected=save?`${names[target]} survived: Guard protection stopped the attack.`:
                          `${names[target]} was eliminated. Their remaining Tryals are revealed.`;
      await expect(host.getByRole("heading",{name:"The bell rings",exact:true})).toBeVisible({timeout:9000});
      for(const p of pages) await expect(p.getByRole("status").getByText(expected,{exact:true})).toBeVisible();
      if(process.env.ASHEN_CAPTURE==="1"&&save)
        await pages[1].screenshot({path:info.outputPath("morning-result.png"),fullPage:false});
      await host.getByRole("button",{name:"Continue to Day 2",exact:true}).click();
      await expect(pages[first].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
      await expect(host.getByText("Day 2 begins.",{exact:true})).toBeVisible();
    }finally{
      await Promise.all(contexts.map(c=>c.close()));
    }
  });
}
