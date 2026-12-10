import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

type Pos = { col: number; row: number; w: number; h: number };
const wrenStatement = (): Pos => {
  const spaces = JSON.parse(readFileSync("data/seed/spaces.json", "utf8")) as {
    personId: string;
    blocks: { type: string; pos?: Pos }[];
  }[];
  return spaces.find((s) => s.personId === "p07")!.blocks.find((b) => b.type === "statement")!.pos!;
};

/** A 1×1 PNG, so the upload path runs for real without a fixture file. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const as = async (page: Page, persona: string, path = "/people/jo-park") => {
  await page.goto("/");
  await page.evaluate((p) => localStorage.setItem("slalomcx.persona", p), persona);
  await page.goto(path);
  await expect(page.locator(".frame")).toBeVisible();
};
const status = (page: Page) => page.getByTestId("save-status");
const send = (page: Page) => page.getByTestId("send");

/** A described photo no curator has seen yet, so the update goes to review. */
const addCheckedPhoto = async (page: Page) => {
  await page.locator('input[type="file"][aria-label="Photos"]').setInputFiles({
    name: "desk.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByLabel("Describe it for someone who can't see it").fill("A small square");
  await expect(status(page)).toHaveText("Saved");
  await expect(send(page)).toHaveText("Send for review");
};
const tray = (page: Page) => page.getByRole("toolbar", { name: "Add a block" });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
});

test("Jo edits, sends for review, a curator publishes, and visitors see it", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) <= 640, "the full loop runs once, at desktop width");
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();

  // Add a statement and say something.
  await tray(page).getByRole("button", { name: "Statement" }).click();
  const text = page.getByLabel("What you'd say out loud");
  await text.fill("I map the parts of a service nobody owns.");
  await expect(status(page)).toHaveText("Saved");

  // The draft survives a reload. Jo sees it, marked, and visitors still see the published panel.
  await page.reload();
  await expect(page.getByTestId("not-live")).toContainText("Not live yet");
  await expect(page.locator(".slot[data-active='true']")).toContainText("nobody owns");
  await as(page, "anonymous");
  await expect(page.locator(".slot[data-active='true']")).not.toContainText("nobody owns");
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await expect(status(page)).toHaveText("Draft restored");
  await expect(page.locator(".slot[data-active='true']")).toContainText("nobody owns");
  // Words alone could go live now. A new photo needs a curator.
  await expect(send(page)).toHaveText("Publish");

  // A photo without a description can't be sent.
  await page.locator('input[type="file"][aria-label="Photos"]').setInputFiles({
    name: "desk.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(page.getByText("Describe it for someone who can't see it")).toBeVisible();
  await expect(send(page)).toHaveText("Send for review");
  await expect(page.getByText("A curator checks new images or video first.")).toBeVisible();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "needs alt text" })).toBeVisible();
  await page.getByLabel("Describe it for someone who can't see it").fill("A small square standing in for my desk");
  await expect(status(page)).toHaveText("Saved");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(status(page)).toContainText("Sent. A curator will look at it.");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("not-live")).toContainText("Waiting for a curator");

  // A visitor still sees the old panel.
  await as(page, "anonymous");
  await expect(page.locator(".slot[data-active='true']")).not.toContainText("nobody owns");

  // The curator reviews and publishes.
  await as(page, "curator:p19");
  await page.getByRole("button", { name: "Review changes" }).click();
  await expect(page.getByRole("heading", { name: "Jo Park sent changes" })).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Review changes" })).toHaveCount(0);

  // Now visitors see it.
  await as(page, "anonymous");
  await expect(page.locator(".slot[data-active='true']")).toContainText("nobody owns");
  await expect(
    page.locator(".slot[data-active='true'] img[alt='A small square standing in for my desk']"),
  ).toBeVisible();
});

test("an update with nothing new goes live straight away", async ({ page }) => {
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await tray(page).getByRole("button", { name: "Currently" }).click();
  await page.getByLabel("Currently", { exact: true }).fill("Reading about bus timetables.");
  await expect(status(page)).toHaveText("Saved");
  await expect(send(page)).toHaveText("Publish");
  await send(page).click();
  await expect(status(page)).toHaveText("Published. It's live now.");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("not-live")).toHaveCount(0);
  await expect(page.locator(".slot[data-active='true']")).toContainText("bus timetables");

  await as(page, "anonymous");
  await expect(page.locator(".slot[data-active='true']")).toContainText("bus timetables");
});

test("a curator can send changes back with a note, and Jo sees it", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1440) <= 640, "desktop path");
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await addCheckedPhoto(page);
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(status(page)).toContainText("Sent.");

  await as(page, "curator:p19");
  await page.getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("button", { name: "Request changes" }).click();
  await page.getByLabel("What should Jo change?").fill("Say what you're reading.");
  await page.getByRole("button", { name: "Send notes" }).click();

  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await expect(
    page.getByText("A few notes from Gus Abernathy. Nothing is wrong, they just want it right."),
  ).toBeVisible();
  await expect(page.getByText("Say what you're reading.")).toBeVisible();
});

test("an accent that fails contrast can't be saved, and Fix it for me fixes it", async ({ page }) => {
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await page.getByRole("tab", { name: "Theme" }).click();
  await page.getByLabel("Accent color").fill("#ffee00");
  await expect(page.getByRole("alert").filter({ hasText: "won't save" })).toBeVisible();
  await page.getByRole("button", { name: "Fix it for me" }).click();
  await expect(page.getByText(/Readable\.$/)).toBeVisible();
});

test("only the owner gets an edit button", async ({ page }) => {
  await as(page, "member:p02", "/people/chen-siyuan");
  await expect(page.getByRole("button", { name: "Edit my space" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "My space" })).toBeVisible();
  await as(page, "anonymous");
  await expect(page.getByRole("button", { name: /Edit my space|My space/ })).toHaveCount(0);
});

test("edit mode has no automatically detectable accessibility issues", async ({ page }) => {
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await tray(page).getByRole("button", { name: "Ask me about" }).click();
  await expect(page.locator(".drawer")).toBeVisible();
  const results = await new AxeBuilder({ page }).include(".drawer").include(".frame").analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

const desktopOnly = (page: Page) =>
  test.skip((page.viewportSize()?.width ?? 1440) <= 640, "pointer and full-loop paths run at desktop width");
const draftOf = (page: Page, personId: string) =>
  page.evaluate((id) => {
    const o = JSON.parse(localStorage.getItem("slalomcx.local.v1") ?? "{}");
    return (o.drafts ?? []).find((d: { personId: string }) => d.personId === id);
  }, personId);

test("a new joiner goes from nothing to a submitted panel with the guide", async ({ page }) => {
  desktopOnly(page);
  await as(page, "member:p25", "/people/noor-castellanos");
  await expect(page.locator(".slot[data-active='true']")).toContainText("Nothing here yet. Add a block.");
  await page.getByRole("button", { name: "Edit my space" }).click();
  const drawer = page.locator(".drawer");
  await expect(drawer.getByRole("heading", { name: "You" })).toBeVisible();
  await page.getByLabel("Office", { exact: true }).fill("Chicago");
  await page.getByLabel("My office").uncheck();
  await drawer.getByRole("button", { name: "Next" }).click();

  await expect(drawer.getByRole("heading", { name: "Pick a starter" })).toBeVisible();
  await drawer.getByRole("button", { name: /Gallery/ }).click();
  await drawer.getByRole("button", { name: "Next" }).click();

  await page.getByLabel("One line you'd say out loud").fill("I make waiting rooms less awful.");
  await page
    .getByLabel(/Your answer to: Describe a day/)
    .fill("I sat in a clinic lobby for a whole day and nobody asked why.");
  await page.getByLabel(/Your answer to: What's hard here/).fill("Learning which meetings matter.");
  await drawer.getByRole("button", { name: "Next" }).click();

  await page.getByLabel("Title").fill("Clinic intake, rebuilt");
  await page.getByLabel("Your role").fill("Service designer");
  await page.getByLabel("What changed because of it").fill("Check-in went from twenty minutes to six.");
  await page.getByLabel("Why you're proud of it").fill("The front desk staff designed half of it.");
  await page.getByLabel("Yes, without the client's name").check();
  await page.getByLabel("How to describe the client").fill("A regional hospital");
  await page.getByRole("button", { name: "Add to my space" }).click();

  await expect(drawer.getByRole("heading", { name: "Look and send" })).toBeVisible();
  await drawer.getByRole("button", { name: "Send for review" }).click();
  await expect(drawer.getByText("Sent. A curator will look at it.")).toBeVisible();
  const d = await draftOf(page, "p25");
  expect(d.state).toBe("in_review");
  expect(d.blocks.map((b: { type: string }) => b.type)).toEqual(["statement", "whyHere", "whyHere", "work"]);

  // The curator finds it, even though Noor has never been published.
  await as(page, "curator:p19", "/people/noor-castellanos");
  await expect(page.getByRole("button", { name: "Review changes" })).toBeVisible();
});

test("undo and redo step back through changes", async ({ page }) => {
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await tray(page).getByRole("button", { name: "Currently" }).click();
  await tray(page).getByRole("button", { name: "Ask me about" }).click();
  const panel = page.locator(".slot[data-active='true']");
  await expect(panel.locator("[data-block='askMe']")).toHaveCount(1);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("ControlOrMeta+z");
  await expect(panel.locator("[data-block='askMe']")).toHaveCount(0);
  await expect(panel.locator("[data-block='currently']")).toHaveCount(1);
  await tray(page).getByRole("button", { name: "Undo" }).click();
  await expect(panel.locator("[data-block='currently']")).toHaveCount(0);
  await tray(page).getByRole("button", { name: "Redo" }).click();
  await expect(panel.locator("[data-block='currently']")).toHaveCount(1);
});

test("blocks reorder by drag in a stack, and by Alt and arrows", async ({ page }) => {
  desktopOnly(page);
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await tray(page).getByRole("button", { name: "Currently" }).click();
  await tray(page).getByRole("button", { name: "Ask me about" }).click();
  const order = () =>
    page
      .locator(".panel.is-editing .block-shell")
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.block));
  await expect.poll(order).toEqual(["statement", "currently", "askMe"]);

  // Drag Ask me about onto the statement.
  const from = await page.locator("[data-block='askMe'] .edit-hit").boundingBox();
  const to = await page.locator("[data-block='statement'] .edit-hit").boundingBox();
  await page.mouse.move(from!.x + 20, from!.y + 20);
  await page.mouse.down();
  await page.mouse.move(from!.x + 60, from!.y + 10, { steps: 4 });
  await page.mouse.move(to!.x + 40, to!.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect.poll(order).toEqual(["askMe", "statement", "currently"]);

  // Keyboard: Alt and arrow moves the focused block.
  await page.getByRole("button", { name: "Edit currently" }).focus();
  await page.keyboard.press("Alt+ArrowLeft");
  await expect.poll(order).toEqual(["askMe", "currently", "statement"]);
  await expect(page.getByRole("button", { name: "Edit currently" })).toBeFocused();
});

test("on a free layout, blocks move and resize on the grid with keys and the mouse", async ({ page }) => {
  desktopOnly(page);
  await as(page, "member:p07", "/people/wren-halvorsen-ortiz");
  await page.getByRole("button", { name: "Edit my space" }).click();
  const posOf = async () => {
    const d = await draftOf(page, "p07");
    return d?.blocks.find((b: { type: string }) => b.type === "statement")?.pos;
  };
  const start = wrenStatement();
  const hit = page.getByRole("button", { name: "Edit statement" }).first();
  await hit.click();
  await hit.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(status(page)).toHaveText("Saved");
  const after = await posOf();
  expect(after).toMatchObject({ col: start.col + 1, row: start.row, w: start.w, h: start.h + 1 });

  // Drag the resize corner two columns wider.
  const handle = await page.locator(".edit-resize").boundingBox();
  const grid = await page
    .locator(".panel.is-editing .block-shell")
    .first()
    .evaluate((el) => {
      const g = el.parentElement!;
      const cs = getComputedStyle(g);
      return (g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + parseFloat(cs.columnGap)) / 12;
    });
  await page.mouse.move(handle!.x + 10, handle!.y + 10);
  await page.mouse.down();
  await page.mouse.move(handle!.x + 10 + grid * 2, handle!.y + 10, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await posOf()).w).toBe(Math.min(12 - after.col, after.w + 2));
});

test("the focal point moves with the arrow keys", async ({ page }) => {
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await page
    .locator('input[type="file"][aria-label="Photos"]')
    .setInputFiles({ name: "desk.png", mimeType: "image/png", buffer: PNG });
  const focal = page.getByRole("button", { name: /Focal point, 50% across and 50% down/ });
  await focal.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("button", { name: /Focal point, 55% across and 45% down/ })).toBeVisible();
});

test("preview looks exactly like the published panel", async ({ page }) => {
  desktopOnly(page);
  await as(page, "member:p02");
  await page.getByRole("button", { name: "Edit my space" }).click();
  await addCheckedPhoto(page);
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(status(page)).toContainText("Sent.");
  await page.getByRole("button", { name: "See it as a visitor" }).click();
  await page.mouse.move(0, 0);
  const panel = page.locator(".slot[data-active='true'] .panel");
  const preview = await panel.screenshot({ animations: "disabled" });
  await page.getByRole("button", { name: "Back to editing" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await as(page, "curator:p19");
  await page.getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("button", { name: "Publish" }).click();
  await as(page, "anonymous");
  await page.mouse.move(0, 0);
  const published = await panel.screenshot({ animations: "disabled" });
  expect(published.equals(preview)).toBe(true);
});

test("the sign-in page explains itself in the dev build, and has no accessibility issues", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeFocused();
  await expect(page.getByText("This is the development build.")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole("link", { name: "Back to everyone", exact: true }).click();
  await expect(page.locator(".frame")).toBeVisible();
});
