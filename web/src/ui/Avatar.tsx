import { cn } from "@/lib/utils";
import { useMe } from "../lib/me";

/** The user's picture: their emoji, else initials. */
export function Avatar({ first, last, className, emojiClass }: { first: string; last: string; className?: string; emojiClass?: string }) {
  const { emoji } = useMe();
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full", className, emoji && cn("leading-none", emojiClass))} aria-hidden>
      {emoji || first.charAt(0) + last.charAt(0)}
    </span>
  );
}
