/**
 * Reference-counted `document.body.style.overflow` lock so overlapping overlays
 * (e.g. a native `<Dialog>` opened above the mobile bottom navigation sheet)
 * never prematurely restore scrolling when one overlay closes.
 */

let activeLocks = 0;
let savedOverflow: string | null = null;

export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }

  if (activeLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.body.style.overflow = savedOverflow ?? "";
      savedOverflow = null;
    }
  };
}

export function resetBodyScrollLockForTests(): void {
  activeLocks = 0;
  savedOverflow = null;
}
