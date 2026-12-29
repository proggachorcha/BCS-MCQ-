import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Loader2,
  Pencil,
  PlusCircle,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { OPTION_LETTERS } from '../lib/constants';
import { toBanglaDigits } from '../lib/bangladesh';
import { formatRelativeTime } from '../lib/parser';
import {
  AI_GK_UPDATED_EVENT,
  abortAiGkSweep,
  generateCustomAiGkQuestions,
  getTimeSensitivePool,
  loadAiGkQueueState,
  removeAiGkNewProposal,
  removeAiGkUpdateProposal,
  removeAllAiGkNewProposals,
  removeAllAiGkUpdateProposals,
  runAutonomousAiGkSweep,
  setAiGkAutoEnabled,
  setAiGkError,
  subscribeAiGkProgress,
  type AiGkLiveProgress,
  type AiGkQueueState,
  type AiNewQuestionProposal,
  type AiUpdateProposal,
} from '../lib/aiGkAutoPilot';
import type { Question } from '../types';

interface AdminAiGkSectionProps {
  questions: Question[];
  sheetsConnected?: boolean;
  hasEditSheet?: boolean;
  onConnectSheets?: () => void;
  onApplyQuestionUpdate: (id: string, updated: Question) => Promise<void>;
  onApproveNewQuestions: (items: Question[]) => Promise<void>;
  onToast: (msg: string) => void;
  prefillRequest?: { token: number; focus: string; category: string } | null;
}

interface UpdateDraftEdits {
  updatedCat: string;
  updatedQuestion: string;
  updatedOpts: string[];
  updatedAns: number;
  updatedExp: string;
}

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  return trimmed.startsWith('https://') ? trimmed : null;
}

export const AdminAiGkSection: React.FC<AdminAiGkSectionProps> = ({
  questions,
  sheetsConnected = false,
  hasEditSheet = false,
  onConnectSheets,
  onApplyQuestionUpdate,
  onApproveNewQuestions,
  onToast,
  prefillRequest,
}) => {
  const [open, setOpen] = useState(true);
  const [queueState, setQueueState] = useState<AiGkQueueState>(() =>
    loadAiGkQueueState(),
  );
  const [progress, setProgress] = useState<AiGkLiveProgress>({
    running: false,
    phase: 'idle',
    message: '',
  });
  const [customOpen, setCustomOpen] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [customCategory, setCustomCategory] = useState('সাম্প্রতিক সাধারণ জ্ঞান');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEditsById, setDraftEditsById] = useState<Record<string, UpdateDraftEdits>>({});

  useEffect(() => {
    if (!prefillRequest?.focus) return;
    setOpen(true);
    setCustomOpen(true);
    setCustomTopic(prefillRequest.focus);
    setCustomCategory(prefillRequest.category || 'সাম্প্রতিক সাধারণ জ্ঞান');
  }, [prefillRequest]);

  useEffect(() => {
    const syncState = () => setQueueState(loadAiGkQueueState());
    window.addEventListener(AI_GK_UPDATED_EVENT, syncState);
    const unsubProgress = subscribeAiGkProgress(setProgress);
    return () => {
      window.removeEventListener(AI_GK_UPDATED_EVENT, syncState);
      unsubProgress();
    };
  }, []);

  const gkPool = useMemo(() => getTimeSensitivePool(questions), [questions]);
  const questionById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );
  const auditedCount = useMemo(() => {
    let count = 0;
    for (const q of gkPool) {
      if (queueState.checkedAtById[q.id]) count++;
    }
    return count;
  }, [gkPool, queueState.checkedAtById]);
  const remainingScanCount = Math.max(0, gkPool.length - auditedCount);

  const handleToggleAuto = () => {
    const nextEnabled = !queueState.autoEnabled;
    void setAiGkAutoEnabled(nextEnabled);
    onToast(
      nextEnabled
        ? 'AI স্বয়ংক্রিয় মনিটর চালু করা হয়েছে — নিয়মিত যাচাই করে অনুমোদনের তালিকা রেডি রাখবে।'
        : 'AI স্বয়ংক্রিয় মনিটর বন্ধ করা হয়েছে।',
    );
  };

  const handleScanExisting = async (forceRecheck: boolean) => {
    try {
      const res = await runAutonomousAiGkSweep(questions, {
        mode: 'manual',
        auditOnly: true,
        forceRecheck,
      });
      if (!res) return;

      if (res.newUpdates > 0) {
        onToast(
          `স্ক্যান সম্পন্ন (${toBanglaDigits(res.scannedCount)}টি যাচাইকৃত): ${toBanglaDigits(res.newUpdates)}টি পরিবর্তনযোগ্য প্রশ্ন সোর্সসহ অনুমোদনের জন্য রেডি।`,
        );
      } else if (res.scannedCount === 0) {
        onToast(
          'সব পরিবর্তনযোগ্য প্রশ্ন সম্প্রতি যাচাই করা হয়েছে। পুনরায় যাচাই করতে "সবগুলো পুনরায় স্ক্যান করুন" চাপুন।',
        );
      } else {
        onToast(
          `যাচাই সম্পন্ন (${toBanglaDigits(res.scannedCount)}টি প্রশ্ন): সোর্স অনুযায়ী কোনো পরিবর্তন শনাক্ত হয়নি।`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI স্ক্যান করা যায়নি।';
      onToast(msg);
    }
  };

  const handleGenerateCustom = async (focus: string) => {
    const trimmed = focus.trim();
    if (!trimmed) return;
    try {
      const res = await generateCustomAiGkQuestions(questions, {
        focus: trimmed,
        category: customCategory.trim() || 'সাম্প্রতিক সাধারণ জ্ঞান',
        count: 5,
      });
      if (!res) return;
      setCustomTopic('');
      setCustomCategory('সাম্প্রতিক সাধারণ জ্ঞান');
      if (res.newQuestions > 0) {
        onToast(
          `${toBanglaDigits(res.newQuestions)}টি নতুন প্রশ্ন সোর্সসহ অনুমোদনের জন্য রেডি।`,
        );
      } else {
        onToast('কোনো নতুন প্রশ্ন তৈরি করা যায়নি। অন্য বিষয় লিখে চেষ্টা করুন।');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'নতুন প্রশ্ন তৈরি করা যায়নি।';
      onToast(msg);
    }
  };

  const startEditingProposal = (item: AiUpdateProposal) => {
    setDraftEditsById((prev) => ({
      ...prev,
      [item.id]: prev[item.id] || {
        updatedCat: item.updatedCat,
        updatedQuestion: item.updatedQuestion,
        updatedOpts:
          item.updatedOpts.length === 4
            ? item.updatedOpts.slice()
            : item.origOpts.slice(0, 4),
        updatedAns: item.updatedAns,
        updatedExp: item.updatedExp,
      },
    }));
    setEditingId(item.id);
  };

  const cancelEditingProposal = (id: string) => {
    setEditingId((prev) => (prev === id ? null : prev));
  };

  const updateDraftField = (
    id: string,
    patch: Partial<UpdateDraftEdits>,
  ) => {
    setDraftEditsById((prev) => {
      const cur = prev[id];
      if (!cur) return prev;
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

  const handleConfirmUpdate = async (proposal: AiUpdateProposal) => {
    const existing = questionById.get(proposal.id);
    if (!existing) {
      await removeAiGkUpdateProposal(proposal);
      onToast('মূল প্রশ্নটি আর প্রশ্নব্যাংকে পাওয়া যায়নি; তালিকা থেকে মুছে ফেলা হয়েছে।');
      return;
    }

    const edits = draftEditsById[proposal.id];
    const finalCat = (edits?.updatedCat ?? proposal.updatedCat).trim() || existing.cat;
    const finalQ = (edits?.updatedQuestion ?? proposal.updatedQuestion).trim() || existing.q;
    const rawOpts = edits?.updatedOpts ?? proposal.updatedOpts;
    const finalOpts =
      rawOpts.length >= 2
        ? rawOpts.map((o, idx) => o.trim() || proposal.origOpts[idx] || '')
        : existing.opts;
    const finalAns = Math.max(
      0,
      Math.min(
        Math.max(0, finalOpts.length - 1),
        edits?.updatedAns ?? proposal.updatedAns,
      ),
    );
    const finalExp = (edits?.updatedExp ?? proposal.updatedExp).trim();

    setBusyId(proposal.id);
    try {
      const updatedQuestion: Question = {
        ...existing,
        cat: finalCat,
        q: finalQ,
        opts: finalOpts,
        ans: finalAns,
        exp: finalExp,
      };
      await onApplyQuestionUpdate(existing.id, updatedQuestion);
      await removeAiGkUpdateProposal(proposal);
      setEditingId((prev) => (prev === proposal.id ? null : prev));
      setDraftEditsById((prev) => {
        if (!prev[proposal.id]) return prev;
        const copy = { ...prev };
        delete copy[proposal.id];
        return copy;
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissUpdate = (proposal: AiUpdateProposal) => {
    setBusyId(proposal.id);
    void removeAiGkUpdateProposal(proposal)
      .then(() => {
        setEditingId((prev) => (prev === proposal.id ? null : prev));
        onToast('প্রস্তাবটি বাতিল করে তালিকা থেকে মুছে ফেলা হয়েছে (মূল প্রশ্ন অপরিবর্তিত)।');
      })
      .finally(() => {
        setBusyId(null);
      });
  };

  const handleDismissAllUpdates = () => {
    if (!queueState.updates.length || bulkBusy) return;
    setBulkBusy(true);
    void removeAllAiGkUpdateProposals(queueState.updates)
      .then(() => {
        setEditingId(null);
        onToast('সব অপেক্ষমান আপডেট প্রস্তাব বাতিল করা হয়েছে (মূল প্রশ্ন অপরিবর্তিত)।');
      })
      .finally(() => {
        setBulkBusy(false);
      });
  };

  const handleApproveSingleNew = async (item: AiNewQuestionProposal) => {
    setBusyId(item.draftId);
    try {
      const toInsert: Question = {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        cat: item.cat,
        q: item.q,
        opts: item.opts,
        ans: item.ans,
        exp: item.exp,
        src: 'sheet',
      };
      await onApproveNewQuestions([toInsert]);
      await removeAiGkNewProposal(item.draftId);
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAllNew = async () => {
    if (!queueState.newQuestions.length || bulkBusy) return;
    setBulkBusy(true);
    try {
      const draftIds = queueState.newQuestions.map((n) => n.draftId);
      const batch: Question[] = queueState.newQuestions.map((item, idx) => ({
        id: `ai_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        cat: item.cat,
        q: item.q,
        opts: item.opts,
        ans: item.ans,
        exp: item.exp,
        src: 'sheet',
      }));
      await onApproveNewQuestions(batch);
      await removeAllAiGkNewProposals(draftIds);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDismissNew = (draftId: string) => {
    setBusyId(draftId);
    void removeAiGkNewProposal(draftId)
      .then(() => {
        onToast('প্রশ্নটি বাতিল করে তালিকা থেকে মুছে ফেলা হয়েছে।');
      })
      .finally(() => {
        setBusyId(null);
      });
  };

  const handleDismissAllNew = () => {
    if (!queueState.newQuestions.length || bulkBusy) return;
    const draftIds = queueState.newQuestions.map((n) => n.draftId);
    setBulkBusy(true);
    void removeAllAiGkNewProposals(draftIds)
      .then(() => {
        onToast('সব অপেক্ষমান নতুন প্রশ্ন তালিকা থেকে মুছে ফেলা হয়েছে।');
      })
      .finally(() => {
        setBulkBusy(false);
      });
  };

  const pendingTotal = queueState.updates.length + queueState.newQuestions.length;

  return (
    <section data-admin-section="ai-gk" className="surface-card rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-tint text-emerald-deep border border-emerald-brand/20">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <h3 className="text-[15px] font-bold text-ink leading-snug">
                AI পরিবর্তনশীল প্রশ্ন স্ক্যান ও অনুমোদন
              </h3>
              <span aria-hidden="true" className="text-ink-soft">·</span>
              {progress.running ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-brand">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  সোর্স যাচাই চলছে
                </span>
              ) : queueState.updates.length > 0 ? (
                <span className="font-bold text-warn tabular-nums">
                  {toBanglaDigits(queueState.updates.length)}টি পরিবর্তিত প্রশ্ন অনুমোদনের অপেক্ষায়
                </span>
              ) : pendingTotal > 0 ? (
                <span className="font-bold text-emerald-brand tabular-nums">
                  {toBanglaDigits(pendingTotal)}টি অনুমোদনের জন্য রেডি
                </span>
              ) : (
                <span className="text-ink-soft">
                  অনুমোদন ছাড়া স্বয়ংক্রিয় পরিবর্তন হয় না
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted truncate mt-0.5">
              অ্যাপ + Google Sheet-এর পরিবর্তনশীল প্রশ্ন ওয়েব সোর্সসহ যাচাই করে আপনার অনুমোদনের জন্য তালিকা দেখায়
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'সংকুচিত করুন' : 'বিস্তারিত দেখুন'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted hover:text-ink transition-colors cursor-pointer"
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-line px-5 py-4 space-y-5">
          {/* Google Sheet Sync Connection Status Notice */}
          {hasEditSheet && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                sheetsConnected
                  ? 'border-ok-line bg-ok-bg/40 text-ok'
                  : 'border-warn-line bg-warn-bg/60 text-warn'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                <span className="leading-snug">
                  {sheetsConnected
                    ? 'Google Sheet কানেক্টেড — কোনো আপডেট অনুমোদন করলে অ্যাপ ও Sheet উভয় জায়গায় সাথে সাথে সিঙ্ক হবে।'
                    : 'Google Sheet কানেক্ট করা নেই — অনুমোদন করলে শুধু অ্যাপে সেভ হবে। Sheet-এও পাঠাতে চাইলে আগে কানেক্ট করুন।'}
                </span>
              </div>
              {!sheetsConnected && onConnectSheets && (
                <button
                  type="button"
                  onClick={onConnectSheets}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-warn-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Google Sheet কানেক্ট করুন
                </button>
              )}
            </div>
          )}

          {/* Control Strip */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-line">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted tabular-nums">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={queueState.autoEnabled}
                    onChange={handleToggleAuto}
                    className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
                  />
                  <span>ব্যাকগ্রাউন্ডে স্বয়ংক্রিয় স্ক্যান চলবে</span>
                </label>
                <span aria-hidden="true">·</span>
                <span>
                  যাচাইকৃত: {toBanglaDigits(auditedCount)} / {toBanglaDigits(gkPool.length)}টি
                </span>
                {remainingScanCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-brass font-medium">
                      বাকি: {toBanglaDigits(remainingScanCount)}টি
                    </span>
                  </>
                )}
                {queueState.lastAuditAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>সর্বশেষ চেক: {formatRelativeTime(queueState.lastAuditAt)}</span>
                  </>
                )}
              </div>

              {progress.running ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-brand">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>{progress.message}</span>
                </p>
              ) : queueState.lastSummary ? (
                <p className="text-xs text-ink-muted">{queueState.lastSummary}</p>
              ) : (
                <p className="text-xs text-ink-soft inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-brand shrink-0" />
                  <span>
                    পরিবর্তনযোগ্য প্রশ্নগুলো সোর্সসহ যাচাই করে নিচে দেখাবে — আপনার অনুমোদন ছাড়া কোনো প্রশ্ন বদলাবে না।
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {progress.running ? (
                <button
                  type="button"
                  onClick={abortAiGkSweep}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 py-2 text-xs font-semibold text-ink hover:bg-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  থামান
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!questions.length}
                    onClick={() => void handleScanExisting(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-deep px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {remainingScanCount > 0
                      ? `বাকি প্রশ্ন স্ক্যান করুন (${toBanglaDigits(Math.min(remainingScanCount, 72))}টি পর্যন্ত)`
                      : 'নতুন প্রশ্ন স্ক্যান করুন'}
                  </button>
                  <button
                    type="button"
                    disabled={!questions.length}
                    onClick={() => void handleScanExisting(true)}
                    title="সম্প্রতি চেক করা প্রশ্নগুলোও পুনরায় লাইভ Google Search দিয়ে যাচাই করুন"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    সবগুলো পুনরায় স্ক্যান
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Error Notice if any */}
          {queueState.lastError && (
            <div className="flex items-start gap-2 rounded-xl border border-bad-line bg-bad-bg px-3.5 py-2.5 text-xs text-bad">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1 leading-relaxed">{queueState.lastError}</div>
              <button
                type="button"
                onClick={() => setAiGkError(undefined)}
                className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Empty State */}
          {pendingTotal === 0 && !progress.running && (
            <div className="rounded-xl border border-line bg-canvas/60 px-4 py-5 text-center space-y-1.5">
              <p className="text-sm font-semibold text-ink">
                আপনার অনুমোদনের জন্য কোনো পরিবর্তনশীল প্রশ্ন অপেক্ষমান নেই
              </p>
              <p className="text-xs text-ink-muted max-w-xl mx-auto leading-relaxed">
                উপরের স্ক্যান বাটনে ক্লিক করলে AI অ্যাপ ও Google Sheet-এর পরিবর্তনযোগ্য প্রশ্নগুলো লাইভ Google Search সোর্সসহ যাচাই করবে এবং কোনো তথ্য বদলে থাকলে নিচে তুলনাসহ অনুমোদনের জন্য দেখাবে।
              </p>
            </div>
          )}

          {/* Section A: Update Proposals waiting for Admin approval */}
          {queueState.updates.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <AlertTriangle className="h-4 w-4 text-warn shrink-0" />
                  <span>
                    পরিবর্তনশীল প্রশ্নের তালিকা ({toBanglaDigits(queueState.updates.length)}টি আপনার অনুমোদনের অপেক্ষায়)
                  </span>
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-soft hidden sm:inline">
                    সোর্স দেখে অনুমোদন দিলে অ্যাপ + Sheet আপডেট হবে
                  </span>
                  {queueState.updates.length > 1 && (
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleDismissAllUpdates}
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-bad transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      সব বাদ দিন
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-line rounded-xl border border-warn-line bg-canvas/40">
                {queueState.updates.map((item) => {
                  const busy = busyId === item.id || bulkBusy;
                  const existing = questionById.get(item.id);
                  const isEditing = editingId === item.id;
                  const draft = draftEditsById[item.id];
                  const displayCat = draft?.updatedCat ?? item.updatedCat;
                  const displayQ = draft?.updatedQuestion ?? item.updatedQuestion;
                  const displayOpts = draft?.updatedOpts ?? item.updatedOpts;
                  const displayAns = draft?.updatedAns ?? item.updatedAns;
                  const displayExp = draft?.updatedExp ?? item.updatedExp;
                  const verifiedSources = item.sources
                    .map((s) => ({ ...s, safeUrl: getSafeExternalUrl(s.url) }))
                    .filter((s): s is { url: string; title?: string; safeUrl: string } => Boolean(s.safeUrl));

                  const originLabel =
                    existing?.src === 'sheet'
                      ? hasEditSheet
                        ? 'Google Sheet + অ্যাপ'
                        : 'প্রশ্নব্যাংক (Sheet)'
                      : existing
                        ? 'অ্যাপ প্রশ্নব্যাংক'
                        : 'তালিকায় নেই';

                  return (
                    <div key={item.id} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold text-warn">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              তথ্য পরিবর্তনের প্রস্তাব
                            </span>
                            <span aria-hidden="true" className="text-ink-soft">·</span>
                            <span className="rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                              উৎস: {originLabel}
                            </span>
                            <span className="text-ink-soft">{item.origCat}</span>
                          </div>
                          <p className="text-xs font-medium text-ink leading-relaxed">
                            <span className="font-bold">AI কারণ:</span> {item.reason}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              isEditing
                                ? cancelEditingProposal(item.id)
                                : startEditingProposal(item)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {isEditing ? 'সম্পাদনা শেষ' : 'সম্পাদনা'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmUpdate(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-deep px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {busyId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            অনুমোদন ও আপডেট করুন
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDismissUpdate(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-bad transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            বাদ দিন
                          </button>
                        </div>
                      </div>

                      {/* Side-by-side Old vs Proposed/Edited Comparison */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg border border-line bg-surface p-3 space-y-1.5">
                          <div className="text-[11px] font-bold text-ink-soft">
                            বর্তমান তথ্য ({item.origCat})
                          </div>
                          <p className="font-semibold text-ink leading-snug">{item.origQ}</p>
                          <ul className="space-y-0.5 text-ink-muted">
                            {item.origOpts.map((opt, idx) => (
                              <li
                                key={idx}
                                className={idx === item.origAns ? 'font-bold text-ink' : ''}
                              >
                                {OPTION_LETTERS[idx]}. {opt}{' '}
                                {idx === item.origAns && '(আগের উত্তর)'}
                              </li>
                            ))}
                          </ul>
                          {item.origExp && (
                            <p className="border-t border-line pt-1.5 text-[11px] text-ink-soft leading-relaxed">
                              <span className="font-semibold text-ink-muted">আগের ব্যাখ্যা:</span>{' '}
                              {item.origExp}
                            </p>
                          )}
                        </div>

                        <div className="rounded-lg border border-ok-line bg-ok-bg/40 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-ok">
                            <span className="flex items-center gap-1">
                              <ArrowRight className="h-3 w-3 shrink-0" />
                              <span>প্রস্তাবিত নতুন আপডেট ({displayCat})</span>
                            </span>
                            {draft && (
                              <span className="text-[10px] font-semibold text-brass">
                                সম্পাদিত
                              </span>
                            )}
                          </div>

                          {isEditing && draft ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={draft.updatedCat}
                                onChange={(e) =>
                                  updateDraftField(item.id, { updatedCat: e.target.value })
                                }
                                placeholder="বিভাগ / ক্যাটাগরি"
                                className="w-full h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-emerald-brand"
                              />
                              <textarea
                                rows={2}
                                value={draft.updatedQuestion}
                                onChange={(e) =>
                                  updateDraftField(item.id, { updatedQuestion: e.target.value })
                                }
                                placeholder="প্রশ্ন"
                                className="w-full rounded-lg border border-line bg-surface p-2 text-xs text-ink outline-none focus:border-emerald-brand"
                              />
                              <div className="space-y-1.5">
                                {draft.updatedOpts.map((opt, idx) => (
                                  <div key={idx} className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDraftField(item.id, { updatedAns: idx })
                                      }
                                      className={`h-7 w-7 shrink-0 rounded-md border text-[11px] font-bold cursor-pointer ${
                                        draft.updatedAns === idx
                                          ? 'border-ok bg-emerald-deep text-white'
                                          : 'border-line bg-surface text-ink-muted'
                                      }`}
                                      title="সঠিক উত্তর হিসেবে নির্ধারণ করুন"
                                    >
                                      {OPTION_LETTERS[idx]}
                                    </button>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => {
                                        const nextOpts = draft.updatedOpts.slice();
                                        nextOpts[idx] = e.target.value;
                                        updateDraftField(item.id, { updatedOpts: nextOpts });
                                      }}
                                      className="flex-1 h-7 rounded-md border border-line bg-surface px-2 text-xs text-ink outline-none focus:border-emerald-brand"
                                    />
                                  </div>
                                ))}
                              </div>
                              <textarea
                                rows={2}
                                value={draft.updatedExp}
                                onChange={(e) =>
                                  updateDraftField(item.id, { updatedExp: e.target.value })
                                }
                                placeholder="ব্যাখ্যা ও সোর্স নোট"
                                className="w-full rounded-lg border border-line bg-surface p-2 text-xs text-ink outline-none focus:border-emerald-brand"
                              />
                            </div>
                          ) : (
                            <>
                              <p className="font-semibold text-ink leading-snug">{displayQ}</p>
                              <ul className="space-y-0.5 text-ink-muted">
                                {displayOpts.map((opt, idx) => (
                                  <li
                                    key={idx}
                                    className={
                                      idx === displayAns
                                        ? 'font-bold text-ok flex items-center gap-1'
                                        : ''
                                    }
                                  >
                                    {idx === displayAns && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span>
                                      {OPTION_LETTERS[idx]}. {opt}{' '}
                                      {idx === displayAns && '(সঠিক উত্তর)'}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                              {displayExp && (
                                <p className="border-t border-ok-line/60 pt-1.5 text-[11px] text-ink-muted leading-relaxed">
                                  <span className="font-semibold text-ink">ব্যাখ্যা:</span>{' '}
                                  {displayExp}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Verified Sources Row */}
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-2 text-[11px] text-ink-muted">
                        <span className="inline-flex items-center gap-1 font-semibold text-ink shrink-0">
                          <Globe className="h-3.5 w-3.5 text-emerald-brand" />
                          যাচাইকৃত সোর্স:
                        </span>
                        {verifiedSources.length > 0 ? (
                          verifiedSources.slice(0, 4).map((src, i) => (
                            <a
                              key={i}
                              href={src.safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-brand/20 bg-emerald-tint/60 px-2 py-0.5 text-emerald-deep hover:underline font-medium"
                            >
                              <span className="truncate max-w-[240px]">
                                {src.title || `সোর্স ${toBanglaDigits(i + 1)}`}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ))
                        ) : (
                          <span className="text-ink-soft">
                            সরাসরি ওয়েব লিংক পাওয়া যায়নি — অনুমোদনের আগে তথ্যটি নিজ দায়িত্বে মিলিয়ে নিন।
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section B: Fresh AI Current Affairs Questions ready for Admin confirmation */}
          {queueState.newQuestions.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <PlusCircle className="h-4 w-4 text-emerald-brand shrink-0" />
                  <span>
                    নতুন সাম্প্রতিক প্রশ্ন রেডি ({toBanglaDigits(queueState.newQuestions.length)}টি)
                  </span>
                </h4>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleApproveAllNew()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-deep px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {bulkBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    সব {toBanglaDigits(queueState.newQuestions.length)}টি প্রশ্নব্যাংকে যোগ করুন
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleDismissAllNew}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-bad transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    সব বাদ দিন
                  </button>
                </div>
              </div>

              <div className="divide-y divide-line rounded-xl border border-line bg-canvas/40">
                {queueState.newQuestions.map((item) => {
                  const busy = busyId === item.draftId || bulkBusy;
                  const verifiedSources = item.sources
                    .map((s) => ({ ...s, safeUrl: getSafeExternalUrl(s.url) }))
                    .filter((s): s is { url: string; title?: string; safeUrl: string } => Boolean(s.safeUrl));

                  return (
                    <div key={item.draftId} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-ink-soft">
                            <span className="font-semibold text-brass">{item.cat}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(item.generatedAtMs)}</span>
                          </div>
                          <p className="text-sm font-semibold text-ink leading-snug">
                            {item.q}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveSingleNew(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-deep px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-hover transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {busyId === item.draftId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            যোগ করুন
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDismissNew(item.draftId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            বাদ দিন
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                        {item.opts.map((opt, idx) => {
                          const isCorrect = idx === item.ans;
                          return (
                            <div
                              key={idx}
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                                isCorrect
                                  ? 'border-ok-line bg-ok-bg/60 font-bold text-ok'
                                  : 'border-line bg-surface text-ink-muted'
                              }`}
                            >
                              {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                              <span>
                                {OPTION_LETTERS[idx]}. {opt}
                                {isCorrect ? ' (সঠিক)' : ''}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {item.exp && (
                        <p className="text-xs text-ink-muted leading-relaxed">
                          <span className="font-semibold text-ink">ব্যাখ্যা:</span> {item.exp}
                        </p>
                      )}

                      {verifiedSources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
                          <span className="font-semibold">সূত্র:</span>
                          {verifiedSources.slice(0, 4).map((src, i) => (
                            <a
                              key={i}
                              href={src.safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-brand hover:underline"
                            >
                              <span>{src.title || `লিংক ${toBanglaDigits(i + 1)}`}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Collapsed Fresh Question Generator */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setCustomOpen((v) => !v)}
              className="text-xs font-medium text-ink-soft hover:text-emerald-brand hover:underline transition-colors cursor-pointer"
            >
              {customOpen
                ? 'নতুন প্রশ্ন তৈরির অংশ বন্ধ করুন'
                : 'নির্দিষ্ট কোনো সাম্প্রতিক বিষয়ে নতুন প্রশ্ন তৈরি করতে চাইলে এখানে ক্লিক করুন (ঐচ্ছিক)'}
            </button>

            {customOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customTopic.trim() || progress.running) return;
                  void handleGenerateCustom(customTopic);
                }}
                className="mt-2.5 flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="যেমন: ২০২৬ সালের বাজেট, নোবেল পুরস্কার বা নতুন নিয়োগ..."
                  className="flex-1 h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink outline-none focus:border-emerald-brand"
                />
                <button
                  type="submit"
                  disabled={!customTopic.trim() || progress.running}
                  className="h-9 px-4 rounded-lg bg-emerald-deep text-xs font-semibold text-white hover:bg-emerald-hover transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  তৈরি করুন
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
