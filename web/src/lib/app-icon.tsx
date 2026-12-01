import { ImageResponse } from 'next/og';
import { appIconSvg, type IconDetail } from './app-icon-art';

export const installIconSizes = [192, 512] as const;
export const faviconSize = 32;

const largestSmallIcon = 64;

export function appIconResponse(size: number): ImageResponse {
  const detail: IconDetail = size <= largestSmallIcon ? 'small' : 'full';
  const svg = appIconSvg(size, detail);
  const source = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', backgroundImage: `url(${source})` }} />,
    { width: size, height: size },
  );
}
