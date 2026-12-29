import type { Metadata } from 'next';

export const SITE_NAME = 'N.Motoki Portfolio';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://folio.paon.dev'
).replace(/\/$/, '');

export const DEFAULT_TITLE = 'N.Motoki Portfolio 3.0';

export const DEFAULT_DESCRIPTION = 'The Third Portfolio of NAKATSUJI Motoki.';

const OG_ALT = 'N.Motoki Portfolio — Weaving a Kinder Digital Universe.';

const OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: OG_ALT,
} as const;

export function createPageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      type: 'website',
      locale: 'ja_JP',
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: [OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [OG_IMAGE.url],
    },
  };
}

export const rootMetadata: Metadata = {
  ...createPageMetadata({
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    path: '/',
  }),
  title: {
    default: DEFAULT_TITLE,
    template: '%s',
  },
  applicationName: SITE_NAME,
  authors: [{ name: 'NAKATSUJI Motoki', url: SITE_URL }],
  creator: 'NAKATSUJI Motoki',
};

/** Person / WebSite structured data. Affiliation stays the public phrasing. */
export function siteJsonLd() {
  const personId = `${SITE_URL}/#person`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': personId,
        name: '中辻 基希',
        alternateName: 'NAKATSUJI Motoki',
        url: SITE_URL,
        image: `${SITE_URL}/img/katsuji-fish.webp`,
        jobTitle: '某大手流通業テックリード',
        description: 'UIデザインとフロントエンド開発を主軸に活動しています。',
        sameAs: [
          'https://x.com/iamkatsuji',
          'https://github.com/katsuji3197',
          'https://www.instagram.com/iamkatsuj1/',
        ],
        knowsAbout: [
          'UI Design',
          'Frontend Development',
          'Microsoft Azure',
          'Terraform',
          'Infrastructure as Code',
          'OpenID Connect',
        ],
        hasCredential: {
          '@type': 'EducationalOccupationalCredential',
          name: 'Microsoft Certified: Azure Administrator Associate',
          credentialCategory: 'certification',
          recognizedBy: {
            '@type': 'Organization',
            name: 'Microsoft',
          },
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: SITE_NAME,
        url: SITE_URL,
        description: DEFAULT_DESCRIPTION,
        inLanguage: 'ja',
        publisher: { '@id': personId },
      },
    ],
  };
}
