import { appIconResponse, installIconSizes } from '@/lib/app-icon';

export function generateImageMetadata() {
  return installIconSizes.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: 'image/png',
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return appIconResponse(Number(await id));
}
