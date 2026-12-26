// Addresses of the privacy policy and the terms (Legal.tsx), and the links to them. Kept apart from the page so the
// entry bundle carries two paths and a footer, not the text.
import { cn } from "@/lib/utils";

export const PRIVACY = "/privatums";
export const TERMS = "/noteikumi";
export const isLegalPath = (path: string) => path === PRIVACY || path === TERMS;

/**
 * "Privātuma politika · Lietošanas noteikumi". Plain links: each page is a load of its own, readable signed in or out,
 * so it needs nothing from the router.
 */
export function LegalLinks({ className }: { className?: string }) {
  const link = "underline-offset-4 hover:underline";
  return (
    <span className={cn("inline-flex flex-wrap gap-x-3 gap-y-1", className)}>
      <a href={PRIVACY} className={link}>Privātuma politika</a>
      <span aria-hidden>·</span>
      <a href={TERMS} className={link}>Lietošanas noteikumi</a>
    </span>
  );
}
