'use client';

import React from 'react';
import { useApp } from '@/components/AppProvider';
import { LoginScreen } from '@/components/LoginScreen';
import { AppLayout } from '@/components/AppLayout';
import { DashboardView } from '@/components/DashboardView';
import { AppLoader } from '@/components/AppLoader';

export default function HomePage() {
  const { user, authChecked } = useApp();

  if (!authChecked) {
    return <AppLoader />;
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
