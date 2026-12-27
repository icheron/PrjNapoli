'use client';

import React from 'react';
import { useLanguage } from '../lib/language-context';
import { SupportedLanguage } from '../i18n/translations';
import { Globe } from 'lucide-react';

const languages: { code: SupportedLanguage; label: string; flag: string }[] = [
  { code: 'en', label: 'English', flag: 'EN' },
  { code: 'nl', label: 'Nederlands', flag: 'NL' },
  { code: 'pap', label: 'Papiamentu', flag: 'PAP' },
  { code: 'es', label: 'Español', flag: 'ES' }
];

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { language, setLanguage } = useLanguage();

  return (
    <div className={`flex items-center gap-1.5 bg-white/80 backdrop-blur border border-slate-200 rounded-lg p-1 text-xs shadow-sm ${className}`}>
      <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5" />
      <div className="flex gap-1">
        {languages.map(lang => (
          <button
            key={lang.code}
            onClick={() => setLanguage(lang.code)}
            className={`px-2 py-1 rounded font-medium transition-colors ${
              language === lang.code
                ? 'bg-napoli-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {lang.label}
          </button>
        ))}
      </div>
    </div>
  );
}
