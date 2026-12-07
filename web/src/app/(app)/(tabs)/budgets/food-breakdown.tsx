import { type Segment, SegmentBar } from '@/components/charts/segment-bar';
import type { MemberFoodBudget } from '@/lib/api';
import { formatBaht } from '@/lib/format';
import { percentOfWhole } from '@/lib/segments';

type Part = Omit<Segment, 'percentText' | 'valueText'>;

function segmentsOf(parts: Part[], wholeSatang: number): Segment[] {
  return parts.map((part) => ({
    ...part,
    percentText: percentOfWhole(part.value, wholeSatang),
    valueText: formatBaht(part.value),
  }));
}

export function FoodBreakdown({ row }: { row: Pick<MemberFoodBudget, 'spentSatang' | 'byMealKind' | 'bySharing'> }) {
  if (row.spentSatang === 0) {
    return <p className="text-body text-ink-2">รอบบัญชีนี้ยังไม่มีค่ากิน</p>;
  }
  const meals: Part[] = [
    { label: 'มื้อหลัก', value: row.byMealKind.mainMealSatang, colour: 'seg-a', textColour: 'on-seg-a' },
    { label: 'ขนมและเครื่องดื่ม', value: row.byMealKind.snackAndDrinkSatang, colour: 'seg-b', textColour: 'on-seg-b' },
  ];
  if (row.byMealKind.unspecifiedSatang > 0) {
    meals.push({ label: 'ไม่ได้ระบุชนิดค่ากิน', value: row.byMealKind.unspecifiedSatang, colour: 'seg-c', textColour: 'on-seg-c' });
  }
  const sharing: Part[] = [
    { label: 'กินด้วยกัน', value: row.bySharing.sharedMealSatang, colour: 'seg-a', textColour: 'on-seg-a' },
    { label: 'กินคนเดียว', value: row.bySharing.soloMealSatang, colour: 'seg-b', textColour: 'on-seg-b' },
  ];

  return (
    <div aria-label="แจกแจงค่ากิน" role="group" className="flex flex-col gap-4">
      <SegmentBar title="ชนิดค่ากิน" segments={segmentsOf(meals, row.spentSatang)} />
      <SegmentBar title="กินด้วยกันหรือกินคนเดียว" segments={segmentsOf(sharing, row.spentSatang)} />
    </div>
  );
}
