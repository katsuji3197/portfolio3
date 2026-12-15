'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import ImageLightbox, {
  readLightboxSource,
  type LightboxSource,
} from '@/components/image-lightbox';
import {
  absoluteUrl,
  lightboxDisplayUrl,
  objectContainContentRect,
} from '@/lib/lightbox-geometry';

type ProjectHeroImageProps = {
  src: string;
  alt: string;
};

export default function ProjectHeroImage({ src, alt }: ProjectHeroImageProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [lightbox, setLightbox] = useState<LightboxSource | null>(null);
  const [fileSize, setFileSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const label = alt.trim() || '画像';

  useEffect(() => {
    let cancelled = false;
    const probe = new window.Image();
    probe.onload = () => {
      if (cancelled || probe.naturalWidth < 1 || probe.naturalHeight < 1)
        return;
      setFileSize({ width: probe.naturalWidth, height: probe.naturalHeight });
    };
    probe.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  function open() {
    const button = buttonRef.current;
    const img = button?.querySelector('img');
    if (!button || !(img instanceof HTMLImageElement)) return;

    const originalUrl = absoluteUrl(src, window.location.href);
    const base = readLightboxSource(img, button);
    const box = img.getBoundingClientRect();
    const displayed = objectContainContentRect(
      { top: box.top, left: box.left, width: box.width, height: box.height },
      img.naturalWidth || box.width,
      img.naturalHeight || box.height
    );
    // Next/Image often decodes a small srcset candidate. Size the lightbox from
    // the original file, and never smaller than the thumbnail on screen.
    const intrinsicWidth = Math.max(
      fileSize?.width ?? 0,
      img.naturalWidth,
      displayed.width
    );
    const aspect =
      (fileSize && fileSize.width / fileSize.height) ||
      (img.naturalWidth > 0 && img.naturalHeight > 0
        ? img.naturalWidth / img.naturalHeight
        : displayed.width / Math.max(displayed.height, 1));
    const intrinsicHeight = intrinsicWidth / aspect;

    setLightbox({
      ...base,
      originalUrl,
      displayUrl: lightboxDisplayUrl(originalUrl, intrinsicWidth),
      previewUrl: img.currentSrc || originalUrl,
      alt: label,
      caption: alt.trim() || null,
      intrinsicWidth,
      intrinsicHeight,
    });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="project-hero-trigger relative block h-72 w-full cursor-zoom-in overflow-hidden rounded-lg border border-neutral-600 bg-neutral-800"
        aria-label={`${label}を拡大表示`}
        aria-haspopup="dialog"
        onClick={open}
      >
        <Image
          src={src}
          alt={label}
          fill
          sizes="100vw"
          className="object-contain"
        />
      </button>
      {lightbox ? (
        <ImageLightbox source={lightbox} onClosed={() => setLightbox(null)} />
      ) : null}
    </>
  );
}
