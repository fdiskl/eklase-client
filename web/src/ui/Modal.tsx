import { useRef, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { useMedia } from "@/lib/useMedia";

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
  /** The body is a bare flex column that fills a tall dialog (full screen on phones); the child does its own scrolling. */
  fill?: boolean;
  className?: string;
}

const SIZE = { sm: "sm:max-w-[min(440px,calc(100%-2rem))]", md: "sm:max-w-[min(600px,calc(100%-2rem))]", lg: "sm:max-w-[min(840px,calc(100%-2rem))]", xl: "sm:max-w-[min(1080px,calc(100%-2rem))]" };

/**
 * The app's only overlay: a centred dialog, or a bottom sheet you can swipe down to close on phones. Title and
 * footer stay put and the body scrolls. Open state should live in the URL or page state so closing returns you to where you were.
 */
export function Modal({ open, onClose, size = "md", fill, className, ...content }: Props) {
  // Keep showing the last content while the close animation runs (callers usually clear it together with `open`).
  const last = useRef(content);
  if (open) last.current = content;
  const { title, description, children, footer } = last.current;
  // Opened from state, not a Radix trigger, so remember what had focus and return to it.
  const opener = useRef<HTMLElement | null>(null);
  const phone = useMedia("(max-width: 639px)");
  const focus = {
    onOpenAutoFocus: () => (opener.current = document.activeElement as HTMLElement | null),
    onCloseAutoFocus: (e: Event) => {
      if (!opener.current?.isConnected) return;
      e.preventDefault();
      opener.current.focus({ preventScroll: true });
    },
    ...(description ? {} : { "aria-describedby": undefined }),
  };
  const body = fill ? (
    <div className="flex min-h-0 flex-1 flex-col">{children}</div>
  ) : (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 flat:py-3">{children}</div>
  );
  const foot = footer && (
    <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 flat:py-1.5">
      {footer}
    </footer>
  );

  // A swipe-down sheet would fight with panning a document, so a filling modal takes the whole phone screen.
  if (phone && !fill)
    return (
      <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
        <DrawerContent {...focus} className={cn("max-h-[88dvh] gap-0 overflow-hidden bg-card", className)}>
          <header className="shrink-0 border-b px-5 pt-2 pb-4 pr-12">
            <DrawerTitle className="text-lg leading-tight font-semibold">{title}</DrawerTitle>
            {description && <DrawerDescription className="mt-1 text-sm text-muted-foreground">{description}</DrawerDescription>}
          </header>
          {body}
          {foot ?? <div className="shrink-0 pb-[env(safe-area-inset-bottom)]" />}
        </DrawerContent>
      </Drawer>
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        {...focus}
        className={cn(
          "flex max-h-[88dvh] w-full flat:max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-card p-0",
          SIZE[size],
          fill && "h-[88dvh] max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0",
          className,
        )}
      >
        <header className={cn("shrink-0 border-b px-5 py-4 pr-14 sm:pl-6 flat:py-2.5", fill && "max-sm:pt-[max(1rem,env(safe-area-inset-top))]")}>
          <DialogTitle className="text-lg leading-tight font-semibold">{title}</DialogTitle>
          {description && <DialogDescription className="mt-1">{description}</DialogDescription>}
        </header>
        {body}
        {foot}
      </DialogContent>
    </Dialog>
  );
}
