import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { acquireBodyScrollLock } from "../../../lib/body-scroll-lock";
import {
  cancelSwipe,
  createIdleSwipeState,
  endSwipe,
  isInteractiveTouchTarget,
  moveSwipe,
  type SheetSwipeState,
  startSwipe,
} from "../../../lib/sheet-swipe";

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
  const backdropRef = useRef<HTMLDivElement>(null);
  const pointerSwipeRef = useRef<SheetSwipeState>(createIdleSwipeState());
  const pointerStartTimeRef = useRef(0);
  const dragSourceRef = useRef<"handle" | "header" | "content">("handle");
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeImmediately = useCallback(() => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    pointerSwipeRef.current = cancelSwipe();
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
      pointerSwipeRef.current = cancelSwipe();
      setShowMoreMenu(false);
      setIsClosing(false);
      setDragY(0);
      setIsDragging(false);
    }, 220);
  }, [closeImmediately]);

  const openMenu = useCallback(() => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    pointerSwipeRef.current = createIdleSwipeState();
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

  // Escape key dismissal & ref-counted background body scroll lock
  useEffect(() => {
    if (!showMoreMenu) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeWithAnimation();
      }
    }

    const releaseScrollLock = acquireBodyScrollLock();
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMoreMenu, closeWithAnimation]);

  // Pointer event handlers for Grab Handle and Header powered by local sheet-swipe helper
  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    source: "handle" | "header"
  ) => {
    if (e.button !== 0) return;
    if (source === "header" && isInteractiveTouchTarget(e.target)) return;

    const now = Date.now();
    dragSourceRef.current = source;
    pointerStartTimeRef.current = now;
    pointerSwipeRef.current = startSwipe(e.clientX, e.clientY, now, false);
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignored when pointer capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerSwipeRef.current.active) return;

    const { state } = moveSwipe(pointerSwipeRef.current, e.clientX, e.clientY, Date.now(), {
      expanded: false,
      bodyScrollTop: 0,
    });
    pointerSwipeRef.current = state;

    if (!state.active) {
      setIsDragging(false);
      setDragY(0);
      return;
    }

    if (state.axis === "vertical") {
      if (state.dragY > 0) {
        setDragY(state.dragY);
      } else if (state.upwardPull > 0) {
        // Gentle rubber-band resistance when pulling upward on handle/header
        setDragY(-state.upwardPull * 0.15);
      } else {
        setDragY(0);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = pointerSwipeRef.current;
    if (!state.active) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignored
    }

    const now = Date.now();
    const outcome = endSwipe(state, { expanded: false }, now);
    pointerSwipeRef.current = createIdleSwipeState();
    setIsDragging(false);

    const isQuickHandleTap =
      dragSourceRef.current === "handle" &&
      !state.didDrag &&
      now - pointerStartTimeRef.current < 250;

    if (outcome === "dismiss" || isQuickHandleTap) {
      closeWithAnimation();
    } else {
      setDragY(0);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerSwipeRef.current.active) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignored
    }
    pointerSwipeRef.current = cancelSwipe();
    setIsDragging(false);
    setDragY(0);
  };

  // Content touch drag interception when scrolled to top (powered by local sheet-swipe helper)
  useEffect(() => {
    if (!showMoreMenu) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    let touchState: SheetSwipeState = createIdleSwipeState();

    const resetTouchSwipe = () => {
      touchState = cancelSwipe();
      setIsDragging(false);
      setDragY(0);
    };

    function handleTouchStart(e: TouchEvent) {
      if (pointerSwipeRef.current.active) return;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch || !sheet) return;
      if (sheet.scrollTop > 0) return;
      if (isInteractiveTouchTarget(e.target)) return;

      dragSourceRef.current = "content";
      touchState = startSwipe(touch.clientX, touch.clientY, Date.now(), true);
    }

    function handleTouchMove(e: TouchEvent) {
      if (!touchState.active || !sheet) return;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch) {
        resetTouchSwipe();
        return;
      }

      const result = moveSwipe(touchState, touch.clientX, touch.clientY, Date.now(), {
        expanded: false,
        bodyScrollTop: sheet.scrollTop,
      });
      touchState = result.state;

      if (!touchState.active) {
        setIsDragging(false);
        setDragY(0);
        return;
      }

      if (touchState.axis === "vertical") {
        if (result.preventDefault && e.cancelable) e.preventDefault();
        setIsDragging(touchState.dragY > 0);
        setDragY(Math.max(0, touchState.dragY));
      }
    }

    function handleTouchEnd() {
      if (!touchState.active) return;
      const prev = touchState;
      const outcome = endSwipe(prev, { expanded: false }, Date.now());
      touchState = createIdleSwipeState();
      setIsDragging(false);

      if (outcome === "dismiss") {
        closeWithAnimation();
      } else {
        setDragY(0);
      }
    }

    function handleTouchCancel() {
      if (!touchState.active) return;
      resetTouchSwipe();
    }

    sheet.addEventListener("touchstart", handleTouchStart, { passive: true });
    sheet.addEventListener("touchmove", handleTouchMove, { passive: false });
    sheet.addEventListener("touchend", handleTouchEnd, { passive: true });
    sheet.addEventListener("touchcancel", handleTouchCancel, { passive: true });

    return () => {
      sheet.removeEventListener("touchstart", handleTouchStart);
      sheet.removeEventListener("touchmove", handleTouchMove);
      sheet.removeEventListener("touchend", handleTouchEnd);
      sheet.removeEventListener("touchcancel", handleTouchCancel);
    };
  }, [showMoreMenu, closeWithAnimation]);

  const reducedMotion = prefersReducedMotion();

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
