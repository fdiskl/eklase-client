// Demo / mock mode: answers every /api/* request in the browser, so the whole app runs without E-klase or the
// Cloudflare functions. Start it with `npm run dev:mock`. Only imported when VITE_MOCK is set (see main.tsx), so it is
// not part of production builds.
//
// Two accounts: a student (the default) and a parent of three (?mock=parent, or log in as `vecaks`; see role.ts).
// Everything is invented and deterministic (seeded), and dates are relative to today.
import { routes as attendance } from "./endpoints/attendance";
import { routes as diary } from "./endpoints/diary";
import { routes as files } from "./endpoints/files";
import { routes as grades } from "./endpoints/grades";
import { routes as mail } from "./endpoints/mail";
import { routes as misc } from "./endpoints/misc";
import { routes as news } from "./endpoints/news";
import { routes as parent } from "./endpoints/parent";
import { routes as user } from "./endpoints/user";
import { role, roleFromUrl } from "./role";
import { dispatch, type Route } from "./router";

const ROUTES: Route[] = [...user, ...diary, ...grades, ...attendance, ...mail, ...files, ...news, ...misc];
/** The parent demo answers some endpoints its own way and shares the rest. */
const PARENT_ROUTES: Route[] = [...parent, ...ROUTES];
const routes = () => (role() === "parent" ? PARENT_ROUTES : ROUTES);
const isApi = (url: string) => new URL(url, location.origin).pathname.startsWith("/api/");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latency = () => 40 + Math.random() * 120;

export function installMock() {
  roleFromUrl();
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!isApi(url)) return realFetch(input, init);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
    const text = init?.body ?? (input instanceof Request && method !== "GET" ? await input.text() : null);
    await sleep(latency());
    init?.signal?.throwIfAborted();
    const out = await dispatch(routes(), { url, method, headers, body: text as BodyInit | null });
    return new Response(out.body, { status: out.status, headers: out.headers });
  };

  // ekUpload uses XMLHttpRequest (for progress). Wrap it so /api/ requests are answered here, others pass through.
  const Native = window.XMLHttpRequest;
  class MockXHR extends Native {
    private mock = false;
    private target = { method: "GET", url: "" };
    private sent = new Headers();
    override open(method: string, url: string | URL, ...rest: [boolean?, string?, string?]) {
      this.target = { method, url: String(url) };
      this.mock = isApi(String(url));
      if (!this.mock) super.open(method, url, rest[0] ?? true, rest[1], rest[2]);
    }
    override setRequestHeader(k: string, v: string) {
      if (this.mock) this.sent.set(k, v);
      else super.setRequestHeader(k, v);
    }
    override send(body?: Document | XMLHttpRequestBodyInit | null) {
      if (!this.mock) return super.send(body);
      void (async () => {
        const total = body instanceof FormData ? [...body.getAll("files")].reduce((a, f) => a + (f instanceof File ? f.size : 0), 0) || 1 : 1;
        for (const f of [0.2, 0.5, 0.8, 1]) {
          await sleep(120);
          (this.upload.onprogress as ((e: ProgressEvent) => void) | null)?.({ lengthComputable: true, loaded: total * f, total } as ProgressEvent);
        }
        const out = await dispatch(routes(), { url: this.target.url, method: this.target.method, headers: this.sent, body: body as BodyInit | null });
        Object.defineProperty(this, "status", { value: out.status });
        Object.defineProperty(this, "responseText", { value: typeof out.body === "string" ? out.body : "" });
        this.onload?.(new ProgressEvent("load"));
      })();
    }
  }
  window.XMLHttpRequest = MockXHR;

  console.info("[mock] demo mode: all /api requests are answered locally with invented data");
}
