'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { LanguageProvider, useLanguage } from '../../../../lib/language-context';
import { LanguageSwitcher } from '../../../../components/LanguageSwitcher';
import { apiRequest } from '../../../../lib/api';
import {
  CheckCircle2,
  AlertCircle,
  Save,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  HelpCircle
} from 'lucide-react';

interface RuleCondition {
  operator: 'AND' | 'OR' | 'EQUALS' | 'NOT_EQUALS' | 'IN' | 'GREATER_THAN' | 'LESS_THAN';
  field?: string;
  value?: any;
  rules?: RuleCondition[];
}

function evaluateCondition(rule: RuleCondition | null | undefined, answers: Record<string, any>): boolean {
  if (!rule || !rule.operator) return true;

  if (rule.operator === 'AND') {
    return (rule.rules || []).every(sub => evaluateCondition(sub, answers));
  }
  if (rule.operator === 'OR') {
    return (rule.rules || []).some(sub => evaluateCondition(sub, answers));
  }

  const currentVal = answers[rule.field!];
  switch (rule.operator) {
    case 'EQUALS':
      return currentVal === rule.value;
    case 'NOT_EQUALS':
      return currentVal !== rule.value;
    case 'IN':
      return Array.isArray(rule.value) && rule.value.includes(currentVal);
    case 'GREATER_THAN':
      return typeof currentVal === 'number' && currentVal > rule.value;
    case 'LESS_THAN':
      return typeof currentVal === 'number' && currentVal < rule.value;
    default:
      return true;
  }
}

function AssessmentRunnerContent() {
  const router = useRouter();
  const params = useParams();
  const attemptId = params?.attemptId as string;
  const { language, t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [testSchema, setTestSchema] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('saved');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    async function loadAssessment() {
      try {
        const res = await apiRequest(`/client/assessments/${attemptId}`);
        setTestSchema(res.data.testSchema);
        setAnswers(res.data.savedAnswers || {});
        setIsLocked(res.data.isLocked || false);
        if (res.data.currentSectionIndex) {
          setCurrentSectionIndex(res.data.currentSectionIndex);
        }
      } catch (err: any) {
        setError(err.message || 'Unable to load assessment');
      } finally {
        setLoading(false);
      }
    }
    loadAssessment();
  }, [attemptId]);

  // Debounced Autosave
  const triggerAutosave = (updatedAnswers: Record<string, any>, sectionIdx: number) => {
    if (isLocked) return;
    setSaveStatus('saving');

    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
    }

    autosaveTimeoutRef.current = setTimeout(async () => {
      try {
        await apiRequest(`/client/assessments/${attemptId}/answers`, {
          method: 'PUT',
          body: JSON.stringify({
            answers: updatedAnswers,
            pageState: { currentSectionIndex: sectionIdx }
          })
        });
        setSaveStatus('saved');
      } catch (e) {
        setSaveStatus('error');
      }
    }, 600);
  };

  const handleAnswerChange = (questionId: string, val: any) => {
    if (isLocked) return;
    const updated = { ...answers, [questionId]: val };
    setAnswers(updated);
    triggerAutosave(updated, currentSectionIndex);
  };

  const resolveText = (textObj: any) => {
    if (!textObj) return '';
    if (typeof textObj === 'string') return textObj;
    return textObj[language] || textObj['en'] || Object.values(textObj)[0] || '';
  };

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

  if (error || !testSchema) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-8 rounded-2xl border border-red-200 max-w-md w-full text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900 mb-1">Assessment Unavailable</h2>
          <p className="text-xs text-slate-500 mb-6">{error || 'Failed to initialize assessment.'}</p>
          <Link
            href="/client"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-medium"
          >
            &larr; Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const sections = testSchema.sections || [];
  const currentSection = sections[currentSectionIndex];
  const progressPercent = Math.round(((currentSectionIndex + 1) / sections.length) * 100);

  // Filter visible questions in current section
  const visibleQuestions = (currentSection?.questions || []).filter((q: any) =>
    evaluateCondition(q.visibility_rule, answers)
  );

  const handleNextSection = () => {
    // Validate mandatory visible questions in current section
    const missing = visibleQuestions.filter((q: any) => {
      if (!q.required) return false;
      const ans = answers[q.id];
      return ans === undefined || ans === null || ans === '' || (Array.isArray(ans) && ans.length === 0);
    });

    if (missing.length > 0) {
      alert(`Please answer all required questions before proceeding: ${missing.map((m: any) => m.id).join(', ')}`);
      return;
    }

    if (currentSectionIndex < sections.length - 1) {
      const nextIdx = currentSectionIndex + 1;
      setCurrentSectionIndex(nextIdx);
      triggerAutosave(answers, nextIdx);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowReview(true);
    }
  };

  const handlePrevSection = () => {
    if (showReview) {
      setShowReview(false);
      return;
    }
    if (currentSectionIndex > 0) {
      const prevIdx = currentSectionIndex - 1;
      setCurrentSectionIndex(prevIdx);
      triggerAutosave(answers, prevIdx);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/client/assessments/${attemptId}/submit`, {
        method: 'POST'
      });
      setIsLocked(true);
      alert(t.client.submissionSuccess);
      router.push('/client');
    } catch (err: any) {
      setError(err.message || 'Submission failed. Please check mandatory questions.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Top Test Header & Status */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/client"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">
                {resolveText(testSchema.test.name)}
              </h1>
              <span className="text-[11px] text-slate-400">
                {resolveText(currentSection?.title)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Autosave Status Pill */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-500">
              {saveStatus === 'saving' && (
                <>
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="text-amber-600">{t.common.saving}</span>
                </>
              )}
              {saveStatus === 'saved' && (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-slate-400">{t.common.saved}</span>
                </>
              )}
              {saveStatus === 'error' && (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                  <span className="text-red-500">Failed to save</span>
                </>
              )}
            </div>

            <LanguageSwitcher />
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-100 h-1">
          <div
            className="bg-napoli-600 h-1 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Main Runner Body */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8">
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!showReview ? (
          <div>
            {/* Instructions box if on first section */}
            {currentSectionIndex === 0 && testSchema.test.instructions && (
              <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-5 mb-8 text-blue-900 text-xs leading-relaxed flex items-start gap-3">
                <HelpCircle className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-blue-800 mb-1">
                    {t.client.instructionsTitle}
                  </h3>
                  <p>{resolveText(testSchema.test.instructions)}</p>
                </div>
              </div>
            )}

            {/* Section Header */}
            <div className="mb-8">
              <span className="text-xs font-bold uppercase tracking-wider text-napoli-600">
                Section {currentSectionIndex + 1} of {sections.length}
              </span>
              <h2 className="text-2xl font-extrabold text-slate-900 mt-1">
                {resolveText(currentSection?.title)}
              </h2>
              {currentSection?.description && (
                <p className="text-xs text-slate-500 mt-1">{resolveText(currentSection.description)}</p>
              )}
            </div>

            {/* Dynamic Question List */}
            <div className="space-y-8">
              {visibleQuestions.map((q: any, qIdx: number) => {
                const qValue = answers[q.id];

                return (
                  <div
                    key={q.id}
                    className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-2xs hover:border-slate-300 transition-all"
                  >
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <span className="text-sm font-semibold text-slate-900">
                        {qIdx + 1}. {resolveText(q.text)}
                        {q.required && <span className="text-red-500 ml-1 font-bold">*</span>}
                      </span>
                    </div>

                    {q.help_text && (
                      <p className="text-xs text-slate-400 mb-4">{resolveText(q.help_text)}</p>
                    )}

                    {/* Question Type: Single Choice / Likert Scale */}
                    {(q.type === 'single_choice' || q.type === 'likert_scale') && q.options && (
                      <div className="space-y-2 mt-4">
                        {q.options.map((opt: any) => {
                          const isSelected = qValue === opt.value || String(qValue) === String(opt.value);
                          return (
                            <label
                              key={String(opt.value)}
                              className={`flex items-center gap-3 p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                isSelected
                                  ? 'border-napoli-600 bg-napoli-50/60 text-napoli-900 font-semibold shadow-xs'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name={q.id}
                                value={opt.value}
                                checked={isSelected}
                                onChange={() => handleAnswerChange(q.id, opt.value)}
                                className="w-4 h-4 text-napoli-600 focus:ring-napoli-500"
                              />
                              <span className="flex-1">{resolveText(opt.label)}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Question Type: Yes / No */}
                    {q.type === 'yes_no' && (
                      <div className="flex gap-3 mt-4">
                        {['no', 'yes'].map(val => {
                          const isSelected = qValue === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => handleAnswerChange(q.id, val)}
                              className={`flex-1 py-3 px-4 rounded-xl border text-xs font-semibold capitalize transition-all ${
                                isSelected
                                  ? 'bg-napoli-600 border-napoli-600 text-white shadow-xs'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              {val === 'yes' ? 'Yes' : 'No'}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Question Type: Free Text */}
                    {q.type === 'free_text' && (
                      <div className="mt-4">
                        <textarea
                          rows={4}
                          value={qValue || ''}
                          onChange={e => handleAnswerChange(q.id, e.target.value)}
                          placeholder="Type your response here..."
                          className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-napoli-500 focus:bg-white"
                        />
                      </div>
                    )}

                    {/* Question Type: Slider Range */}
                    {q.type === 'slider_range' && (
                      <div className="mt-4 px-2">
                        <div className="flex justify-between text-xs text-slate-500 mb-2 font-mono">
                          <span>{q.validation?.min_numeric ?? 0}</span>
                          <span className="font-bold text-napoli-700 text-sm">{qValue ?? 0}</span>
                          <span>{q.validation?.max_numeric ?? 100}</span>
                        </div>
                        <input
                          type="range"
                          min={q.validation?.min_numeric ?? 0}
                          max={q.validation?.max_numeric ?? 100}
                          value={qValue ?? 0}
                          onChange={e => handleAnswerChange(q.id, parseFloat(e.target.value))}
                          className="w-full accent-napoli-600 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Review Screen before Final Submission */
          <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm">
            <div className="text-center max-w-md mx-auto mb-8">
              <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">{t.client.reviewBeforeSubmit}</h2>
              <p className="text-xs text-slate-500 mt-1">{t.client.confirmSubmitDialog}</p>
            </div>

            <div className="space-y-4 mb-8">
              {sections.map((sec: any, idx: number) => {
                const totalQ = sec.questions.length;
                const answeredQ = sec.questions.filter((q: any) => answers[q.id] !== undefined).length;

                return (
                  <div
                    key={sec.id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between"
                  >
                    <div>
                      <span className="text-xs font-bold text-slate-900">{resolveText(sec.title)}</span>
                      <span className="text-[11px] text-slate-500 block">
                        {answeredQ} of {totalQ} questions answered
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowReview(false);
                        setCurrentSectionIndex(idx);
                      }}
                      className="text-xs text-napoli-600 hover:text-napoli-700 font-semibold"
                    >
                      Edit &rarr;
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
            >
              {isSubmitting ? t.common.loading : t.common.submit}
            </button>
          </div>
        )}
      </main>

      {/* Sticky Bottom Navigation Bar */}
      <footer className="bg-white border-t border-slate-200 py-4 sticky bottom-0 z-30 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 flex items-center justify-between">
          <button
            type="button"
            disabled={currentSectionIndex === 0 && !showReview}
            onClick={handlePrevSection}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> {t.common.back}
          </button>

          {!showReview ? (
            <button
              type="button"
              onClick={handleNextSection}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs"
            >
              {currentSectionIndex < sections.length - 1 ? t.common.next : 'Review & Submit'}{' '}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> {t.common.submit}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export default function AssessmentRunnerPage() {
  return (
    <LanguageProvider>
      <AssessmentRunnerContent />
    </LanguageProvider>
  );
}
