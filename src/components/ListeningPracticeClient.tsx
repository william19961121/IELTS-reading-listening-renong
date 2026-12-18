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
  FileText,
  Highlighter,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Volume2,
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
import type { HighlightRecord } from "@/lib/highlight";
import { getAllQuestions, type ListeningItem, type PracticeQuestion, type TranscriptLine } from "@/lib/schema";

interface InitialReviewAttempt {
  answers: UserAnswersMap;
  grading: GradingSummary;
  durationSeconds: number;
  createdAt: string;
}

interface ListeningPracticeClientProps {
  item: ListeningItem;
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
  if (!Number.isFinite(secs) || secs < 0) return "00:00";
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(Math.floor(secs % 60)).padStart(2, "0");
  return `${m}:${s}`;
}

function formatDurationZh(secs: number): string {
  if (secs < 60) return `${secs} 秒`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m} 分 ${s} 秒`;
}

function parseTimestamp(ts: string): number {
  const parts = ts
    .trim()
    .split(":")
    .map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function renderTranscriptText(
  line: TranscriptLine,
  showAnswerHighlights: boolean,
  userHighlights: HighlightRecord[],
): React.ReactNode {
  const extraNeedles: Array<{ text: string; color: "evidence" | "answer" }> = [];
  if (showAnswerHighlights && line.highlights && line.highlights.length > 0) {
    for (const kw of line.highlights) {
      if (kw.trim()) {
        extraNeedles.push({ text: kw, color: "answer" });
      }
    }
  }
  return renderTextWithHighlights(line.text, userHighlights, extraNeedles);
}

export function ListeningPracticeClient({
  item,
  slug,
  mediaBaseUrl,
  session,
  initialReviewAttempt,
}: ListeningPracticeClientProps) {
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
  const [reviewMode, setReviewMode] = useState<ReviewMode>("explanation");
  const [summaryCollapsed, setSummaryCollapsed] = useState(false);
  const [showTranscript, setShowTranscript] = useState(
    () => Boolean(initialReviewAttempt) && item.transcript.length > 0,
  );
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(
    allQuestions[0]?.question.id ?? null,
  );
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [isFullscreen, setIsFullscreen] = useState(false);

  // User highlights persisted in SQLite
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [highlightsOpen, setHighlightsOpen] = useState(false);
  const { menu, closeMenu, handleContextMenu } = useHighlightContextMenu();

  // Audio player state
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);

  const audioUrl = `${mediaBaseUrl}/${item.audio}`;

  const parsedTranscript = useMemo(
    () =>
      item.transcript.map((line) => ({
        ...line,
        startSec: parseTimestamp(line.start),
        endSec: parseTimestamp(line.end),
      })),
    [item.transcript],
  );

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

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const createHighlight = async (
    quote: string,
    color: "yellow" | "blue",
    openPanel: boolean,
  ) => {
    const clean = quote.trim();
    if (!clean) return;
    const existing = highlights.find(
      (h) => h.quote.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (existing) {
      if (openPanel) setHighlightsOpen(true);
      window.getSelection()?.removeAllRanges();
      return;
    }

    const res = await fetch("/api/highlights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: item.id,
        itemType: "listening",
        quote: clean,
        note: "",
        color,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setHighlights((prev) => [data.highlight, ...prev]);
      if (openPanel) setHighlightsOpen(true);
    }
    window.getSelection()?.removeAllRanges();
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

  const gradeMap = useMemo(() => {
    if (!grading) return null;
    return new Map(grading.results.map((r) => [r.questionId, r]));
  }, [grading]);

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

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  };

  const seekBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(0, Math.min(duration || audio.duration || 0, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const seekTo = (secs: number, autoPlay = true) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = secs;
    setCurrentTime(secs);
    if (autoPlay && audio.paused) {
      void audio.play();
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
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
          type: "listening",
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
        setReviewMode("explanation");
        setSummaryCollapsed(false);
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        const hh = String(now.getHours()).padStart(2, "0");
        const min = String(now.getMinutes()).padStart(2, "0");
        setSubmittedAtText(`${yyyy}.${mm}.${dd} · ${hh}:${min}`);
        if (item.transcript.length > 0) {
          setShowTranscript(true);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setAnswers({});
    setGrading(null);
    setElapsedSecs(0);
    setShowTranscript(false);
    setFlaggedIds(new Set());
    setFocusedQuestionId(allQuestions[0]?.question.id ?? null);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const textSizeClass =
    fontSize === "sm"
      ? "text-[14px] leading-7"
      : fontSize === "lg"
        ? "text-[17px] leading-8"
        : "text-[15px] leading-7";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-[#1f1d24]">
      {/* Top Exam Bar */}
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
            <span className="rounded-full bg-[#f3eff6] px-2 py-0.5 text-[11px] font-semibold text-[#5e506b]">
              听力 {item.part}
            </span>
            <h1 className="truncate text-sm font-semibold text-[#1f1d24]">
              {item.title}
              {item.titleZh ? ` · ${item.titleZh}` : ""}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <PracticeQueueBar session={session} />
          {/* Font Size Switcher */}
          <div className="hidden items-center rounded-lg border border-[#e3ddd7] bg-[#faf8f5] p-0.5 sm:inline-flex">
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

          <button
            type="button"
            onClick={() => setHighlightsOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              highlightsOpen
                ? "border-[#5e506b] bg-[#f3eff6] text-[#4b3e57]"
                : "border-[#e3ddd7] bg-white text-[#4f4856] hover:bg-[#faf8f5]"
            }`}
          >
            <Highlighter className="h-3.5 w-3.5" />
            高亮 ({highlights.length})
          </button>

          {item.transcript.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showTranscript
                  ? "border-[#5e506b] bg-[#5e506b] text-white"
                  : "border-[#e3ddd7] bg-white text-[#4f4856] hover:bg-[#faf8f5]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              {showTranscript ? "收起原文" : "听力原文"}
            </button>
          )}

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

      {/* Secondary Part Instruction Bar */}
      <div className="shrink-0 px-3 pt-2.5 pb-1.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e3dd] bg-[#f4f3ef] px-4 py-2.5">
          <div>
            <div className="text-[13.5px] font-bold text-[#1f1d24]">
              {item.part.replace(/^P/, "Part ")}
            </div>
            <div className="text-xs text-[#4f4856]">
              Listen to the recording and answer {questionRangeLabel}.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {grading && (
              <div className="inline-flex items-center overflow-hidden rounded-md border border-[#cfc9c2] bg-white">
                {(
                  [
                    { id: "self_correct", label: "自主订正" },
                    { id: "explanation", label: "答案解析" },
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

      {/* Collapsible Review Summary Strip */}
      {grading && !summaryCollapsed && (
        <div className="shrink-0 border-b border-[#e5e0da] bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 max-w-xs">
              <div className="text-sm font-bold text-[#1f1d24]">
                练习 · {submittedAtText || "本次作答"}
              </div>
              <div className="mt-0.5 truncate text-xs text-[#6e6775]">
                音频：{item.title}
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

      {/* Sticky Audio Player Bar */}
      <div className="shrink-0 border-b border-[#e5e0da] bg-[#faf8f5] px-4 py-2.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3">
          <audio
            ref={audioRef}
            src={audioUrl}
            preload="metadata"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
          />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => seekBy(-5)}
              title="后退 5 秒"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#dfd9d3] bg-white text-[#33293d] transition hover:border-[#5e506b] hover:text-[#5e506b]"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#5e506b] text-white shadow-xs transition hover:bg-[#4d4059]"
              aria-label={isPlaying ? "暂停" : "播放"}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => seekBy(5)}
              title="前进 5 秒"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#dfd9d3] bg-white text-[#33293d] transition hover:border-[#5e506b] hover:text-[#5e506b]"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex min-w-[200px] flex-1 items-center gap-3">
            <span className="w-11 text-right font-mono text-xs text-[#4f4856]">
              {formatSeconds(currentTime)}
            </span>

            <div className="relative flex flex-1 items-center">
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value), false)}
                aria-label="音频进度条"
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#e4dfd9] accent-[#5e506b]"
                style={{
                  background: `linear-gradient(to right, #5e506b ${progressPct}%, #e4dfd9 ${progressPct}%)`,
                }}
              />
            </div>

            <span className="w-11 font-mono text-xs text-[#7b7383]">
              {formatSeconds(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Volume2 className="hidden h-4 w-4 text-[#8a8291] sm:block" />
            <select
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              aria-label="播放倍速"
              className="h-8 rounded-lg border border-[#dfd9d3] bg-white px-2 text-xs font-semibold text-[#33293d] outline-none focus:border-[#5e506b]"
            >
              {[0.75, 0.9, 1.0, 1.1, 1.25, 1.5].map((r) => (
                <option key={r} value={r}>
                  {r === 1 ? "1.0x" : `${r}x`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Area (Questions + Optional Transcript Split) */}
      <div className="relative flex flex-1 overflow-hidden bg-white">
        <div
          onContextMenu={handleContextMenu}
          className="pane-scroll flex-1 overflow-y-auto px-6 py-6 pb-28"
        >
          <div className="mx-auto max-w-3xl space-y-6">
            <p className="text-xs text-[#9a92a1]">
              审题提示：选中题干/选项词句或右键单词即可高亮变黄，点击题号右侧书签可标记存疑题目。
            </p>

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
                focusedQuestionId={focusedQuestionId}
                onFocusQuestion={(q) => setFocusedQuestionId(q.id)}
                flaggedIds={flaggedIds}
                onToggleFlag={handleToggleFlag}
                reviewMode={reviewMode}
                textSizeClass={textSizeClass}
              />
            ))}
          </div>
        </div>

        {/* Floating Prev / Next Question Buttons */}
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

        {/* Interactive Timestamped Transcript Drawer */}
        {showTranscript && item.transcript.length > 0 && (
          <aside className="flex w-full max-w-lg shrink-0 flex-col border-l border-[#e5e0da] bg-[#faf8f5]">
            <div className="flex items-center justify-between border-b border-[#e5e0da] bg-white px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-[#1f1d24]">
                  听力原文（点击任意一句跳转精听）
                </h2>
                <p className="text-[11px] text-[#7b7383]">
                  {grading ? "已高亮答案对应原句" : "交卷后将自动高亮答案关键词"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTranscript(false)}
                className="rounded p-1 text-[#8a8291] hover:bg-[#f3eff6] hover:text-[#1f1d24]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              onContextMenu={handleContextMenu}
              className="pane-scroll flex-1 space-y-1.5 overflow-y-auto p-4 pb-24"
            >
              {parsedTranscript.map((line, idx) => {
                const isActive =
                  currentTime >= line.startSec &&
                  (line.endSec > line.startSec
                    ? currentTime < line.endSec
                    : idx === parsedTranscript.length - 1 ||
                      currentTime < parsedTranscript[idx + 1].startSec);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => seekTo(line.startSec, true)}
                    className={`group flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-sm leading-6 transition ${
                      isActive
                        ? "bg-[#f3eff6] text-[#1f1d24] ring-1 ring-[#d8cfe2]"
                        : "bg-white/70 text-[#2d2932] hover:bg-white"
                    }`}
                  >
                    <span className="mt-1 shrink-0 rounded bg-[#efeae5] px-1.5 py-0.5 font-mono text-[11px] text-[#5e506b] group-hover:bg-[#5e506b] group-hover:text-white">
                      {line.start}
                    </span>
                    <span>
                      {renderTranscriptText(
                        line,
                        Boolean(grading) && reviewMode !== "self_correct",
                        highlights,
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Highlights & Notes Side Drawer */}
        {highlightsOpen && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-[#e5e0da] bg-[#faf8f5] shadow-lg">
            <div className="flex items-center justify-between border-b border-[#e5e0da] bg-white px-4 py-3">
              <span className="text-sm font-semibold text-[#1f1d24]">审题高亮与笔记</span>
              <button
                type="button"
                onClick={() => setHighlightsOpen(false)}
                className="rounded p-1 text-[#8a8291] hover:bg-[#f3eff6] hover:text-[#1f1d24]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="pane-scroll flex-1 space-y-3 overflow-y-auto p-3 pb-20">
              {highlights.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8a8291]">
                  在题目或听力原文中选中词句或右键单词，即可高亮变黄。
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
                        onClick={() => void deleteHighlight(hl.id)}
                        className="text-[#9a92a1] hover:text-rose-600"
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      value={hl.note}
                      onChange={(e) => void updateHighlightNote(hl.id, e.target.value)}
                      placeholder="写下同义替换或错因笔记..."
                      rows={2}
                      className="mt-2 w-full rounded-lg border border-[#e5e0da] bg-[#fcfbfa] p-2 text-xs text-[#2d2932] outline-none focus:border-[#5e506b] focus:bg-white"
                    />
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Right-click Highlight Context Menu */}
        <HighlightContextMenu
          menu={menu}
          onHighlightYellow={(quote) => void createHighlight(quote, "yellow", false)}
          onHighlightNote={(quote) => void createHighlight(quote, "blue", true)}
          onRemoveHighlight={(id) => void deleteHighlight(id)}
          onClose={closeMenu}
        />
      </div>

      {/* Bottom Question Navigation Bar */}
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
                  {!graded && isAnswered && (
                    <span className="absolute top-0 right-0.5 left-0.5 h-[2.5px] rounded-full bg-[#5e506b]" />
                  )}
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
