/** Shared dynamic import so the composer can be warmed before it is opened. */
export const loadCompose = () => import("./Compose");
