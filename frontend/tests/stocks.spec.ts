import {enterDawn} from "./setup-flow";
import {test, expect} from "@playwright/test";

test("two face-up Stocks skip exactly two of Pip’s turns and count down publicly", async ({browser,baseURL})=>{
  const names=["Reed","Pip","Moss","Hazel"];
  const contexts=await Promise.all(names.map(()=>browser.newContext({baseURL})));
  const pages=await Promise.all(contexts.map(ctx=>ctx.newPage()));
  try{
    await pages[0].goto("/");
    await pages[0].getByLabel("Display name").fill(names[0]);
    await pages[0].getByRole("button",{name:"Host a table"}).click();
    const room=(await pages[0].locator(".room-label b").innerText()).trim();
    await pages[0].getByLabel("Playtest mode").selectOption("match");
    for(let i=1;i<4;i++){
      await pages[i].goto(`/?room=${room}`);
      await pages[i].getByLabel("Display name").fill(names[i]);
      await pages[i].getByRole("button",{name:"Join table"}).click();
      await expect(pages[0].getByText(`${names[i]} took a seat.`,{exact:true})).toBeVisible();
    }
    await pages[0].getByRole("button",{name:"Start character selection"}).click();
    await enterDawn(pages);
    await pages[3].getByRole("button",{name:"Place by Reed",exact:true}).click();
    await pages[3].getByRole("button",{name:"Lock Black Cat placement"}).click();
    await expect(pages[0].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
    const counts=pages.map(p=>p.getByTestId("seat-1").getByTestId("stocks-count"));
    for(let i=1;i<=2;i++){
      await pages[0].getByRole("button",{name:"Inspect Stocks",exact:true}).first().click();
      await pages[0].getByRole("dialog").getByRole("button",{name:"Choose a target"}).click();
      await pages[0].getByRole("button",{name:"Select Pip",exact:true}).click();
      if(i===1)await expect(counts[1]).toHaveCount(0);
      await pages[0].getByRole("button",{name:"Confirm play"}).click();
      await expect(counts[1]).toContainText(`×${i}`);
    }
    await pages[0].getByRole("button",{name:"End turn",exact:true}).click();
    const draw=async(i:number)=>{
      await expect(pages[i].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
      await pages[i].getByRole("button",{name:"Draw 2 and end",exact:true}).click();
    };
    for(const badge of counts)await expect(badge).toContainText("×1");
    await expect(pages[1].getByRole("heading",{name:"Moss’s turn",exact:true})).toBeVisible();
    for(const i of [2,3,0])await draw(i);
    for(const badge of counts)await expect(badge).toHaveCount(0);
    await expect(pages[1].getByRole("heading",{name:"Moss’s turn",exact:true})).toBeVisible();
    for(const i of [2,3,0])await draw(i);
    await expect(pages[1].getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
  }finally{
    await Promise.all(contexts.map(ctx=>ctx.close()));
  }
});
