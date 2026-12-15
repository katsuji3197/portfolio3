import { describe, expect, it } from '@jest/globals';
import {
  backdropStrength,
  canFlip,
  clampPan,
  fitImageToViewport,
  flipTransform,
  objectContainContentRect,
  lightboxDisplayUrl,
  lightboxPadding,
  maxZoomFor,
  nextWheelZoom,
  shouldDismissSwipe,
  toggledZoom,
  zoomAtPoint,
} from './lightbox-geometry';

const WIDE = { width: 6866, height: 3350 };

describe('fitImageToViewport', () => {
  it('fits a very wide image to the mobile content width', () => {
    const padding = lightboxPadding(390, true);
    const fitted = fitImageToViewport(WIDE.width, WIDE.height, {
      viewportWidth: 390,
      viewportHeight: 844,
      ...padding,
    });

    expect(fitted.width).toBeCloseTo(
      390 - padding.paddingLeft - padding.paddingRight,
      5
    );
    expect(fitted.height).toBeCloseTo(
      fitted.width * (WIDE.height / WIDE.width),
      5
    );
    expect(fitted.left).toBeCloseTo(padding.paddingLeft, 5);
    expect(fitted.top).toBeGreaterThan(padding.paddingTop);
  });

  it('does not upscale an image that already fits', () => {
    const padding = lightboxPadding(1440, false);
    const fitted = fitImageToViewport(480, 320, {
      viewportWidth: 1440,
      viewportHeight: 900,
      ...padding,
    });

    expect(fitted.width).toBeCloseTo(480, 5);
    expect(fitted.height).toBeCloseTo(320, 5);
    expect(fitted.left).toBeGreaterThan(padding.paddingLeft);
  });
});

describe('objectContainContentRect', () => {
  it('returns the letterboxed bitmap inside a wide frame', () => {
    const content = objectContainContentRect(
      { top: 100, left: 16, width: 800, height: 288 },
      1600,
      900
    );

    expect(content.height).toBeCloseTo(288, 5);
    expect(content.width).toBeCloseTo(288 * (1600 / 900), 5);
    expect(content.top).toBeCloseTo(100, 5);
    expect(content.left).toBeGreaterThan(16);
  });
});

describe('flipTransform', () => {
  it('maps the fitted rect back onto the source rect', () => {
    const source = { top: 400, left: 16, width: 200, height: 100 };
    const target = { top: 80, left: 40, width: 400, height: 200 };
    const delta = flipTransform(source, target);

    expect(delta.sx).toBeCloseTo(0.5, 5);
    expect(delta.sy).toBeCloseTo(0.5, 5);
    expect(target.left + target.width / 2 + delta.dx).toBeCloseTo(
      source.left + source.width / 2,
      5
    );
    expect(target.top + target.height / 2 + delta.dy).toBeCloseTo(
      source.top + source.height / 2,
      5
    );
    expect(canFlip(source, delta)).toBe(true);
  });

  it('rejects an empty source rect', () => {
    const source = { top: 0, left: 0, width: 0, height: 0 };
    const delta = flipTransform(source, {
      top: 10,
      left: 10,
      width: 100,
      height: 80,
    });
    expect(canFlip(source, delta)).toBe(false);
  });
});

describe('zoomAtPoint', () => {
  const frame = { centerX: 150, centerY: 400, width: 280, height: 140 };
  const viewport = { width: 300, height: 800 };

  it('keeps the cursor point stable on axes the image covers', () => {
    const current = { zoom: 1, panX: 0, panY: 0 };
    const clientX = 40;
    const clientY = 430;
    const next = zoomAtPoint(current, clientX, clientY, 2, frame, viewport, {
      min: 1,
      max: 8,
    });
    const localX = clientX - frame.centerX;
    const screenX = frame.centerX + next.panX + localX * next.zoom;

    expect(next.zoom).toBe(2);
    expect(screenX).toBeCloseTo(clientX, 5);
    // Scaled height still fits, so vertical pan stays centered.
    expect(next.panY).toBe(0);
  });

  it('centers the image again when it fits on an axis', () => {
    const fitted = clampPan({ zoom: 1, panX: 40, panY: -20 }, frame, viewport);
    expect(fitted.panX).toBe(0);
    expect(fitted.panY).toBe(0);
  });

  it('does not pan past the viewport edge once the image covers it', () => {
    const covering = { centerX: 150, centerY: 250, width: 280, height: 400 };
    const shortViewport = { width: 300, height: 500 };
    const zoomed = clampPan(
      { zoom: 3, panX: 9999, panY: -9999 },
      covering,
      shortViewport
    );
    const left =
      covering.centerX + zoomed.panX - (covering.width * zoomed.zoom) / 2;
    const right = left + covering.width * zoomed.zoom;
    const top =
      covering.centerY + zoomed.panY - (covering.height * zoomed.zoom) / 2;
    const bottom = top + covering.height * zoomed.zoom;

    expect(left).toBeLessThanOrEqual(0.01);
    expect(right).toBeGreaterThanOrEqual(shortViewport.width - 0.01);
    expect(top).toBeLessThanOrEqual(0.01);
    expect(bottom).toBeGreaterThanOrEqual(shortViewport.height - 0.01);
  });
});

describe('zoom helpers', () => {
  it('caps zoom near the intrinsic pixel size', () => {
    expect(maxZoomFor(6866, 358)).toBe(16);
    expect(maxZoomFor(800, 800)).toBe(3);
  });

  it('toggles between fit and a readable zoom', () => {
    expect(toggledZoom(1, 16)).toBe(2.5);
    expect(toggledZoom(2.5, 16)).toBe(1);
    expect(toggledZoom(1, 2)).toBe(2);
  });

  it('zooms in on wheel-up and out on wheel-down', () => {
    const zoomIn = nextWheelZoom(1, -120, 0, false, 8);
    const zoomOut = nextWheelZoom(2, 120, 0, false, 8);
    expect(zoomIn).toBeGreaterThan(1);
    expect(zoomOut).toBeLessThan(2);
    expect(nextWheelZoom(1, 400, 0, false, 8)).toBe(1);
  });
});

describe('swipe dismiss', () => {
  it('dismisses a long drag or a short flick downward', () => {
    expect(shouldDismissSwipe(130, 0)).toBe(true);
    expect(shouldDismissSwipe(70, 0.8)).toBe(true);
    expect(shouldDismissSwipe(40, 2)).toBe(false);
    expect(shouldDismissSwipe(70, 0.2)).toBe(false);
    expect(shouldDismissSwipe(-20, 1)).toBe(false);
  });

  it('fades the backdrop as the image is pulled down', () => {
    expect(backdropStrength(0)).toBe(1);
    expect(backdropStrength(210)).toBeCloseTo(0.5, 5);
    expect(backdropStrength(2000)).toBe(0.25);
  });
});

describe('lightboxDisplayUrl', () => {
  const png =
    'https://images.microcms-assets.io/assets/a/b/cybozu-flow-comparison-anon.png';

  it('requests a decodable WebP for very large MicroCMS images', () => {
    const url = new URL(lightboxDisplayUrl(png, 6866));
    expect(url.searchParams.get('w')).toBe('4096');
    expect(url.searchParams.get('fm')).toBe('webp');
    expect(url.searchParams.get('q')).toBe('80');
  });

  it('leaves smaller, external, and already sized URLs unchanged', () => {
    expect(lightboxDisplayUrl(png, 1440)).toBe(png);
    expect(lightboxDisplayUrl('https://example.com/huge.png', 8000)).toBe(
      'https://example.com/huge.png'
    );
    const sized = `${png}?w=1920`;
    expect(lightboxDisplayUrl(sized, 6866)).toBe(sized);
    expect(lightboxDisplayUrl('not a url', 9000)).toBe('not a url');
  });
});
