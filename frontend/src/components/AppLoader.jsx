'use client';

import React from 'react';

export function AppLoader() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* Soft ambient background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Spinning Dual Ring + Company Shield Logo */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-primary/15" />
          <div className="absolute inset-0 animate-spin rounded-full border-[3px] border-primary/15 border-t-primary border-r-sky-500" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-border/70 bg-white p-2.5 shadow-md">
            <img
              src="/images/login-logo.png"
              alt="CV. Telaga Arta Baraka"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        {/* Brand Typography */}
        <div className="mt-5 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-muted-foreground">
            CV.
          </div>
          <h1 className="text-gradient-flow bg-gradient-to-r from-[#1b365d] via-emerald-600 to-sky-600 bg-clip-text text-xl sm:text-2xl font-extrabold uppercase tracking-[0.14em] text-transparent dark:from-sky-300 dark:via-emerald-400 dark:to-teal-300">
            TELAGA ARTA BARAKA
          </h1>
        </div>

        {/* Smooth Sliding Progress Bar */}
        <div className="mt-4 h-1 w-44 overflow-hidden rounded-full bg-muted">
          <div className="animate-loading-slide h-full w-1/2 rounded-full bg-gradient-to-r from-[#1b365d] via-emerald-500 to-sky-500" />
        </div>

        {/* Animated Loading Dots */}
        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span>Memuat aplikasi</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-primary" />
          </span>
        </div>
      </div>
    </div>
  );
}
