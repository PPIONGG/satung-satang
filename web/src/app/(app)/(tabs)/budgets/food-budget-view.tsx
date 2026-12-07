'use client';

import { type ReactNode, useId, useState } from 'react';
import { colourVar } from '@/components/charts/chart-colour';
import { FoodBudgetBar } from '@/components/charts/food-budget-bar';
import { MemberTabs } from '@/components/member-tabs';
import { cardClass } from '@/components/page-parts';
import type { MemberFoodBudget } from '@/lib/api';
import { dailyFoodRows } from '@/lib/daily-food';
import { type CycleState, type FoodHero, foodHeroOf, type HeroFigureSize, heroFigureSize, type Phrase, savedPhrase, sideFigureFitsFullSize, yesterdayPhrase } from '@/lib/food-hero';
import { type CalendarDate, formatBaht } from '@/lib/format';
import { memberColours } from '@/lib/member-slot';
import { cn } from '@/lib/utils';
import { DailyFoodList } from './daily-food-list';
import { EditFoodBudgetButton } from './edit-food-budget-button';
import { FoodBreakdown } from './food-breakdown';
import { FoodDayChart } from './food-day-chart';
import { staggerStep, useCountTo, useEntering } from './motion';

export function FoodBudgetView({
  members,
  state,
  today,
  changeable,
}: {
  members: MemberFoodBudget[];
  state: CycleState;
  today: CalendarDate | null;
  changeable: boolean;
}) {
  const entering = useEntering();
  if (members.length === 0) return <p className="text-body text-ink-2">ยังไม่มีสมาชิกในบ้าน</p>;
  return (
    <MemberTabs label="งบค่ากินของใคร" className="gap-4" tabs={members.map((row) => ({ member: row.member, slot: row.member.slot }))}>
      {(selected) => {
        const row = members[selected];
        return <MemberFood key={row.member.id} row={row} state={state} today={today} changeable={changeable} entering={entering} />;
      }}
    </MemberTabs>
  );
}

function MemberFood({
  row,
  state,
  today,
  changeable,
  entering,
}: {
  row: MemberFoodBudget;
  state: CycleState;
  today: CalendarDate | null;
  changeable: boolean;
  entering: boolean;
}) {
  const [swapsIn] = useState(!entering);
  const hero = foodHeroOf(row, state);
  const name = row.member.displayName;
  const withDetails = (hero.kind === 'today' || hero.kind === 'ended') && row.budgetSatang !== null && row.dailyAllowanceSatang !== null;

  return (
    <section
      aria-label={`งบค่ากินของ${name}`}
      className={cn('min-w-0', swapsIn && 'food-swap', withDetails ? 'grid gap-section lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start' : 'flex flex-col')}
    >
      <div className="flex min-w-0 flex-col gap-5">
        <HeroOf hero={hero} row={row} entering={entering} />
        {hero.kind === 'today' && <Figures row={row} entering={entering} />}
        {!withDetails && changeable && <EditFoodBudgetButton row={row} className="self-start" />}
      </div>
      {withDetails && row.budgetSatang !== null && row.dailyAllowanceSatang !== null && (
        <Details
          row={row}
          budgetSatang={row.budgetSatang}
          dailyAllowanceSatang={row.dailyAllowanceSatang}
          today={today}
          editButton={changeable ? <EditFoodBudgetButton row={row} /> : null}
          entering={entering}
        />
      )}
    </section>
  );
}

const FIGURE_SIZE_CLASS: Record<HeroFigureSize, string> = {
  short: 'text-[min(22vw,104px)]',
  medium: 'text-[min(16vw,84px)]',
  long: 'text-[min(12.5vw,64px)]',
};

function Hero({
  label,
  figure,
  counting,
  size = heroFigureSize(figure),
  over = false,
  entering,
  children,
}: {
  label: string;
  figure: string;
  counting?: string;
  size?: HeroFigureSize;
  over?: boolean;
  entering: boolean;
  children?: ReactNode;
}) {
  const enter = entering && 'food-enter';
  return (
    <div className="flex min-w-0 flex-col gap-2 pt-1">
      <p className={cn('text-label', over && 'text-over', enter)} style={staggerStep(0)}>
        {label}
      </p>
      <p className={cn('money leading-none font-bold tracking-tight wrap-anywhere', FIGURE_SIZE_CLASS[size], over && 'text-over', enter)} style={staggerStep(1)}>
        {counting === undefined ? (
          figure
        ) : (
          <>
            <span className="sr-only">{figure}</span>
            <span aria-hidden="true">{counting}</span>
          </>
        )}
      </p>
      <div className={cn('flex flex-col gap-2', enter)} style={staggerStep(2)}>
        {children}
      </div>
    </div>
  );
}

function Money({ children }: { children: string }) {
  return <span className="money text-ink">{children}</span>;
}

function TodayHero({ hero, row, entering }: { hero: Extract<FoodHero, { kind: 'today' }>; row: MemberFoodBudget; entering: boolean }) {
  const shown = useCountTo(hero.count.amountSatang, hero.count.kind, entering ? hero.count.firstFromSatang : null);
  const lineColour = colourVar(hero.phrase.over ? 'over' : memberColours(row.member.slot).bar);
  return (
    <Hero label={hero.phrase.label} figure={hero.phrase.amount} counting={formatBaht(shown)} size={hero.figureSize} over={hero.phrase.over} entering={entering}>
      <div role="img" aria-label={`กินแล้ว ${hero.eaten} จากงบต่อวัน ${hero.dailyAllowance}`} className="h-2 overflow-hidden rounded-full bg-track">
        <div
          className={cn('food-line h-full w-full origin-left rounded-full', entering && 'food-line-enter')}
          style={{ transform: `scaleX(${hero.eatenShare})`, backgroundColor: lineColour }}
        />
      </div>
      <p className="text-body text-ink-2">
        กินแล้ว <Money>{hero.eaten}</Money> จากงบต่อวัน <Money>{hero.dailyAllowance}</Money>
      </p>
    </Hero>
  );
}

function HeroOf({ hero, row, entering }: { hero: FoodHero; row: MemberFoodBudget; entering: boolean }) {
  if (hero.kind === 'no-budget') {
    return (
      <div className={cn('flex flex-col gap-2', entering && 'food-enter')}>
        <p className="text-figure-lg">{hero.title}</p>
        {hero.hint && <p className="text-body text-ink-2">{hero.hint}</p>}
        {hero.spent && <p className="money text-body">{hero.spent}</p>}
      </div>
    );
  }
  if (hero.kind === 'upcoming') {
    return (
      <Hero label={hero.label} figure={hero.amount} entering={entering}>
        <p className="text-body text-ink-2">
          งบของรอบ <Money>{hero.budget}</Money>
        </p>
      </Hero>
    );
  }
  if (hero.kind === 'ended') {
    return (
      <Hero label={hero.phrase.label} figure={hero.phrase.amount} over={hero.phrase.over} entering={entering}>
        <p className="text-body text-ink-2">
          กินไป <Money>{hero.spent}</Money> จากงบ <Money>{hero.budget}</Money>
        </p>
        <p className="text-caption text-ink-2">งบต่อวัน {hero.dailyAllowance} · รอบนี้จบแล้ว</p>
      </Hero>
    );
  }
  return <TodayHero hero={hero} row={row} entering={entering} />;
}

function Figure({ phrase, note }: { phrase: Phrase; note: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className={cn('text-caption', phrase.over ? 'font-semibold text-over' : 'text-ink-2')}>{phrase.label}</dt>
      <dd
        className={cn(
          'money leading-tight font-bold wrap-anywhere',
          sideFigureFitsFullSize(phrase.amount) ? 'text-display' : 'text-[min(7.5vw,38px)]',
          phrase.over && 'text-over',
        )}
      >
        {phrase.amount}
      </dd>
      {note && <dd className="money text-caption text-ink-2">{note}</dd>}
    </div>
  );
}

function Figures({ row, entering }: { row: MemberFoodBudget; entering: boolean }) {
  const yesterday = row.yesterday === null ? null : yesterdayPhrase(row.yesterday);
  return (
    <dl className={cn('grid grid-cols-2 gap-4 border-t-2 border-line pt-4', entering && 'food-enter')} style={staggerStep(3)}>
      {row.savedSatang !== null && <Figure phrase={savedPhrase(row.savedSatang)} note={null} />}
      {yesterday ? (
        <Figure phrase={yesterday} note={yesterday.note} />
      ) : (
        <Figure phrase={{ label: 'เมื่อวาน', amount: '—', over: false }} note="รอบก่อนไม่มีงบค่ากิน" />
      )}
    </dl>
  );
}

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(cardClass, 'flex min-w-0 flex-col gap-4 p-4 sm:p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id={titleId} className="text-section-title">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Details({
  row,
  budgetSatang,
  dailyAllowanceSatang,
  today,
  editButton,
  entering,
}: {
  row: MemberFoodBudget;
  budgetSatang: number;
  dailyAllowanceSatang: number;
  today: CalendarDate | null;
  editButton: ReactNode;
  entering: boolean;
}) {
  const name = row.member.displayName;
  const colour = memberColours(row.member.slot).bar;
  return (
    <div className="flex min-w-0 flex-col gap-section">
      <Card title="ค่ากินรายวัน">
        <FoodDayChart
          days={row.dailyFood}
          context={{ today, dailyAllowanceSatang, todayAgainstDailyAllowanceSatang: row.todayAgainstDailyAllowanceSatang }}
          colour={colour}
          barsRise={entering}
        />
        <DailyFoodList rows={dailyFoodRows(row, today)} />
      </Card>
      <Card title="งบของรอบ" action={editButton}>
        <div className="flex flex-col gap-2">
          <span className="money text-caption text-ink-2">
            ใช้ไป {formatBaht(row.spentSatang)} จากงบ {formatBaht(budgetSatang)}
          </span>
          <FoodBudgetBar description={`งบค่ากินของ${name}`} budgetSatang={budgetSatang} row={row} colour={colour} />
        </div>
        <div className="flex flex-col gap-3 border-t-2 border-line pt-4">
          <h4 className="text-label">แจกแจงค่ากิน</h4>
          <FoodBreakdown row={row} />
        </div>
      </Card>
    </div>
  );
}
