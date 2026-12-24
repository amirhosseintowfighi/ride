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

/** One measure per day, one colour. The title above says what it is. */
export function DayChart({ data, unit }: { data: DayValue[]; unit: string }) {
  if (data.every((d) => d.value === 0))
    return (
      <p className="flex h-44 items-center justify-center text-sm text-zinc-500">هنوز عددی نیست.</p>
    );
  return (
    <div dir="ltr" className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e4e4e7" />
          <XAxis
            dataKey="day"
            tickFormatter={short}
            tick={{ fontSize: 12, fill: '#71717a' }}
            tickLine={false}
            axisLine={{ stroke: '#d4d4d8' }}
            minTickGap={24}
          />
          <YAxis
            width={44}
            allowDecimals={false}
            tickFormatter={(v: number) => formatNumberFa(v)}
            tick={{ fontSize: 12, fill: '#71717a' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: '#f4f4f5' }}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload as DayValue | undefined;
              return active && d ? (
                <div
                  dir="rtl"
                  className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm shadow-sm"
                >
                  <p className="text-zinc-500">{formatJalaliDate(date(d.day))}</p>
                  <p className="font-semibold">
                    {formatNumberFa(Math.round(d.value))} {unit}
                  </p>
                </div>
              ) : null;
            }}
          />
          <Bar
            dataKey="value"
            fill="#c2410c"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
