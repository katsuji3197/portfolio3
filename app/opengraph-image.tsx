import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'N.Motoki Portfolio — Weaving a Kinder Digital Universe.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const STARS: Array<[number, number, number]> = [
  [86, 72, 2],
  [148, 128, 1.5],
  [220, 54, 1.5],
  [310, 96, 2],
  [390, 160, 1],
  [470, 78, 1.5],
  [560, 132, 2],
  [690, 58, 1.5],
  [760, 110, 1],
  [860, 74, 2],
  [980, 128, 1.5],
  [1080, 64, 1.5],
  [1124, 150, 2],
  [140, 520, 1.5],
  [260, 560, 1],
  [430, 500, 1.5],
  [640, 540, 1],
  [820, 510, 2],
  [990, 548, 1.5],
  [1100, 490, 1],
  [180, 300, 1],
  [1040, 280, 1.5],
  [70, 220, 1],
  [1140, 340, 1.5],
];

export default async function OpenGraphImage() {
  // Latin subset of public/font.ttf (SDK_JP_Web). The full CJK file is signed
  // and about 5MB, which the OG renderer does not load reliably.
  const fontData = await readFile(join(process.cwd(), 'app/og-font.ttf'));

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#05060c',
          backgroundImage:
            'linear-gradient(145deg, #16182e 0%, #05060c 46%, #100e09 100%)',
          color: '#f5f5f4',
          padding: '68px 76px',
          fontFamily: 'Portfolio',
          position: 'relative',
        }}
      >
        {STARS.map(([left, top, starSize]) => (
          <div
            key={`${left}-${top}`}
            style={{
              position: 'absolute',
              left,
              top,
              width: starSize,
              height: starSize,
              borderRadius: 999,
              backgroundColor: '#f5f5f4',
              opacity: starSize > 1.5 ? 0.85 : 0.45,
            }}
          />
        ))}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 22,
              letterSpacing: 6,
              color: '#fde68a',
            }}
          >
            N.MOTOKI
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 18,
              letterSpacing: 5,
              color: 'rgba(245,245,244,0.55)',
            }}
          >
            PORTFOLIO
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              width: 72,
              height: 2,
              backgroundColor: '#fde68a',
              marginBottom: 28,
            }}
          />
          <div
            style={{
              display: 'flex',
              fontSize: 74,
              lineHeight: 1.12,
              letterSpacing: -1,
            }}
          >
            Weaving a Kinder
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 74,
              lineHeight: 1.12,
              letterSpacing: -1,
            }}
          >
            Digital Universe.
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 28, color: '#f5f5f4' }}>
              NAKATSUJI Motoki
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: 8,
                fontSize: 20,
                color: 'rgba(245,245,244,0.62)',
              }}
            >
              UI Designer / Frontend Developer
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 20,
              color: '#fde68a',
              letterSpacing: 0.5,
            }}
          >
            folio.paon.dev
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: 'Portfolio',
          data: fontData,
          style: 'normal',
          weight: 400,
        },
      ],
    }
  );
}
