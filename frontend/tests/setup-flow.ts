import {expect, type Page} from "@playwright/test";

export function offers(page: Page) {
  return page.getByRole("dialog",{name:"Choose your character"}).getByRole("button",{name:/^Pick /});
}
export async function lockCharacter(page: Page, index = 0) {
  await expect(offers(page)).toHaveCount(2);
  await offers(page).nth(index).click();
  await page.getByRole("button",{name:"Lock character",exact:true}).click();
}
export async function readyRole(page: Page) {
  await expect(page.getByRole("dialog",{name:/^You are a (Villager|Witch|Guard)/})).toBeVisible();
  await page.getByRole("button",{name:"Continue to First Dawn",exact:true}).click();
}
export async function enterDawn(pages: Page[]) {
  await Promise.all(pages.map(p=>lockCharacter(p)));
  await Promise.all(pages.map(p=>readyRole(p)));
  await Promise.all(pages.map(p=>expect(p.getByRole("heading",{name:"The lanterns are low"})).toBeVisible()));
}
