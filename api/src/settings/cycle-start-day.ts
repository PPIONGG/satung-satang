import type { PrismaClient } from '@prisma/client';
import { DEFAULT_CYCLE_START_DAY } from '../cycle';

export const HOUSEHOLD_SETTINGS_ID = 1;

export async function loadCycleStartDay(db: Pick<PrismaClient, 'householdSettings'>): Promise<number> {
  const settings = await db.householdSettings.findUnique({ where: { id: HOUSEHOLD_SETTINGS_ID } });
  return settings?.cycleStartDay ?? DEFAULT_CYCLE_START_DAY;
}
