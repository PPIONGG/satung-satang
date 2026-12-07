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

export interface TodayCount {
  kind: 'left' | 'over';
  amountSatang: number;
  firstFromSatang: number;
}

interface WithBudget {
  budgetSatang: number;
  dailyAllowanceSatang: number;
}

export type FoodHero =
  | { kind: 'no-budget'; title: string; hint: string | null; spent: string | null }
  | { kind: 'upcoming'; label: string; amount: string; budget: string }
  | ({ kind: 'today'; phrase: Phrase; eatenShare: number; eaten: string; dailyAllowance: string; count: TodayCount; figureSize: HeroFigureSize } & WithBudget)
  | ({ kind: 'ended'; phrase: Phrase; spent: string; budget: string; dailyAllowance: string } & WithBudget);

export function eatenShareOfDailyAllowance(spentTodaySatang: number, dailyAllowanceSatang: number): number {
  if (dailyAllowanceSatang <= 0) return spentTodaySatang > 0 ? 1 : 0;
  return Math.min(spentTodaySatang / dailyAllowanceSatang, 1);
}

function todayPhrase(todayAgainstDailyAllowanceSatang: number): Phrase {
  if (todayAgainstDailyAllowanceSatang < 0) return { label: 'วันนี้กินเกิน', amount: formatBaht(-todayAgainstDailyAllowanceSatang), over: true };
  return { label: 'วันนี้กินได้อีก', amount: formatBaht(todayAgainstDailyAllowanceSatang), over: false };
}

function todayCount(todayAgainstDailyAllowanceSatang: number, dailyAllowanceSatang: number): TodayCount {
  if (todayAgainstDailyAllowanceSatang < 0) return { kind: 'over', amountSatang: -todayAgainstDailyAllowanceSatang, firstFromSatang: 0 };
  return { kind: 'left', amountSatang: todayAgainstDailyAllowanceSatang, firstFromSatang: dailyAllowanceSatang };
}

function cycleResultPhrase(remainingSatang: number): Phrase {
  if (remainingSatang < 0) return { label: 'รอบนี้เกินงบ', amount: formatBaht(-remainingSatang), over: true };
  return { label: 'รอบนี้ประหยัดได้', amount: formatBaht(remainingSatang), over: false };
}

export type HeroFigureSize = 'short' | 'medium' | 'long';

const LONGEST_SHORT_FIGURE = 5;
const LONGEST_MEDIUM_FIGURE = 7;

export function heroFigureSize(figure: string, alsoShown: string = figure): HeroFigureSize {
  const longest = Math.max(figure.length, alsoShown.length);
  if (longest <= LONGEST_SHORT_FIGURE) return 'short';
  return longest <= LONGEST_MEDIUM_FIGURE ? 'medium' : 'long';
}

const LONGEST_FULL_SIZE_SIDE_FIGURE = 6;

export function sideFigureFitsFullSize(amount: string): boolean {
  return amount.length <= LONGEST_FULL_SIZE_SIDE_FIGURE;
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
  const withBudget = { budgetSatang: row.budgetSatang, dailyAllowanceSatang: row.dailyAllowanceSatang };
  if (state === 'upcoming') return { kind: 'upcoming', label: 'รอบนี้ยังไม่เริ่ม · งบต่อวัน', amount: dailyAllowance, budget };
  if (row.todayAgainstDailyAllowanceSatang !== null && row.spentTodaySatang !== null) {
    const phrase = todayPhrase(row.todayAgainstDailyAllowanceSatang);
    return {
      kind: 'today',
      phrase,
      count: todayCount(row.todayAgainstDailyAllowanceSatang, row.dailyAllowanceSatang),
      figureSize: heroFigureSize(phrase.amount, dailyAllowance),
      eatenShare: eatenShareOfDailyAllowance(row.spentTodaySatang, row.dailyAllowanceSatang),
      eaten: formatBaht(row.spentTodaySatang),
      dailyAllowance,
      ...withBudget,
    };
  }
  return { kind: 'ended', phrase: cycleResultPhrase(row.remainingSatang), spent: formatBaht(row.spentSatang), budget, dailyAllowance, ...withBudget };
}

export function savedPhrase(savedSatang: number): Phrase {
  const saved = savedNote(savedSatang);
  return { label: `รอบนี้${saved.label}`, amount: saved.amount, over: saved.over };
}

export interface YesterdayPhrase extends Phrase {
  note: string;
}

export function yesterdayPhrase(yesterday: MemberFoodBudget['yesterday']): YesterdayPhrase {
  if (yesterday === null) return { label: 'เมื่อวาน', amount: '—', over: false, note: 'รอบก่อนไม่มีงบค่ากิน' };
  const { spentSatang, againstDailyAllowanceSatang } = yesterday;
  const note = spentSatang === 0 ? 'ไม่ได้จดค่ากิน' : `กิน ${formatBaht(spentSatang)}`;
  if (againstDailyAllowanceSatang < 0) return { label: 'เมื่อวานกินเกิน', amount: formatBaht(-againstDailyAllowanceSatang), over: true, note };
  if (againstDailyAllowanceSatang === 0) return { label: 'เมื่อวาน', amount: 'กินพอดี', over: false, note };
  return { label: 'เมื่อวานประหยัด', amount: formatBaht(againstDailyAllowanceSatang), over: false, note };
}

