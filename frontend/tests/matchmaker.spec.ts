import {enterDawn} from "./setup-flow";
import {test,expect} from "@playwright/test";

test("Matchmaker stages two seats before confirming to the public table",async({browser,baseURL})=>{
  const contexts=await Promise.all(Array.from({length:4},()=>browser.newContext({baseURL})));
  try{
    const p=await Promise.all(contexts.map(c=>c.newPage()));
    const names=["Reed","Juniper","Alder","Willow"];
    let room="";
    for(const [i,page] of p.entries()){
      await page.goto(i ? `/?room=${room}` : "/");
      await page.getByLabel("Display name").fill(names[i]);
      await page.getByRole("button",{name:i?"Join table":"Host a table",exact:true}).click();
      if(!i)room=await page.locator(".room-label b").innerText();
      await expect(page.getByText(`Your seat: ${names[i]}`,{exact:true})).toBeVisible();
    }
    await p[0].getByRole("button",{name:"Start character selection"}).click();
    await enterDawn(p);
    await p[3].getByRole("button",{name:"Place by Reed",exact:true}).click();
    await p[3].getByRole("button",{name:"Lock Black Cat placement"}).click();
    await expect(p[0].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
    await p[0].getByRole("button",{name:"Inspect Matchmaker",exact:true}).click();
    await p[0].getByRole("button",{name:"Choose a target",exact:true}).click();
    await p[0].getByRole("button",{name:"Link Juniper",exact:true}).click();
    await p[0].getByRole("button",{name:"Link with Alder",exact:true}).click();
    await expect(p[3].getByRole("button",{name:"Matchmaker",exact:true})).toHaveCount(0);
    await p[0].getByRole("button",{name:"Confirm play",exact:true}).click();
    const marker=p[3].getByTestId("seat-1").getByRole("button",{name:"Matchmaker",exact:true});
    await marker.click();
    await expect(p[3].getByRole("dialog").getByText("Linked to Alder.",{exact:true})).toBeVisible();
    await expect(p[2].getByTestId("seat-2").getByRole("button",{name:"Matchmaker",exact:true})).toBeVisible();
  }finally{await Promise.all(contexts.map(c=>c.close()));}
});
