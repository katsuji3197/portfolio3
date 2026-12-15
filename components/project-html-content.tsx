'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { collectMermaidBlocks } from '@/lib/mermaid-blocks';
import ImageLightbox, {
  readLightboxSource,
  type LightboxSource,
} from '@/components/image-lightbox';

type ProjectHtmlContentProps = {
  html: string;
};

let mermaidLoader: Promise<typeof import('mermaid').default> | null = null;

function loadMermaid() {
  if (!mermaidLoader) {
    mermaidLoader = import('mermaid').then(module => {
      const mermaid = module.default;
      mermaid.initialize({
        startOnLoad: false,
        theme: 'dark',
        look: 'classic',
        // Mermaid 12 の既定レイアウトは ELK。11 までと同じ dagre を維持する。
        layout: 'dagre',
        securityLevel: 'strict',
        fontFamily:
          'var(--font-noto-sans-jp), ui-sans-serif, system-ui, sans-serif',
        themeVariables: {
          darkMode: true,
          background: 'transparent',
          primaryColor: '#262626',
          primaryTextColor: '#e5e5e5',
          primaryBorderColor: '#737373',
          lineColor: '#a3a3a3',
          secondaryColor: '#171717',
          tertiaryColor: '#0a0a0a',
          mainBkg: '#262626',
          secondBkg: '#171717',
          nodeBorder: '#737373',
          clusterBkg: '#171717',
          clusterBorder: '#404040',
          titleColor: '#f5f5f5',
          edgeLabelBackground: '#0a0a0a',
          tertiaryTextColor: '#d4d4d4',
          textColor: '#e5e5e5',
        },
      });
      return mermaid;
    });
  }
  return mermaidLoader;
}

function replaceWithDiagram(element: HTMLElement, svg: string) {
  const wrapper = document.createElement('div');
  wrapper.className = 'mermaid-diagram';
  wrapper.innerHTML = svg;
  element.replaceWith(wrapper);
}

function bindProjectImages(
  root: HTMLElement,
  onOpen: (img: HTMLImageElement, trigger: HTMLButtonElement) => void
) {
  const cleanups: Array<() => void> = [];

  root.querySelectorAll('img').forEach(node => {
    if (!(node instanceof HTMLImageElement)) return;
    if (!node.getAttribute('src') && !node.src) return;
    if (node.closest('a, svg, pre, .mermaid-diagram')) return;

    const existing = node.closest('button');
    if (existing && !existing.classList.contains('image-lightbox-trigger'))
      return;

    let button: HTMLButtonElement;
    if (existing instanceof HTMLButtonElement) {
      button = existing;
    } else {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'image-lightbox-trigger';
      const label = node.alt.trim() || '画像';
      button.setAttribute('aria-label', `${label}を拡大表示`);
      button.setAttribute('aria-haspopup', 'dialog');
      node.replaceWith(button);
      button.appendChild(node);
    }

    const handle = () => onOpen(node, button);
    button.addEventListener('click', handle);
    cleanups.push(() => button.removeEventListener('click', handle));
  });

  return () => {
    cleanups.forEach(cleanup => cleanup());
  };
}

export default function ProjectHtmlContent({ html }: ProjectHtmlContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [lightbox, setLightbox] = useState<LightboxSource | null>(null);
  // A fresh object every render makes React assign innerHTML again and wipe
  // the button wrappers and rendered Mermaid diagrams.
  const markup = useMemo(() => ({ __html: html }), [html]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    let cancelled = false;
    const unbind = bindProjectImages(root, (img, trigger) => {
      setLightbox(readLightboxSource(img, trigger));
    });

    const blocks = collectMermaidBlocks(root);

    const renderBlocks = async () => {
      const mermaid = await loadMermaid();
      if (cancelled) return;

      for (const [index, block] of blocks.entries()) {
        if (cancelled || !block.element.isConnected) return;

        const renderId = `projectMermaid${index}${Math.random()
          .toString(36)
          .slice(2, 10)}`;

        try {
          const { svg } = await mermaid.render(renderId, block.source);
          if (cancelled || !block.element.isConnected) return;
          replaceWithDiagram(block.element, svg);
        } catch {
          document.getElementById(renderId)?.remove();
          document.getElementById(`d${renderId}`)?.remove();
        }
      }
    };

    if (blocks.length > 0) void renderBlocks();

    return () => {
      cancelled = true;
      unbind();
    };
  }, [html]);

  return (
    <>
      <div
        ref={containerRef}
        className="prose-custom"
        dangerouslySetInnerHTML={markup}
      />
      {lightbox ? (
        <ImageLightbox source={lightbox} onClosed={() => setLightbox(null)} />
      ) : null}
    </>
  );
}
