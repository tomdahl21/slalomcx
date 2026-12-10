import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const openAs = async (page: Page, persona: string) => {
  await page.goto("/");
  await page.evaluate((p) => {
    localStorage.clear();
    localStorage.setItem("slalomcx.persona", p);
  }, persona);
  await page.goto("/invite");
};

test("a curator invites someone, sees them in the list, and cancels", async ({ page }) => {
  await openAs(page, "curator:p19");
  await expect(page.getByRole("heading", { name: "Invite people" })).toBeFocused();
  await expect(page.getByText("This build doesn't send email.")).toBeVisible();
  await expect(page.getByText("Nobody yet.")).toBeVisible();

  // Nothing chosen under "What they do" yet: it says so, and saves nothing.
  await page.getByLabel("Name").fill("Ada Lindqvist");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Job title").fill("Senior consultant");
  await page.getByLabel("Office").fill("Chicago");
  await page.getByRole("button", { name: "Save invite" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose at least one thing they do.");

  await page.getByLabel("Research").check();
  await page.getByRole("button", { name: "Save invite" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Invite saved" })).toHaveText(
    "Invite saved for Ada Lindqvist.",
  );
  await expect(page.getByLabel("Name")).toHaveValue("");
  const row = page.locator(".invite-row").filter({ hasText: "ada@example.com" });
  await expect(row).toContainText("Invited");

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  // Still there after a reload: this build keeps invites in the browser.
  await page.reload();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Cancel" }).click();
  await row.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Nobody yet.")).toBeVisible();
});

test("members and visitors can't invite", async ({ page }) => {
  await openAs(page, "member:p02");
  await expect(page.getByText("Only curators and admins can invite people.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await openAs(page, "anonymous");
  await expect(page.getByText("Only curators and admins can invite people.")).toBeVisible();
});

test("staff find the invite page from the Floor", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "The account bar is hidden on narrow screens.");
  await openAs(page, "curator:p19");
  await page.goto("/");
  await page.getByRole("link", { name: "Invite people" }).click();
  await expect(page).toHaveURL(/\/invite$/);
});
