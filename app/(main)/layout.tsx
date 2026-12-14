import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Noto_Sans_JP } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import Header from '../../components/header';
import NightSky from '../../components/night-sky';
import CustomCursor from '../../components/custom-cursor';
import { CursorProvider } from '../../contexts/cursor-context';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { rootMetadata, siteJsonLd } from '@/lib/seo';

const customFont = localFont({
  src: '../../public/font.ttf',
  variable: '--font-custom',
  display: 'swap',
});

const notoSansJP = Noto_Sans_JP({
  variable: '--font-noto-sans-jp',
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  ...rootMetadata,
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'https://folio.paon.dev'
  ),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="thin-dark-scrollbar">
      <body
        className={`${customFont.variable} ${notoSansJP.variable} antialiased`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(siteJsonLd()).replace(/</g, '\\u003c'),
          }}
        />
        <SpeedInsights />
        <Analytics />
        <CursorProvider>
          <CustomCursor />
          <Header />
          <NightSky />
          <main className="relative z-10">{children}</main>
        </CursorProvider>
      </body>
    </html>
  );
}
