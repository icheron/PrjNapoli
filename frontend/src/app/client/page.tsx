'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LanguageProvider, useLanguage } from '../../lib/language-context';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { apiRequest } from '../../lib/api';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  Download,
  LogOut,
  Calendar,
  Sparkles,
  ShieldAlert
} from 'lucide-react';

interface ClientAssessmentItem {
  attemptId: string;
  assignmentId: string;
  testCode: string;
  testName: Record<string, string>;
  testVersion: string;
  category: string;
  estimatedMinutes?: number;
  assessmentStatus: 'NEW' | 'IN_PROGRESS' | 'COMPLETED';
  scoringStatus: 'PENDING_SCORING' | 'STARTED' | 'IN_PROGRESS' | 'DONE';
  priority: string;
  dueDate: string | null;
  lastSavedAt: string;
  isLocked: boolean;
}

function ClientDashboardContent() {
  const router = useRouter();
  const { language, t } = useLanguage();

  const [user, setUser] = useState<any>(null);
  const [assessments, setAssessments] = useState<ClientAssessmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ALL' | 'NEW' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        const meRes = await apiRequest('/auth/me');
        setUser(meRes.data.user);

        const listRes = await apiRequest('/client/assessments');
        setAssessments(listRes.data.assessments || []);
      } catch (err) {
        router.push('/login?portal=client');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login?portal=client');
    }
  };

  const handleDownloadPdf = async (attemptId: string, testCode: string) => {
    setDownloadError(null);
    try {
      const blob = await apiRequest(`/client/assessments/${attemptId}/report.pdf`);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${testCode}_Report.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setDownloadError(err.message || 'Unable to download report at this time.');
    }
  };

  const filtered = assessments.filter(a => {
    if (activeTab === 'ALL') return true;
    return a.assessmentStatus === activeTab;
  });

  const newCount = assessments.filter(a => a.assessmentStatus === 'NEW').length;
  const inProgressCount = assessments.filter(a => a.assessmentStatus === 'IN_PROGRESS').length;
  const completedCount = assessments.filter(a => a.assessmentStatus === 'COMPLETED').length;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-napoli-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-medium">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-napoli-600 flex items-center justify-center text-white font-bold text-base shadow-xs">
              N
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base">NAPOLI</span>
              <span className="text-xs text-slate-400 ml-2 hidden sm:inline">Client Assessment Portal</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-red-600 p-2 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {downloadError && (
          <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold">{t.client.resultsPendingApproval}</p>
              <p className="text-amber-700 mt-0.5">{downloadError}</p>
            </div>
          </div>
        )}

        {/* Welcome Banner */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xs mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-napoli-700 mb-1">
              <Sparkles className="w-3.5 h-3.5" /> Personalized Workspace
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {t.client.welcome} {user?.firstName || user?.username}!
            </h1>
            <p className="text-sm text-slate-500 mt-1">{t.client.dashboardSubtitle}</p>
          </div>
          <div className="flex gap-2">
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <span className="block text-xl font-bold text-slate-900">{assessments.length}</span>
              <span className="text-[10px] text-slate-500 uppercase font-semibold">Total</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-center text-blue-800">
              <span className="block text-xl font-bold">{inProgressCount}</span>
              <span className="text-[10px] uppercase font-semibold">Active</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-emerald-800">
              <span className="block text-xl font-bold">{completedCount}</span>
              <span className="text-[10px] uppercase font-semibold">Done</span>
            </div>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 mb-6 overflow-x-auto text-xs font-semibold">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Assessments ({assessments.length})
          </button>
          <button
            onClick={() => setActiveTab('NEW')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'NEW' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-blue-400" />
            {t.client.newTab} ({newCount})
          </button>
          <button
            onClick={() => setActiveTab('IN_PROGRESS')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'IN_PROGRESS' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            {t.client.inProgressTab} ({inProgressCount})
          </button>
          <button
            onClick={() => setActiveTab('COMPLETED')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'COMPLETED' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            {t.client.completedTab} ({completedCount})
          </button>
        </div>

        {/* Assessment Cards List */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-700 text-sm">No assessments in this category</h3>
            <p className="text-xs text-slate-400 mt-1">Check back later or contact your psychologist.</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filtered.map(item => {
              const testTitle = item.testName?.[language] || item.testName?.en || item.testCode;

              return (
                <div
                  key={item.attemptId}
                  className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    {/* Top Badges */}
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {item.category || 'Standard'} • v{item.testVersion}
                      </span>
                      {item.assessmentStatus === 'NEW' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {t.status.NEW}
                        </span>
                      )}
                      {item.assessmentStatus === 'IN_PROGRESS' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          {t.status.IN_PROGRESS}
                        </span>
                      )}
                      {item.assessmentStatus === 'COMPLETED' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> {t.status.COMPLETED}
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-slate-900 mb-2 leading-snug">{testTitle}</h2>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mb-6">
                      {item.estimatedMinutes && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" /> ~{item.estimatedMinutes} min
                        </span>
                      )}
                      {item.dueDate && (
                        <span className="flex items-center gap-1 text-slate-600">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" /> Due: {new Date(item.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    {item.assessmentStatus === 'NEW' && (
                      <Link
                        href={`/client/assessment/${item.attemptId}`}
                        className="w-full text-center py-2.5 px-4 rounded-xl bg-napoli-600 hover:bg-napoli-700 text-white font-medium text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <PlayCircle className="w-4 h-4" /> {t.client.startAssessment}
                      </Link>
                    )}

                    {item.assessmentStatus === 'IN_PROGRESS' && (
                      <Link
                        href={`/client/assessment/${item.attemptId}`}
                        className="w-full text-center py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <PlayCircle className="w-4 h-4" /> {t.client.continueAssessment}
                      </Link>
                    )}

                    {item.assessmentStatus === 'COMPLETED' && (
                      <div className="w-full flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Submitted
                        </span>
                        <button
                          onClick={() => handleDownloadPdf(item.attemptId, item.testCode)}
                          className="py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs transition-colors flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF Report
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function ClientDashboardPage() {
  return (
    <LanguageProvider>
      <ClientDashboardContent />
    </LanguageProvider>
  );
}
