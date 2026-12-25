// How long each page takes compared with the API calls it waits for. Build first (`npx vite build`), then:
//   node scripts/bench.mjs [path ...]          env: LATENCY=300 (ms per API call), ASSET=40 (ms per file),
//                                              MODE=cold|warm|both, FREE=1 (account without the subscription), V=1 (waterfall),
//                                              CPU=4 (slow the processor that many times, like a cheap phone)
// cold = nothing stored; warm = same browser again (IndexedDB holds the last data; the service worker is off here).
// ready = no skeleton left in the page; depth = API calls that had to wait for one another; extra = ready − depth × LATENCY.
import { chromium } from "playwright";
import { answer, NOW, serveDist } from "./mock.mjs";

const LATENCY = Number(process.env.LATENCY ?? 300);
const ASSET = Number(process.env.ASSET ?? 40);
const MODES = (process.env.MODE ?? "both") === "both" ? ["cold", "warm"] : [process.env.MODE];
const PATHS = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/diary", "/grades", "/tests", "/attendance", "/mail", "/news", "/profile", "/more"];
const PREMIUM = /^\/(journal-reports|evaluations\/summary|evaluation-ratings)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { server, base } = await serveDist();
const browser = await chromium.launch();

/** Longest chain of calls where each started after the previous one had ended. */
function depth(calls) {
  const d = [];
  for (const [i, c] of [...calls].sort((a, b) => a.start - b.start).entries()) {
    d[i] = { c, n: 1 };
    for (let j = 0; j < i; j++) if (d[j].c.end <= c.start + 5) d[i].n = Math.max(d[i].n, d[j].n + 1);
  }
  return Math.max(0, ...d.map((x) => x.n));
}

async function run(path, mode) {
  const ctx = await browser.newContext({ locale: "lv-LV", timezoneId: "Europe/Riga", viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  // The server's "access token still good" marker (NOFRESH=1: as after an hour away).
  if (!process.env.NOFRESH) await ctx.addCookies([{ name: "ek_ok", value: "1", url: base }]);
  // KNOWN=1: a device that has seen the subscription answer before.
  if (process.env.KNOWN) await ctx.addInitScript(() => localStorage.setItem("ek.premium", ""));
  await ctx.addInitScript(() => localStorage.setItem("ek.dbConsent", JSON.stringify({ decided: true, prefs: false, classStats: false, calendars: false })));
  const page = await ctx.newPage();
  // Move the clock to the mock's week but keep it running (a frozen Date.now would stall the cache's write throttle).
  await page.addInitScript((offset) => {
    const Real = Date;
    globalThis.Date = class extends Real {
      constructor(...a) { super(...(a.length ? a : [Real.now() + offset])); }
      static now() { return Real.now() + offset; }
    };
  }, Date.parse(NOW) - Date.now());
  if (process.env.CPU) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CPU) });
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  let warmed = false;
  let calls = [];
  let t0 = 0;
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (!url.pathname.startsWith("/api/")) {
      await sleep(warmed ? 0 : ASSET); // warm: the service worker has the files
      return route.continue().catch(() => {});
    }
    const p = url.pathname.replace(/^\/api(\/ek)?/, "");
    const call = { path: p + url.search, start: Date.now() - t0 };
    calls.push(call);
    await sleep(LATENCY);
    call.end = Date.now() - t0;
    if (!url.pathname.startsWith("/api/ek/")) return route.fulfill({ status: 404, json: {} }).catch(() => {});
    if (process.env.FREE && PREMIUM.test(p)) return route.fulfill({ status: 403, json: { code: "PremiumSubscriptionRequired", type: "SecurityError" } }).catch(() => {});
    const r = answer(req.method(), p, url.searchParams, req.headers());
    if (process.env.FREE && p === "/user") r.json = { ...r.json, premiumSubscription: { isActive: false } };
    if (r.body) return route.fulfill({ status: 200, body: r.body, contentType: r.type }).catch(() => {});
    return route.fulfill({ status: r.status ?? 200, json: r.json }).catch(() => {});
  });
  const ready = () =>
    page.waitForFunction(() => {
      const m = document.querySelector("main#main");
      return !!m && !!m.querySelector("h1") && !m.querySelector('[aria-busy="true"]');
    }, null, { polling: "raf", timeout: 30000 });
  if (mode === "warm") {
    await page.goto(base + path);
    await ready();
    await page.waitForLoadState("networkidle");
    await sleep(3500); // the cache is written at most every 2 s
  }
  calls = [];
  warmed = mode === "warm";
  t0 = Date.now();
  await page.goto(base + path, { waitUntil: "commit" });
  let at;
  try {
    await ready();
    at = Date.now() - t0;
  } catch {
    at = NaN;
  }
  // What the page had to wait for: calls that had answered by the time it was ready.
  const waited = calls.filter((c) => c.end != null && c.end <= at);
  const n = mode === "warm" ? 0 : depth(waited);
  console.log(`${mode.padEnd(4)} ${path.padEnd(12)} ready ${String(at).padStart(5)}  depth ${n}  calls ${String(waited.length).padStart(2)}  extra ${String(at - n * LATENCY).padStart(5)}`);
  if (process.env.V) for (const c of calls) console.log(`      ${String(c.start).padStart(5)} → ${String(c.end ?? "…").padStart(5)}  ${c.path.slice(0, 90)}`);
  await ctx.close();
}

for (const path of PATHS) for (const mode of MODES) await run(path, mode);
await browser.close();
server.close();
