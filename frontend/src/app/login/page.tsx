'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { LanguageProvider, useLanguage } from '../../lib/language-context';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { apiRequest } from '../../lib/api';
import { ShieldCheck, Lock, User, KeyRound, AlertCircle, ArrowRight } from 'lucide-react';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const [portal, setPortal] = useState<'client' | 'admin' | 'scoring'>('client');
  const [credential, setCredential] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA state
  const [requires2fa, setRequires2fa] = useState(false);
  const [temp2faToken, setTemp2faToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
    const p = searchParams.get('portal');
    if (p === 'admin' || p === 'scoring' || p === 'client') {
      setPortal(p);
    }
  }, [searchParams]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ credential, password })
      });

      if (res.data?.requires2fa) {
        setRequires2fa(true);
        setTemp2faToken(res.data.temp2faToken);
        setLoading(false);
        return;
      }

      const role = res.data?.user?.role;
      if (role === 'CLIENT') {
        router.push('/client');
      } else if (role === 'SCORING_PROFESSIONAL') {
        router.push('/scoring');
      } else {
        router.push('/admin');
      }
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!temp2faToken) return;
    setError(null);
    setLoading(true);

    try {
      const res = await apiRequest('/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ temp2faToken, totpCode })
      });

      const role = res.data?.user?.role;
      if (role === 'CLIENT') {
        router.push('/client');
      } else if (role === 'SCORING_PROFESSIONAL') {
        router.push('/scoring');
      } else {
        router.push('/admin');
      }
    } catch (err: any) {
      setError(err.message || '2FA code verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-slate-50 relative">
      <div className="absolute top-6 right-6">
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-napoli-700 to-napoli-500 flex items-center justify-center text-white font-bold text-xl shadow-md shadow-napoli-500/20">
              N
            </div>
            <span className="font-extrabold text-2xl text-slate-900 tracking-tight">NAPOLI</span>
          </Link>
          <p className="text-xs text-slate-500 font-medium">Psychological Assessment Platform</p>
        </div>

        {/* Portal Tabs */}
        <div className="bg-slate-200/80 p-1 rounded-xl flex gap-1 mb-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => { setPortal('client'); setError(null); }}
            className={`flex-1 py-2 rounded-lg transition-all ${
              portal === 'client' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Client Portal
          </button>
          <button
            type="button"
            onClick={() => { setPortal('admin'); setError(null); }}
            className={`flex-1 py-2 rounded-lg transition-all ${
              portal === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Administration
          </button>
          <button
            type="button"
            onClick={() => { setPortal('scoring'); setError(null); }}
            className={`flex-1 py-2 rounded-lg transition-all ${
              portal === 'scoring' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Scoring Portal
          </button>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-md">
          {error && (
            <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {!requires2fa ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {portal === 'client' ? t.auth.username : t.auth.usernameOrEmail}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={credential}
                    onChange={e => setCredential(e.target.value)}
                    placeholder={portal === 'client' ? 'e.g. client_patient_01' : 'e.g. staff.admin@rvrconsult.com'}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-napoli-500 focus:bg-white transition-all text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">{t.auth.password}</label>
                  <span className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer">
                    {t.auth.forgotPassword}
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-napoli-500 focus:bg-white transition-all text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-medium rounded-xl text-sm transition-all shadow-sm flex items-center justify-center gap-2 mt-2"
              >
                {loading ? t.common.loading : t.auth.loginButton}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify2fa} className="space-y-4">
              <div className="text-center mb-4">
                <div className="w-10 h-10 rounded-full bg-napoli-50 text-napoli-600 flex items-center justify-center mx-auto mb-2">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-sm">{t.auth.twoFactorTitle}</h3>
                <p className="text-xs text-slate-500 mt-1">{t.auth.twoFactorSubtitle}</p>
              </div>

              <div>
                <input
                  type="text"
                  maxLength={6}
                  required
                  autoFocus
                  value={totpCode}
                  onChange={e => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full tracking-widest text-center py-3 bg-slate-50 border border-slate-200 rounded-xl text-2xl font-mono font-bold focus:outline-none focus:ring-2 focus:ring-napoli-500 focus:bg-white text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="w-full py-2.5 px-4 bg-napoli-600 hover:bg-napoli-700 disabled:opacity-50 text-white font-medium rounded-xl text-sm transition-all shadow-sm flex items-center justify-center gap-2"
              >
                {loading ? t.common.loading : t.auth.verifyCode}
              </button>
            </form>
          )}

          <div className="mt-6 pt-6 border-t border-slate-100 text-center">
            <Link
              href="/activate"
              className="text-xs text-slate-500 hover:text-slate-800 font-medium inline-flex items-center gap-1"
            >
              Have an invitation token? Activate account &rarr;
            </Link>
          </div>
        </div>

        <div className="text-center mt-6 text-xs text-slate-400 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" /> End-to-end encrypted session
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <LanguageProvider>
      <React.Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50">Loading...</div>}>
        <LoginContent />
      </React.Suspense>
    </LanguageProvider>
  );
}
