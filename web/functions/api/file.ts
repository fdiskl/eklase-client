// GET /api/file?k=<sealed link>: serves one file for a download link made by the proxy (see _links.ts).
import { type LinkEnv, open } from "../_links";

export const onRequestGet: PagesFunction<LinkEnv> = async ({ request, env }) => {
  const sealed = new URL(request.url).searchParams.get("k");
  const link = env.FILE_LINK_KEY && sealed ? await open(env.FILE_LINK_KEY, sealed) : null;
  if (!link) return new Response("Saite nav derīga vai ir novecojusi.", { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  let upstream: Response;
  try {
    upstream = await fetch(link.url, { headers: { ...link.headers, Accept: "*/*", Authorization: `Bearer ${link.token}` } });
  } catch {
    return new Response("E-klase neatbild.", { status: 502 });
  }
  if (!upstream.ok) return new Response(`E-klase: ${upstream.status}`, { status: upstream.status === 401 ? 410 : 502 });

  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": upstream.headers.get("Content-Type") ?? "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(link.name)}`,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
  const len = upstream.headers.get("Content-Length");
  if (len) headers.set("Content-Length", len);
  return new Response(upstream.body, { headers });
};
