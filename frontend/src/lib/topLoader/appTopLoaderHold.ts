import NProgress from 'nprogress';

/**
 * Coordinates NextTopLoader with page waits so route switches show one continuous
 * top bar: click/nav start → shell loading hold → page data ready → done.
 */

let patched = false;
let activeCallers = 0;
let pendingNav = false;
let originalDone: ((force?: boolean) => typeof NProgress) | null = null;
let pendingNavSettleTimer: ReturnType<typeof setTimeout> | null = null;

/** Fallback if shell loading / page hold never mounts (soft nav, aborted click). */
const PENDING_NAV_SETTLE_MS = 3_000;
/** Hard cap so a stuck page-level hold can never pin the bar forever. */
const ACTIVE_HOLD_MAX_MS = 20_000;
let activeHoldSafetyTimer: ReturnType<typeof setTimeout> | null = null;

export function ensureNProgressHoldPatch() {
  if (patched || typeof window === 'undefined') return;
  patched = true;
  originalDone = NProgress.done.bind(NProgress) as (force?: boolean) => typeof NProgress;
  NProgress.done = ((force?: boolean) => {
    if (!force && (pendingNav || activeCallers > 0)) {
      return NProgress;
    }
    return originalDone?.(force) ?? NProgress;
  }) as typeof NProgress.done;
}

function startIfNeeded() {
  ensureNProgressHoldPatch();
  if (!NProgress.isStarted()) {
    NProgress.start();
  }
}

function clearPendingNavSettleTimer() {
  if (pendingNavSettleTimer) {
    clearTimeout(pendingNavSettleTimer);
    pendingNavSettleTimer = null;
  }
}

function schedulePendingNavSettle() {
  clearPendingNavSettleTimer();
  pendingNavSettleTimer = setTimeout(() => {
    pendingNavSettleTimer = null;
    settlePendingNav();
  }, PENDING_NAV_SETTLE_MS);
}

function clearActiveHoldSafetyTimer() {
  if (activeHoldSafetyTimer) {
    clearTimeout(activeHoldSafetyTimer);
    activeHoldSafetyTimer = null;
  }
}

function scheduleActiveHoldSafety() {
  clearActiveHoldSafetyTimer();
  activeHoldSafetyTimer = setTimeout(() => {
    activeHoldSafetyTimer = null;
    activeCallers = 0;
    pendingNav = false;
    clearPendingNavSettleTimer();
    originalDone?.(true);
  }, ACTIVE_HOLD_MAX_MS);
}

/** Mark an in-flight App Router navigation so pushState's done() cannot clear the bar. */
export function beginPendingNav() {
  const alreadyPending = pendingNav;
  pendingNav = true;
  startIfNeeded();
  // Refresh the settle window; do not restart progress if already running.
  schedulePendingNavSettle();
  if (alreadyPending && NProgress.isStarted()) {
    return;
  }
}

/**
 * Drop the nav hold. If a page/shell loader is holding, the bar keeps running.
 */
export function settlePendingNav() {
  clearPendingNavSettleTimer();
  pendingNav = false;
  if (activeCallers === 0) {
    originalDone?.(false);
  }
}

export function acquireAppTopLoaderHold() {
  startIfNeeded();
  activeCallers += 1;
  // Shell/page wait took over — nav hold is no longer needed.
  pendingNav = false;
  clearPendingNavSettleTimer();
  scheduleActiveHoldSafety();
}

export function releaseAppTopLoaderHold() {
  activeCallers = Math.max(0, activeCallers - 1);
  if (activeCallers === 0) {
    clearActiveHoldSafetyTimer();
    if (!pendingNav) {
      originalDone?.(false);
    }
  } else {
    scheduleActiveHoldSafety();
  }
}

export function getAppTopLoaderActiveCallers() {
  return activeCallers;
}

export function isPendingNav() {
  return pendingNav;
}
