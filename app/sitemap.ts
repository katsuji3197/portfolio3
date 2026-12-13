import type { MetadataRoute } from 'next';
import { getProjects } from '@/lib/microcms';
import { isPrivateProjectId } from '@/lib/project-visibility';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://folio.paon.dev'
).replace(/\/$/, '');

/** Canonical pages only. `/works` is a redirect and is not listed. */
const STATIC_PATHS = ['/', '/projects', '/profile', '/contact'] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getProjects();

  const staticEntries: MetadataRoute.Sitemap = STATIC_PATHS.map(path => ({
    url: path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`,
    changeFrequency: 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));

  const projectEntries: MetadataRoute.Sitemap = projects
    .filter(project => !isPrivateProjectId(project.id))
    .map(project => {
      const entry: MetadataRoute.Sitemap[number] = {
        url: `${SITE_URL}/projects/${encodeURIComponent(project.id)}`,
        changeFrequency: 'monthly',
        priority: 0.7,
      };
      if (project.createdAt) {
        const lastModified = new Date(project.createdAt);
        if (!Number.isNaN(lastModified.getTime())) {
          entry.lastModified = lastModified;
        }
      }
      return entry;
    });

  return [...staticEntries, ...projectEntries];
}
