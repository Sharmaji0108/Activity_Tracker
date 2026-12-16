export const FLOATING_NOTE_DEFAULT_WIDTH = 280;
export const FLOATING_NOTE_MOBILE_WIDTH = 246;
export const FLOATING_NOTE_MINIMIZED_HEIGHT = 46;
export const FLOATING_NOTE_ESTIMATED_HEIGHT = 230;
const EDGE_GAP = 10;

export function getEstimatedFloatingDimensions(isMinimized = false) {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const maxAllowedWidth = Math.max(210, vw - EDGE_GAP * 2);
  const targetWidth =
    vw <= 480 ? FLOATING_NOTE_MOBILE_WIDTH : FLOATING_NOTE_DEFAULT_WIDTH;

  return {
    width: Math.min(targetWidth, maxAllowedWidth),
    height: isMinimized
      ? FLOATING_NOTE_MINIMIZED_HEIGHT
      : FLOATING_NOTE_ESTIMATED_HEIGHT,
  };
}

export function getFloatingWorkspaceBounds() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { minX: 16, minY: 74, maxX: 1200, maxY: 760 };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const navbar = document.querySelector(".db-navbar");
  const mainEl = document.querySelector(".dashboard-main");

  const navbarRect = navbar ? navbar.getBoundingClientRect() : null;
  const mainRect = mainEl ? mainEl.getBoundingClientRect() : null;

  const minX =
    vw > 860 && mainRect
      ? Math.max(EDGE_GAP, Math.round(mainRect.left) + EDGE_GAP)
      : EDGE_GAP;
  const minY = navbarRect
    ? Math.max(EDGE_GAP, Math.round(navbarRect.bottom) + EDGE_GAP)
    : 72;

  return {
    minX,
    minY,
    maxX: Math.max(minX + 200, vw - EDGE_GAP),
    maxY: Math.max(minY + 60, vh - EDGE_GAP),
  };
}

export function clampNoteCoordinates({ x, y, width, height, bounds }) {
  const resolvedBounds = bounds || getFloatingWorkspaceBounds();
  const maxLeft = Math.max(resolvedBounds.minX, resolvedBounds.maxX - width);
  const maxTop = Math.max(resolvedBounds.minY, resolvedBounds.maxY - height);

  return {
    x: Math.round(
      Math.min(Math.max(Number(x) || 0, resolvedBounds.minX), maxLeft)
    ),
    y: Math.round(
      Math.min(Math.max(Number(y) || 0, resolvedBounds.minY), maxTop)
    ),
  };
}

function getIntersectionArea(a, b) {
  const overlapX = Math.max(
    0,
    Math.min(a.right, b.right) - Math.max(a.left, b.left)
  );
  const overlapY = Math.max(
    0,
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  );
  return overlapX * overlapY;
}

function collectProtectedRects() {
  if (typeof document === "undefined") {
    return [];
  }

  const selectors = [
    ".db-page-header .db-btn",
    ".db-toolbar",
    ".db-welcome-actions",
    ".db-table thead",
    ".notes-composer-card",
    "form button[type='submit']",
  ].join(",");

  const rects = [];
  const elements = document.querySelectorAll(selectors);
  for (const el of elements) {
    if (
      el.closest(".floating-notes-layer") ||
      el.closest(".db-modal-backdrop")
    ) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rects.push({
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      });
    }
  }
  return rects;
}

export function findCollisionAwareInitialPosition({
  existingNotes = [],
  width,
  height,
}) {
  const bounds = getFloatingWorkspaceBounds();
  const maxLeft = Math.max(bounds.minX, bounds.maxX - width);
  const maxTop = Math.max(bounds.minY, bounds.maxY - height);

  const existingRects = existingNotes.map((n) => {
    const dims = getEstimatedFloatingDimensions(Boolean(n.isMinimized));
    const clamped = clampNoteCoordinates({
      x: n.floatingX ?? maxLeft,
      y: n.floatingY ?? bounds.minY,
      width: dims.width,
      height: dims.height,
      bounds,
    });
    return {
      left: clamped.x,
      top: clamped.y,
      right: clamped.x + dims.width,
      bottom: clamped.y + dims.height,
    };
  });

  const protectedRects = collectProtectedRects();

  const candidates = [];
  const stepX = Math.max(32, Math.round(width * 0.4));
  const stepY = 44;

  // Scan right-side and lower-right workspace slots before middle page areas
  for (let x = maxLeft; x >= bounds.minX; x -= stepX) {
    for (let y = maxTop; y >= bounds.minY; y -= stepY) {
      candidates.push({ x, y });
    }
  }
  candidates.push({ x: maxLeft, y: bounds.minY });

  let best = { x: maxLeft, y: maxTop };
  let bestScore = Number.POSITIVE_INFINITY;

  for (const cand of candidates) {
    const clamped = clampNoteCoordinates({
      x: cand.x,
      y: cand.y,
      width,
      height,
      bounds,
    });
    const rect = {
      left: clamped.x,
      top: clamped.y,
      right: clamped.x + width,
      bottom: clamped.y + height,
    };

    let noteOverlap = 0;
    for (const er of existingRects) {
      noteOverlap += getIntersectionArea(rect, er);
    }

    let uiOverlap = 0;
    for (const pr of protectedRects) {
      uiOverlap += getIntersectionArea(rect, pr);
    }

    const score =
      noteOverlap * 3 + uiOverlap * 2 + (maxLeft - clamped.x) * 0.05;
    if (score < bestScore) {
      bestScore = score;
      best = clamped;
      if (score <= 5) {
        break;
      }
    }
  }

  return best;
}

export function computeContentClearance(floatingNotesWithRects) {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !Array.isArray(floatingNotesWithRects) ||
    floatingNotesWithRects.length === 0
  ) {
    return { paddingBottom: 0, paddingRight: 0 };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const contentEl = document.querySelector(".dashboard-content");
  if (!contentEl) {
    return { paddingBottom: 0, paddingRight: 0 };
  }

  const contentRect = contentEl.getBoundingClientRect();
  let extraBottom = 0;
  let extraRight = 0;

  for (const item of floatingNotesWithRects) {
    if (item.isMinimized) {
      if (item.y > vh - 120) {
        extraBottom = Math.max(extraBottom, 64);
      }
      continue;
    }

    const noteRect = {
      left: item.x,
      top: item.y,
      right: item.x + item.width,
      bottom: item.y + item.height,
    };

    const overlapsContent = getIntersectionArea(noteRect, contentRect) > 0;
    if (!overlapsContent) {
      continue;
    }

    if (noteRect.bottom > vh - 180) {
      extraBottom = Math.max(extraBottom, Math.min(240, item.height + 24));
    }

    if (
      vw >= 1280 &&
      noteRect.left > vw * 0.68 &&
      noteRect.left < contentRect.right
    ) {
      const intrusion = Math.round(contentRect.right - noteRect.left + 16);
      extraRight = Math.max(extraRight, Math.min(180, Math.max(0, intrusion)));
    }
  }

  return {
    paddingBottom: extraBottom,
    paddingRight: extraRight,
  };
}
