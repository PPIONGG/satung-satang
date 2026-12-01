import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import { ApiError } from '../api-error';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { fieldsOf } from '../request-body';
import { HOUSEHOLD_SETTINGS_ID, loadCycleStartDay } from './cycle-start-day';

const FIRST_DAY_OF_MONTH = 1;
const LAST_DAY_OF_LONGEST_MONTH = 31;

function parseCycleStartDay(raw: unknown): number {
  if (
    typeof raw !== 'number' ||
    !Number.isInteger(raw) ||
    raw < FIRST_DAY_OF_MONTH ||
    raw > LAST_DAY_OF_LONGEST_MONTH
  ) {
    throw new ApiError(400, 'INVALID_CYCLE_START_DAY', 'วันเริ่มรอบต้องเป็นเลขวันของเดือน ตั้งแต่ 1 ถึง 31');
  }
  return raw;
}

@Controller('settings')
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async settings() {
    return { cycleStartDay: await loadCycleStartDay(this.prisma) };
  }

  @Put('cycle-start-day')
  async setCycleStartDay(@Member() editor: CurrentMember, @Body() body: unknown) {
    const cycleStartDay = parseCycleStartDay(fieldsOf(body).cycleStartDay);
    const updated = { cycleStartDay, updatedById: editor.id, updatedAt: this.clock.now() };
    await this.prisma.householdSettings.upsert({
      where: { id: HOUSEHOLD_SETTINGS_ID },
      create: { id: HOUSEHOLD_SETTINGS_ID, ...updated },
      update: updated,
    });
    return { cycleStartDay };
  }
}
