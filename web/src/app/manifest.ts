import type { MetadataRoute } from 'next';
import { installIconSizes } from '@/lib/app-icon';
import { appDescription, appName, brandColours } from '@/lib/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: appName,
    short_name: appName,
    description: appDescription,
    lang: 'th',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: brandColours.background,
    theme_color: brandColours.background,
    icons: installIconSizes.flatMap((size) => {
      const icon = { src: `/icon/${size}`, sizes: `${size}x${size}`, type: 'image/png' };
      return [
        { ...icon, purpose: 'any' as const },
        { ...icon, purpose: 'maskable' as const },
      ];
    }),
  };
}
