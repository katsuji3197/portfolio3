import { cache } from 'react';
import { createClient } from 'microcms-js-sdk';
import type { Project } from '@/data/projects';
import { isPrivateProjectId } from '@/lib/project-visibility';

const serviceDomain = process.env.MICROCMS_SERVICE_DOMAIN;
const apiKey = process.env.MICROCMS_API_KEY;

if (!serviceDomain || !apiKey) {
  throw new Error('MICROCMS_SERVICE_DOMAIN or MICROCMS_API_KEY is not set');
}

export const microcmsClient = createClient({
  serviceDomain,
  apiKey,
});

type CmsTag = { name?: string } | string;
type CmsItem = {
  id?: string;
  slug?: string;
  thumbnail?: { url?: string };
  image?: { url?: string };
  imageSrc?: string;
  title?: string;
  name?: string;
  tags?: CmsTag[];
  stack?: string[];
  description?: string;
  summary?: string;
  date?: string;
  content?: string;
  liveUrl?: string;
};

function isPrivateCmsItem(item: CmsItem): boolean {
  return isPrivateProjectId(item.slug) || isPrivateProjectId(item.id);
}

function mapCmsItemToProject(item: CmsItem): Project {
  return {
    id: item.slug ?? item.id ?? '',
    imageSrc: item.thumbnail?.url ?? item.image?.url ?? item.imageSrc ?? '',
    title: item.title ?? item.name ?? '',
    tags: Array.isArray(item.tags)
      ? item.tags
          .map(t => (typeof t === 'string' ? t : (t.name ?? '')))
          .filter(Boolean)
      : (item.stack ?? []),
    description: item.description ?? item.summary ?? '',
    createdAt: item.date ?? '',
    content: item.content,
    liveUrl: item.liveUrl,
  } as Project;
}

export const getProjects = cache(async (limit = 100) => {
  const res = await microcmsClient.get({
    endpoint: 'projects',
    queries: { limit },
  });
  const contents = (res.contents ?? []) as CmsItem[];
  return contents
    .filter(item => !isPrivateCmsItem(item))
    .map(mapCmsItemToProject)
    .filter(project => !isPrivateProjectId(project.id));
});

export const getProjectBySlug = cache(async (slug: string) => {
  if (isPrivateProjectId(slug)) return null;

  const res = await microcmsClient.get({
    endpoint: 'projects',
    queries: { filters: `slug[equals]${slug}` },
  });
  const item = res.contents?.[0] ?? null;
  if (!item || isPrivateCmsItem(item)) return null;
  return mapCmsItemToProject(item);
});
