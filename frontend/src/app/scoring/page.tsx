'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LanguageProvider, useLanguage } from '../../lib/language-context';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { apiRequest } from '../../lib/api';
import {
  Stethoscope,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  LogOut,
  Save,
  Check,
  Download,
  ArrowLeft
} from 'lucide-react';

function ScoringPortalContent() {
  const router = useRouter();
  const { language, t } = useLanguage();

  const [user, setUser] = useState<any>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [attemptData, setAttemptData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Evaluator forms
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [manualRating, setManualRating] = useState<number>(5);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadQueue = async () => {
    try {
      const me = await apiRequest('/auth/me');
      if (me.data.user.role !== 'SCORING_PROFESSIONAL' && me.data.user.role !== 'SUPER_ADMIN') {
        router.push('/login?portal=scoring');
        return;
      }
      setUser(me.data.user);

      const qRes = await apiRequest('/scoring/queue');
      setQueue(qRes.data.queue || []);
    } catch (e) {
      router.push('/login?portal=scoring');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, []);

  const openEvaluationWorkspace = async (attemptId: string) => {
    setSelectedAttemptId(attemptId);
    setActionNotice(null);
    try {
      await apiRequest(`/scoring/${attemptId}/start`, { method: 'POST' });
      const res = await apiRequest(`/scoring/${attemptId}`);
      setAttemptData(res.data);
      if (res.data.scoringRecord?.clinicalNotes) {
        setClinicalNotes(res.data.scoringRecord.clinicalNotes);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to open assessment');
    }
  };

  const handleSaveProgress = async () => {
    if (!selectedAttemptId) return;
    setIsSaving(true);
    try {
      await apiRequest(`/scoring/${selectedAttemptId}/progress`, {
        method: 'PUT',
        body: JSON.stringify({
          manualScores: { affective_rating: manualRating },
          clinicalNotes
        })
      });
      setActionNotice('Clinical progress saved successfully.');
    } catch (err: any) {
      alert(err.message || 'Failed to save progress');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinalSignoff = async () => {
    if (!selectedAttemptId) return;
    setIsSaving(true);
    try {
      const res = await apiRequest(`/scoring/${selectedAttemptId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ approvalRequired: false })
      });
      alert(`Scoring signed off and finalized! Generated report: ${res.data.reportNumber}`);
      setSelectedAttemptId(null);
      setAttemptData(null);
      loadQueue();
    } catch (err: any) {
      alert(err.message || 'Failed to complete signoff');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = async (attemptId: string) => {
    try {
      const blob = await apiRequest(`/scoring/${attemptId}/report.pdf`);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Clinical_Evaluation_${attemptId.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      alert(err.message || 'Download failed');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login?portal=scoring');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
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
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold text-base shadow-xs">
              <Stethoscope className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base">NAPOLI</span>
              <span className="text-xs text-slate-400 ml-2 hidden sm:inline">Scoring Professional Portal</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">
              Evaluator: <strong>{user?.firstName} {user?.lastName}</strong>
            </span>
            <LanguageSwitcher />
            <button
              onClick={handleLogout}
              className="text-xs text-slate-600 hover:text-red-600 p-2 rounded-lg hover:bg-slate-100 transition-colors flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {!selectedAttemptId ? (
          <div>
            <div className="mb-6 flex justify-between items-center">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{t.scoring.queueTitle}</h1>
                <p className="text-xs text-slate-500">
                  Assessments requiring quantitative calculation review and qualitative clinical sign-off.
                </p>
              </div>
            </div>

            {queue.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                <h3 className="font-bold text-slate-800 text-sm">Evaluation Queue Clear</h3>
                <p className="text-xs text-slate-400 mt-1">No completed assessments currently awaiting scoring.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase tracking-wider text-[10px] font-semibold">
                    <tr>
                      <th className="px-4 py-3">Client Ref</th>
                      <th className="px-4 py-3">Test</th>
                      <th className="px-4 py-3">Submitted At</th>
                      <th className="px-4 py-3">Scoring Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queue.map(item => (
                      <tr key={item.attemptId} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{item.clientIdentifier}</td>
                        <td className="px-4 py-3 text-slate-700">{item.testName || item.testCode}</td>
                        <td className="px-4 py-3 text-slate-500">
                          {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : 'N/A'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.scoringStatus === 'DONE'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {item.scoringStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              onClick={() => openEvaluationWorkspace(item.attemptId)}
                              className="py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                            >
                              Evaluate &rarr;
                            </button>
                            {item.scoringStatus === 'DONE' && (
                              <button
                                onClick={() => handleDownloadPdf(item.attemptId)}
                                className="py-1.5 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Evaluator Workspace Pane */
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button
                onClick={() => { setSelectedAttemptId(null); setAttemptData(null); }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-semibold"
              >
                <ArrowLeft className="w-4 h-4" /> Return to Queue
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveProgress}
                  className="py-2 px-4 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-white flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" /> Save Progress
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleFinalSignoff}
                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" /> {t.scoring.finalizeSignoff}
                </button>
              </div>
            </div>

            {actionNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs">
                {actionNotice}
              </div>
            )}

            {/* Computed Quantitative Scales */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-4">{t.scoring.quantitativeMetrics}</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {Object.entries(attemptData?.scoringRecord?.autoScoresJson || {}).map(([key, scale]: [string, any]) => (
                  <div key={key} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="font-bold text-slate-900 text-xs block mb-1">
                      {scale.scaleName?.en || key}
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                      <div>Raw Score: <strong>{scale.rawScore}</strong></div>
                      <div>Standard T-Score: <strong>{scale.tScore ?? 'N/A'}</strong></div>
                      <div>Percentile: <strong>{scale.percentile ? `${scale.percentile}%` : 'N/A'}</strong></div>
                      <div>
                        Severity:{' '}
                        <span className="font-bold text-emerald-700">
                          {scale.interpretation?.severity || 'NORMAL'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Evaluator Clinical Notes */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-2">{t.scoring.clinicalObservations}</h3>
              <p className="text-xs text-slate-500 mb-4">
                Record diagnostic interpretations, mental status observations, or test validity considerations.
              </p>
              <textarea
                rows={5}
                value={clinicalNotes}
                onChange={e => setClinicalNotes(e.target.value)}
                placeholder={t.scoring.enterObservationsPlaceholder}
                className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function ScoringPortalPage() {
  return (
    <LanguageProvider>
      <ScoringPortalContent />
    </LanguageProvider>
  );
}
