import { useEffect, useRef, useState } from "react";
import { ApiError, AuthError, ekUpload } from "../../lib/api";
import type { Attachment } from "../../lib/types";
import { MAX_FILE_MB } from "./letter";

export interface Upload {
  key: string;
  name: string;
  sizeInBytes: number;
  /** Set once E-klase has the file. */
  id?: string;
  /** 0–1 while uploading. */
  progress?: number;
  error?: string;
  /** The error may go away on a second try (network trouble rather than a refused file). */
  canRetry?: boolean;
}

/** POST /attachments answers with a list, one entry per file. */
type UploadResult = { status: string; id: string }[];

const REASON: Record<string, string> = {
  InvalidFileType: "E-klase nepieņem šāda veida failus.",
  FileIsTooLarge: `Fails ir lielāks par ${MAX_FILE_MB} MB.`,
  FileIsTooSmall: "Fails ir tukšs vai pārāk mazs.",
  FileIsInfected: "E-klase failā atrada vīrusu.",
};

function uploadError(e: unknown): string {
  if (e instanceof AuthError) return "Sesija beigusies.";
  if (e instanceof ApiError) return REASON[e.type ?? ""] ?? (e.status === 413 ? REASON.FileIsTooLarge : "Neizdevās augšupielādēt failu.");
  return "Neizdevās augšupielādēt. Pārbaudi savienojumu.";
}

let seq = 0;

/** Files of the letter being written. They go to E-klase as soon as they are picked, one request per file. */
export function useUploads(initial: Attachment[]) {
  const [items, setItems] = useState<Upload[]>(() => initial.map((a) => ({ key: a.id, ...a })));
  const running = useRef(new Map<string, AbortController>());
  const files = useRef(new Map<string, File>());

  useEffect(() => {
    const map = running.current;
    return () => map.forEach((c) => c.abort());
  }, []);

  const patch = (key: string, p: Partial<Upload>) => setItems((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const start = async (key: string, file: File) => {
    if (file.size > MAX_FILE_MB * 1024 * 1024) return patch(key, { error: REASON.FileIsTooLarge });
    const ctrl = new AbortController();
    running.current.set(key, ctrl);
    patch(key, { progress: 0, error: undefined, canRetry: false });
    const form = new FormData();
    form.append("uploadOrigin", "mail");
    form.append("files", file);
    try {
      const [r] = (await ekUpload<UploadResult | null>("/attachments", form, (progress) => patch(key, { progress }), ctrl.signal)) ?? [];
      if (r?.status !== "Ok") patch(key, { progress: undefined, error: REASON[r?.status ?? ""] ?? "Neizdevās augšupielādēt failu." });
      else patch(key, { progress: undefined, id: r.id });
    } catch (e) {
      if (!ctrl.signal.aborted) patch(key, { progress: undefined, error: uploadError(e), canRetry: !(e instanceof ApiError && e.type && e.type in REASON) });
    } finally {
      running.current.delete(key);
    }
  };

  return {
    items,
    ready: items.flatMap((x): Attachment[] => (x.id ? [{ id: x.id, name: x.name, sizeInBytes: x.sizeInBytes }] : [])),
    uploading: items.some((x) => x.progress !== undefined),
    failed: items.some((x) => x.error),
    add(list: File[]) {
      for (const f of list) {
        const key = `f${++seq}`;
        files.current.set(key, f);
        setItems((l) => [...l, { key, name: f.name, sizeInBytes: f.size }]);
        void start(key, f);
      }
    },
    retry(key: string) {
      const f = files.current.get(key);
      if (f) void start(key, f);
    },
    remove(key: string) {
      running.current.get(key)?.abort();
      files.current.delete(key);
      setItems((l) => l.filter((x) => x.key !== key));
    },
  };
}
