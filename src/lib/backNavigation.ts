import { useEffect, useRef } from 'react';

interface BackHandlerEntry {
  id: string;
  onBackRef: { current: () => void };
}

const backStack: BackHandlerEntry[] = [];
let seqCounter = 0;
let fallbackHandler: (() => void) | null = null;
let rearmTimer: number | null = null;
let exitWarningPausedUntil = 0;

function currentUrl(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname + window.location.search + window.location.hash;
}

function isGuardState(st: unknown): boolean {
  if (!st || typeof st !== 'object') return false;
  return Boolean((st as Record<string, unknown>).__prgGuard);
}

function isRootState(st: unknown): boolean {
  if (!st || typeof st !== 'object') return false;
  return Boolean((st as Record<string, unknown>).__prgRoot);
}

export function armRootGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    const st = window.history.state;
    if (!isGuardState(st)) {
      if (!isRootState(st)) {
        window.history.replaceState({ __prgRoot: true }, '', currentUrl());
      }
      window.history.pushState({ __prgGuard: true }, '', currentUrl());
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
    }, ms + 80);
  }
}

export function exitAppFromCurrentDepth(): void {
  if (typeof window === 'undefined') return;
  try {
    // Leave the web application to the previous site or browser start
    window.history.go(-2);
  } catch {
    // ignore
  }
}

export function pushTabHistoryStep(_tabId: string): void {
  // Guard is always maintained; tab transitions are cleanly recorded by tabHistoryRef
  armRootGuard();
}

export function replaceUrlPreservingState(nextUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const state = window.history.state ?? { __prgRoot: true };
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
    // 1. If any modal / dialog / sheet is open, close the topmost one (LIFO)
    if (backStack.length > 0) {
      const top = backStack.pop()!;
      top.onBackRef.current();
      armRootGuard();
      return;
    }

    // 2. Otherwise route to tab history / live session guard / root exit
    fallbackHandler?.();
  };

  const handleInteraction = () => {
    if (Date.now() < exitWarningPausedUntil) return;
    if (!isGuardState(window.history.state)) {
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
 * pressing the device/browser Back button closes just that top layer cleanly.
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
    armRootGuard();

    return () => {
      const idx = backStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [active, layerKey]);
}
