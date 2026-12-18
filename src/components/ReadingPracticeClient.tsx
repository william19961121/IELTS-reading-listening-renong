"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Highlighter,
  Languages,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  RotateCcw,
  StickyNote,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { QuestionRenderer, type ReviewMode } from "./QuestionRenderer";
import { PracticeQueueBar } from "./PracticeQueueBar";
import type { PracticeSessionContext } from "@/lib/practiceSession";
import {
  HighlightContextMenu,
  renderTextWithHighlights,
  useHighlightContextMenu,
} from "./HighlightContextMenu";
import type { GradingSummary, UserAnswersMap, UserAnswerValue } from "@/lib/grading";
import {
  splitParagraphWithEvidence,
  type EvidenceEntry,
  type HighlightRecord,
} from "@/lib/highlight";
import { getAllQuestions, type PracticeQuestion, type ReadingItem } from "@/lib/schema";

interface InitialReviewAttempt {
  answers: UserAnswersMap;
  grading: GradingSummary;
  durationSeconds: number;
  createdAt: string;
}

interface ReadingPracticeClientProps {
  item: ReadingItem;
  slug: string;
  mediaBaseUrl: string;
  session?: PracticeSessionContext;
  initialReviewAttempt?: InitialReviewAttempt | null;
}

function formatAttemptDateText(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  const hh = String(dt.getHours()).padStart(2, "0");
  const min = String(dt.getMinutes()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd} · ${hh}:${min}`;
}

function formatSeconds(secs: number): string {
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function formatDurationZh(secs: number): string {
  if (secs < 60) return `${secs} 秒`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m} 分 ${s} 秒`;
}

export function ReadingPracticeClient({
  item,
  slug,
  mediaBaseUrl,
  session,
  initialReviewAttempt,
}: ReadingPracticeClientProps) {
  const allQuestions = useMemo(() => getAllQuestions(item), [item]);
  const [answers, setAnswers] = useState<UserAnswersMap>(
    () => initialReviewAttempt?.answers ?? {},
  );
  const [elapsedSecs, setElapsedSecs] = useState(
    () => initialReviewAttempt?.durationSeconds ?? 0,
  );
  const [showTimer, setShowTimer] = useState(() => session?.timed ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [grading, setGrading] = useState<GradingSummary | null>(
    () => initialReviewAttempt?.grading ?? null,
  );
  const [submittedAtText, setSubmittedAtText] = useState<string>(() =>
    initialReviewAttempt ? formatAttemptDateText(initialReviewAttempt.createdAt) : "",
  );
  const [reviewMode, setReviewMode] = useState<ReviewMode>("evidence");
  const [summaryCollapsed, setSummaryCollapsed] = useState(false);
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [leftWidthPct, setLeftWidthPct] = useState(50);
  const [focusedParagraph, setFocusedParagraph] = useState<string | null>(null);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(
    allQuestions[0]?.question.id ?? null,
  );
  const [focusedQuestionNum, setFocusedQuestionNum] = useState<number | null>(
    allQuestions[0]?.question.number ?? null,
  );
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [showTranslation, setShowTranslation] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Highlights & Notes persisted in SQLite
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [selectionText, setSelectionText] = useState("");
  const [selectionPos, setSelectionPos] = useState<{ x: number; y: number } | null>(null);
  const { menu, closeMenu, handleContextMenu } = useHighlightContextMenu();

  const draggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (grading) return;
    const timer = setInterval(() => {
      setElapsedSecs((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [grading]);

  useEffect(() => {
    fetch(`/api/highlights?itemId=${encodeURIComponent(item.id)}`)
      .then((res) => (res.ok ? res.json() : { highlights: [] }))
      .then((data) => setHighlights(data.highlights ?? []))
      .catch(() => {});
  }, [item.id]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Split pane resize listeners
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      if (pct >= 28 && pct <= 72) {
        setLeftWidthPct(pct);
      }
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const gradeMap = useMemo(() => {
    if (!grading) return null;
    return new Map(grading.results.map((r) => [r.questionId, r]));
  }, [grading]);

  const evidenceEntries = useMemo<EvidenceEntry[]>(() => {
    return allQuestions
      .filter(({ question }) => Boolean(question.evidence?.trim()))
      .map(({ question }) => ({
        questionId: question.id,
        questionNumber: question.number,
        evidence: question.evidence!,
        evidenceParagraph: question.evidenceParagraph,
      }));
  }, [allQuestions]);

  const questionIdByNumber = useMemo(() => {
    return new Map(allQuestions.map(({ question }) => [question.number, question.id]));
  }, [allQuestions]);

  const hasTranslations = useMemo(() => {
    return item.passage.paragraphs.some((p) => Boolean(p.translationZh?.trim()));
  }, [item.passage.paragraphs]);

  const answeredCount = useMemo(() => {
    return allQuestions.filter(({ question }) => {
      const v = answers[question.id];
      if (Array.isArray(v)) return v.length > 0;
      return typeof v === "string" && v.trim().length > 0;
    }).length;
  }, [allQuestions, answers]);

  const questionRangeLabel = useMemo(() => {
    if (allQuestions.length === 0) return "";
    const first = allQuestions[0].question.number;
    const last = allQuestions[allQuestions.length - 1].question.number;
    return first === last ? `Question ${first}` : `Questions ${first}–${last}`;
  }, [allQuestions]);

  const currentQuestionIndex = useMemo(() => {
    if (!focusedQuestionId) return 0;
    const idx = allQuestions.findIndex(({ question }) => question.id === focusedQuestionId);
    return idx >= 0 ? idx : 0;
  }, [allQuestions, focusedQuestionId]);

  const jumpToQuestion = (q: PracticeQuestion) => {
    setFocusedQuestionId(q.id);
    setFocusedQuestionNum(q.number);
    document
      .getElementById(`question-${q.id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handlePrevNext = (delta: -1 | 1) => {
    const nextIdx = currentQuestionIndex + delta;
    if (nextIdx < 0 || nextIdx >= allQuestions.length) return;
    jumpToQuestion(allQuestions[nextIdx].question);
  };

  const handleToggleFlag = (questionId: string) => {
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  };

  const handleChangeAnswer = (questionId: string, value: UserAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "reading",
          slug,
          durationSeconds: elapsedSecs,
          answers,
          ...(session?.activeQuestionTypes && session.activeQuestionTypes.length > 0
            ? { questionTypes: session.activeQuestionTypes }
            : {}),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setGrading(data.grading);
        setReviewMode("evidence");
        setSummaryCollapsed(false);
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        const hh = String(now.getHours()).padStart(2, "0");
        const min = String(now.getMinutes()).padStart(2, "0");
        setSubmittedAtText(`${yyyy}.${mm}.${dd} · ${hh}:${min}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setAnswers({});
    setGrading(null);
    setElapsedSecs(0);
    setFocusedParagraph(null);
    setFlaggedIds(new Set());
    setFocusedQuestionId(allQuestions[0]?.question.id ?? null);
    setFocusedQuestionNum(allQuestions[0]?.question.number ?? null);
  };

  const handleLocateEvidence = (q: PracticeQuestion) => {
    setFocusedQuestionId(q.id);
    setFocusedQuestionNum(q.number);
    setReviewMode("evidence");
    const evEl = document.getElementById(`evidence-q${q.number}`);
    if (evEl) {
      evEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const label = q.evidenceParagraph?.trim();
    if (label) {
      setFocusedParagraph(label);
      if (!evEl) {
        document
          .getElementById(`para-${label}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  };

  const handlePassageMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectionPos(null);
      setSelectionText("");
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) {
      setSelectionPos(null);
      return;
    }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    setSelectionText(text);
    setSelectionPos({ x: rect.left + rect.width / 2, y: rect.top - 10 });
  };

  const createHighlight = async (
    color: "yellow" | "blue",
    openNotes: boolean,
    explicitQuote?: string,
  ) => {
    const quote = (explicitQuote ?? selectionText).trim();
    if (!quote) return;

    const existing = highlights.find(
      (h) => h.quote.trim().toLowerCase() === quote.toLowerCase(),
    );
    if (existing) {
      if (openNotes) setNotesOpen(true);
      window.getSelection()?.removeAllRanges();
      setSelectionPos(null);
      setSelectionText("");
      return;
    }

    const res = await fetch("/api/highlights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: item.id,
        itemType: "reading",
        quote,
        note: "",
        color,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setHighlights((prev) => [data.highlight, ...prev]);
      if (openNotes) setNotesOpen(true);
    }
    window.getSelection()?.removeAllRanges();
    setSelectionPos(null);
    setSelectionText("");
  };

  const updateHighlightNote = async (id: number, note: string) => {
    setHighlights((prev) => prev.map((h) => (h.id === id ? { ...h, note } : h)));
    await fetch(`/api/highlights/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
  };

  const deleteHighlight = async (id: number) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
    await fetch(`/api/highlights/${id}`, { method: "DELETE" });
  };

  const showEvidenceMarks = Boolean(grading) && reviewMode !== "self_correct";

  const renderParagraphText = (text: string, paragraphLabel?: string) => {
    if (!showEvidenceMarks) {
      return renderTextWithHighlights(text, highlights);
    }

    const segments = splitParagraphWithEvidence(
      text,
      paragraphLabel,
      evidenceEntries,
      highlights,
    );

    return segments.map((seg, i) => {
      if (seg.color === "evidence" && seg.questionNumbers && seg.questionNumbers.length > 0) {
        const isFocused =
          focusedQuestionNum !== null && seg.questionNumbers.includes(focusedQuestionNum);
        return (
          <span key={i} className="inline">
            {seg.questionNumbers.map((num) => (
              <button
                key={num}
                id={`evidence-q${num}`}
                type="button"
                title={`点击查看第 ${num} 题解析`}
                onClick={() => {
                  setFocusedQuestionNum(num);
                  const qId = questionIdByNumber.get(num);
                  if (qId) {
                    setFocusedQuestionId(qId);
                    document
                      .getElementById(`question-${qId}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }
                }}
                className={`mr-1 inline-flex h-5 items-center rounded px-1.5 align-middle text-[11px] font-bold leading-none transition ${
                  focusedQuestionNum === num
                    ? "bg-[#5e506b] text-white shadow-xs"
                    : "bg-[#7a6b88] text-white hover:bg-[#5e506b]"
                }`}
              >
                Q{num}
              </button>
            ))}
            <mark
              className={`rounded px-1 py-0.5 text-[#1f1d24] transition ${
                isFocused
                  ? "bg-[#e7dff0] ring-2 ring-[#5e506b]"
                  : "bg-[#f1ecf6]"
              }`}
            >
              {seg.text}
            </mark>
          </span>
        );
      }

      if (seg.color === "yellow" || seg.color === "blue") {
        return (
          <mark
            key={i}
            data-highlight-id={seg.highlightId !== undefined ? String(seg.highlightId) : undefined}
            className={
              seg.color === "blue"
                ? "rounded bg-sky-200/80 px-0.5 text-[#1f1d24]"
                : "rounded bg-yellow-200 px-0.5 text-[#1f1d24]"
            }
          >
            {seg.text}
          </mark>
        );
      }

      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
    });
  };

  const textSizeClass =
    fontSize === "sm"
      ? "text-[14px] leading-7"
      : fontSize === "lg"
        ? "text-[17.5px] leading-9"
        : "text-[15.5px] leading-8";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-[#1f1d24]">
      {/* Top Exam Bar (Screenshot 1 Style) */}
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-[#e5e0da] bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="shrink-0 group" title="返回题库大厅">
            <div className="text-[14px] font-semibold tracking-[0.2em] text-[#3a3144] group-hover:text-[#5e506b]">
              PASSAGE
            </div>
            <div className="text-[10px] leading-none text-[#8a8291]">Local Studio</div>
          </Link>

          <span className="h-5 w-px bg-[#e2dcd6]" />

          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold text-[#1f1d24]">
              {item.title}
            </span>
            {item.titleZh && (
              <span className="hidden truncate text-xs text-[#7b7383] md:inline">
                · {item.titleZh}
              </span>
            )}
          </div>
        </div>

        {/* Right Compact Tool Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <PracticeQueueBar session={session} />
          {/* Font Size Switcher */}
          <div
            className="hidden items-center rounded-lg border border-[#e3ddd7] bg-[#faf8f5] p-0.5 sm:inline-flex"
            title="调节字号"
          >
            <Type className="mx-1.5 h-3.5 w-3.5 text-[#7b7383]" />
            {(["sm", "md", "lg"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
                  fontSize === sz
                    ? "bg-white text-[#1f1d24] shadow-xs"
                    : "text-[#6e6775] hover:text-[#1f1d24]"
                }`}
              >
                {sz === "sm" ? "小" : sz === "md" ? "中" : "大"}
              </button>
            ))}
          </div>

          {/* Notes Drawer Toggle */}
          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              notesOpen
                ? "border-[#5e506b] bg-[#f3eff6] text-[#4b3e57]"
                : "border-[#e3ddd7] bg-white text-[#4f4856] hover:bg-[#faf8f5]"
            }`}
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>笔记 ({highlights.length})</span>
          </button>

          {/* Timer Toggle Pill */}
          <button
            type="button"
            onClick={() => setShowTimer((v) => !v)}
            title={showTimer ? "点击隐藏计时器" : "点击显示计时器"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3ddd7] bg-[#faf8f5] px-2.5 py-1.5 text-xs font-semibold text-[#33293d] transition hover:bg-[#f2eee9]"
          >
            <Clock className="h-3.5 w-3.5 text-[#5e506b]" />
            {showTimer ? (
              <span className="font-mono">{formatSeconds(elapsedSecs)}</span>
            ) : (
              <span className="text-[11px] font-medium text-[#7b7383]">已隐藏</span>
            )}
            {showTimer ? (
              <EyeOff className="h-3 w-3 text-[#9a92a1]" />
            ) : (
              <Eye className="h-3 w-3 text-[#9a92a1]" />
            )}
          </button>
        </div>
      </header>

      {/* Secondary Part Instruction Bar (Screenshot 1 & 3 Style) */}
      <div className="shrink-0 px-3 pt-2.5 pb-1.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e3dd] bg-[#f4f3ef] px-4 py-2.5">
          <div>
            <div className="text-[13.5px] font-bold text-[#1f1d24]">
              {item.part.replace(/^P/, "Part ")}
            </div>
            <div className="text-xs text-[#4f4856]">
              Read the passage and answer {questionRangeLabel}.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Review Mode Segmented Controls (Visible After Submit) */}
            {grading && (
              <>
                <div className="inline-flex items-center overflow-hidden rounded-md border border-[#cfc9c2] bg-white">
                  {(
                    [
                      { id: "self_correct", label: "自主订正" },
                      { id: "explanation", label: "答案解析" },
                      { id: "evidence", label: "原文定位" },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setReviewMode(mode.id)}
                      className={`border-r border-[#dfd9d3] px-3 py-1.5 text-xs font-medium transition last:border-r-0 ${
                        reviewMode === mode.id
                          ? "bg-[#5e506b] text-white"
                          : "bg-white text-[#33293d] hover:bg-[#f7f4f9]"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {hasTranslations && (
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                      showTranslation
                        ? "border-[#5e506b] bg-[#f3eff6] text-[#4b3e57]"
                        : "border-[#cfc9c2] bg-white text-[#4f4856] hover:bg-[#faf8f5]"
                    }`}
                  >
                    <Languages className="h-3.5 w-3.5" />
                    {showTranslation ? "译文开" : "译文关"}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "退出全屏" : "全屏刷题"}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#cfc9c2] bg-white text-[#33293d] transition hover:bg-[#faf8f5]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>

            {grading && (
              <button
                type="button"
                onClick={() => setSummaryCollapsed((v) => !v)}
                title={summaryCollapsed ? "展开成绩栏" : "收起成绩栏"}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[#cfc9c2] bg-white text-[#33293d] transition hover:bg-[#faf8f5]"
              >
                {summaryCollapsed ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronUp className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Review Summary Strip (Screenshot 3 Style) */}
      {grading && !summaryCollapsed && (
        <div className="shrink-0 border-b border-[#e5e0da] bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 max-w-xs">
              <div className="text-sm font-bold text-[#1f1d24]">
                练习 · {submittedAtText || "本次作答"}
              </div>
              <div className="mt-0.5 truncate text-xs text-[#6e6775]">
                文章：{item.title}
              </div>
            </div>

            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="grid flex-1 min-w-[300px] grid-cols-4 divide-x divide-[#ebe6e0] rounded-lg border border-[#e5e0da] bg-white">
                <div className="px-3.5 py-2">
                  <div className="text-[11px] text-[#7b7383]">得分</div>
                  <div className="mt-0.5 text-base font-bold text-[#1f1d24]">
                    {grading.score}/{grading.total}
                  </div>
                </div>
                <div className="px-3.5 py-2">
                  <div className="text-[11px] text-[#7b7383]">正确率</div>
                  <div className="mt-0.5 text-base font-bold text-[#1f1d24]">
                    {grading.accuracy}%
                  </div>
                </div>
                <div className="px-3.5 py-2">
                  <div className="text-[11px] text-[#7b7383]">已作答</div>
                  <div className="mt-0.5 text-base font-bold text-[#1f1d24]">
                    {answeredCount}/{allQuestions.length}
                  </div>
                </div>
                <div className="px-3.5 py-2">
                  <div className="text-[11px] text-[#7b7383]">总用时</div>
                  <div className="mt-0.5 text-base font-bold text-[#1f1d24]">
                    {formatDurationZh(elapsedSecs)}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <Link
                  href="/mistakes"
                  className="inline-flex h-9 items-center justify-center rounded-md bg-[#111114] px-4 text-xs font-semibold text-white transition hover:bg-[#2a2830]"
                >
                  查看错题本
                </Link>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#1f1d24] bg-white px-4 text-xs font-semibold text-[#1f1d24] transition hover:bg-[#faf8f5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  再次练习
                </button>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-[#6e6775]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  正确
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-600" />
                  错误
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#9a92a1]" />
                  未作答
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Panes */}
      <div ref={containerRef} className="relative flex flex-1 overflow-hidden bg-white">
        {/* Left Passage Pane */}
        <article
          onMouseUp={handlePassageMouseUp}
          onContextMenu={handleContextMenu}
          style={{ width: `${leftWidthPct}%` }}
          className="pane-scroll h-full overflow-y-auto bg-white px-8 py-6 pb-24"
        >
          <div className="mx-auto max-w-2xl">
            <h1 className="text-[22px] font-bold tracking-tight text-[#111114]">
              {item.passage.title}
            </h1>
            {grading && showTranslation && item.titleZh && (
              <div className="mt-2.5 border-l-[3px] border-[#6b7f99] bg-[#f4f6fa] px-3.5 py-2 text-[15px] text-[#3f4d60]">
                {item.titleZh}
              </div>
            )}
            {item.passage.subtitle && (
              <p className="mt-2 text-sm italic text-[#6e6775]">{item.passage.subtitle}</p>
            )}
            <p className="mt-2.5 text-xs text-[#9a92a1]">
              {grading
                ? "复盘提示：点击原文紫色题号可跳转对应题干，上方可切换「自主订正 / 答案解析 / 原文定位」。"
                : "提示：划词或右键单词可快速高亮变黄，右键已高亮词句可取消，自动保存至本地。"}
            </p>

            <div className={`mt-5 space-y-5 text-[#1f1d24] ${textSizeClass}`}>
              {item.passage.paragraphs.map((para, idx) => {
                const isFocused = para.label && focusedParagraph === para.label;
                return (
                  <div
                    key={idx}
                    id={para.label ? `para-${para.label}` : undefined}
                    className={`rounded-lg transition ${
                      isFocused ? "bg-[#f4f0f8] p-2.5 ring-1 ring-[#c8bad6]" : ""
                    }`}
                  >
                    <p>
                      {para.label && (
                        <span className="mr-2.5 inline-flex h-6 w-6 items-center justify-center rounded border border-[#d6cfc8] bg-[#faf8f5] text-xs font-bold text-[#1f1d24] align-baseline">
                          {para.label}
                        </span>
                      )}
                      {renderParagraphText(para.text, para.label)}
                    </p>
                    {grading && showTranslation && para.translationZh && (
                      <div className="mt-3 border-l-[3px] border-[#6b7f99] bg-[#f4f6fa] px-3.5 py-2.5 text-[14px] leading-7 text-[#3f4d60]">
                        {para.translationZh}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        {/* Classic IELTS Draggable Splitter with ↔ Handle */}
        <div
          onMouseDown={() => {
            draggingRef.current = true;
            document.body.style.cursor = "col-resize";
          }}
          title="拖动调整左右栏宽度"
          className="group relative flex w-3 shrink-0 cursor-col-resize items-center justify-center bg-transparent select-none"
        >
          <div className="h-full w-[2px] bg-[#dcd8d3] transition group-hover:bg-[#5e506b]" />
          <div className="absolute flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#4a464e] bg-white text-[#1f1d24] shadow-xs transition group-hover:border-[#5e506b] group-hover:text-[#5e506b]">
            <MoveHorizontal className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Right Questions Pane */}
        <div
          onContextMenu={handleContextMenu}
          className="pane-scroll relative flex-1 overflow-y-auto bg-white px-7 py-6 pb-28"
        >
          <div className="mx-auto max-w-2xl space-y-7">
            {item.questionGroups.map((group) => (
              <QuestionRenderer
                key={group.id}
                group={group}
                mediaBaseUrl={mediaBaseUrl}
                answers={answers}
                onChangeAnswer={handleChangeAnswer}
                gradeMap={gradeMap}
                disabled={Boolean(grading)}
                highlights={highlights}
                onLocateEvidence={handleLocateEvidence}
                focusedQuestionId={focusedQuestionId}
                onFocusQuestion={(q) => {
                  setFocusedQuestionId(q.id);
                  setFocusedQuestionNum(q.number);
                }}
                flaggedIds={flaggedIds}
                onToggleFlag={handleToggleFlag}
                reviewMode={reviewMode}
                textSizeClass={textSizeClass}
              />
            ))}
          </div>
        </div>

        {/* Floating Prev / Next Question Buttons (Screenshot 1 & 3 Bottom-Right) */}
        <div className="pointer-events-auto fixed right-5 bottom-[72px] z-20 flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentQuestionIndex <= 0}
            onClick={() => handlePrevNext(-1)}
            title="上一题"
            aria-label="上一题"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-[#d8d8dc] text-white shadow-xs transition hover:bg-[#5e506b] disabled:opacity-45"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={currentQuestionIndex >= allQuestions.length - 1}
            onClick={() => handlePrevNext(1)}
            title="下一题"
            aria-label="下一题"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-[#111114] text-white shadow-xs transition hover:bg-[#5e506b] disabled:opacity-45"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>

        {/* Right-click Highlight Context Menu */}
        <HighlightContextMenu
          menu={menu}
          onHighlightYellow={(quote) => void createHighlight("yellow", false, quote)}
          onHighlightNote={(quote) => void createHighlight("blue", true, quote)}
          onRemoveHighlight={(id) => void deleteHighlight(id)}
          onClose={closeMenu}
        />

        {/* Floating Selection Bar */}
        {selectionPos && (
          <div
            style={{ left: selectionPos.x, top: selectionPos.y }}
            className="fixed z-50 flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-xl border border-[#e3ddd7] bg-white p-1 shadow-lg"
          >
            <button
              type="button"
              onClick={() => createHighlight("yellow", false)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50"
            >
              <Highlighter className="h-3.5 w-3.5" />
              高亮
            </button>
            <button
              type="button"
              onClick={() => createHighlight("blue", true)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#5e506b] hover:bg-[#f3eff6]"
            >
              <StickyNote className="h-3.5 w-3.5" />
              记笔记
            </button>
          </div>
        )}

        {/* Notes Side Drawer */}
        {notesOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-[#e5e0da] bg-[#faf8f5] shadow-lg">
            <div className="flex items-center justify-between border-b border-[#e5e0da] bg-white px-4 py-3">
              <span className="text-sm font-semibold text-[#1f1d24]">原文高亮与笔记</span>
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                className="rounded p-1 text-[#8a8291] hover:bg-[#f3eff6] hover:text-[#1f1d24]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="pane-scroll flex-1 space-y-3 overflow-y-auto p-3 pb-20">
              {highlights.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8a8291]">
                  在左侧文章中选中文字或右键单词，即可添加高亮或笔记。
                </p>
              ) : (
                highlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="rounded-xl border border-[#e5e0da] bg-white p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <blockquote className="border-l-2 border-[#5e506b] pl-2 font-medium text-[#1f1d24]">
                        {hl.quote}
                      </blockquote>
                      <button
                        type="button"
                        onClick={() => deleteHighlight(hl.id)}
                        className="text-[#9a92a1] hover:text-rose-600"
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      value={hl.note}
                      onChange={(e) => updateHighlightNote(hl.id, e.target.value)}
                      placeholder="写下你的同义替换或理解笔记..."
                      rows={2}
                      className="mt-2 w-full rounded-lg border border-[#e5e0da] bg-[#fcfbfa] p-2 text-xs text-[#2d2932] outline-none focus:border-[#5e506b] focus:bg-white"
                    />
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Question Navigation Bar (Screenshot 1 & 3 Style) */}
      <footer className="flex h-14 shrink-0 items-center justify-between gap-4 border-t border-[#e5e0da] bg-white pl-4">
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto py-1">
          <span className="shrink-0 text-xs font-bold text-[#1f1d24]">
            {item.part.replace(/^P/, "Part ")}
          </span>

          <div className="flex items-center gap-1">
            {allQuestions.map(({ question }) => {
              const v = answers[question.id];
              const isAnswered = Array.isArray(v)
                ? v.length > 0
                : typeof v === "string" && v.trim().length > 0;
              const graded = gradeMap?.get(question.id);
              const isFocused = focusedQuestionId === question.id;
              const isFlagged = flaggedIds.has(question.id);

              let btnStyle =
                "border-transparent bg-transparent text-[#33293d] hover:bg-[#f4f1ec]";
              if (graded) {
                if (graded.isCorrect) {
                  btnStyle = "border-emerald-600 bg-emerald-50 text-emerald-800";
                } else if (!isAnswered) {
                  btnStyle = "border-[#c9c3bc] bg-[#f4f3ef] text-[#6e6775]";
                } else {
                  btnStyle = "border-rose-500 bg-rose-50 text-rose-800";
                }
              } else if (isFocused) {
                btnStyle = "border-[#2563eb] bg-white text-[#1f1d24] shadow-[0_0_0_1px_#2563eb]";
              }

              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => jumpToQuestion(question)}
                  className={`relative flex h-8 min-w-7 shrink-0 items-center justify-center rounded-[3px] border px-1.5 text-xs font-semibold transition ${btnStyle}`}
                >
                  {/* Answered top indicator bar (IELTS style) */}
                  {!graded && isAnswered && (
                    <span className="absolute top-0 right-0.5 left-0.5 h-[2.5px] rounded-full bg-[#5e506b]" />
                  )}
                  {/* Flagged dot */}
                  {isFlagged && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#b07638] ring-1 ring-white" />
                  )}
                  {question.number}
                </button>
              );
            })}
          </div>

          <span className="ml-2 hidden shrink-0 text-xs text-[#8a8291] md:inline">
            {answeredCount} of {allQuestions.length}
          </span>
        </div>

        {/* Right Full-Height Submit / Back Action */}
        <div className="flex h-full shrink-0 items-center">
          {grading ? (
            <Link
              href="/"
              className="flex h-full items-center gap-1.5 border-l border-[#e5e0da] bg-[#f4f3ef] px-5 text-xs font-semibold text-[#1f1d24] transition hover:bg-[#ebe7e0]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回大厅
            </Link>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="flex h-full items-center gap-2 border-l border-[#e5e0da] bg-[#f0eff2] px-6 text-sm font-semibold text-[#1f1d24] transition hover:bg-[#5e506b] hover:text-white disabled:opacity-60"
              title="交卷判分"
            >
              <Check className="h-4 w-4" />
              <span>{submitting ? "判分中..." : "交卷"}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
