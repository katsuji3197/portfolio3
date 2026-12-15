'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowTopRightOnSquareIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  absoluteUrl,
  backdropStrength,
  canFlip,
  clampPan,
  fitImageToViewport,
  flipTransform,
  lightboxDisplayUrl,
  objectContainContentRect,
  lightboxPadding,
  LIGHTBOX_EASING,
  LIGHTBOX_MOTION_MS,
  maxZoomFor,
  nextWheelZoom,
  shouldDismissSwipe,
  toggledZoom,
  zoomAtPoint,
  type FittedRect,
  type ViewTransform,
} from '@/lib/lightbox-geometry';

export type LightboxSource = {
  originalUrl: string;
  displayUrl: string;
  previewUrl: string;
  alt: string;
  caption: string | null;
  intrinsicWidth: number;
  intrinsicHeight: number;
  trigger: HTMLButtonElement;
  img: HTMLImageElement;
};

type ImageLightboxProps = {
  source: LightboxSource;
  onClosed: () => void;
};

type PointerPoint = { x: number; y: number };

type Gesture =
  | { kind: 'none' }
  | { kind: 'pending'; id: number; x: number; y: number; t: number }
  | {
      kind: 'dismiss';
      id: number;
      startY: number;
      lastY: number;
      lastT: number;
      velocity: number;
    }
  | {
      kind: 'pan';
      id: number;
      startX: number;
      startY: number;
      originPanX: number;
      originPanY: number;
    }
  | {
      kind: 'pinch';
      startDist: number;
      startZoom: number;
      startPanX: number;
      startPanY: number;
      midX: number;
      midY: number;
    }
  | { kind: 'ignore'; id: number };

const IDENTITY = 'translate3d(0px, 0px, 0px) scale(1, 1)';

function readPositiveAttr(element: Element, name: string): number | null {
  const raw = element.getAttribute(name);
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  return value > 0 ? value : null;
}

export function readLightboxSource(
  img: HTMLImageElement,
  trigger: HTMLButtonElement
): LightboxSource {
  const raw = img.getAttribute('src') || img.currentSrc || img.src;
  const originalUrl = absoluteUrl(raw, window.location.href);
  let intrinsicWidth = readPositiveAttr(img, 'width') ?? img.naturalWidth;
  let intrinsicHeight = readPositiveAttr(img, 'height') ?? img.naturalHeight;
  if (intrinsicWidth < 1 || intrinsicHeight < 1) {
    const rect = img.getBoundingClientRect();
    intrinsicWidth = rect.width || 1;
    intrinsicHeight = rect.height || 1;
  }

  const figure = img.closest('figure');
  const captionText =
    figure
      ?.querySelector('figcaption')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';

  return {
    originalUrl,
    displayUrl: lightboxDisplayUrl(originalUrl, intrinsicWidth),
    previewUrl: img.currentSrc || originalUrl,
    alt: img.alt.trim(),
    caption: captionText || null,
    intrinsicWidth,
    intrinsicHeight,
    trigger,
    img,
  };
}

function lockBodyScroll(): () => void {
  const body = document.body;
  const html = document.documentElement;
  const scrollY = window.scrollY;
  const scrollbarGap = Math.max(0, window.innerWidth - html.clientWidth);
  const prev = {
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    paddingRight: body.style.paddingRight,
    overflow: html.style.overflow,
  };

  html.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  if (scrollbarGap > 0) {
    const current = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${current + scrollbarGap}px`;
  }

  return () => {
    body.style.position = prev.position;
    body.style.top = prev.top;
    body.style.left = prev.left;
    body.style.right = prev.right;
    body.style.width = prev.width;
    body.style.paddingRight = prev.paddingRight;
    html.style.overflow = prev.overflow;
    window.scrollTo(0, scrollY);
  };
}

function cssTransform(value: string): string {
  return !value || value === 'none' ? IDENTITY : value;
}

function measureSourceRect(img: HTMLImageElement) {
  const box = img.getBoundingClientRect();
  const rect = {
    top: box.top,
    left: box.left,
    width: box.width,
    height: box.height,
  };
  if (getComputedStyle(img).objectFit !== 'contain') return rect;
  return objectContainContentRect(rect, img.naturalWidth, img.naturalHeight);
}

function sourceCaption(img: HTMLImageElement): HTMLElement | null {
  const caption = img.closest('figure')?.querySelector('figcaption');
  return caption instanceof HTMLElement ? caption : null;
}

function setSourceHidden(img: HTMLImageElement, hidden: boolean) {
  const visibility = hidden ? 'hidden' : '';
  img.style.visibility = visibility;
  const caption = sourceCaption(img);
  if (caption) caption.style.visibility = visibility;
}

function wait(ms: number) {
  return new Promise(resolve => {
    window.setTimeout(resolve, ms);
  });
}

export default function ImageLightbox({
  source,
  onClosed,
}: ImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const fittedRef = useRef<FittedRect | null>(null);
  const viewRef = useRef<ViewTransform>({ zoom: 1, panX: 0, panY: 0 });
  const pointersRef = useRef(new Map<number, PointerPoint>());
  const gestureRef = useRef<Gesture>({ kind: 'none' });
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const settledRef = useRef(false);
  const closingRef = useRef(false);
  const reduceRef = useRef(false);
  const openedAtRef = useRef(0);
  const maxZoomRef = useRef(4);
  const viewportRef = useRef({ width: 1, height: 1 });
  const onClosedRef = useRef(onClosed);
  const [photoSrc, setPhotoSrc] = useState(
    source.previewUrl || source.displayUrl
  );

  onClosedRef.current = onClosed;

  const labelId = useId();
  const dialogLabel = source.caption || source.alt || '拡大画像';

  function metrics() {
    const fitted = fittedRef.current;
    if (!fitted) return null;
    return {
      width: fitted.width,
      height: fitted.height,
      centerX: fitted.left + fitted.width / 2,
      centerY: fitted.top + fitted.height / 2,
    };
  }

  function applyView(next: ViewTransform, animate: boolean) {
    viewRef.current = next;
    const photo = photoRef.current;
    const dialog = dialogRef.current;
    if (!photo) return;
    photo.style.transition =
      animate && !reduceRef.current
        ? `transform 200ms ${LIGHTBOX_EASING}`
        : 'none';
    photo.style.transform = `translate3d(${next.panX}px, ${next.panY}px, 0) scale(${next.zoom})`;
    if (dialog) {
      dialog.dataset.zoomed = next.zoom > 1.02 ? 'true' : 'false';
    }
  }

  function placeFrame() {
    const frame = frameRef.current;
    if (!frame) return null;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const padding = lightboxPadding(viewportWidth, Boolean(source.caption));
    const fitted = fitImageToViewport(
      source.intrinsicWidth,
      source.intrinsicHeight,
      {
        viewportWidth,
        viewportHeight,
        ...padding,
      }
    );
    frame.style.top = `${fitted.top}px`;
    frame.style.left = `${fitted.left}px`;
    frame.style.width = `${fitted.width}px`;
    frame.style.height = `${fitted.height}px`;
    fittedRef.current = fitted;
    viewportRef.current = { width: viewportWidth, height: viewportHeight };
    maxZoomRef.current = maxZoomFor(source.intrinsicWidth, fitted.width);
    return fitted;
  }

  function zoomTo(
    nextZoom: number,
    clientX: number,
    clientY: number,
    animate: boolean
  ) {
    const frame = metrics();
    if (!frame) return;
    const limits = { min: 1, max: maxZoomRef.current };
    const next =
      nextZoom <= 1.001
        ? { zoom: 1, panX: 0, panY: 0 }
        : zoomAtPoint(
            viewRef.current,
            clientX,
            clientY,
            nextZoom,
            frame,
            viewportRef.current,
            limits
          );
    applyView(next, animate);
  }

  function setDrag(offsetY: number) {
    const frame = frameRef.current;
    const dialog = dialogRef.current;
    if (!frame || !dialog) return;
    frame.style.transform = `translate3d(0px, ${offsetY}px, 0)`;
    dialog.style.setProperty(
      '--lb-backdrop',
      String(backdropStrength(offsetY))
    );
    dialog.dataset.dragging = offsetY > 0 ? 'true' : 'false';
  }

  function snapFrameBack() {
    const frame = frameRef.current;
    const dialog = dialogRef.current;
    if (!frame || !dialog) return;
    dialog.dataset.dragging = 'false';
    const current = cssTransform(getComputedStyle(frame).transform);
    const animation = frame.animate(
      [{ transform: current }, { transform: IDENTITY }],
      {
        duration: reduceRef.current ? 0 : 200,
        easing: LIGHTBOX_EASING,
        fill: 'forwards',
      }
    );
    animation.onfinish = () => {
      frame.style.transform = 'none';
      animation.cancel();
    };
    dialog.style.setProperty('--lb-backdrop', '1');
  }

  function pointInPhoto(x: number, y: number) {
    const photo = photoRef.current;
    if (!photo) return false;
    const rect = photo.getBoundingClientRect();
    return (
      x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
    );
  }

  async function requestClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    settledRef.current = false;

    const dialog = dialogRef.current;
    const frame = frameRef.current;
    dialog?.setAttribute('data-settled', 'false');
    dialog?.setAttribute('data-dragging', 'false');
    dialog?.setAttribute('data-panning', 'false');
    dialog?.style.setProperty('--lb-settled', '0');
    dialog?.style.setProperty('--lb-backdrop', '0');
    applyView({ zoom: 1, panX: 0, panY: 0 }, !reduceRef.current);

    if (frame && dialog && !reduceRef.current) {
      const current = cssTransform(getComputedStyle(frame).transform);
      frame.getAnimations().forEach(animation => animation.cancel());
      frame.style.transform = current;
      const sourceRect = measureSourceRect(source.img);
      const target = fittedRef.current;
      const delta = target ? flipTransform(sourceRect, target) : null;
      if (target && delta && canFlip(sourceRect, delta)) {
        const animation = frame.animate(
          [
            { transform: current },
            {
              transform: `translate3d(${delta.dx}px, ${delta.dy}px, 0) scale(${delta.sx}, ${delta.sy})`,
            },
          ],
          {
            duration: LIGHTBOX_MOTION_MS,
            easing: LIGHTBOX_EASING,
            fill: 'forwards',
          }
        );
        await animation.finished.catch(() => undefined);
      } else {
        await wait(LIGHTBOX_MOTION_MS);
      }
    } else {
      await wait(LIGHTBOX_MOTION_MS);
    }

    setSourceHidden(source.img, false);
    if (dialog?.open) dialog.close();
    if (source.trigger.isConnected) {
      source.trigger.focus({ preventScroll: true });
    }
    onClosedRef.current();
  }

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const frame = frameRef.current;
    if (!dialog || !frame) return;

    reduceRef.current = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    openedAtRef.current = performance.now();
    const unlock = lockBodyScroll();
    const sourceRect = measureSourceRect(source.img);
    setSourceHidden(source.img, true);
    const fitted = placeFrame();

    try {
      if (!dialog.open) dialog.showModal();
    } catch {
      // The dialog can already be open during a strict-mode remount.
    }

    closeRef.current?.focus({ preventScroll: true });

    const delta = fitted ? flipTransform(sourceRect, fitted) : null;
    const flip = Boolean(
      fitted && delta && canFlip(sourceRect, delta) && !reduceRef.current
    );

    let cancelled = false;
    const settle = () => {
      if (cancelled || closingRef.current) return;
      frame.style.transform = 'none';
      settledRef.current = true;
      dialog.dataset.settled = 'true';
      dialog.style.setProperty('--lb-settled', '1');
    };

    if (!flip || !delta) {
      frame.style.transform = 'none';
      dialog.style.setProperty('--lb-backdrop', '0');
      requestAnimationFrame(() => {
        if (cancelled) return;
        dialog.style.setProperty('--lb-backdrop', '1');
        settle();
      });
    } else {
      const start = `translate3d(${delta.dx}px, ${delta.dy}px, 0) scale(${delta.sx}, ${delta.sy})`;
      frame.style.transform = start;
      dialog.style.setProperty('--lb-backdrop', '0');
      const animation = frame.animate(
        [{ transform: start }, { transform: IDENTITY }],
        {
          duration: LIGHTBOX_MOTION_MS,
          easing: LIGHTBOX_EASING,
          fill: 'forwards',
        }
      );
      animation.onfinish = () => {
        animation.cancel();
        settle();
      };
      requestAnimationFrame(() => {
        if (!cancelled) dialog.style.setProperty('--lb-backdrop', '1');
      });
    }

    return () => {
      cancelled = true;
      setSourceHidden(source.img, false);
      frame.getAnimations().forEach(animation => animation.cancel());
      unlock();
      if (dialog.open) dialog.close();
    };
    // The open animation is tied to this source. Gesture helpers close over refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  useEffect(() => {
    const full = source.displayUrl;
    const preview = source.previewUrl || full;
    if (!full || full === preview) {
      setPhotoSrc(full || preview);
      return;
    }

    setPhotoSrc(preview);
    let cancelled = false;
    const loader = new Image();
    loader.decoding = 'async';
    loader.onload = () => {
      if (!cancelled) setPhotoSrc(full);
    };
    loader.src = full;
    return () => {
      cancelled = true;
    };
  }, [source]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onWheel = (event: WheelEvent) => {
      if (!settledRef.current || closingRef.current) return;
      const frame = metrics();
      if (!frame) return;
      event.preventDefault();
      const nextZoom = nextWheelZoom(
        viewRef.current.zoom,
        event.deltaY,
        event.deltaMode,
        event.ctrlKey,
        maxZoomRef.current
      );
      zoomTo(nextZoom, event.clientX, event.clientY, false);
    };

    const onResize = () => {
      if (closingRef.current || !settledRef.current) return;
      if (dialog.dataset.dragging === 'true') return;
      placeFrame();
      const frame = metrics();
      if (!frame) return;
      applyView(clampPan(viewRef.current, frame, viewportRef.current), false);
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = [
        ...dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])'
        ),
      ];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last || !dialog.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener('wheel', onWheel, { passive: false });
    dialog.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      dialog.removeEventListener('wheel', onWheel);
      dialog.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
    // Listeners read the latest source through refs updated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  function beginPinch() {
    const points = [...pointersRef.current.values()];
    if (points.length < 2) return;
    if (gestureRef.current.kind === 'dismiss') snapFrameBack();
    const dist = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );
    gestureRef.current = {
      kind: 'pinch',
      startDist: Math.max(dist, 1),
      startZoom: viewRef.current.zoom,
      startPanX: viewRef.current.panX,
      startPanY: viewRef.current.panY,
      midX: (points[0].x + points[1].x) / 2,
      midY: (points[0].y + points[1].y) / 2,
    };
    dialogRef.current?.setAttribute('data-dragging', 'false');
    dialogRef.current?.setAttribute('data-panning', 'true');
  }

  function movePinch() {
    const gesture = gestureRef.current;
    const frame = metrics();
    if (gesture.kind !== 'pinch' || !frame) return;
    const points = [...pointersRef.current.values()];
    if (points.length < 2) return;
    const dist = Math.hypot(
      points[0].x - points[1].x,
      points[0].y - points[1].y
    );
    const midX = (points[0].x + points[1].x) / 2;
    const midY = (points[0].y + points[1].y) / 2;
    const zoomed = zoomAtPoint(
      {
        zoom: gesture.startZoom,
        panX: gesture.startPanX,
        panY: gesture.startPanY,
      },
      gesture.midX,
      gesture.midY,
      gesture.startZoom * (dist / gesture.startDist),
      frame,
      viewportRef.current,
      { min: 1, max: maxZoomRef.current }
    );
    applyView(
      clampPan(
        {
          zoom: zoomed.zoom,
          panX: zoomed.panX + (midX - gesture.midX),
          panY: zoomed.panY + (midY - gesture.midY),
        },
        frame,
        viewportRef.current
      ),
      false
    );
  }

  function onPointerDown(event: React.PointerEvent<HTMLDialogElement>) {
    if (!settledRef.current || closingRef.current) return;
    const target = event.target;
    if (
      !(target instanceof Element) ||
      target.closest('a, button, .image-lightbox-caption')
    ) {
      return;
    }

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);

    if (pointersRef.current.size >= 2) {
      beginPinch();
      return;
    }

    gestureRef.current = {
      kind: 'pending',
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDialogElement>) {
    const point = pointersRef.current.get(event.pointerId);
    if (!point || closingRef.current) return;
    point.x = event.clientX;
    point.y = event.clientY;

    if (gestureRef.current.kind === 'pinch') {
      movePinch();
      return;
    }

    const gesture = gestureRef.current;
    if ('id' in gesture && gesture.id !== event.pointerId) return;

    if (gesture.kind === 'pending') {
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (Math.hypot(dx, dy) < 8) return;
      if (viewRef.current.zoom > 1.02) {
        gestureRef.current = {
          kind: 'pan',
          id: gesture.id,
          startX: gesture.x,
          startY: gesture.y,
          originPanX: viewRef.current.panX,
          originPanY: viewRef.current.panY,
        };
        dialogRef.current?.setAttribute('data-panning', 'true');
      } else if (
        event.pointerType === 'touch' &&
        dy > 0 &&
        Math.abs(dy) > Math.abs(dx)
      ) {
        gestureRef.current = {
          kind: 'dismiss',
          id: gesture.id,
          startY: gesture.y,
          lastY: event.clientY,
          lastT: event.timeStamp,
          velocity: 0,
        };
        setDrag(dy);
      } else {
        gestureRef.current = { kind: 'ignore', id: gesture.id };
      }
      return;
    }

    if (gesture.kind === 'pan') {
      const frame = metrics();
      if (!frame) return;
      applyView(
        clampPan(
          {
            zoom: viewRef.current.zoom,
            panX: gesture.originPanX + (event.clientX - gesture.startX),
            panY: gesture.originPanY + (event.clientY - gesture.startY),
          },
          frame,
          viewportRef.current
        ),
        false
      );
      return;
    }

    if (gesture.kind === 'dismiss') {
      const offset = Math.max(0, event.clientY - gesture.startY);
      const dt = event.timeStamp - gesture.lastT;
      if (dt > 0) {
        const instant = (event.clientY - gesture.lastY) / dt;
        gesture.velocity = gesture.velocity * 0.65 + instant * 0.35;
      }
      gesture.lastY = event.clientY;
      gesture.lastT = event.timeStamp;
      setDrag(offset);
    }
  }

  function finishPointer(event: React.PointerEvent<HTMLDialogElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.delete(event.pointerId);
    const gesture = gestureRef.current;

    if (gesture.kind === 'pinch') {
      if (pointersRef.current.size >= 2) {
        beginPinch();
      } else if (pointersRef.current.size === 1) {
        const entry = [...pointersRef.current.entries()][0];
        if (viewRef.current.zoom > 1.02) {
          gestureRef.current = {
            kind: 'pan',
            id: entry[0],
            startX: entry[1].x,
            startY: entry[1].y,
            originPanX: viewRef.current.panX,
            originPanY: viewRef.current.panY,
          };
        } else {
          gestureRef.current = {
            kind: 'pending',
            id: entry[0],
            x: entry[1].x,
            y: entry[1].y,
            t: event.timeStamp,
          };
          dialogRef.current?.setAttribute('data-panning', 'false');
        }
      } else {
        gestureRef.current = { kind: 'none' };
        dialogRef.current?.setAttribute('data-panning', 'false');
      }
      return;
    }

    if ('id' in gesture && gesture.id !== event.pointerId) return;
    dialogRef.current?.setAttribute('data-panning', 'false');

    if (gesture.kind === 'dismiss') {
      const offset = Math.max(0, event.clientY - gesture.startY);
      const velocity =
        event.timeStamp - gesture.lastT > 80 ? 0 : gesture.velocity;
      gestureRef.current = { kind: 'none' };
      if (shouldDismissSwipe(offset, velocity)) void requestCloseRef.current();
      else snapFrameBack();
      return;
    }

    if (gesture.kind === 'pending') {
      const moved = Math.hypot(
        event.clientX - gesture.x,
        event.clientY - gesture.y
      );
      gestureRef.current = { kind: 'none' };
      if (moved > 8) return;
      if (pointInPhoto(event.clientX, event.clientY)) {
        if (event.pointerType === 'touch') {
          const now = event.timeStamp;
          const last = lastTapRef.current;
          if (
            last &&
            now - last.t < 280 &&
            Math.hypot(event.clientX - last.x, event.clientY - last.y) < 28
          ) {
            lastTapRef.current = null;
            zoomTo(
              toggledZoom(viewRef.current.zoom, maxZoomRef.current),
              event.clientX,
              event.clientY,
              true
            );
          } else {
            lastTapRef.current = { t: now, x: event.clientX, y: event.clientY };
          }
        } else {
          zoomTo(
            toggledZoom(viewRef.current.zoom, maxZoomRef.current),
            event.clientX,
            event.clientY,
            true
          );
        }
        return;
      }
      void requestCloseRef.current();
      return;
    }

    gestureRef.current = { kind: 'none' };
  }

  function onDialogClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (performance.now() - openedAtRef.current > 400) return;
    const target = event.target;
    if (target instanceof Element && target.closest('a')) {
      event.preventDefault();
    }
  }

  function onCancel(event: React.SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    void requestCloseRef.current();
  }

  const tree = (
    <dialog
      ref={dialogRef}
      className="image-lightbox-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelId}
      onCancel={onCancel}
      onClick={onDialogClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
    >
      <div className="image-lightbox-backdrop" aria-hidden="true" />
      {source.caption ? null : (
        <h2 id={labelId} className="sr-only">
          {dialogLabel}
        </h2>
      )}
      <div className="image-lightbox-chrome">
        <a
          href={source.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-neutral-950/75 px-3 py-1.5 text-sm text-neutral-100 transition-colors hover:bg-neutral-800 hover:text-white"
        >
          元の画像を開く
          <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
        </a>
        <button
          ref={closeRef}
          type="button"
          className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-neutral-950/75 text-neutral-100 transition-colors hover:bg-neutral-800"
          aria-label="閉じる"
          onClick={() => void requestClose()}
        >
          <XMarkIcon className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div ref={frameRef} className="image-lightbox-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={photoRef}
          className="image-lightbox-photo"
          src={photoSrc}
          alt={source.alt}
          draggable={false}
        />
      </div>
      {source.caption ? (
        <p id={labelId} className="image-lightbox-caption">
          {source.caption}
        </p>
      ) : null}
    </dialog>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(tree, document.body);
}
