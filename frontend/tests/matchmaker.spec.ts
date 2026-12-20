import {enterDawn} from "./setup-flow";
import {devices,test,expect,type Locator} from "@playwright/test";

for(const phone of [false,true]) {
  test(`Matchmaker guides from a first ${phone ? "touch" : "mouse"} drop to a private second pick and confirmation`,async({browser,baseURL},info)=>{
    const contexts=await Promise.all(Array.from({length:4},(_,i)=>browser.newContext(
      i===0 && phone ? {...devices["iPhone 13"],viewport:{width:390,height:760},baseURL} :
        {viewport:{width:1250,height:940},baseURL})));
    try{
      const p=await Promise.all(contexts.map(c=>c.newPage()));
      const names=["Reed","Juniper","Alder","Willow"];
      const owner=p[0], observer=p[3];
      let room="";
      for(const [i,page] of p.entries()){
        await page.goto(i ? `/?room=${room}` : "/");
        await page.getByLabel("Display name").fill(names[i]);
        await page.getByRole("button",{name:i?"Join table":"Host a table",exact:true}).click();
        if(!i)room=await page.locator(".room-label b").innerText();
        await expect(page.getByText(`Your seat: ${names[i]}`,{exact:true})).toBeVisible();
      }
      await owner.getByRole("button",{name:"Start character selection"}).click();
      await enterDawn(p);
      await observer.getByRole("button",{name:"Place by Reed",exact:true}).click();
      await observer.getByRole("button",{name:"Lock Black Cat placement"}).click();
      await observer.getByRole("button",{name:"End turn",exact:true}).click();
      await expect(owner.getByRole("heading",{name:"Your turn",exact:true})).toBeVisible();
      const midpoint = async (el: Locator) => {
        const b=await el.boundingBox();
        if(!b) throw Error("Cannot locate card or portrait");
        return {x:b.x+b.width/2,y:b.y+b.height/2};
      };
      const card=owner.getByRole("button",{name:"Inspect Matchmaker",exact:true});
      const stage=owner.locator(".forest-clearing");
      if (phone) {
        const initial=await midpoint(card);
        await owner.evaluate(y=>window.scrollBy(0,Math.max(0,y-window.innerHeight*.87)),initial.y);
      } else {
        await card.scrollIntoViewIfNeeded();
      }
      const a=await midpoint(card);
      const b=await midpoint(owner.getByTestId("seat-1").locator(".seat-anchor"));
      expect(a.y).toBeLessThan(await owner.evaluate(()=>innerHeight));
      expect(b.y).toBeGreaterThan(0);
      if(phone) {
        const session=await contexts[0].newCDPSession(owner);
        const t=(x:number,y:number)=>[{x,y,id:1}];
        await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:t(a.x,a.y)});
        for(let i=1;i<=12;i++) await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:t(a.x+(b.x-a.x)*i/12,a.y+(b.y-a.y)*i/12)});
        await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      }else{
        await owner.mouse.move(a.x,a.y); await owner.mouse.down();
        await owner.mouse.move(b.x,b.y,{steps:12}); await owner.mouse.up();
      }
      const guide=owner.getByRole("region",{name:"Matchmaker placement"});
      await expect(guide.getByText("Choose a second player",{exact:true})).toBeVisible();
      await expect(guide.getByText(/First: Juniper/)).toBeVisible();
      await expect(owner.getByTestId("seat-1")).toHaveAttribute("data-link-step","1");
      await expect(stage.locator("[data-link-eligible]")).toHaveCount(2);
      await expect(owner.getByRole("button",{name:"Choose Juniper as second Matchmaker player",exact:true})).toHaveCount(0);
      await expect(guide.getByRole("button",{name:"Confirm link",exact:true})).toHaveCount(0);
      await expect(observer.getByRole("region",{name:"Matchmaker placement"})).toHaveCount(0);
      if(phone && process.env.ASHEN_CAPTURE==="1")
        await owner.screenshot({path:info.outputPath("matchmaker-second-step.png"),animations:"disabled"});
      await expect(owner.getByRole("button",{name:"Draw 2 and end",exact:true})).toHaveCount(0);
      if(!phone) {
        await guide.getByRole("button",{name:"Change first",exact:true}).click();
        await expect(guide.getByText("Choose the first player",{exact:true})).toBeVisible();
        await expect(owner.getByTestId("seat-1")).not.toHaveAttribute("data-link-step","1");
        await owner.getByRole("button",{name:"Choose Juniper as first Matchmaker player",exact:true}).click();
        await expect(guide.getByText("Choose a second player",{exact:true})).toBeVisible();
      }
      const partner=owner.getByRole("button",{name:"Choose Alder as second Matchmaker player",exact:true});
      if(phone) await partner.tap(); else await partner.click();
      await expect(guide.getByText("Link Juniper and Alder?",{exact:true})).toBeVisible();
      await expect(owner.getByTestId("seat-2")).toHaveAttribute("data-link-step","2");
      await expect(observer.getByRole("button",{name:"Matchmaker",exact:true})).toHaveCount(0);
      if(phone) await guide.getByRole("button",{name:"Confirm link",exact:true}).tap();
      else await guide.getByRole("button",{name:"Confirm link",exact:true}).click();
      await expect(guide).toHaveCount(0);
      const marker=observer.getByTestId("seat-1").getByRole("button",{name:"Matchmaker",exact:true});
      await marker.click();
      await expect(observer.getByRole("dialog").getByText("Linked to Alder.",{exact:true})).toBeVisible();
      await expect(p[2].getByTestId("seat-2").getByRole("button",{name:"Matchmaker",exact:true})).toBeVisible();
      await expect(owner.getByRole("button",{name:"End turn",exact:true})).toBeEnabled();
    }finally{await Promise.all(contexts.map(c=>c.close()));}
  });
}
