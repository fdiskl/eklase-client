import { useRef, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Short line under the title. */
  description?: ReactNode;
  children: ReactNode;
  /** Pinned below the scrolling body (actions). */
  footer?: ReactNode;
  /** sm 440px, md 600px (default), lg 840px, xl 1080px. */
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE = { sm: "sm:max-w-[440px]", md: "sm:max-w-[600px]", lg: "sm:max-w-[840px]", xl: "sm:max-w-[1080px]" };

/**
 * The app's only overlay: a centred dialog, anchored to the bottom edge on phones. Title and footer stay put and
 * the body scrolls. Open state should live in the URL or page state so closing returns you to where you were.
 */
export function Modal({ open, onClose, size = "md", className, ...content }: Props) {
  // Keep showing the last content while the close animation runs (callers usually clear it together with `open`).
  const last = useRef(content);
  if (open) last.current = content;
  const { title, description, children, footer } = last.current;
  // Opened from state, not a Radix trigger, so remember what had focus and return to it.
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        onOpenAutoFocus={() => (opener.current = document.activeElement as HTMLElement | null)}
        onCloseAutoFocus={(e) => {
          if (!opener.current?.isConnected) return;
          e.preventDefault();
          opener.current.focus({ preventScroll: true });
        }}
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "flex max-h-[88dvh] w-full flex-col gap-0 overflow-hidden bg-card p-0",
          "max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl",
          "sm:rounded-2xl",
          SIZE[size],
          className,
        )}
      >
        <header className="shrink-0 border-b px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="text-lg leading-tight font-semibold">{title}</DialogTitle>
          {description && <DialogDescription className="mt-1">{description}</DialogDescription>}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        {footer && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>}
      </DialogContent>
    </Dialog>
  );
}
