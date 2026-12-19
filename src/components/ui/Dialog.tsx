import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  ariaLabel?: string;
  /** "sheet" pins to bottom edge on narrow viewports and centers on sm+; "center" centers on all viewports. */
  align?: "center" | "sheet";
  backdropTone?: "default" | "dark";
  panelClassName?: string;
  children: ReactNode;
}

/**
 * Accessible native `<dialog>` wrapper using `showModal()` for browser-managed top-layer
 * stacking, focus trapping, Escape cancellation, backdrop dismissal, and focus restoration.
 */
export default function Dialog({
  open,
  onClose,
  labelledBy,
  ariaLabel,
  align = "center",
  backdropTone = "default",
  panelClassName = "",
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    lastFocusedRef.current = document.activeElement as HTMLElement | null;

    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
      if (dialog.open && typeof dialog.close === "function") {
        dialog.close();
      }
      const prev = lastFocusedRef.current;
      if (prev?.isConnected && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  function handleBackdropClick(e: MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) {
      onClose();
    }
  }

  const alignClass =
    align === "sheet"
      ? "items-end justify-center p-0 sm:items-center sm:p-4"
      : "items-center justify-center p-3 sm:p-4";

  const backdropClass =
    backdropTone === "dark" ? "kantorei-dialog kantorei-dialog--dark" : "kantorei-dialog";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      onClick={handleBackdropClick}
      className={`${backdropClass} fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 open:flex ${alignClass}`}
    >
      <div
        className={`relative flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-600 ${panelClassName}`}
      >
        {children}
      </div>
    </dialog>
  );
}
