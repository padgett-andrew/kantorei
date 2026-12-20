import { type ReactNode, useEffect, useRef } from "react";
import { acquireBodyScrollLock } from "../../lib/body-scroll-lock";
import { cn } from "../../lib/domain/utils";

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
 * stacking, focus trapping, Escape cancellation (`onCancel` + native `onClose` resync),
 * pointer-origin backdrop dismissal, and focus restoration.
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
  const onCloseRef = useRef(onClose);
  const closingProgrammaticallyRef = useRef(false);

  onCloseRef.current = onClose;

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

    let pointerDownOnBackdrop = false;

    function handlePointerDown(e: PointerEvent) {
      pointerDownOnBackdrop = e.target === dialog;
    }

    function handleClick(e: MouseEvent) {
      const startedOnBackdrop = pointerDownOnBackdrop;
      pointerDownOnBackdrop = false;
      if (startedOnBackdrop && e.target === dialog) {
        onCloseRef.current();
      }
    }

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("click", handleClick);

    const releaseScrollLock = acquireBodyScrollLock();

    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("click", handleClick);
      releaseScrollLock();
      if (dialog.open && typeof dialog.close === "function") {
        closingProgrammaticallyRef.current = true;
        try {
          dialog.close();
        } finally {
          closingProgrammaticallyRef.current = false;
        }
      }
      const prev = lastFocusedRef.current;
      if (prev?.isConnected && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [open]);

  if (!open) return null;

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
      onClose={() => {
        if (!closingProgrammaticallyRef.current) {
          onClose();
        }
      }}
      className={cn(
        backdropClass,
        "fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent open:flex",
        alignClass
      )}
    >
      <div
        className={cn(
          "relative flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-600",
          panelClassName
        )}
      >
        {children}
      </div>
    </dialog>
  );
}
