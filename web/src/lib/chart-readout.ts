export interface ReadoutPoint {
  key: string;
  value: number | null;
}

function lastIndexWhere(points: readonly ReadoutPoint[], matches: (point: ReadoutPoint) => boolean): number | null {
  const index = points.findLastIndex(matches);
  return index === -1 ? null : index;
}

export function initialReadoutIndex(points: readonly ReadoutPoint[], todayKey: string | null): number | null {
  return (
    lastIndexWhere(points, (point) => point.key === todayKey) ??
    lastIndexWhere(points, (point) => point.value !== null && point.value !== 0) ??
    lastIndexWhere(points, (point) => point.value !== null)
  );
}
