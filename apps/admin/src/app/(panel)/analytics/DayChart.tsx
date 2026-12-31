'use client';

import { formatJalaliDate, formatNumberFa, toPersianDigits, toTehranJalali } from '@ride/shared';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface DayValue {
  day: string;
  value: number;
}
const date = (day: string) => new Date(`${day}T08:00:00Z`);
const short = (day: string) => {
  const j = toTehranJalali(date(day));
  return toPersianDigits(`${j.jm}/${j.jd}`);
};

const TICK = { fontSize: 13, fill: 'var(--ui-muted)' };

/** One measure per day, one colour. The title above says what it is. */
export function DayChart({ data, unit }: { data: DayValue[]; unit: string }) {
  if (data.every((d) => d.value === 0))
    return <p className="flex h-44 items-center justify-center text-muted">هنوز عددی نیست.</p>;
  return (
    <div dir="ltr" className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--ui-line)" />
          <XAxis
            dataKey="day"
            tickFormatter={short}
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: 'var(--ui-control-line)' }}
            minTickGap={24}
          />
          <YAxis
            width={48}
            allowDecimals={false}
            tickFormatter={(v: number) => formatNumberFa(v)}
            tick={TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--ui-line)' }}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload as DayValue | undefined;
              return active && d ? (
                <div
                  dir="rtl"
                  className="rounded-control border border-control-line bg-surface px-3 py-2"
                >
                  <p className="text-caption text-muted">{formatJalaliDate(date(d.day))}</p>
                  <p className="font-bold">
                    {formatNumberFa(Math.round(d.value))} {unit}
                  </p>
                </div>
              ) : null;
            }}
          />
          <Bar
            dataKey="value"
            fill="var(--ui-accent)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
