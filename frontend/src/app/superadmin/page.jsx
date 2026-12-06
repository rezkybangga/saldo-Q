'use client';

import React, { useEffect, useState } from 'react';
import { Cpu, Eye, HardDrive, ShieldCheck, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { ProtectedPage } from '@/components/ProtectedPage';
import { useApp } from '@/components/AppProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function SuperadminPage() {
  const { monitoredUser, setMonitoredUser } = useApp();
  const [users, setUsers] = useState([]);
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/users', { notifyError: false }),
      apiFetch('/api/system/metrics', { notifyError: false }),
    ])
      .then(([uList, mData]) => {
        setUsers(uList || []);
        setMetrics(mData || null);
      })
      .catch(() => {});
  }, []);

  return (
    <ProtectedPage menuId="superadmin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Panel Superadmin
          </h1>
          <p className="text-sm text-muted-foreground">
            Pemantauan sistem server &amp; simulasi tampilan hak akses akun pengguna lain.
          </p>
        </div>

        {metrics && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-emerald-500" />
                  Beban CPU &amp; Goroutine
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">
                  {metrics.cpu_percent}% ({metrics.cpu_cores} Core)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {metrics.goroutines} goroutines aktif • RAM {metrics.memory_used_mb} MB
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase flex items-center gap-1.5">
                  <HardDrive className="h-4 w-4 text-sky-500" />
                  Storage &amp; Database
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">{metrics.storage_label}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Mode: {metrics.is_vercel ? 'Vercel Serverless' : 'Server Lokal'}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-bold uppercase flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-primary" />
                  Total Akun Terdaftar
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold tabular-nums">{users.length} Akun</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {users.filter((u) => u.status === 'PENDING').length} menunggu verifikasi
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pemantauan Akun User (Preview Hak Akses)</CardTitle>
            <CardDescription>
              Klik &ldquo;Pantau Akun&rdquo; untuk melihat menu sidebar sesuai izin akun tersebut (banner kuning akan muncul di header).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {users.map((u) => {
              const isMonitored = monitoredUser?.id === u.id;
              return (
                <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={u.avatar_url || '/images/no-image.svg'}
                      alt={u.full_name}
                      className="h-11 w-11 shrink-0 rounded-xl border object-cover"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{u.full_name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        @{u.username} • <span className="capitalize">{u.role}</span>
                      </div>
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'warning'} className="mt-1 text-[10px]">
                        {u.status}
                      </Badge>
                    </div>
                  </div>
                  {isMonitored ? (
                    <Button size="sm" variant="destructive" onClick={() => setMonitoredUser(null)}>
                      Stop
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setMonitoredUser(u)}>
                      <Eye className="h-3.5 w-3.5" />
                      Pantau
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </ProtectedPage>
  );
}
