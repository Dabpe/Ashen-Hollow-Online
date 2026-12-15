import {enterDawn} from "./setup-flow";
import {test, expect, devices} from "@playwright/test";

test("phone discard inspector groups the same card and updates only after a Tryal is revealed", async ({browser,baseURL})=>{
  const names=["Reed","Fern","Moss","Hazel"];
  const contexts=await Promise.all(names.map((_,i)=>browser.newContext(i===1?{...devices["iPhone 13"],baseURL}:{baseURL})));
  const pages=await Promise.all(contexts.map(ctx=>ctx.newPage()));
  const [host,phone]=pages;
  try{
    await host.goto("/");
    await host.getByLabel("Display name").fill(names[0]);
    await host.getByRole("button",{name:"Host a table"}).click();
    const room=(await host.locator(".room-label b").innerText()).trim();
    await host.getByLabel("Playtest mode").selectOption("match");
    for(let i=1;i<4;i++){
      await pages[i].goto(`/?room=${room}`);
      await pages[i].getByLabel("Display name").fill(names[i]);
      await pages[i].getByRole("button",{name:"Join table"}).click();
      await expect(host.getByText(`${names[i]} took a seat.`,{exact:true})).toBeVisible();
    }
    await host.getByRole("button",{name:"Start character selection"}).click();
    await enterDawn(pages);
    await pages[3].getByRole("button",{name:"Place by Reed",exact:true}).click();
    await pages[3].getByRole("button",{name:"Lock Black Cat placement"}).click();
    await expect(host.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible({timeout:10000});
    await phone.getByRole("button",{name:"Inspect discard pile: 0 cards"}).tap();
    const pile=phone.getByRole("dialog",{name:"Discard pile"});
    await expect(pile.getByText("The pile is empty.")).toBeVisible();
    for(const card of ["Evidence","Evidence","Accusation"]){
      await host.getByRole("button",{name:`Inspect ${card}`,exact:true}).first().click();
      await host.getByRole("dialog").getByRole("button",{name:"Choose a target"}).click();
      await host.getByRole("button",{name:"Select Fern",exact:true}).click();
      await expect(pile.getByRole("status")).toContainText("0 cards");
      await host.getByRole("button",{name:"Confirm play"}).click();
    }
    await expect(host.getByRole("heading",{name:"Reveal a Tryal",exact:true})).toBeVisible();
    await expect(pile.getByRole("status")).toContainText("0 cards");
    await host.getByRole("button",{name:"Tryal 1",exact:true}).click();
    await host.getByRole("button",{name:"Reveal selected Tryal",exact:true}).click();
    await expect(pile.getByRole("status")).toContainText("3 cards");
    await expect(pile.getByTestId("discard-row")).toHaveCount(2);
    await expect(pile.getByTestId("discard-row").filter({hasText:"Evidence"})).toContainText("×2");
    await expect(pile.getByTestId("discard-row").filter({hasText:"Accusation"})).toContainText("×1");
    await expect(host.getByRole("button",{name:"Inspect discard pile: 3 cards"})).toBeVisible();
    await pile.getByRole("button",{name:"Close discard pile"}).tap();
    await expect(pile).toHaveCount(0);
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
});
