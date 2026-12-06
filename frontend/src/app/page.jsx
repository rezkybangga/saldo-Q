'use client';

import React from 'react';
import { useApp } from '@/components/AppProvider';
import { LoginScreen } from '@/components/LoginScreen';
import { AppLayout } from '@/components/AppLayout';
import { DashboardView } from '@/components/DashboardView';

export default function HomePage() {
  const { user, authChecked } = useApp();

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary/25 border-t-primary" />
          <span className="text-sm font-semibold">Memuat Saldo-Q...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AppLayout>
      <DashboardView />
    </AppLayout>
  );
}
