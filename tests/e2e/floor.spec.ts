import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const frameName = (page: Page) => page.locator(".frame-name");
const activePanel = (page: Page) => page.locator('.slot[data-active="true"]');
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) <= 640;
/** Wait until the Floor has loaded its people. */
const ready = (page: Page) => expect(page.locator(".frame")).toBeVisible();
/** Ambient motion keeps elements gently moving, which Playwright won't click. Test interactions on the still version. */
const still = (page: Page) => page.emulateMedia({ reducedMotion: "reduce" });

test("landing asks the question and shows a mark for each published person", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Why is customer experience design special at Slalom?",
  );
  await expect(page.locator(".mark")).toHaveCount(22);
  await expect(page.getByRole("img", { name: "Slalom" })).toBeVisible();
});

test("arrow keys travel between people and the URL follows", async ({ page }) => {
  test.skip(isMobile(page), "keyboard travel is a desktop path");
  await page.goto("/");
  await ready(page);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/people\/[a-z0-9-]+$/);
  const first = await frameName(page).textContent();
  await page.keyboard.press("ArrowRight");
  await expect(frameName(page)).not.toHaveText(first ?? "");
  await page.keyboard.press("Home");
  await expect(page).toHaveURL(/\/$/);
});

test("the frame's next button moves to the next person", async ({ page }) => {
  await still(page);
  await page.goto("/people/chen-siyuan");
  await expect(frameName(page)).toContainText("Chen Siyuan");
  const next = page.locator(".corner.br button").last();
  const label = (await next.getAttribute("aria-label"))!.replace("Next: ", "");
  await next.click();
  await expect(frameName(page)).toContainText(label);
});

test("deep links land on the right person, and drafts aren't reachable by visitors", async ({ page }) => {
  await page.goto("/people/wren-halvorsen-ortiz");
  await expect(frameName(page)).toContainText("Wren Halvorsen-Ortiz");
  await expect(activePanel(page)).toHaveAttribute("aria-label", /Wren Halvorsen-Ortiz/);
  await page.goto("/people/corinne-batiste");
  await expect(frameName(page)).toHaveCount(0); // falls back to the landing
});

test("a curator persona sees all 24", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("slalomcx.persona", "curator:p19"));
  await page.goto("/");
  await expect(page.locator(".mark")).toHaveCount(24);
});

test("work cards turn over to show why, and collaborators link across the Floor", async ({ page }) => {
  await still(page);
  await page.goto("/people/rosalind-achterberg");
  const card = activePanel(page).getByRole("article", { name: "The night shift at a hospital pharmacy" });
  await card.getByRole("button", { name: /Why I.m proud of it/ }).click();
  await expect(card).toHaveClass(/is-flipped/);
  await card.getByRole("button", { name: /Wren Halvorsen-Ortiz/ }).click();
  await expect(frameName(page)).toContainText("Wren Halvorsen-Ortiz");
});

test("internal work stays off a visitor's screen", async ({ page }) => {
  await page.goto("/people/rosalind-achterberg");
  await expect(activePanel(page).getByText("Claims intake for a mid-size insurer")).toHaveCount(0);
  await expect(activePanel(page).getByRole("heading", { name: "Library card in four minutes" })).toBeVisible();
});

test("the map filters by dimming, not removing", async ({ page }) => {
  await still(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Everyone/ }).click();
  const dialog = page.getByRole("dialog", { name: "Everyone" });
  await dialog.getByRole("button", { name: "Accessibility", exact: true }).click();
  await expect(dialog.locator(".map-tile")).toHaveCount(22);
  await expect(dialog.locator(".map-tile.is-dim").first()).toBeVisible();
  await expect(dialog.locator(".map-tile:not(.is-dim)")).toHaveCount(4); // the fifth accessibility person is a draft
  await dialog.locator(".map-tile:not(.is-dim)").first().click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/people\//);
});

test("reduced motion turns everything still and keeps it usable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/people/chen-siyuan");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  await expect(activePanel(page).getByRole("button", { name: "Show second" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause motion" })).toHaveCount(0);
});

test("visitors can pause motion", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Pause motion" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  await page.getByRole("button", { name: "Play motion" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "on");
});

for (const path of ["/", "/people/chen-siyuan", "/people/rosalind-achterberg", "/people/dimitra-kalogeraki"]) {
  test(`no axe violations on ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // judge the settled state, not mid-animation
    await page.goto(path);
    await page.waitForTimeout(400);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(
      results.violations.map(
        (v) =>
          `${v.id}: ${v.nodes
            .map((n) => n.target.join(" "))
            .slice(0, 3)
            .join(" | ")} ${v.nodes[0]?.failureSummary ?? ""}`,
      ),
    ).toEqual([]);
  });
}
