import { cn } from "@/lib/utils";

const DIGITS = "0123456789";

/**
 * Text whose digits roll like an odometer when it changes (for figures the user is changing, e.g. the calculator's
 * average). Each digit is a 0–9 column moved into place; other characters sit still. Positions are counted from the
 * right so decimals stay lined up when the number grows a digit. Nothing moves on first paint or with reduced motion.
 */
export function Rolling({ text, className }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span className={cn("inline-flex tabular-nums", className)} aria-label={text} role="text">
      {chars.map((c, i) => {
        const key = chars.length - i;
        const d = DIGITS.indexOf(c);
        if (d < 0) return <span key={`${key}${c}`} aria-hidden>{c}</span>;
        return (
          <span key={key} aria-hidden className="relative inline-block h-[1lh] overflow-hidden [mask-image:linear-gradient(transparent,black_14%,black_86%,transparent)]">
            <span className="invisible">0</span>
            <span className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1.1)] motion-reduce:transition-none" style={{ transform: `translateY(${-d}lh)` }}>
              {[...DIGITS].map((x) => (
                <span key={x} className="h-[1lh] text-center">{x}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
