'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { Button } from './ui/button';

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('saldoq_pwa_dismissed') === '1') {
        setDismissed(true);
      }
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      if (isStandalone) {
        setInstalled(true);
        return;
      }

      const ua = window.navigator.userAgent || '';
      const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
      if (isIos) {
        setShowIosGuide(true);
      }

      const handler = (e) => {
        e.preventDefault();
        setDeferredPrompt(e);
      };
      window.addEventListener('beforeinstallprompt', handler);
      window.addEventListener('appinstalled', () => {
        setInstalled(true);
        setDeferredPrompt(null);
      });
      return () => window.removeEventListener('beforeinstallprompt', handler);
    } catch {
      // ignore
    }
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('saldoq_pwa_dismissed', '1');
    } catch {
      // ignore
    }
  };

  if (installed || dismissed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  return (
    <div className="no-print fixed bottom-20 left-4 right-4 z-40 mx-auto max-w-md lg:bottom-5 lg:left-auto lg:right-5">
      <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-card/95 p-3.5 shadow-xl backdrop-blur-md">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-foreground">Install Aplikasi Saldo-Q</div>
          {deferredPrompt ? (
            <p className="text-xs text-muted-foreground">
              Pasang di perangkat Anda untuk akses cepat seperti aplikasi native.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Di iPhone/iPad: tekan <Share className="inline h-3.5 w-3.5 text-primary" /> lalu pilih{' '}
              <strong>Add to Home Screen</strong>.
            </p>
          )}
        </div>
        {deferredPrompt && (
          <Button size="sm" onClick={handleInstall} className="shrink-0">
            <Download className="h-3.5 w-3.5" />
            Install
          </Button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
          aria-label="Tutup banner PWA"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
