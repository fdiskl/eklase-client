// The renderers behind FileViewer, in their own chunk: pdf.js and docx-preview are large.
import { renderAsync } from "docx-preview";
import { FileQuestion } from "lucide-react";
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { createContext, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "./Controls";
import { clampZoom, type FileKind } from "./FileViewer";
import { ErrorState, Loading } from "./States";

GlobalWorkerOptions.workerSrc = workerUrl;

interface Props {
  blob: Blob;
  kind: FileKind;
  zoom: number;
  setZoom: (z: number) => void;
  onDownload: () => void;
}

export default function FilePreview({ blob, kind, zoom, setZoom, onDownload }: Props) {
  switch (kind) {
    case "pdf":
      return <Zoomable zoom={zoom} setZoom={setZoom}>{(fit) => <Pdf blob={blob} zoom={zoom} fit={fit} />}</Zoomable>;
    case "docx":
      return <Zoomable zoom={zoom} setZoom={setZoom}>{(fit) => <Docx blob={blob} zoom={zoom} fit={fit} onDownload={onDownload} />}</Zoomable>;
    case "image":
      return <Zoomable zoom={zoom} setZoom={setZoom}>{(fit) => <Img blob={blob} zoom={zoom} fit={fit} />}</Zoomable>;
    case "video":
    case "audio":
      return <Plain><Media blob={blob} kind={kind} /></Plain>;
    case "text":
      return <Plain><Text blob={blob} /></Plain>;
    default:
      return <Plain><Unsupported onDownload={onDownload} /></Plain>;
  }
}

const Plain = ({ children }: { children: ReactNode }) => <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted">{children}</div>;

// ---- Zoom and pan ----

type Fit = { w: number; h: number };
type Anchor = { vx: number; vy: number; cx: number; cy: number };

/** The scroll container, for lazily drawn PDF pages. */
const Scroller = createContext<HTMLElement | null>(null);

/**
 * A scroll box that pans both ways and zooms with pinch, double tap, Ctrl/⌘ + wheel (and trackpad pinch) or the
 * viewer's buttons. While a gesture runs the content is only scaled with a CSS transform; at the end the zoom is
 * committed, the children lay out again at the new size and the point under the fingers is kept in place.
 * Children get the box size, so "zoom 1" can mean "fit".
 */
function Zoomable({ zoom, setZoom, children }: { zoom: number; setZoom: (z: number) => void; children: (fit: Fit) => ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ w: 0, h: 0 });
  const laidOut = useRef(zoom); // the zoom the content is laid out at
  const scroll = useRef({ x: 0, y: 0 }); // the scroll position at that zoom
  const anchor = useRef<Anchor | null>(null); // content point (cx, cy) to keep under box point (vx, vy)

  // After a zoom change, put the anchor (or else the middle of the box) back where it was.
  useLayoutEffect(() => {
    if (!el) return;
    const prev = laidOut.current;
    laidOut.current = zoom;
    if (prev === zoom) return;
    const r = zoom / prev;
    const vx = el.clientWidth / 2, vy = el.clientHeight / 2;
    const a = anchor.current ?? { vx, vy, cx: scroll.current.x + vx, cy: scroll.current.y + vy };
    anchor.current = null;
    el.scrollLeft = a.cx * r - a.vx;
    el.scrollTop = a.cy * r - a.vy;
    scroll.current = { x: el.scrollLeft, y: el.scrollTop };
  }, [zoom, el]);

  const commit = useEffectEvent((z: number, a: Anchor) => {
    if (!el) return;
    z = clampZoom(z);
    if (Math.abs(z - laidOut.current) < 0.005) {
      el.scrollLeft = a.cx - a.vx;
      el.scrollTop = a.cy - a.vy;
      return;
    }
    anchor.current = a;
    setZoom(z);
  });

  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setFit({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    const onScroll = () => (scroll.current = { x: el.scrollLeft, y: el.scrollTop });

    // One gesture at a time: started at box point (vx, vy), now scaled by r and moved by (dx, dy).
    let g: (Anchor & { z0: number; r: number; dx: number; dy: number }) | null = null;
    const begin = (x: number, y: number) => {
      const b = el.getBoundingClientRect();
      const vx = x - b.left, vy = y - b.top;
      g = { z0: laidOut.current, vx, vy, cx: el.scrollLeft + vx, cy: el.scrollTop + vy, r: 1, dx: 0, dy: 0 };
      const s = inner.current!.style;
      s.transformOrigin = `${g.cx}px ${g.cy}px`;
      s.willChange = "transform";
    };
    const update = (r: number, dx = 0, dy = 0) => {
      if (!g) return;
      g.r = clampZoom(g.z0 * r) / g.z0;
      g.dx = dx;
      g.dy = dy;
      inner.current!.style.transform = `translate(${dx}px, ${dy}px) scale(${g.r})`;
    };
    const end = () => {
      if (!g) return;
      const { z0, r, vx, vy, cx, cy, dx, dy } = g;
      g = null;
      const s = inner.current!.style;
      s.transform = s.transformOrigin = s.willChange = "";
      commit(z0 * r, { vx: vx + dx, vy: vy + dy, cx, cy });
    };

    // Two fingers pinch and pan; a double tap toggles between fit and 2.5×. One finger scrolls natively.
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
    const mid = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
    let d0 = 1, m0 = [0, 0];
    type Tap = { x: number; y: number; t: number };
    let tap = null as Tap | null;
    let lastTap = null as Tap | null;
    const onTouchStart = (e: TouchEvent) => {
      tap = null;
      if (e.touches.length === 2) {
        e.preventDefault();
        d0 = dist(e.touches);
        m0 = mid(e.touches);
        begin(m0[0], m0[1]);
      } else if (e.touches.length === 1) {
        tap = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (g && e.touches.length === 2) {
        e.preventDefault();
        const m = mid(e.touches);
        update(dist(e.touches) / d0, m[0] - m0[0], m[1] - m0[1]);
      }
      if (tap && Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) > 10) tap = null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (g && e.touches.length < 2) end();
      if (tap && e.touches.length === 0 && e.timeStamp - tap.t < 300) {
        if (lastTap && tap.t - lastTap.t < 400 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
          e.preventDefault();
          const z = laidOut.current;
          begin(tap.x, tap.y);
          update(z > 1.05 ? 1 / z : 2.5 / z);
          end();
          lastTap = null;
        } else lastTap = tap;
      }
      tap = null;
    };
    // Safari's own pinch events: keep the page itself from zooming.
    const stop = (e: Event) => e.preventDefault();

    let wheelEnd = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r0 = g?.r ?? 1;
      if (!g) begin(e.clientX, e.clientY);
      const dy = Math.max(-25, Math.min(25, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      update(r0 * Math.exp(-dy * 0.01));
      clearTimeout(wheelEnd);
      wheelEnd = window.setTimeout(end, 200);
    };

    const opts = { passive: false };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", onTouchStart, opts);
    el.addEventListener("touchmove", onTouchMove, opts);
    el.addEventListener("touchend", onTouchEnd, opts);
    el.addEventListener("touchcancel", end);
    el.addEventListener("gesturestart", stop, opts);
    el.addEventListener("wheel", onWheel, opts);
    return () => {
      ro.disconnect();
      clearTimeout(wheelEnd);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("gesturestart", stop);
      el.removeEventListener("wheel", onWheel);
    };
  }, [el]);

  return (
    <Scroller.Provider value={el}>
      <div ref={setEl} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted" style={{ touchAction: "pan-x pan-y" }}>
        <div ref={inner} className="w-max min-w-full">{fit.w > 0 && children(fit)}</div>
      </div>
    </Scroller.Provider>
  );
}

function useObjectUrl(blob: Blob) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return url;
}

function Unsupported({ onDownload, why }: { onDownload: () => void; why?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <FileQuestion aria-hidden size={32} className="text-muted-foreground" />
      <p className="max-w-[40ch] text-muted-foreground">{why ?? "Šo failu te nevar parādīt. Lejupielādē to un atver savā ierīcē."}</p>
      <Button variant="primary" onClick={onDownload}>Lejupielādēt</Button>
    </div>
  );
}

// ---- Images, video, audio ----

function Img({ blob, zoom, fit }: { blob: Blob; zoom: number; fit: Fit }) {
  const url = useObjectUrl(blob);
  const [nat, setNat] = useState<Fit | null>(null);
  // Zoom 1 fits the image in the box without enlarging it.
  const base = nat?.w && nat.h ? Math.min(1, (fit.w - 32) / nat.w, (fit.h - 32) / nat.h) : 0;
  return (
    <div className="grid place-items-center p-4" style={{ minHeight: fit.h }}>
      <img
        src={url}
        alt=""
        onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        style={base ? { width: nat!.w * base * zoom, height: nat!.h * base * zoom } : { maxWidth: fit.w - 32, maxHeight: fit.h - 32 }}
        className="max-w-none rounded-md bg-white shadow-sm"
      />
    </div>
  );
}

function Media({ blob, kind }: { blob: Blob; kind: "video" | "audio" }) {
  const url = useObjectUrl(blob);
  return (
    <div className="grid place-items-center p-4">
      {kind === "video" && <video src={url} controls className="max-h-[75dvh] max-w-full rounded-md bg-black" />}
      {kind === "audio" && <audio src={url} controls className="w-full max-w-xl" />}
    </div>
  );
}

// ---- Plain text ----

function Text({ blob }: { blob: Blob }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    blob.arrayBuffer().then((b) => {
      // UTF-8 if it decodes cleanly, else the usual Windows code page for Latvian.
      let t: string;
      try {
        t = new TextDecoder("utf-8", { fatal: true }).decode(b);
      } catch {
        t = new TextDecoder("windows-1257").decode(b);
      }
      if (live) setText(t);
    });
    return () => {
      live = false;
    };
  }, [blob]);
  if (text === null) return <div className="p-6"><Loading /></div>;
  return (
    <pre className="m-0 overflow-x-auto bg-card p-5 font-mono text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere sm:p-6">{text}</pre>
  );
}

// ---- Word ----

function Docx({ blob, zoom, fit, onDownload }: { blob: Blob; zoom: number; fit: Fit; onDownload: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  const styles = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    const el = body.current!;
    let live = true;
    setState("loading");
    renderAsync(blob, el, styles.current!, {
      className: "docx",
      inWrapper: false,
      ignoreWidth: true,
      ignoreHeight: true,
      breakPages: true,
      experimental: true,
      useBase64URL: true,
      renderComments: false,
    }).then(
      () => {
        if (!live) return;
        // Only plain web and mail links; open them in a new tab.
        el.querySelectorAll("a[href]").forEach((a) => {
          const href = a.getAttribute("href") ?? "";
          if (href.startsWith("#")) return;
          if (!/^(https?:|mailto:)/i.test(href)) a.removeAttribute("href");
          else a.setAttribute("target", "_blank"), a.setAttribute("rel", "noopener noreferrer");
        });
        setState("ok");
      },
      () => live && setState("error"),
    );
    return () => {
      live = false;
      el.replaceChildren();
      styles.current?.replaceChildren();
    };
  }, [blob]);

  return (
    <div className="p-3">
      {state === "loading" && <Loading lines={4} />}
      {state === "error" && <Unsupported onDownload={onDownload} why="Šo dokumentu neizdevās atvērt. Lejupielādē to un atver savā ierīcē." />}
      <div ref={styles} />
      {/* Documents carry their own colours, so they always sit on white paper. CSS zoom scales the laid-out
          page, so the scroll box grows with it. */}
      <div ref={body} style={{ width: Math.min(820, fit.w - 24), zoom }} className="docx-view mx-auto text-black [&_section.docx]:mb-4 [&_section.docx]:min-h-0! [&_section.docx]:rounded-md [&_section.docx]:bg-white [&_section.docx]:p-6! [&_section.docx]:shadow-sm sm:[&_section.docx]:p-12!" hidden={state !== "ok"} />
    </div>
  );
}

// ---- PDF ----

function Pdf({ blob, zoom, fit }: { blob: Blob; zoom: number; fit: Fit }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let task: ReturnType<typeof getDocument> | null = null;
    let live = true;
    setDoc(null);
    setError(null);
    blob.arrayBuffer().then((data) => {
      if (!live) return;
      task = getDocument({ data });
      task.promise.then((d) => live && setDoc(d), (e) => live && setError(e));
    });
    return () => {
      live = false;
      void task?.destroy();
    };
  }, [blob]);

  if (error) return <div className="p-6"><ErrorState error={new Error("Šo PDF neizdevās atvērt.")} /></div>;
  if (!doc) return <div className="p-6"><Loading lines={4} /></div>;
  // Zoom 1 fits the page width to the box.
  const pageWidth = Math.max(200, fit.w - 24) * zoom;
  return (
    <div className="flex flex-col items-center gap-3 p-3">
      {Array.from({ length: doc.numPages }, (_, i) => (
        <PdfPage key={i} doc={doc} n={i + 1} width={pageWidth} />
      ))}
    </div>
  );
}

/** Mobile browsers refuse canvases much past 16 megapixels; stay well inside that. */
const CANVAS_PIXELS = 8e6;

function PdfPage({ doc, n, width }: { doc: PDFDocumentProxy; n: number; width: number }) {
  const root = useContext(Scroller);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [near, setNear] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    doc.getPage(n).then((p) => live && setPage(p));
    return () => {
      live = false;
    };
  }, [doc, n]);

  // Draw only pages in or near view, and let go of the rest.
  useEffect(() => {
    const el = wrap.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: "100% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  const base = page?.getViewport({ scale: 1 });
  const scale = base ? width / base.width : 1;
  const height = base ? base.height * scale : width * 1.414;

  // Render into a fresh canvas and swap it in when done, so the old drawing stays (stretched) meanwhile.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    if (!page || !near) {
      if (!near) swap(el, null);
      return;
    }
    const css = page.getViewport({ scale });
    const dpr = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(CANVAS_PIXELS / (css.width * css.height)));
    const vp = page.getViewport({ scale: scale * dpr });
    const c = document.createElement("canvas");
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    c.style.cssText = "display:block;width:100%;height:100%";
    let done = false;
    const task = page.render({ canvas: c, viewport: vp });
    task.promise.then(() => ((done = true), swap(el, c)), () => {});
    return () => {
      if (!done) task.cancel();
    };
  }, [page, near, scale]);

  return <div ref={wrap} role="img" aria-label={`${n}. lapa`} className="overflow-hidden rounded-sm bg-white shadow-sm" style={{ width, height }} />;
}

function swap(el: HTMLElement, c: HTMLCanvasElement | null) {
  const old = el.firstChild as HTMLCanvasElement | null;
  if (old === c) return;
  if (c) el.replaceChildren(c);
  else el.replaceChildren();
  // Safari keeps a detached canvas's memory until it is shrunk.
  if (old) old.width = old.height = 0;
}
