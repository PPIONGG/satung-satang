import type { FoodBudget, MemberFoodBudget } from './api';
import { savedNote } from './daily-food';
import { formatBaht } from './format';

export type CycleState = 'current' | 'ended' | 'upcoming';

export function cycleStateOf(food: { today: FoodBudget['today']; members: readonly Pick<MemberFoodBudget, 'dailyFood'>[] }): CycleState {
  if (food.today !== null) return 'current';
  const anyMember = food.members[0];
  return anyMember !== undefined && anyMember.dailyFood.every((day) => day.spentSatang === null) ? 'upcoming' : 'ended';
}

export interface Phrase {
  label: string;
  amount: string;
  over: boolean;
}

export type FoodHeroRow = Pick<
  MemberFoodBudget,
  'budgetSatang' | 'spentSatang' | 'remainingSatang' | 'dailyAllowanceSatang' | 'spentTodaySatang' | 'todayAgainstDailyAllowanceSatang'
>;

export type FoodHero =
  | { kind: 'no-budget'; title: string; hint: string | null; spent: string | null }
  | { kind: 'upcoming'; label: string; amount: string; budget: string }
  | { kind: 'today'; phrase: Phrase; eatenShare: number; eaten: string; dailyAllowance: string }
  | { kind: 'ended'; phrase: Phrase; spent: string; budget: string; dailyAllowance: string };

export function eatenShareOfDailyAllowance(spentTodaySatang: number, dailyAllowanceSatang: number): number {
  if (dailyAllowanceSatang <= 0) return spentTodaySatang > 0 ? 1 : 0;
  return Math.min(spentTodaySatang / dailyAllowanceSatang, 1);
}

function todayPhrase(todayAgainstDailyAllowanceSatang: number): Phrase {
  if (todayAgainstDailyAllowanceSatang < 0) return { label: 'วันนี้กินเกิน', amount: formatBaht(-todayAgainstDailyAllowanceSatang), over: true };
  return { label: 'วันนี้กินได้อีก', amount: formatBaht(todayAgainstDailyAllowanceSatang), over: false };
}

function cycleResultPhrase(remainingSatang: number): Phrase {
  if (remainingSatang < 0) return { label: 'รอบนี้เกินงบ', amount: formatBaht(-remainingSatang), over: true };
  return { label: 'รอบนี้ประหยัดได้', amount: formatBaht(remainingSatang), over: false };
}

export function foodHeroOf(row: FoodHeroRow, state: CycleState): FoodHero {
  if (row.budgetSatang === null || row.dailyAllowanceSatang === null || row.remainingSatang === null) {
    return {
      kind: 'no-budget',
      title: state === 'ended' ? 'รอบนี้ไม่ได้ตั้งงบค่ากิน' : 'ยังไม่ได้ตั้งงบค่ากิน',
      hint: state === 'current' ? 'ตั้งงบแล้วจะเห็นว่าวันนี้กินได้อีกเท่าไร' : null,
      spent: row.spentSatang > 0 ? `กินไป ${formatBaht(row.spentSatang)} ในรอบนี้` : null,
    };
  }
  const budget = formatBaht(row.budgetSatang);
  const dailyAllowance = formatBaht(row.dailyAllowanceSatang);
  if (state === 'upcoming') return { kind: 'upcoming', label: 'รอบนี้ยังไม่เริ่ม · งบต่อวัน', amount: dailyAllowance, budget };
  if (row.todayAgainstDailyAllowanceSatang !== null && row.spentTodaySatang !== null) {
    return {
      kind: 'today',
      phrase: todayPhrase(row.todayAgainstDailyAllowanceSatang),
      eatenShare: eatenShareOfDailyAllowance(row.spentTodaySatang, row.dailyAllowanceSatang),
      eaten: formatBaht(row.spentTodaySatang),
      dailyAllowance,
    };
  }
  return { kind: 'ended', phrase: cycleResultPhrase(row.remainingSatang), spent: formatBaht(row.spentSatang), budget, dailyAllowance };
}

export function savedPhrase(savedSatang: number): Phrase {
  const saved = savedNote(savedSatang);
  return { label: `รอบนี้${saved.label}`, amount: saved.amount, over: saved.over };
}

export interface YesterdayPhrase extends Phrase {
  note: string;
}

export function yesterdayPhrase({ spentSatang, againstDailyAllowanceSatang }: NonNullable<MemberFoodBudget['yesterday']>): YesterdayPhrase {
  const note = spentSatang === 0 ? 'ไม่ได้จดค่ากิน' : `กิน ${formatBaht(spentSatang)}`;
  if (againstDailyAllowanceSatang < 0) return { label: 'เมื่อวานกินเกิน', amount: formatBaht(-againstDailyAllowanceSatang), over: true, note };
  if (againstDailyAllowanceSatang === 0) return { label: 'เมื่อวาน', amount: 'กินพอดี', over: false, note };
  return { label: 'เมื่อวานประหยัด', amount: formatBaht(againstDailyAllowanceSatang), over: false, note };
}

export type HeroFigureSize = 'short' | 'medium' | 'long';

const LONGEST_SHORT_FIGURE = 5;
const LONGEST_MEDIUM_FIGURE = 7;

export function heroFigureSize(figure: string): HeroFigureSize {
  if (figure.length <= LONGEST_SHORT_FIGURE) return 'short';
  return figure.length <= LONGEST_MEDIUM_FIGURE ? 'medium' : 'long';
}
