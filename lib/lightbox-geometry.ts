export type LightboxRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type ViewportBox = {
  viewportWidth: number;
  viewportHeight: number;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
};

export type FittedRect = LightboxRect;

export type ViewTransform = {
  zoom: number;
  panX: number;
  panY: number;
};

export type FrameMetrics = {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
};

export type FlipDelta = {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
};

export const LIGHTBOX_MOTION_MS = 280;
export const LIGHTBOX_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const DISMISS_DISTANCE_PX = 120;
export const DISMISS_FLICK_DISTANCE_PX = 56;
export const DISMISS_VELOCITY_PX_MS = 0.7;

/** Keep zoomed bitmaps inside a size mobile browsers can decode. */
export const MAX_LIGHTBOX_EDGE = 4096;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lightboxPadding(
  viewportWidth: number,
  hasCaption: boolean
): Pick<
  ViewportBox,
  'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft'
> {
  const compact = viewportWidth < 640;
  const side = compact ? 12 : 32;
  return {
    paddingTop: compact ? 64 : 72,
    paddingBottom: hasCaption ? (compact ? 88 : 104) : compact ? 20 : 28,
    paddingLeft: side,
    paddingRight: side,
  };
}

/**
 * Fit an image inside the viewport without upscaling past its intrinsic size.
 * The box is centered in the padded area so controls and a caption stay clear.
 */
export function fitImageToViewport(
  intrinsicWidth: number,
  intrinsicHeight: number,
  box: ViewportBox
): FittedRect {
  const availW = Math.max(
    1,
    box.viewportWidth - box.paddingLeft - box.paddingRight
  );
  const availH = Math.max(
    1,
    box.viewportHeight - box.paddingTop - box.paddingBottom
  );
  const iw = Math.max(1, intrinsicWidth);
  const ih = Math.max(1, intrinsicHeight);
  const scale = Math.min(availW / iw, availH / ih, 1);
  const width = iw * scale;
  const height = ih * scale;
  return {
    width,
    height,
    left: box.paddingLeft + (availW - width) / 2,
    top: box.paddingTop + (availH - height) / 2,
  };
}

/**
 * Visible bitmap inside an `object-fit: contain` box. The element box can be
 * a letterboxed frame, which would squash the open animation.
 */
export function objectContainContentRect(
  box: LightboxRect,
  intrinsicWidth: number,
  intrinsicHeight: number
): LightboxRect {
  if (
    box.width < 1 ||
    box.height < 1 ||
    intrinsicWidth < 1 ||
    intrinsicHeight < 1
  ) {
    return box;
  }
  const scale = Math.min(
    box.width / intrinsicWidth,
    box.height / intrinsicHeight
  );
  const width = intrinsicWidth * scale;
  const height = intrinsicHeight * scale;
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  };
}

export function flipTransform(
  source: LightboxRect,
  target: LightboxRect
): FlipDelta {
  const tw = Math.max(target.width, 1);
  const th = Math.max(target.height, 1);
  return {
    dx: source.left + source.width / 2 - (target.left + target.width / 2),
    dy: source.top + source.height / 2 - (target.top + target.height / 2),
    sx: source.width / tw,
    sy: source.height / th,
  };
}

export function canFlip(source: LightboxRect, delta: FlipDelta): boolean {
  return (
    source.width > 2 &&
    source.height > 2 &&
    Number.isFinite(delta.sx) &&
    Number.isFinite(delta.sy) &&
    delta.sx > 0.02 &&
    delta.sy > 0.02
  );
}

export function maxZoomFor(
  intrinsicWidth: number,
  fittedWidth: number
): number {
  if (fittedWidth <= 0) return 4;
  const oneToOne = Math.max(1, intrinsicWidth) / fittedWidth;
  return Math.min(16, Math.max(3, oneToOne));
}

/**
 * Zoom while keeping the image point under (clientX, clientY) fixed,
 * then clamp so a covering image can't be panned into empty space.
 */
export function zoomAtPoint(
  current: ViewTransform,
  clientX: number,
  clientY: number,
  nextZoom: number,
  frame: FrameMetrics,
  viewport: { width: number; height: number },
  limits: { min: number; max: number }
): ViewTransform {
  const zoom = clamp(nextZoom, limits.min, limits.max);
  const originX = frame.centerX + current.panX;
  const originY = frame.centerY + current.panY;
  const safeZoom = current.zoom > 0 ? current.zoom : 1;
  const localX = (clientX - originX) / safeZoom;
  const localY = (clientY - originY) / safeZoom;
  return clampPan(
    {
      zoom,
      panX: clientX - localX * zoom - frame.centerX,
      panY: clientY - localY * zoom - frame.centerY,
    },
    frame,
    viewport
  );
}

export function clampPan(
  current: ViewTransform,
  frame: FrameMetrics,
  viewport: { width: number; height: number }
): ViewTransform {
  const sw = frame.width * current.zoom;
  const sh = frame.height * current.zoom;
  return {
    zoom: current.zoom,
    panX: clampAxis(current.panX, sw, frame.centerX, viewport.width),
    panY: clampAxis(current.panY, sh, frame.centerY, viewport.height),
  };
}

function clampAxis(
  pan: number,
  scaledSize: number,
  center: number,
  viewportSize: number
): number {
  if (scaledSize <= viewportSize) return 0;
  const minPan = viewportSize - center - scaledSize / 2;
  const maxPan = scaledSize / 2 - center;
  return clamp(pan, Math.min(minPan, maxPan), Math.max(minPan, maxPan));
}

export function toggledZoom(currentZoom: number, maxZoom: number): number {
  if (currentZoom > 1.05) return 1;
  return Math.min(maxZoom, 2.5);
}

export function normalizeWheelDelta(deltaY: number, deltaMode: number): number {
  if (deltaMode === 1) return deltaY * 16;
  if (deltaMode === 2) return deltaY * 800;
  return deltaY;
}

export function nextWheelZoom(
  currentZoom: number,
  deltaY: number,
  deltaMode: number,
  ctrlKey: boolean,
  maxZoom: number
): number {
  const pixels = normalizeWheelDelta(deltaY, deltaMode);
  const scaled = ctrlKey ? pixels * 10 : pixels;
  const factor = Math.exp(-scaled * 0.0016);
  return clamp(currentZoom * factor, 1, maxZoom);
}

export function shouldDismissSwipe(
  offsetY: number,
  velocityY: number
): boolean {
  if (offsetY <= 0) return false;
  if (offsetY > DISMISS_DISTANCE_PX) return true;
  return (
    offsetY > DISMISS_FLICK_DISTANCE_PX && velocityY > DISMISS_VELOCITY_PX_MS
  );
}

/** 1 at rest, fading toward 0.25 as the image is dragged down. */
export function backdropStrength(offsetY: number): number {
  if (offsetY <= 0) return 1;
  return Math.max(0.25, 1 - offsetY / 420);
}

export function lightboxDisplayUrl(
  originalUrl: string,
  intrinsicWidth: number
): string {
  if (!Number.isFinite(intrinsicWidth) || intrinsicWidth <= MAX_LIGHTBOX_EDGE) {
    return originalUrl;
  }

  let url: URL;
  try {
    url = new URL(originalUrl);
  } catch {
    return originalUrl;
  }

  if (url.hostname !== 'images.microcms-assets.io') return originalUrl;
  if (url.searchParams.has('w')) return originalUrl;

  url.searchParams.set('w', String(MAX_LIGHTBOX_EDGE));
  url.searchParams.set('fm', 'webp');
  url.searchParams.set('q', '80');
  return url.href;
}

export function absoluteUrl(src: string, base: string): string {
  try {
    return new URL(src, base).href;
  } catch {
    return src;
  }
}
