import { chromium } from "playwright";
import engine from "@sparticuz/chromium";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (await engine.executablePath()),
  args: engine.args,
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  timezoneId: "America/Los_Angeles",
  hasTouch: true,
});
const errors = [];
page.setDefaultTimeout(3500);
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
const base = "http://127.0.0.1:4367";
const dir = process.env.SHOTS || "/tmp";
const wait = (ms) => page.waitForTimeout(ms);
const revisions = [
  {
    idea: "a",
    revision: 1,
    human: false,
    body: { title: "Ink study", status: "suggested" },
  },
];
for (const title of [
  "Colour study",
  "Studio morning",
  "Paint swatches",
  "Paper samples",
]) {
  revisions.push({
    idea: title.replaceAll(" ", ""),
    revision: 1,
    human: false,
    body: { title, status: "suggested" },
  });
}
let rejectHeart = false;
let rows = {},
  outage = false,
  owned = true;
await page.route("**/*.supabase.co/**", async (route) => {
  const req = route.request(),
    path = new URL(req.url()).pathname;
  if (outage) return route.abort();
  const json = (data) => route.fulfill({ json: data });
  if (path.includes("/auth/"))
    return json({
      access_token: "test.session.fixture",
      refresh_token: "test-only",
      user: { id: "fixture" },
      expires_in: 3600,
      token_type: "bearer",
    });
  if (path.endsWith("planner_owner")) return json(owned);
  if (path.endsWith("apply_changes")) {
    const { changes } = req.postDataJSON();
    for (const [id, value] of Object.entries(changes))
      rows[id] = { ...rows[id], ...value };
    return route.fulfill({ status: 204 });
  }
  if (path.endsWith("planner_items"))
    return json(Object.entries(rows).map(([id, body]) => ({ id, body })));
  if (path.endsWith("studio_members")) return json([{ user_id: "fixture" }]);
  if (path.endsWith("social_revisions")) return json(revisions);
  if (path.endsWith("social_edit")) {
    const { draft, expected, why, i } = req.postDataJSON();
    await wait(180);
    if (
      rejectHeart ||
      expected !== revisions.filter((r) => r.idea === i).length
    )
      return route.fulfill({ status: 403, json: { message: "Denied" } });
    revisions.push({
      idea: i,
      revision: expected + 1,
      human: true,
      reason: why,
      body: draft,
    });
    return json(expected + 1);
  }
  return json([]);
});
await page.route("**/api/social/refresh", async (route) => {
  if (route.request().postDataJSON().action === "ideas") {
    revisions.push({
      idea: "fresh",
      human: false,
      revision: 1,
      body: { title: "New palette", status: "suggested", rank: "-1000" },
    });
    return route.fulfill({ json: { count: 1, generated: 1 } });
  }
  return route.fulfill({ json: { connect: true } });
});
const btn = (name) => page.getByRole("button", { name, exact: true }).first();
const click = async (name) => btn(name).click();
const add = async (s) => {
  let q = page.getByLabel("New task");
  await q.fill(s);
  await q.press("Enter");
};
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await wait(120);
  await page.screenshot({ path: dir + "/" + name + ".png" });
};
const fit = async (w, h) => {
  await page.setViewportSize({ width: w, height: h });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
};
try {
  await page.clock.setFixedTime(new Date("2027-02-15T17:00:00Z"));
  await page.goto(base);
  await btn("Sign in").waitFor();
  await shot("login");
  await page.getByLabel("Email").fill("fixture@example.invalid");
  await page.getByLabel("Password").fill("test only simulated password");
  await click("Sign in");
  await page.getByText("A little room in the day.").waitFor();
  await shot("empty");
  const tasks = [
    "Sketch three ideas for the March print",
    "Pick up cream envelopes",
    "Send the new colorways to production",
    "Take a walk with Brendan",
    "Trace the pajama collar pattern",
  ];
  for (const t of tasks) await add(t);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".sync"));
  const vals = Object.values(rows);
  assert.equal(vals.length, 5);
  vals.forEach((a, i) => (a.cat = ["c2", "c4", "c1", "c0", "c3"][i]));
  vals[0].star = true;
  vals[0].sub = [
    { title: "ink", ok: true },
    { title: "scan", ok: false },
  ];
  vals[4].plan = "week";
  rows.post = {
    id: "post",
    title: "Mail print club orders",
    plan: "2027-02-17",
    cat: "c2",
    pos: 7000,
  };
  rows.done = {
    id: "done",
    title: "Pack lunch",
    plan: "2027-02-15",
    done: "2027-02-15",
    pos: 9000,
  };
  rows.later = { id: "later", title: "Learn to smock", plan: "", pos: 10000 };
  await page.reload();
  await btn(tasks[0]).waitFor();
  await page.getByText("1/2 steps").waitFor();
  await fit(390, 844);
  await shot("little-things-mobile");
  await fit(320, 640);
  await shot("small");
  await fit(1380, 960);
  await shot("little-things-desktop");
  await click("Next period");
  await page.locator('[data-date="2027-03-07"]').click();
  await click("Jump to today");
  const bucket = (k) => page.locator('[data-bucket="' + k + '"]');
  await bucket("day")
    .locator(".grip")
    .first()
    .dragTo(bucket("Missed").locator("header"));
  await bucket("Missed").getByText(tasks[0]).waitFor();
  await bucket("Missed")
    .locator(".grip")
    .dragTo(bucket("day").locator(".task").first());
  await bucket("day").getByText(tasks[0]).waitFor();

  await page.locator(".grip").first().dragTo(page.locator(".task").nth(1));
  await wait(120);
  assert.equal(await page.locator(".task").first().innerText(), tasks[1]);
  await page.locator(".grip").first().dragTo(page.locator(".task").nth(1));
  await wait(120);
  assert.equal(await page.locator(".task").first().innerText(), tasks[0]);
  await click(tasks[1]);
  await page.getByLabel("Edit title").fill("Pick up paper");
  await page.keyboard.press("Enter");
  await click("Complete Pick up paper");
  await click("Completed 2");
  await click("Reopen Pick up paper");
  await click("Reorder task");
  await click("Move down");
  assert.equal(
    await page.locator(".task").first().innerText(),
    "Pick up paper",
  );
  await click("Details for Pick up paper");
  await page.getByLabel("Repeat").selectOption("Weekly");
  await click("Save");
  await click("Complete Pick up paper");
  await click("Other dates 1");
  await click("Details for Pick up paper");
  assert.equal(await page.getByLabel("Planned").inputValue(), "2027-02-22");
  await page.getByLabel("Planned").fill("2027-02-15");
  await click("Save");
  await click("Details for Pick up paper");
  await click("Delete task");
  await click("Undo");
  await btn("Complete Pick up paper").waitFor();
  await page.keyboard.press("n");
  assert(
    await page
      .getByLabel("New task")
      .evaluate((e) => e === document.activeElement),
  );
  await add("A".repeat(230));
  await page.keyboard.press("Escape");
  await fit(320, 640);
  outage = true;
  await add("An offline thought");
  await page.keyboard.press("Escape");
  await wait(250);
  assert(await page.locator(".sync").count());
  await page.reload();
  await btn("An offline thought").waitFor();
  outage = false;
  await page.locator(".sync").click();
  await wait(450);
  assert(Object.values(rows).some((x) => x.title === "An offline thought"));
  await page.clock.setFixedTime(new Date("2027-02-16T08:01:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByRole("heading", { name: "Tuesday" }).waitFor();
  assert.equal(await btn("An offline thought").count(), 1);
  await page.getByText("Missed", { exact: false }).first().waitFor();
  await page.keyboard.press("/");
  await page.getByRole("searchbox").fill("paper");
  await fit(1440, 900);
  await click("Settings");
  await page.getByLabel("Display name").fill("Elle");
  await click("Save name & lists");
  await wait(400);
  await click("Today");
  await page.getByText("Elle’s planner").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await btn("An offline thought").waitFor();
  await page.context().setOffline(true);
  outage = true;
  await page.reload();
  await btn("An offline thought").waitFor();
  await page.context().setOffline(false);
  outage = false;
  await fit(390, 844);
  await page.getByLabel("New task").tap();
  await page.locator(".picks").getByText("Tomorrow").tap();
  await page.getByLabel("New task").fill("Post a letter");
  await btn("Add task").tap();
  await wait(350);
  await page.locator(".sync").waitFor({ state: "hidden", timeout: 16000 });
  assert(
    Object.values(rows).some(
      (t) => t.title === "Post a letter" && t.plan === "2027-02-17",
    ),
  );
  await page.keyboard.press("Escape");
  await btn("An offline thought").scrollIntoViewIfNeeded();
  const box = await btn("An offline thought").boundingBox();
  const cdp = await page.context().newCDPSession(page);
  for (let [type, x] of [
    ["touchStart", 220],
    ["touchMove", 170],
    ["touchMove", 110],
    ["touchEnd", 0],
  ]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y: box.y + 10 }] : [],
    });
    await wait(65);
  }
  await wait(230);
  await page.locator(".sync").waitFor({ state: "hidden", timeout: 16000 });
  assert(
    Object.values(rows).some(
      (t) => t.title === "An offline thought" && t.deleted,
    ),
  );
  await click("Undo");
  await btn("An offline thought").waitFor();
  await click("Menu");
  await click("Social");
  rejectHeart = true;
  await click("Save");
  assert.equal(await btn("Unsave").getAttribute("aria-busy"), "true");
  await page.getByRole("alert").waitFor();
  rejectHeart = false;
  await click("Save");
  const queue = page.locator(".priorityGrid");
  await queue.getByText("Paint swatches").waitFor();
  assert.equal(await queue.getByText("Ink study").count(), 0);
  await page.getByText(/suggest more ideas/).waitFor();
  await click("Skip");
  await queue.getByText("Paper samples").waitFor();
  await page.getByText(/suggest fewer ideas/).waitFor();
  await shot("social-decisions");
  await page.reload();
  await click("Skipped");
  await page.getByText("Colour study").waitFor();
  assert.equal(await page.getByLabel("Why skip?").inputValue(), "Not my style");
  await click("Saved Ideas");
  await page.getByText("Ink study").waitFor();
  await page
    .locator(".actions")
    .getByRole("button", { name: "Made", exact: true })
    .click();
  await btn("Restore").waitFor();
  await click("Unsave");
  await page.locator(".love").waitFor({ state: "hidden" });
  await click("Reload ideas");
  await queue.getByText("New palette").waitFor();
  await page.getByRole("link", { name: "Insights" }).click();
  await click("Reload Metricool");
  await btn("Connect Metricool ↗").waitFor();
  await click("Menu");
  await click("Projects");
  await click("＋ New project");
  await page.locator("[name=name]").fill("Sample book");
  await click("Save project");
  const stage = page.getByRole("group", {
    name: "Choose stage for Sample book",
  });
  const chooseStage = async (name) =>
    stage.getByRole("button", { name, exact: true }).click();
  const stageButton = btn("Stage for Sample book");
  await chooseStage("Quoted");
  page.once("dialog", (d) => d.dismiss());
  await chooseStage("Working");
  assert.equal(
    await stage
      .getByRole("button", { name: "Quoted", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await chooseStage("Deposit paid");
  await chooseStage("Round one review");
  await page.locator("[name=task]").fill("Test inks");
  await page.locator("[name=day]").fill("2027-02-15");
  await click("Add");
  await click("note");
  await page.locator("[name=note]").fill("Compare warm greys");
  await click("Save note");
  await click("image");
  await page.locator("[name=image]").setInputFiles("public/icon-192.png");
  await click("Save image");
  await page.locator(".pins img").waitFor();
  await page.getByText("Budget & expenses").click();
  await click("expense");
  await page.locator("[name=item]").fill("Paper");
  await page.locator("[name=cost]").fill("13.50");
  await click("Save expense");
  await page.getByText(/Spent 13.50/).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot("project");
  await fit(360, 800);
  await click("Menu");
  await click("Today");
  await click("Complete Test inks");
  await fit(1280, 800);
  await click("Projects");
  await click("All");
  assert.match(await stageButton.innerText(), /Round one review/i);
  await shot("stage-view");
  await click("Stage columns");
  await shot("stage-board");
  await page
    .getByLabel("Move Sample book")
    .dragTo(page.locator('[data-lane="Revisions"] h2'));
  assert.match(await stageButton.innerText(), /Revisions/i);
  await stageButton.click();
  await chooseStage("Invoice paid");
  await click("Archived");
  await stageButton.waitFor();
  await click("All");
  await stageButton.click();
  await chooseStage("Working");
  await click("My order");
  await page.getByText("Sample book").click();
  await page.locator(".step s").waitFor();
  assert.equal(
    Object.values(rows).filter((t) => t.title === "Test inks").length,
    1,
  );
  await click("Edit Sample book");
  await page.locator("[name=name]").fill("Ink journal");
  await click("Save project");
  await wait(300);
  await page.reload();
  await page.getByText("Ink journal").waitFor();
  await click("Archive");
  await click("Reopen");
  page.once("dialog", (d) => d.accept());
  await click("Delete project");
  await btn("＋ New project").waitFor();
  await click("Notes");
  await click("＋ Category");
  await page.getByPlaceholder("Category name").fill("Inspiration");
  await click("Add category");
  await click("＋ New note");
  await page.getByLabel("Note title").fill("Sketchbook");
  await page.getByLabel("Note title").press("Enter");
  await page.getByLabel("Bullet 1").fill("Fabric");
  await page.getByLabel("Bullet 1").press("End");
  await page.getByLabel("Bullet 1").press("Enter");
  await page.getByLabel("Bullet 2").press("Tab");
  await page.getByLabel("Bullet 2").fill("Linen");
  await fit(360, 800);
  await shot("notebook");
  await wait(700);
  assert(
    Object.values(rows).some(
      (x) =>
        x.kind === "notebook" &&
        x.lines[1]?.text === "Linen" &&
        x.lines[1].level === 1,
    ),
  );
  await page.reload();
  await click("Expand note");
  assert.equal(await page.getByLabel("Bullet 2").inputValue(), "Linen");
  page.once("dialog", (d) => d.accept());
  await click("Delete note");
  await click("Deleted notes");
  await click("Restore");
  await click("Back to notes");
  await page.getByText("Sketchbook").waitFor();
  await page.route("**/api/weather?**", (r) =>
    r.fulfill({
      json: r.request().url().includes("city=")
        ? { places: [{ label: "Seattle, WA", lat: "47.6", lon: "-122.3" }] }
        : { temp: 55, code: 0 },
    }),
  );
  await click("Menu");
  await click("Today");
  await click("Weather");
  await page.locator("[name=city]").fill("Seattle");
  await click("Search cities");
  await click("Seattle, WA");
  await page.getByText(/55°F/).first().waitFor();
  assert.equal(errors.length, 0);
  console.log("Planner interaction checks passed");
} finally {
  await browser.close();
}
