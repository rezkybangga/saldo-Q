'use client';

import React from 'react';

function TBShieldLayer({ isFront = false, isBack = false, uid = 'front' }) {
  const shieldPath = 'M 14 14 H 106 V 66 C 106 98 84 116 60 122 C 36 116 14 98 14 66 Z';
  const yellowPath = 'M 23 28 H 53 V 74 C 53 88 61 95 73 97 L 73 108 C 54 106 42 94 42 74 V 39 H 27 Z';
  const blueBPath =
    'M 54 28 H 78 C 92 28 99 35 99 45 C 99 52 95 57 88 59 C 96 61 102 67 102 76 C 102 88 93 95 77 95 H 55 V 66 H 51 V 55 H 55 V 28 Z ' +
    'M 66 38 V 54 H 76 C 83 54 87 51 87 46 C 87 41 83 38 76 38 Z ' +
    'M 66 64 V 84 H 77 C 85 84 89 80 89 74 C 89 68 85 64 77 64 Z';

  if (!isFront && !isBack) {
    // Extruded metallic 3D depth slice (transparent interior & exterior)
    return (
      <svg viewBox="0 0 120 130" className="h-full w-full overflow-visible" fill="none">
        <path d={shieldPath} stroke="#0a347a" strokeWidth="6.5" strokeLinejoin="round" />
        <path d={yellowPath} fill="#b58305" />
        <path d={blueBPath} fill="#093173" fillRule="evenodd" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 130" className="h-full w-full overflow-visible" fill="none">
      <defs>
        <linearGradient id={`tb-blue-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="32%" stopColor="#0f67e8" />
          <stop offset="78%" stopColor="#0b4ab5" />
          <stop offset="100%" stopColor="#082f73" />
        </linearGradient>
        <linearGradient id={`tb-gold-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="38%" stopColor="#facc15" />
          <stop offset="78%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
        <linearGradient id={`tb-sheen-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Beveled 3D Shield Frame — Completely Transparent Background */}
      <path
        d={shieldPath}
        stroke={`url(#tb-blue-${uid})`}
        strokeWidth="6.5"
        strokeLinejoin="round"
        style={{ filter: 'drop-shadow(0 6px 14px rgba(15, 103, 232, 0.28))' }}
      />
      <path d={shieldPath} stroke={`url(#tb-sheen-${uid})`} strokeWidth="1.6" strokeLinejoin="round" />

      {/* 3D Metallic Gold-Yellow J/T Stem */}
      <path
        d={yellowPath}
        fill={`url(#tb-gold-${uid})`}
        stroke="#a16207"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      {/* 3D Metallic Cobalt-Blue B */}
      <path
        d={blueBPath}
        fill={`url(#tb-blue-${uid})`}
        fillRule="evenodd"
        stroke="#083075"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const DEPTH_SLICES = [-4.5, -3.2, -1.9, -0.6, 0.7, 2.0, 3.3];

export function AppLoader() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* Cinematic Bumper Ambient Lighting */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-500/12 blur-3xl" />
        <div className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/10 blur-2xl" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* 3D Motion Bumper Stage — Zero White Background */}
        <div className="bumper-stage relative flex h-40 w-40 items-center justify-center">
          {/* Tilted 3D Orbital Energy Rings */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="bumper-orbit-ring-a h-36 w-36 rounded-full border-2 border-transparent border-t-sky-500/80 border-r-emerald-500/50" />
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="bumper-orbit-ring-b h-32 w-32 rounded-full border border-transparent border-b-amber-400/80 border-l-blue-600/45" />
          </div>

          {/* True Extruded 3D Rotating TB Shield Emblem */}
          <div className="bumper-3d-emblem relative h-24 w-[88px]">
            {/* Back metallic face (aligned identically with extrusion slices) */}
            <div
              className="absolute inset-0"
              style={{ transform: 'translateZ(-5.5px)' }}
            >
              <TBShieldLayer isBack uid="back" />
            </div>

            {/* Stacked 3D thickness layers */}
            {DEPTH_SLICES.map((z, i) => (
              <div
                key={i}
                className="absolute inset-0"
                style={{ transform: `translateZ(${z}px)` }}
              >
                <TBShieldLayer />
              </div>
            ))}

            {/* Front beveled glossy face */}
            <div className="absolute inset-0" style={{ transform: 'translateZ(4.5px)' }}>
              <TBShieldLayer isFront uid="front" />
            </div>
          </div>

          {/* Ground reflection shadow pulsing in sync with 3D levitation */}
          <div className="bumper-floor-shadow pointer-events-none absolute bottom-1 h-3 w-20 rounded-full bg-slate-900/35 blur-md dark:bg-sky-400/25" />
        </div>

        {/* Brand Bumper Typography */}
        <div className="mt-3 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-muted-foreground">
            CV.
          </div>
          <h1 className="text-gradient-flow bg-gradient-to-r from-[#0f52ba] via-emerald-600 to-sky-500 bg-clip-text text-xl sm:text-2xl font-extrabold uppercase tracking-[0.16em] text-transparent dark:from-sky-300 dark:via-emerald-400 dark:to-amber-300">
            TELAGA ARTA BARAKA
          </h1>
        </div>

        {/* Sleek Bumper Progress Line */}
        <div className="mt-4 h-1 w-48 overflow-hidden rounded-full bg-muted/80">
          <div className="animate-loading-slide h-full w-1/2 rounded-full bg-gradient-to-r from-[#0f52ba] via-emerald-500 to-amber-400" />
        </div>

        {/* Animated Loading Status */}
        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span>Memuat aplikasi</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1 w-1 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.3s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-emerald-500 [animation-delay:-0.15s]" />
            <span className="h-1 w-1 animate-bounce rounded-full bg-amber-400" />
          </span>
        </div>
      </div>
    </div>
  );
}
