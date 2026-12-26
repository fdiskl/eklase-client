// Opens attachments (mail, lesson topics and homework) in a modal instead of downloading them straight away.
// Any component calls `openFile(...)`; one <FileViewer /> in the shell shows it. The heavy renderers (pdf.js,
// docx-preview) live in FilePreview.tsx and load only when a file is first opened.
import { Download, ExternalLink, Minus, Plus } from "lucide-react";
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { fetchFile, saveFile } from "../lib/api";
import { fileSize } from "../lib/format";
import { inTelegram } from "../lib/telegram";
import { Button } from "./Controls";
import { Modal } from "./Modal";
import { toast } from "sonner";
import { ErrorState, errorMessage, Loading } from "./States";

const FilePreview = lazy(() => import("./FilePreview"));

export interface FileSource {
  /** API path, e.g. `/attachments/<guid>`. */
  path: string;
  params?: Record<string, string>;
  name: string;
  sizeInBytes?: number;
}

export type FileKind = "pdf" | "docx" | "image" | "text" | "video" | "audio" | "other";

const EXT: Record<string, FileKind> = {
  pdf: "pdf",
  docx: "docx", docm: "docx", dotx: "docx",
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", bmp: "image", svg: "image", avif: "image", heic: "image",
  txt: "text", csv: "text", md: "text", json: "text", xml: "text", log: "text", html: "text", htm: "text",
  mp4: "video", webm: "video", mov: "video", m4v: "video",
  mp3: "audio", m4a: "audio", ogg: "audio", oga: "audio", wav: "audio", aac: "audio", flac: "audio",
};

export function kindOf(name: string, type = ""): FileKind {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  if (EXT[ext]) return EXT[ext];
  if (type === "application/pdf") return "pdf";
  if (type.includes("wordprocessingml")) return "docx";
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("text/")) return "text";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return "other";
}

// ---- Store ----

let current: FileSource | null = null;
const listeners = new Set<() => void>();
const set = (f: FileSource | null) => {
  current = f;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

/** Show a file in the viewer. */
export const openFile = (f: FileSource) => set(f);
/** Show an attachment ({id, name}) in the viewer. */
export const openAttachment = (a: { id: string; name: string; sizeInBytes?: number }) =>
  openFile({ path: `/attachments/${a.id}`, name: a.name, sizeInBytes: a.sizeInBytes });

// ---- Viewer ----

const ZOOM_MIN = 0.5, ZOOM_MAX = 5;
export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
const ZOOMABLE: FileKind[] = ["pdf", "docx", "image"];

const SAFE_INLINE_IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/avif"]);

function safeInlineType(kind: FileKind, blobType: string, name: string): string | null {
  if (kind === "pdf") return "application/pdf";
  if (kind === "text") return "text/plain;charset=utf-8";
  const mime = blobType.split(";")[0].trim().toLowerCase();
  if (kind === "image") {
    // Never open SVG (or untrusted HTML) in a same-origin blob tab, where scripts would execute in our origin.
    if (/\.svg$/i.test(name) || mime === "image/svg+xml") return null;
    return SAFE_INLINE_IMAGES.has(mime) ? mime : null;
  }
  if (kind === "video" && mime.startsWith("video/")) return mime;
  if (kind === "audio" && mime.startsWith("audio/")) return mime;
  return null;
}

type Loaded = { blob: Blob; name: string; kind: FileKind };

const KIND_LABEL: Record<FileKind, string> = {
  pdf: "PDF", docx: "Word dokuments", image: "Attēls", text: "Teksts", video: "Video", audio: "Audio", other: "Fails",
};

export function FileViewer() {
  const file = useSyncExternalStore(subscribe, () => current);
  const [state, setState] = useState<{ for: FileSource; data?: Loaded; error?: unknown } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!file) return;
    setState({ for: file });
    setZoom(1);
    const ctl = new AbortController();
    fetchFile(file.path, file.params, file.name, ctl.signal).then(
      ({ blob }) => setState({ for: file, data: { blob, name: file.name, kind: kindOf(file.name, blob.type) } }),
      (error) => !ctl.signal.aborted && setState({ for: file, error }),
    );
    return () => ctl.abort();
  }, [file, retry]);

  const shown = state?.for === file ? state : null;
  const data = shown?.data;
  const size = data?.blob.size ?? file?.sizeInBytes;
  // Telegram's webviews can't open a blob in another tab; also exclude SVG and unknown types to prevent same-origin script execution.
  const inlineType = data ? safeInlineType(data.kind, data.blob.type, data.name) : null;
  const browserCanOpen = !!inlineType && !inTelegram();
  const save = () => {
    if (!file || !data) return;
    saveFile(file.path, file.params, data.blob, data.name).catch((e) => toast.error(`Neizdevās lejupielādēt: ${errorMessage(e)}`));
  };

  const openInTab = () => {
    if (!data || !inlineType) return;
    const url = URL.createObjectURL(inlineType !== data.blob.type ? new Blob([data.blob], { type: inlineType }) : data.blob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Modal
      open={!!file}
      onClose={() => set(null)}
      size="xl"
      fill
      title={<span className="wrap-anywhere">{file?.name}</span>}
      description={[data ? KIND_LABEL[data.kind] : null, size ? fileSize(size) : null].filter(Boolean).join(", ") || undefined}
      footer={
        <>
          {data && ZOOMABLE.includes(data.kind) && (
            <div className="mr-auto flex items-center gap-0.5">
              <Button variant="icon" aria-label="Tālināt" disabled={zoom <= ZOOM_MIN} onClick={() => setZoom((z) => clampZoom(z / 1.25))}>
                <Minus aria-hidden size={18} />
              </Button>
              <button type="button" className="min-w-14 rounded-md px-1 py-2 text-center text-sm tabular-nums hover:bg-accent" onClick={() => setZoom(1)} aria-label="Atjaunot mērogu">
                {Math.round(zoom * 100)}%
              </button>
              <Button variant="icon" aria-label="Tuvināt" disabled={zoom >= ZOOM_MAX} onClick={() => setZoom((z) => clampZoom(z * 1.25))}>
                <Plus aria-hidden size={18} />
              </Button>
            </div>
          )}
          {browserCanOpen && (
            <Button onClick={openInTab}>
              <ExternalLink aria-hidden /> <span className="max-sm:sr-only">Atvērt cilnē</span>
            </Button>
          )}
          <Button variant="primary" disabled={!data} onClick={save}>
            <Download aria-hidden /> <span className="max-sm:sr-only">Lejupielādēt</span>
          </Button>
        </>
      }
    >
      {shown?.error ? (
        <div className="flex-1 overflow-auto bg-muted p-6">
          <ErrorState error={shown.error} retry={() => setRetry((r) => r + 1)} />
        </div>
      ) : !data ? (
        <div className="flex-1 bg-muted p-6">
          <Loading lines={4} />
        </div>
      ) : (
        <Suspense fallback={<div className="flex-1 bg-muted p-6"><Loading lines={4} /></div>}>
          <FilePreview blob={data.blob} kind={data.kind} zoom={zoom} setZoom={setZoom} onDownload={save} />
        </Suspense>
      )}
    </Modal>
  );
}
