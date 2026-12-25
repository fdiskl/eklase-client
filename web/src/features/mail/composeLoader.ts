import { preloadable } from "../../lib/preloadable";

/** The composer and its editor, downloaded only when wanted (and warmed once the mail page is up). */
export const Compose = preloadable(() => import("./Compose").then((m) => m.Compose));
export const loadCompose = () => void Compose.preload().catch(() => {});
