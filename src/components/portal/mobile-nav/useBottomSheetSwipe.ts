import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function useBottomSheetSwipe() {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef(0);
  const dragStartTimeRef = useRef(0);
  const isDraggingRef = useRef(false);
  const dragSourceRef = useRef<"handle" | "header" | "content">("handle");
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeImmediately = useCallback(() => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setShowMoreMenu(false);
    setIsClosing(false);
    setDragY(0);
    setIsDragging(false);
  }, []);

  const closeWithAnimation = useCallback(() => {
    if (prefersReducedMotion()) {
      closeImmediately();
      return;
    }
    setIsClosing(true);
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => {
      setShowMoreMenu(false);
      setIsClosing(false);
      setDragY(0);
      setIsDragging(false);
    }, 220);
  }, [closeImmediately]);

  const openMenu = useCallback(() => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setIsClosing(false);
    setDragY(0);
    setIsDragging(false);
    setShowMoreMenu(true);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  // Listen for unified mobile drawer trigger from top header avatar
  useEffect(() => {
    function handleOpen() {
      openMenu();
    }
    function handleClose() {
      closeWithAnimation();
    }

    window.addEventListener("kantorei:open-mobile-drawer", handleOpen);
    window.addEventListener("kantorei:close-mobile-drawer", handleClose);

    return () => {
      window.removeEventListener("kantorei:open-mobile-drawer", handleOpen);
      window.removeEventListener("kantorei:close-mobile-drawer", handleClose);
    };
  }, [openMenu, closeWithAnimation]);

  // Dismiss drawer automatically if viewport expands to desktop size (>= 1280px)
  useEffect(() => {
    function handleResize() {
      if (window.innerWidth >= 1280) {
        closeImmediately();
      }
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [closeImmediately]);

  // Escape key dismissal & background body scroll lock
  useEffect(() => {
    if (!showMoreMenu) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeWithAnimation();
      }
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMoreMenu, closeWithAnimation]);

  // Pointer event handlers for Grab Handle and Header
  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    source: "handle" | "header"
  ) => {
    if (e.button !== 0) return;
    dragSourceRef.current = source;
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    isDraggingRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignored
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const deltaY = e.clientY - dragStartYRef.current;
    if (deltaY > 0) {
      setDragY(deltaY);
    } else {
      // Rubber band resistance when pulling up
      setDragY(deltaY * 0.15);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignored
    }

    const deltaY = e.clientY - dragStartYRef.current;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = deltaY / elapsed;
    const isHandle = dragSourceRef.current === "handle";

    if (deltaY > 80 || velocity > 0.45) {
      closeWithAnimation();
    } else if (isHandle && Math.abs(deltaY) < 5 && elapsed < 250) {
      // Tap on the handle closes it
      closeWithAnimation();
    } else {
      setDragY(0);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignored
    }
    setDragY(0);
  };

  // Content touch drag interception when scrolled to top
  useEffect(() => {
    if (!showMoreMenu) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    let touchStartY = 0;
    let touchStartX = 0;
    let isTrackingContent = false;
    let startTime = 0;

    function handleTouchStart(e: TouchEvent) {
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch) return;
      if (sheet && sheet.scrollTop <= 0) {
        touchStartY = touch.clientY;
        touchStartX = touch.clientX;
        startTime = Date.now();
        isTrackingContent = true;
      }
    }

    function handleTouchMove(e: TouchEvent) {
      const touch = e.touches[0];
      if (!isTrackingContent || !sheet || !touch) return;
      const currentY = touch.clientY;
      const currentX = touch.clientX;
      const deltaY = currentY - touchStartY;
      const deltaX = currentX - touchStartX;

      if (deltaY > 6 && Math.abs(deltaY) > Math.abs(deltaX) && sheet.scrollTop <= 0) {
        if (e.cancelable) e.preventDefault();
        dragSourceRef.current = "content";
        isDraggingRef.current = true;
        setIsDragging(true);
        setDragY(deltaY);
      }
    }

    function handleTouchEnd(e: TouchEvent) {
      if (!isTrackingContent) return;
      isTrackingContent = false;
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        setIsDragging(false);
        const touchEndY = e.changedTouches[0]?.clientY ?? touchStartY;
        const totalDeltaY = touchEndY - touchStartY;
        const elapsed = Math.max(1, Date.now() - startTime);
        const velocity = totalDeltaY / elapsed;

        if (totalDeltaY > 80 || velocity > 0.45) {
          closeWithAnimation();
        } else {
          setDragY(0);
        }
      }
    }

    sheet.addEventListener("touchstart", handleTouchStart, { passive: true });
    sheet.addEventListener("touchmove", handleTouchMove, { passive: false });
    sheet.addEventListener("touchend", handleTouchEnd, { passive: true });
    sheet.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      sheet.removeEventListener("touchstart", handleTouchStart);
      sheet.removeEventListener("touchmove", handleTouchMove);
      sheet.removeEventListener("touchend", handleTouchEnd);
      sheet.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [showMoreMenu, closeWithAnimation]);

  const reducedMotion = prefersReducedMotion();
  const backdropRef = useRef<HTMLDivElement>(null);

  const sheetTransform = isClosing
    ? "translateY(120%)"
    : isDragging
      ? `translateY(${Math.max(0, dragY)}px)`
      : dragY > 0
        ? `translateY(${dragY}px)`
        : "";

  const sheetTransition =
    isDragging || reducedMotion
      ? "none"
      : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease";

  const backdropTransition = isDragging || reducedMotion ? "none" : "opacity 200ms ease";

  const backdropOpacity = isClosing
    ? 0
    : isDragging
      ? Math.max(0.1, 1 - Math.max(0, dragY) / 320)
      : 1;

  useEffect(() => {
    if (!showMoreMenu) return;
    const backdrop = backdropRef.current;
    if (backdrop) {
      backdrop.style.opacity = String(backdropOpacity);
      backdrop.style.transition = backdropTransition;
    }
    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.transform = sheetTransform;
      sheet.style.transition = sheetTransition;
      sheet.style.animation = isDragging || isClosing || dragY > 0 ? "none" : "";
    }
  }, [
    showMoreMenu,
    backdropOpacity,
    backdropTransition,
    sheetTransform,
    sheetTransition,
    isDragging,
    isClosing,
    dragY,
  ]);

  return {
    showMoreMenu,
    setShowMoreMenu,
    isDragging,
    sheetRef,
    backdropRef,
    openMenu,
    closeWithAnimation,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  };
}
