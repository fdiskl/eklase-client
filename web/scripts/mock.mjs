// Run the built app (dist/) against a MOCKED E-klase API answered from ../explore/samples/*.json.
// CLI:  node scripts/mock.mjs <outDir> <path> [path...]      (env: SHOT_DARK=1, SHOT_ONLY=phone|desktop, SHOT_VIEWPORT=1)
// API:  import { launch } from "./mock.mjs"; const { browser, page, base, close } = await launch({ dark, viewport, localStorage });
// Build first (`npx vite build`). Clock is frozen-start at Wed 2026-12-02 10:15 Europe/Riga (a week the diary sample covers).
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, "..", "dist");
const SAMPLES = join(here, "..", "..", "explore", "samples");
export const NOW = process.env.MOCK_NOW ?? "2026-12-02T10:15:00+02:00"; // Wednesday, Europe/Riga
const SAMPLE_WEEK_START = "2026-11-30"; // the diary.json sample covers 2026-11-30..2026-12-06

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".map": "application/json" };

export function serveDist() {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let f = normalize(join(DIST, decodeURIComponent(url.pathname)));
    if (!f.startsWith(DIST) || !existsSync(f) || !statSync(f).isFile()) f = join(DIST, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
    res.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

const sample = (name) => JSON.parse(readFileSync(join(SAMPLES, name + ".json"), "utf8"));
const day = (s) => Math.round(Date.parse(s.slice(0, 10) + "T00:00:00Z") / 864e5);
const shiftIso = (s, d) => new Date(Date.parse(s.slice(0, 10) + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10) + s.slice(10);

/** Re-date every ISO date inside the sample week (and the Friday before) by `d` days. */
function shiftDiary(data, d) {
  const lo = day("2026-11-27"), hi = day("2026-12-06");
  return JSON.parse(JSON.stringify(data), (k, v) => {
    if (typeof v !== "string" || !/^\d{4}-\d\d-\d\d/.test(v) || day(v) < lo || day(v) > hi) return v;
    // The sample's homework is due on its own (already past) day; push the due date 3 days ahead so Today shows homework.
    return shiftIso(v, d + (k === "lessonDate" ? 3 : 0));
  });
}

const unknown = new Set();
export function answer(method, path, q, headers) {
  const prev = !!headers["x-profile-id"] && headers["x-profile-id"] !== sample("user").profileId?.toString();
  if (method !== "GET") return { json: {} };
  let m;
  switch (true) {
    case path === "/user": return { json: sample(prev ? "prev_year_user" : "user") };
    case path === "/user/profiles/by-year": return { json: sample("user_profiles_by_year") };
    case path === "/evaluations/summary": return { json: sample(prev ? "prev_year_evaluations_summary" : "evaluations_summary") };
    case path === "/study-year-periods": return { json: sample(prev ? "prev_year_study_year_periods" : "study_year_periods") };
    case path === "/diary": {
      const from = q.get("from");
      if (from === "2026-11-16") return { json: sample("diary_graded_week") };
      const week = from ? Math.floor((day(from) - day(SAMPLE_WEEK_START)) / 7) * 7 : 0;
      return { json: shiftDiary(sample("diary"), week) };
    }
    case (m = /^\/evaluations\/\d+$/.exec(path)) !== null: return { json: sample("evaluation_detail") };
    case (m = /^\/test-reports\/\d+$/.exec(path)) !== null: return { json: sample("test_report_detail") };
    case (m = /^\/home-tasks\/\d+$/.exec(path)) !== null: return { json: sample("home_task_detail") };
    case path === "/mail/message-ids": return { json: q.get("request.folderType")?.includes("sent") ? sample("mail_message_ids_sent") : q.get("request.folderType")?.includes("inbox") ? sample("mail_message_ids_inbox") : [] };
    case path === "/mail/messages": return { json: sample("mail_messages_page1") };
    case (m = /^\/mail\/messages\/\d+$/.exec(path)) !== null: return { json: sample("mail_message_detail") };
    case (m = /^\/mail\/messages\/\d+\/recipients$/.exec(path)) !== null: return { status: 403, json: { message: "Forbidden" } };
    case (m = /^\/mail\/recipient-groups\/\d+\/members$/.exec(path)) !== null: return { json: sample("mail_recipient_group_members") };
    case (m = /^\/user-settings\/notifications\/\d+$/.exec(path)) !== null: return { json: sample("user_settings_notifications") };
    case path === "/non-attendance-applications" || path === "/non-attendance-applications/properties" || path === "/preschool-special-needs-evaluations": return { status: 403, json: { message: "Forbidden" } };
    case (m = /^\/attachments\/.+$/.exec(path)) !== null: return { body: readFileSync(join(SAMPLES, "attachment_blob.bin")), type: "application/octet-stream" };
    case path === "/evaluation-reports": return { body: readFileSync(join(SAMPLES, "evaluation_reports_pdf.pdf")), type: "application/pdf" };
  }
  // generic: path -> sample file name ("/lesson-times" -> lesson_times, "/mail/folders" -> mail_folders, ...)
  const names = [path.slice(1).replace(/[\/-]/g, "_"), path.slice(1).replace(/[\/-]/g, "_").replace(/_current_student$/, "")];
  for (const n of names) if (existsSync(join(SAMPLES, n + ".json"))) return { json: sample(n) };
  const alias = { "/lesson-types/current-student": "lesson_types_current_student", "/family-members/current-student/settings": "family_members_current_student_settings", "/auth-config": "auth_config", "/mail/recipient-groups": "mail_recipient_groups" };
  if (alias[path]) return { json: sample(alias[path]) };
  const k = method + " " + path;
  if (!unknown.has(k)) { unknown.add(k); console.log("[mock] unknown endpoint, answering []:", k); }
  return { json: [] };
}

export async function launch({ dark = false, viewport = { width: 1280, height: 860 }, localStorage = {}, start = "/" } = {}) {
  const { server, base } = await serveDist();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ colorScheme: dark ? "dark" : "light", locale: "lv-LV", timezoneId: "Europe/Riga", viewport });
  await ctx.addInitScript((items) => { for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); }, localStorage);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(NOW) });
  page.on("console", (m) => m.type() === "error" && console.log("[console]", m.text()));
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/api/login" || url.pathname === "/api/logout") return route.fulfill({ status: 200, json: {} });
    if (!url.pathname.startsWith("/api/ek/")) { console.log("[mock] unknown api:", url.pathname); return route.fulfill({ status: 404, json: {} }); }
    const r = answer(req.method(), url.pathname.slice("/api/ek".length), url.searchParams, req.headers());
    if (r.body) return route.fulfill({ status: 200, body: r.body, contentType: r.type });
    return route.fulfill({ status: r.status ?? 200, json: r.json });
  });
  await page.goto(base + start);
  await page.waitForSelector("main#main", { timeout: 30000 });
  await page.waitForLoadState("networkidle");
  return { browser, page, base, close: async () => { await browser.close(); server.close(); } };
}

// ---- CLI ----
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out, ...paths] = process.argv.slice(2);
  if (!out || !paths.length) { console.error("usage: node scripts/mock.mjs <outDir> <path> [path...]"); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const dark = !!process.env.SHOT_DARK;
  const viewports = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 860 } };
  const { page, base, close } = await launch({ dark });
  for (const p of paths) for (const [name, vp] of Object.entries(viewports)) {
    if (process.env.SHOT_ONLY && process.env.SHOT_ONLY !== name) continue;
    await page.setViewportSize(vp);
    await page.goto(base + p);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    const file = `${out}/${(p.replace(/[^a-z0-9]+/gi, "_") || "root").replace(/^_|_$/g, "") || "root"}-${name}${dark ? "-dark" : ""}.png`;
    await page.screenshot({ path: file, fullPage: !process.env.SHOT_VIEWPORT });
    console.log(file);
  }
  await close();
}
