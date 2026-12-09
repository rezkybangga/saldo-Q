'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useApp } from './AppProvider';
import { AppLayout } from './AppLayout';
import { LoginScreen } from './LoginScreen';
import { Card, CardContent } from './ui/card';
import { AppLoader } from './AppLoader';

export function ProtectedPage({ menuId, children }) {
  const { user, authChecked, canAccess } = useApp();

  if (!authChecked) {
    return <AppLoader />;
  }

  if (!user) {
    return <LoginScreen />;
  }

  const allowed = !menuId || canAccess(menuId);

  return (
    <AppLayout>
      {!allowed ? (
        <Card className="mx-auto mt-8 max-w-lg border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold">Akses Menu Dibatasi</h2>
            <p className="text-sm text-muted-foreground">
              Akun Anda belum memiliki izin untuk membuka menu ini. Hubungi Administrator untuk mengatur hak akses.
            </p>
          </CardContent>
        </Card>
      ) : (
        children
      )}
    </AppLayout>
  );
}
