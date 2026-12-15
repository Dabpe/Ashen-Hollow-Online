import { expect,test } from "@playwright/test";

test("approved felt, own skill, and keyboard card information in the playable table", async ({page},info) => {
  await page.goto("/");
  await page.getByLabel("Display name").fill("Reed");
  await page.getByRole("button",{name:"Host a table"}).click();
  await page.getByLabel("Playtest mode").selectOption("scripted");
  await page.getByRole("button",{name:"Start prototype"}).click();
  await expect(page.getByText("The Clearing",{exact:true})).toBeVisible();
  const skill=page.getByRole("button",{name:"View your skill",exact:true});
  await skill.focus();
  await expect(skill.getByRole("tooltip")).toContainText("Quiet Lantern");
  await expect(skill.locator("svg")).toBeVisible();
  await skill.press("Enter");
  await expect(page.getByRole("dialog").getByText("Quiet Lantern",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Close player profile"}).click();
  const evidence=page.getByRole("button",{name:"Inspect Evidence",exact:true});
  await evidence.focus();
  await expect(evidence.getByRole("tooltip")).toContainText("Add 3 accusations.");
  await evidence.press("Enter");
  await expect(page.getByRole("dialog",{name:"Evidence",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Close card"}).click();
  await expect(page.getByTestId("seat-1").locator(".tryal-tally")).toHaveAttribute("aria-label",/Tryals revealed; 2 hidden/);
  if (process.env.ASHEN_CAPTURE==="1"){
    await page.locator(".forest-clearing").screenshot({path:info.outputPath("approved-live-table.png"),animations:"disabled"});
    await page.locator(".private-spread").screenshot({path:info.outputPath("approved-live-hand.png"),animations:"disabled"});
  }
});
