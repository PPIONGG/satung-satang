import { formatPercent } from './format';

export type PigMoodName = 'glad' | 'coping' | 'worried';

export interface PigMood {
  mood: PigMoodName;
  message: string;
}

const GLAD_FROM_BASIS_POINTS = 4000;
const COPING_FROM_BASIS_POINTS = 2000;

const coping: PigMood = { mood: 'coping', message: 'ยังพอไหว ค่อย ๆ ใช้นะ' };

export function pigMood(savingsRateBasisPoints: number | null): PigMood {
  if (savingsRateBasisPoints === null) return coping;
  if (savingsRateBasisPoints >= GLAD_FROM_BASIS_POINTS) {
    return { mood: 'glad', message: `ออมไว้ได้ ${formatPercent(savingsRateBasisPoints)} แล้ว อ้วนท้วนสบายใจ` };
  }
  if (savingsRateBasisPoints >= COPING_FROM_BASIS_POINTS) return coping;
  return { mood: 'worried', message: 'เหลือน้อยแล้ว ช่วยกันประหยัดหน่อย' };
}
