'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Eye, EyeOff, Lock, LogIn, ShieldCheck, Sparkles, UserPlus, User } from 'lucide-react';
import { apiFetch, notifyAlert } from '@/lib/api';
import { useApp } from './AppProvider';
import { ThemeToggle } from './ThemeToggle';
import { Button } from './ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from './ui/card';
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
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [regForm, setRegForm] = useState({ full_name: '', username: '', email: '', password: '' });
  const [pendingRegInfo, setPendingRegInfo] = useState(null);
  const [loginErrorMsg, setLoginErrorMsg] = useState('');

  const userPlaceholder = useTypewriterText([
    'Masukkan username...',
    'Masukkan username akun Anda',
  ]);
  const passPlaceholder = useTypewriterText([
    'Masukkan kata sandi...',
    'Minimal 6 karakter aman',
  ]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginForm.username.trim() || !loginForm.password) {
      notifyAlert('error', 'Username dan password wajib diisi.', 'Validasi Login');
      return;
    }
    setLoading(true);
    setLoginErrorMsg('');
    try {
      const userData = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: loginForm,
        notifySuccess: true,
        successTitle: 'Login Berhasil',
      });
      setUser(userData);
      await loadSettings();
    } catch (err) {
      if (err?.message) setLoginErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regForm.full_name.trim() || !regForm.username.trim() || regForm.password.length < 6) {
      notifyAlert('error', 'Nama lengkap, username wajib diisi & password minimal 6 karakter.', 'Validasi Pendaftaran');
      return;
    }
    setLoading(true);
    try {
      const submittedName = regForm.full_name.trim();
      const submittedUser = regForm.username.trim();
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: regForm,
        notifySuccess: true,
        successTitle: 'Menunggu Approval Admin',
      });
      setRegForm({ full_name: '', username: '', email: '', password: '' });
      setPendingRegInfo({ full_name: submittedName, username: submittedUser });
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
            <span className="animate-pulse-ring absolute h-24 w-24 rounded-3xl bg-sky-500/20" />
            <div className="animate-logo-float relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xl shadow-slate-900/10">
              <span className="animate-logo-shine absolute inset-y-0 w-10 bg-white/40 blur-sm" />
              <img
                src="/images/login-logo.png"
                alt="Logo CV Telaga Arta Baraka"
                className="relative h-full w-full object-contain"
              />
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
          <CardHeader className="pb-6">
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

                {loginErrorMsg && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-800 dark:text-amber-200">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{loginErrorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-username">Username</Label>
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
              </TabsContent>

              <TabsContent value="register" className="mt-4">
                {pendingRegInfo ? (
                  <div className="space-y-4 py-2 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Clock className="h-7 w-7" />
                    </div>
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        Menunggu Verifikasi &amp; Approval Admin
                      </div>
                      <CardTitle className="pt-1 text-base">Pengajuan Akun Terkirim</CardTitle>
                      <CardDescription className="text-xs leading-relaxed">
                        Pengajuan akun atas nama <strong className="text-foreground">{pendingRegInfo.full_name}</strong>{' '}
                        (<span className="font-mono">@{pendingRegInfo.username}</span>) telah dikirim ke{' '}
                        <strong className="text-foreground">Administrator</strong>. Akun baru dapat digunakan setelah
                        diverifikasi dan diizinkan (approve) oleh Administrator.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setPendingRegInfo(null);
                        setTab('login');
                      }}
                    >
                      Kembali ke Halaman Masuk
                    </Button>
                  </div>
                ) : (
                  <>
                    <CardTitle className="text-base">Ajukan Pembuatan Akun Baru</CardTitle>
                    <CardDescription>
                      Setiap pendaftaran wajib diverifikasi dan di-approve (diizinkan / ditolak) oleh Administrator.
                    </CardDescription>

                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-800 dark:text-sky-200">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      <span>
                        Setelah mendaftar, akun berstatus <strong>Menunggu Approval Admin</strong> dan belum dapat
                        masuk sebelum disetujui Administrator.
                      </span>
                    </div>

                    <form onSubmit={handleRegister} className="mt-4 space-y-3">
                      <div className="space-y-1.5">
                        <Label>Nama Lengkap *</Label>
                        <Input
                          placeholder="Contoh: Budi Santoso"
                          value={regForm.full_name}
                          onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Username *</Label>
                        <Input
                          placeholder="budi_pegawai"
                          value={regForm.username}
                          onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Password (Min. 6 Karakter) *</Label>
                        <Input
                          type="password"
                          placeholder="Minimal 6 karakter"
                          value={regForm.password}
                          onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                          required
                        />
                      </div>

                      <Button type="submit" className="w-full" size="lg" disabled={loading}>
                        {loading ? 'Mengirim Pengajuan...' : 'Ajukan Pendaftaran Akun'}
                      </Button>
                    </form>
                  </>
                )}
              </TabsContent>
            </Tabs>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
