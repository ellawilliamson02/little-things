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
  return json({});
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
  await page.getByText("Earlier plans", { exact: false }).first().waitFor();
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
  assert.equal(errors.length, 0);
  console.log("Planner interaction checks passed");
} finally {
  await browser.close();
}
