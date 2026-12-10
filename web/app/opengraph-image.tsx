import { ImageResponse } from 'next/og';

export const alt = 'Techstore — Less noise. More possibility.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        width: '100%', height: '100%', padding: 64,
        background: '#e5ebdd', color: '#17251f', fontFamily: 'sans-serif',
      }}>
        <div style={{ display: 'flex', fontSize: 48, letterSpacing: -2 }}>
          <span style={{ fontWeight: 700 }}>tech</span>
          <span style={{ fontWeight: 400 }}>store</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 100, lineHeight: 1.05, letterSpacing: -5 }}>
          <span>Less noise.</span>
          <span>More possibility.</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 24 }}>
          <span>Tech for a life well lived.</span>
          <span style={{ background: '#d5ff70', padding: '12px 24px', borderRadius: 32 }}>Discover Techstore</span>
        </div>
      </div>
    ),
    size,
  );
}
