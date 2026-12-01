import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { appIconResponse, faviconSize, installIconSizes } from './app-icon';

const peach = { r: 0xff, g: 0x83, b: 0x60 };
const pigPink = { r: 0xf7, g: 0xa8, b: 0xbc };
const maskableSafeZoneRadius = 0.4;
const appleTouchIconSize = 180;

type Pixel = { r: number; g: number; b: number; a: number; x: number; y: number };

async function renderIcon(size: number): Promise<{ size: number; pixels: Pixel[] }> {
  const png = PNG.sync.read(Buffer.from(await appIconResponse(size).arrayBuffer()));
  const pixels: Pixel[] = [];
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      pixels.push({ r: png.data[i], g: png.data[i + 1], b: png.data[i + 2], a: png.data[i + 3], x, y });
    }
  }
  expect(png.width).toBe(size);
  expect(png.height).toBe(size);
  return { size, pixels };
}

const near = (pixel: Pixel, colour: { r: number; g: number; b: number }, tolerance = 6) =>
  Math.abs(pixel.r - colour.r) <= tolerance && Math.abs(pixel.g - colour.g) <= tolerance && Math.abs(pixel.b - colour.b) <= tolerance;

const share = (pixels: Pixel[], test: (pixel: Pixel) => boolean) => pixels.filter(test).length / pixels.length;

describe('app icon', () => {
  it('has no transparent pixels, so iOS does not fill them with black', async () => {
    const { pixels } = await renderIcon(appleTouchIconSize);

    expect(pixels.every((pixel) => pixel.a === 255)).toBe(true);
  });

  it.each(installIconSizes)('keeps the pig inside the maskable safe zone at %ipx so Android masks never cut it', async (size) => {
    const { pixels } = await renderIcon(size);
    const centre = size / 2;
    const outsideSafeZone = pixels.filter(
      (pixel) => Math.hypot(pixel.x + 0.5 - centre, pixel.y + 0.5 - centre) > size * maskableSafeZoneRadius + 1,
    );

    expect(outsideSafeZone.every((pixel) => near(pixel, peach, 0))).toBe(true);
  });

  it.each([...installIconSizes, appleTouchIconSize])('shows a large pink pig on peach at %ipx', async (size) => {
    const { pixels } = await renderIcon(size);

    expect(share(pixels, (pixel) => near(pixel, peach))).toBeGreaterThan(0.4);
    expect(share(pixels, (pixel) => near(pixel, pigPink, 12))).toBeGreaterThan(0.12);
  });

  it('fills the browser tab icon with the pig so it reads at 32px', async () => {
    const { size, pixels } = await renderIcon(faviconSize);
    const pigColumns = new Set(pixels.filter((pixel) => !near(pixel, peach, 30)).map((pixel) => pixel.x));

    expect(size).toBe(32);
    expect(pigColumns.size).toBeGreaterThanOrEqual(28);
    expect(share(pixels, (pixel) => near(pixel, pigPink, 24))).toBeGreaterThan(0.2);
  });
});
