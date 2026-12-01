// Screenshot pages of the running app (wrangler pages dev) for visual review.
// Usage: EKLASE_USER=.. EKLASE_PASS=.. node scripts/shot.mjs <baseUrl> <outDir> <path> [path...]
//   Env: SHOT_DARK=1 for dark mode, SHOT_ONLY=phone|desktop to limit viewports, SHOT_VIEWPORT=1 for no full-page.
// Logs in through the real login form once, then captures each path at phone (390px) and desktop (1280px).
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const [base, out, ...paths] = process.argv.slice(2);
if (!base || !out || !paths.length) {
  console.error("usage: node scripts/shot.mjs <baseUrl> <outDir> <path> [path...]");
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const dark = !!process.env.SHOT_DARK;
const viewports = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 860 } };
const only = process.env.SHOT_ONLY;

const browser = await chromium.launch();
const ctx = await browser.newContext({ colorScheme: dark ? "dark" : "light", locale: "lv-LV", timezoneId: "Europe/Riga" });
const page = await ctx.newPage();
page.on("console", (m) => m.type() === "error" && console.log("[console]", m.text()));
page.on("pageerror", (e) => console.log("[pageerror]", e.message));

// Wait until React has rendered either the app or the login form (filling the form before hydration
// makes the browser do a native GET submit and the login silently fails).
await page.goto(base);
await page.waitForSelector('main#main, input[autocomplete="username"]', { timeout: 30000 });
for (let attempt = 1; !(await page.locator("main#main").count()); attempt++) {
  if (attempt > 3) throw new Error("Login failed 3 times");
  await page.fill('input[autocomplete="username"]', process.env.EKLASE_USER ?? "");
  await page.fill('input[autocomplete="current-password"]', process.env.EKLASE_PASS ?? "");
  await page.click('button[type="submit"]');
  await page.waitForSelector('main#main, [role="alert"]', { timeout: 30000 }).catch(() => {});
}

for (const p of paths) {
  for (const [name, vp] of Object.entries(viewports)) {
    if (only && only !== name) continue;
    await page.setViewportSize(vp);
    await page.goto(base + p);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    const file = `${out}/${(p.replace(/[^a-z0-9]+/gi, "_") || "root").replace(/^_|_$/g, "") || "root"}-${name}${dark ? "-dark" : ""}.png`;
    await page.screenshot({ path: file, fullPage: !process.env.SHOT_VIEWPORT });
    console.log(file);
  }
}
await browser.close();
