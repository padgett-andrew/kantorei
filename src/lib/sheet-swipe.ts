/**
 * Framework-agnostic touch bottom-sheet swipe physics and target classification.
 *
 * Pure browser/Worker-safe TypeScript with zero external package or `node:*` imports
 * so Kantorei has zero runtime dependency on external design packages.
 */

interface TouchSample {
  y: number;
  time: number;
}

export interface SheetSwipeState {
  active: boolean;
  axis: "undecided" | "vertical" | "horizontal";
  startX: number;
  startY: number;
  fromBody: boolean;
  /** Non-negative downward translation in CSS pixels. Never negative. */
  dragY: number;
  /** Upward pull distance on grab handle/header only (never translates dialog negative). */
  upwardPull: number;
  didDrag: boolean;
  samples: TouchSample[];
}

export type SheetSwipeOutcome = "dismiss" | "collapse" | "expand" | "none";

const AXIS_LOCK_THRESHOLD_PX = 8;
const VELOCITY_WINDOW_MS = 120;
const DISMISS_DISTANCE_PX = 85;
const DISMISS_FLICK_MIN_PX = 24;
const DISMISS_VELOCITY_PX_MS = 0.55;
const COLLAPSE_MAX_DISTANCE_PX = 170;
const COLLAPSE_MAX_VELOCITY_PX_MS = 1.1;
const EXPAND_DISTANCE_PX = 36;
const EXPAND_FLICK_MIN_PX = 16;
const EXPAND_VELOCITY_PX_MS = -0.35;

export function createIdleSwipeState(): SheetSwipeState {
  return {
    active: false,
    axis: "undecided",
    startX: 0,
    startY: 0,
    fromBody: false,
    dragY: 0,
    upwardPull: 0,
    didDrag: false,
    samples: [],
  };
}

export function startSwipe(x: number, y: number, time: number, fromBody: boolean): SheetSwipeState {
  return {
    active: true,
    axis: "undecided",
    startX: x,
    startY: y,
    fromBody,
    dragY: 0,
    upwardPull: 0,
    didDrag: false,
    samples: [{ y, time }],
  };
}

function appendSample(samples: readonly TouchSample[], y: number, time: number): TouchSample[] {
  const next = [...samples, { y, time }];
  const cutoff = time - VELOCITY_WINDOW_MS;
  let firstKeep = next.length - 1;
  while (firstKeep > 0) {
    const prev = next[firstKeep - 1];
    if (!prev || prev.time < cutoff) break;
    firstKeep -= 1;
  }
  const sliceStart = Math.max(0, firstKeep - 1);
  return next.slice(sliceStart);
}

export function computeInstantVelocity(samples: readonly TouchSample[]): number {
  if (samples.length < 2) return 0;
  const last = samples[samples.length - 1];
  let anchor = samples[samples.length - 2];
  if (!last || !anchor) return 0;
  const cutoff = last.time - VELOCITY_WINDOW_MS;

  for (let i = samples.length - 2; i >= 0; i--) {
    const candidate = samples[i];
    if (candidate && candidate.time >= cutoff) {
      anchor = candidate;
    } else {
      break;
    }
  }

  const dt = Math.max(1, last.time - anchor.time);
  return (last.y - anchor.y) / dt;
}

export function moveSwipe(
  state: SheetSwipeState,
  x: number,
  y: number,
  time: number,
  opts: { expanded: boolean; bodyScrollTop: number }
): { state: SheetSwipeState; preventDefault: boolean } {
  if (!state.active) {
    return { state, preventDefault: false };
  }

  const dx = x - state.startX;
  const dy = y - state.startY;
  let axis = state.axis;

  if (axis === "undecided") {
    if (Math.abs(dx) < AXIS_LOCK_THRESHOLD_PX && Math.abs(dy) < AXIS_LOCK_THRESHOLD_PX) {
      return {
        state: {
          ...state,
          samples: appendSample(state.samples, y, time),
        },
        preventDefault: false,
      };
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      return {
        state: {
          ...createIdleSwipeState(),
          axis: "horizontal",
        },
        preventDefault: false,
      };
    }
    axis = "vertical";
  }

  if (axis !== "vertical") {
    return { state, preventDefault: false };
  }

  if (state.fromBody && (dy < 0 || opts.bodyScrollTop > 0)) {
    return {
      state: createIdleSwipeState(),
      preventDefault: false,
    };
  }

  const samples = appendSample(state.samples, y, time);

  if (dy > 0) {
    return {
      state: {
        ...state,
        axis: "vertical",
        dragY: dy,
        upwardPull: 0,
        didDrag: state.didDrag || dy >= AXIS_LOCK_THRESHOLD_PX,
        samples,
      },
      preventDefault: true,
    };
  }

  if (!state.fromBody && !opts.expanded && dy < 0) {
    const upwardPull = -dy;
    return {
      state: {
        ...state,
        axis: "vertical",
        dragY: 0,
        upwardPull,
        didDrag: state.didDrag || upwardPull >= AXIS_LOCK_THRESHOLD_PX,
        samples,
      },
      preventDefault: true,
    };
  }

  return {
    state: {
      ...state,
      axis: "vertical",
      dragY: 0,
      upwardPull: 0,
      samples,
    },
    preventDefault: false,
  };
}

export function endSwipe(
  state: SheetSwipeState,
  opts: { expanded: boolean },
  endTime?: number
): SheetSwipeOutcome {
  if (!state.active || state.axis !== "vertical") {
    return "none";
  }

  const lastSample = state.samples.length > 0 ? state.samples[state.samples.length - 1] : undefined;
  const isStaleRelease =
    endTime !== undefined &&
    lastSample !== undefined &&
    endTime - lastSample.time > VELOCITY_WINDOW_MS;
  const velocity = isStaleRelease ? 0 : computeInstantVelocity(state.samples);

  if (
    state.dragY > DISMISS_DISTANCE_PX ||
    (state.dragY >= DISMISS_FLICK_MIN_PX && velocity > DISMISS_VELOCITY_PX_MS)
  ) {
    if (
      opts.expanded &&
      state.dragY < COLLAPSE_MAX_DISTANCE_PX &&
      velocity < COLLAPSE_MAX_VELOCITY_PX_MS
    ) {
      return "collapse";
    }
    return "dismiss";
  }

  if (
    !state.fromBody &&
    !opts.expanded &&
    (state.upwardPull > EXPAND_DISTANCE_PX ||
      (state.upwardPull >= EXPAND_FLICK_MIN_PX && velocity < EXPAND_VELOCITY_PX_MS))
  ) {
    return "expand";
  }

  return "none";
}

export function cancelSwipe(): SheetSwipeState {
  return createIdleSwipeState();
}

export function isInteractiveTouchTarget(
  target: EventTarget | null,
  grabHandleEl?: HTMLElement | null
): boolean {
  if (!target || typeof Element === "undefined") {
    return false;
  }
  const el =
    target instanceof Element
      ? target
      : typeof Node !== "undefined" && target instanceof Node
        ? target.parentElement
        : null;
  if (!el) return false;
  if (grabHandleEl?.contains(el)) {
    return false;
  }
  return Boolean(el.closest("button, a, input, select, textarea"));
}
