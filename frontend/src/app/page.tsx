'use client';

import React from 'react';
import Link from 'next/link';
import { LanguageProvider, useLanguage } from '../lib/language-context';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ShieldCheck, UserCheck, Stethoscope, Sliders, CheckCircle2, ArrowRight } from 'lucide-react';

function HomeContent() {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white/70 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-napoli-700 to-napoli-500 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-napoli-500/20">
              N
            </div>
            <div>
              <span className="font-bold text-slate-900 tracking-tight text-lg">NAPOLI</span>
              <span className="text-xs text-slate-500 ml-2 hidden sm:inline-block font-medium">Psychological Assessment Platform</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-all shadow-sm"
            >
              Sign In <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 flex flex-col justify-center">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-napoli-50 border border-napoli-200 text-napoli-700 text-xs font-semibold uppercase tracking-wider mb-6">
            <ShieldCheck className="w-3.5 h-3.5" /> ISO 27001 & ISO 9001 Compliant Platform
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
            Centralized Psychological Assessment Management
          </h1>
          <p className="text-lg text-slate-600 leading-relaxed">
            Standardized online administration, dynamic JSON test definitions, deterministic scoring models, and tamper-evident audit trails designed for clinical psychology and organizational assessments.
          </p>
        </div>

        {/* The Three Principal Portals */}
        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {/* Client Portal Card */}
          <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <UserCheck className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Client Portal</h2>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                Distraction-free assessment delivery. Automatic progress saving, interrupted session resumption, and authorized result report access.
              </p>
              <ul className="text-xs text-slate-500 space-y-2 mb-8">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-blue-500" /> WCAG 2.2 AA accessibility</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-blue-500" /> Real-time autosaving engine</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-blue-500" /> Strict personal data isolation</li>
              </ul>
            </div>
            <Link
              href="/login?portal=client"
              className="w-full text-center py-2.5 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium text-sm transition-colors"
            >
              Enter Client Portal &rarr;
            </Link>
          </div>

          {/* Admin Portal Card */}
          <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <Sliders className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Administration Portal</h2>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                Test Library governance, dynamic JSON schema publishing without code deployment, group policies, and tamper-evident audit inspection.
              </p>
              <ul className="text-xs text-slate-500 space-y-2 mb-8">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-slate-700" /> Dynamic Test Engine (JSON)</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-slate-700" /> Institutional Groups & RBAC</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-slate-700" /> SHA-256 Hash Chained Logs</li>
              </ul>
            </div>
            <Link
              href="/login?portal=admin"
              className="w-full text-center py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm transition-colors"
            >
              Enter Admin Portal &rarr;
            </Link>
          </div>

          {/* Scoring Portal Card */}
          <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group">
            <div>
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-6 group-hover:scale-105 transition-transform">
                <Stethoscope className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Scoring Professional</h2>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                Dedicated workspace for psychologists to evaluate submitted assessments, review norm distributions, add clinical notes, and sign off.
              </p>
              <ul className="text-xs text-slate-500 space-y-2 mb-8">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Automatic deterministic scales</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Qualitative & projective ratings</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Multi-tier sign-off approval</li>
              </ul>
            </div>
            <Link
              href="/login?portal=scoring"
              className="w-full text-center py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium text-sm transition-colors"
            >
              Enter Scoring Portal &rarr;
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} NAPOLI Assessment Management Platform. Sensitive psychological data protected by design.</p>
        </div>
      </footer>
    </div>
  );
}

export default function HomePage() {
  return (
    <LanguageProvider>
      <HomeContent />
    </LanguageProvider>
  );
}
