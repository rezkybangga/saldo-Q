'use client';

import React, { useState } from 'react';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';

export function CashflowChart({ series = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!series || series.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
        Belum ada data arus kas bulanan untuk ditampilkan.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...series.flatMap((m) => [Number(m.income || 0), Number(m.expense || 0)])
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="text-muted-foreground">Arahkan kursor / ketuk batang grafik untuk rincian nominal</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Pemasukan
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            Pengeluaran
          </span>
        </div>
      </div>

      <div className="relative overflow-x-auto pb-2">
        <div className="flex min-w-[360px] items-end justify-around gap-4 border-b border-border px-2 pt-14 pb-2">
          {series.map((m, idx) => {
            const income = Number(m.income || 0);
            const expense = Number(m.expense || 0);
            const incHeight = Math.max(8, Math.round((income / maxVal) * 140));
            const expHeight = Math.max(8, Math.round((expense / maxVal) * 140));
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={m.month || idx}
                className="relative flex flex-col items-center gap-2 group"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(isHovered ? null : idx)}
              >
                {isHovered && (
                  <div className="absolute -top-14 left-1/2 z-20 w-44 -translate-x-1/2 rounded-xl border bg-popover p-2.5 text-xs shadow-lg">
                    <div className="mb-1 font-bold text-foreground">{m.month}</div>
                    <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 tabular-nums">
                      <span>Masuk:</span>
                      <span className="font-bold">{formatRupiah(income)}</span>
                    </div>
                    <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 tabular-nums">
                      <span>Keluar:</span>
                      <span className="font-bold">{formatRupiah(expense)}</span>
                    </div>
                  </div>
                )}

                <div className="flex h-[148px] items-end gap-1.5">
                  <div
                    style={{ height: `${incHeight}px` }}
                    className={cn(
                      'w-5 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-300',
                      isHovered && 'scale-x-110 brightness-110 shadow-md shadow-emerald-500/30'
                    )}
                  />
                  <div
                    style={{ height: `${expHeight}px` }}
                    className={cn(
                      'w-5 rounded-t-md bg-gradient-to-t from-rose-600 to-rose-400 transition-all duration-300',
                      isHovered && 'scale-x-110 brightness-110 shadow-md shadow-rose-500/30'
                    )}
                  />
                </div>
                <span className="text-xs font-semibold text-muted-foreground">{m.month}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
