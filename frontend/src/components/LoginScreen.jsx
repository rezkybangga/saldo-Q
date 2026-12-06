'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Eye, EyeOff, Lock, LogIn, Sparkles, UserPlus, User } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { useApp } from './AppProvider';
import { ThemeToggle } from './ThemeToggle';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

function useTypewriterText(phrases, typingSpeed = 65, pauseMs = 1700) {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const current = phrases[phraseIdx % phrases.length] || '';
    let timer;

    if (!deleting && charIdx < current.length) {
      timer = setTimeout(() => setCharIdx((c) => c + 1), typingSpeed);
    } else if (!deleting && charIdx === current.length) {
      timer = setTimeout(() => setDeleting(true), pauseMs);
    } else if (deleting && charIdx > 0) {
      timer = setTimeout(() => setCharIdx((c) => c - 1), Math.max(28, typingSpeed / 2));
    } else {
      setDeleting(false);
      setPhraseIdx((p) => (p + 1) % phrases.length);
    }

    return () => clearTimeout(timer);
  }, [phrases, phraseIdx, charIdx, deleting, typingSpeed, pauseMs]);

  return (phrases[phraseIdx % phrases.length] || '').slice(0, charIdx);
}

export function LoginScreen() {
  const { setUser, loadSettings } = useApp();
  const [tab, setTab] = useState('login');
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [regForm, setRegForm] = useState({ full_name: '', username: '', email: '', password: '' });

  const userPlaceholder = useTypewriterText([
    'Masukkan username atau email...',
    'Contoh: admin',
    'Contoh: operator@telagaarta.id',
  ]);
  const passPlaceholder = useTypewriterText([
    'Masukkan kata sandi...',
    'Minimal 6 karakter aman',
  ]);

  useEffect(() => {
    apiFetch('/api/auth/providers', { notifyError: false })
      .then((res) => setGoogleEnabled(Boolean(res?.google_enabled)))
      .catch(() => {});
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginForm.username.trim() || !loginForm.password) {
      notifyAlert('error', 'Username dan password wajib diisi.', 'Validasi Login');
      return;
    }
    setLoading(true);
    try {
      const userData = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: loginForm,
        notifySuccess: true,
        successTitle: 'Login Berhasil',
      });
      setUser(userData);
      await loadSettings();
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regForm.username.trim() || regForm.password.length < 6) {
      notifyAlert('error', 'Username wajib diisi & password minimal 6 karakter.', 'Validasi Pendaftaran');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: regForm,
        notifySuccess: true,
        successTitle: 'Pendaftaran Terkirim',
      });
      setRegForm({ full_name: '', username: '', email: '', password: '' });
      setTab('login');
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-10">
      {/* Subtle fintech background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-teal-500/15 blur-3xl" />
      </div>

      {/* Top right ThemeToggle */}
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle showLabel />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Animated Logo & Heading */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative flex items-center justify-center">
            <span className="animate-pulse-ring absolute h-20 w-20 rounded-3xl bg-emerald-500/30" />
            <div className="animate-logo-float relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white shadow-xl shadow-emerald-600/30">
              <span className="animate-logo-shine absolute inset-y-0 w-10 bg-white/30 blur-sm" />
              <Building2 className="relative h-8 w-8" />
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" />
              CV Telaga Arta Baraka
            </div>
            <h1 className="text-gradient-flow bg-gradient-to-r from-emerald-600 via-teal-500 to-sky-500 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent dark:from-emerald-400 dark:via-teal-300 dark:to-sky-400">
              Saldo-Q Enterprise
            </h1>
            <p className="text-sm text-muted-foreground">
              Akuntansi, Stok Stone Crusher &amp; Timbangan, Armada Truk &amp; e-Surat
            </p>
          </div>
        </div>

        <Card className="border-border/80 bg-card/90 shadow-2xl backdrop-blur-xl">
          <CardHeader className="pb-3">
            <Tabs value={tab} onValueChange={setTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">
                  <LogIn className="h-4 w-4" />
                  Masuk
                </TabsTrigger>
                <TabsTrigger value="register">
                  <UserPlus className="h-4 w-4" />
                  Daftar Akun
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-4">
                <CardTitle className="text-base">Selamat Datang Kembali</CardTitle>
                <CardDescription>Masuk dengan akun terdaftar untuk mengelola operasional.</CardDescription>

                <form onSubmit={handleLogin} className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-username">Username atau Email</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-username"
                        className="pl-9 pr-4"
                        value={loginForm.username}
                        onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                        placeholder=""
                        autoComplete="username"
                      />
                      {!loginForm.username && (
                        <span className="pointer-events-none absolute left-9 top-2.5 text-sm text-muted-foreground/80">
                          {userPlaceholder}
                          <span className="animate-caret-blink ml-0.5 inline-block h-4 w-[2px] align-middle bg-primary" />
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type={showPass ? 'text' : 'password'}
                        className="pl-9 pr-10"
                        value={loginForm.password}
                        onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                        placeholder=""
                        autoComplete="current-password"
                      />
                      {!loginForm.password && (
                        <span className="pointer-events-none absolute left-9 top-2.5 text-sm text-muted-foreground/80">
                          {passPlaceholder}
                          <span className="animate-caret-blink ml-0.5 inline-block h-4 w-[2px] align-middle bg-primary" />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {loading ? 'Memproses...' : 'Masuk ke Saldo-Q'}
                  </Button>
                </form>

                {googleEnabled && (
                  <div className="mt-4 space-y-3">
                    <div className="relative flex items-center justify-center">
                      <span className="w-full border-t" />
                      <span className="bg-card px-2 text-xs text-muted-foreground">atau</span>
                      <span className="w-full border-t" />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        window.location.href = '/api/auth/google/login';
                      }}
                    >
                      Masuk dengan Google (Gmail)
                    </Button>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="register" className="mt-4">
                <CardTitle className="text-base">Daftar Akun Baru</CardTitle>
                <CardDescription>Akun baru akan menunggu verifikasi Administrator sebelum aktif.</CardDescription>

                <form onSubmit={handleRegister} className="mt-4 space-y-3">
                  <div className="space-y-1.5">
                    <Label>Nama Lengkap</Label>
                    <Input
                      placeholder="Contoh: Budi Santoso"
                      value={regForm.full_name}
                      onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Username</Label>
                      <Input
                        placeholder="budi_pegawai"
                        value={regForm.username}
                        onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Email (Opsional)</Label>
                      <Input
                        type="email"
                        placeholder="budi@email.com"
                        value={regForm.email}
                        onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Password (Min. 6 Karakter)</Label>
                    <Input
                      type="password"
                      placeholder="Minimal 6 karakter"
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      required
                    />
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {loading ? 'Mendaftarkan...' : 'Daftar Akun'}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardHeader>
          <CardContent className="pt-0 text-center text-xs text-muted-foreground">
            Akun default awal: <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">admin</code> /{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">admin123</code>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
