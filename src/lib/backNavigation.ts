import { useEffect, useRef } from 'react';

interface BackHandlerEntry {
  id: string;
  onBackRef: { current: () => void };
}

const backStack: BackHandlerEntry[] = [];
let seqCounter = 0;
let suppressedPopCount = 0;
let fallbackHandler: (() => void) | null = null;
let rearmTimer: number | null = null;
let exitWarningPausedUntil = 0;

function currentUrl(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname + window.location.search + window.location.hash;
}

function readDepth(st: unknown): number {
  if (!st || typeof st !== 'object') return 0;
  const d = (st as Record<string, unknown>).depth;
  return typeof d === 'number' && Number.isFinite(d) && d >= 0 ? d : 0;
}

function isOurGuardState(st: unknown): boolean {
  if (!st || typeof st !== 'object') return false;
  const s = st as Record<string, unknown>;
  return Boolean(s.__prgGuard || s.__prgTab || s.__prgLayer);
}

function isRootState(st: unknown): boolean {
  return Boolean(st && typeof st === 'object' && (st as Record<string, unknown>).__prgRoot);
}

export function armRootGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    const st = window.history.state;
    if (!isOurGuardState(st)) {
      if (!isRootState(st)) {
        window.history.replaceState({ __prgRoot: true, depth: 0 }, '', currentUrl());
      }
      window.history.pushState({ __prgGuard: true, depth: 1 }, '', currentUrl());
    }
  } catch {
    // ignore history errors in restricted frames
  }
}

export function pauseGuardRearmForExitWindow(ms = 2600): void {
  exitWarningPausedUntil = Date.now() + ms;
  if (rearmTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(rearmTimer);
  }
  if (typeof window !== 'undefined') {
    rearmTimer = window.setTimeout(() => {
      rearmTimer = null;
      if (Date.now() >= exitWarningPausedUntil) {
        armRootGuard();
      }
    }, ms + 120);
  }
}

export function exitAppFromCurrentDepth(): void {
  if (typeof window === 'undefined') return;
  try {
    const depth = readDepth(window.history.state);
    suppressedPopCount += 1;
    window.history.go(-(depth + 1));
  } catch {
    // ignore
  }
}

export function pushTabHistoryStep(tabId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (!isOurGuardState(window.history.state)) {
      armRootGuard();
    }
    const nextDepth = Math.min(40, readDepth(window.history.state) + 1);
    window.history.pushState(
      { __prgTab: tabId, seq: ++seqCounter, depth: nextDepth },
      '',
      currentUrl(),
    );
  } catch {
    // ignore
  }
}

export function replaceUrlPreservingState(nextUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const state = window.history.state ?? { __prgRoot: true, depth: 0 };
    window.history.replaceState(state, '', nextUrl);
  } catch {
    // ignore
  }
}

export function initRootBackManager(onFallbackBack: () => void): () => void {
  fallbackHandler = onFallbackBack;
  if (typeof window === 'undefined') return () => {};

  armRootGuard();

  const handlePopState = () => {
    if (suppressedPopCount > 0) {
      suppressedPopCount -= 1;
      return;
    }

    if (backStack.length > 0) {
      const top = backStack.pop()!;
      top.onBackRef.current();
      return;
    }

    fallbackHandler?.();
  };

  const handleInteraction = () => {
    if (Date.now() < exitWarningPausedUntil) return;
    if (isRootState(window.history.state) || !window.history.state) {
      armRootGuard();
    }
  };

  window.addEventListener('popstate', handlePopState);
  window.addEventListener('pointerdown', handleInteraction, { passive: true });
  window.addEventListener('keydown', handleInteraction, { passive: true });

  return () => {
    window.removeEventListener('popstate', handlePopState);
    window.removeEventListener('pointerdown', handleInteraction);
    window.removeEventListener('keydown', handleInteraction);
    if (rearmTimer !== null) {
      window.clearTimeout(rearmTimer);
      rearmTimer = null;
    }
    if (fallbackHandler === onFallbackBack) {
      fallbackHandler = null;
    }
  };
}

/**
 * Registers an active modal, drawer, or sub-screen on the browser history stack so
 * pressing the device/browser Back button closes just that top layer instead of leaving the app.
 */
export function useBackHandler(
  active: boolean,
  onBack: () => void,
  layerKey: string,
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;

    const id = `${layerKey}:${++seqCounter}`;
    const entry: BackHandlerEntry = { id, onBackRef };
    backStack.push(entry);

    try {
      if (!isOurGuardState(window.history.state)) {
        armRootGuard();
      }
      const nextDepth = Math.min(40, readDepth(window.history.state) + 1);
      window.history.pushState({ __prgLayer: id, depth: nextDepth }, '', currentUrl());
    } catch {
      // ignore
    }

    return () => {
      const idx = backStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }

      try {
        const st = window.history.state as Record<string, unknown> | null;
        if (st && st.__prgLayer === id) {
          suppressedPopCount += 1;
          window.history.back();
        }
      } catch {
        // ignore
      }
    };
  }, [active, layerKey]);
}
