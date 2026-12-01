import { appIconResponse, faviconSize, installIconSizes } from '@/lib/app-icon';

const iconSizes = [faviconSize, ...installIconSizes];

export function generateImageMetadata() {
  return iconSizes.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: 'image/png',
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return appIconResponse(Number(await id));
}
