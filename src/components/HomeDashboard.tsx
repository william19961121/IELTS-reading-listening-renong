"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  FolderPlus,
  Headphones,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ContentValidationError,
  ItemType,
  PracticeFrequency,
  PracticeItemSummary,
  QuestionType,
} from "@/lib/schema";
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_RANK,
  FREQUENCY_LABELS,
  PART_RANK,
  formatQuestionTypeEn,
  formatQuestionTypeZh,
} from "@/lib/questionTypes";
import { buildPracticeUrl, type QueuedPracticeEntry } from "@/lib/practiceSession";
import {
  CozyCottageIllustration,
  WarmFairyLightsDecoration,
} from "./StudioDecorations";

export interface ItemStats {
  lastScore: number;
  lastTotal: number;
  lastAccuracy: number;
  bestAccuracy: number;
  attemptCount: number;
  lastAttemptAt: string;
}

export interface EnrichedPracticeItem extends PracticeItemSummary {
  stats: ItemStats | null;
}

export interface DashboardData {
  items: EnrichedPracticeItem[];
  errors: ContentValidationError[];
  summary: {
    totalItems: number;
    practicedCount: number;
    readingCount: number;
    listeningCount: number;
    attemptCount: number;
    totalDurationSeconds: number;
    totalQuestionsAnswered: number;
    avgAccuracy: number | null;
    unmasteredMistakes: number;
  };
}

type PracticeMode = "passage" | "question_type";
type SortOption = "part_asc" | "title_asc" | "questions_asc" | "questions_desc" | "difficulty_asc";

interface SelectedEntry {
  key: string;
  item: EnrichedPracticeItem;
  /** Non-empty when selected in "按题型" mode; empty means full passage */
  questionTypes: QuestionType[];
}

function formatTotalDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0 分钟";
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours} 小时 ${mins} 分钟`;
  }
  return `${Math.max(1, mins)} 分钟`;
}

function itemKey(type: ItemType, slug: string): string {
  return `${type}:${slug}`;
}

export function HomeDashboard({ initialData }: { initialData: DashboardData }) {
  const router = useRouter();
  const [data, setData] = useState<DashboardData>(initialData);
  const [refreshing, setRefreshing] = useState(false);

  // Mode & Filters
  const [practiceMode, setPracticeMode] = useState<PracticeMode>("passage");
  const [activeType, setActiveType] = useState<"all" | "reading" | "listening">("all");
  const [activePart, setActivePart] = useState<string>("all");
  const [activeFrequency, setActiveFrequency] = useState<PracticeFrequency | "all">("all");
  const [sortBy, setSortBy] = useState<SortOption>("part_asc");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"card" | "list">("card");

  // Selection Basket (max 3 passages)
  const [selectedEntries, setSelectedEntries] = useState<SelectedEntry[]>([]);
  const [timedMode, setTimedMode] = useState(false);
  const [limitToast, setLimitToast] = useState<string | null>(null);

  // Manage practice status modal
  const [manageOpen, setManageOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const selectedMap = useMemo(() => {
    const map = new Map<string, SelectedEntry>();
    for (const entry of selectedEntries) {
      map.set(entry.key, entry);
    }
    return map;
  }, [selectedEntries]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/items", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as DashboardData;
        setData(json);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleClearAllAttempts = async () => {
    setClearingAll(true);
    try {
      const res = await fetch("/api/attempts", { method: "DELETE" });
      if (res.ok) {
        await handleRefresh();
        setManageOpen(false);
      }
    } finally {
      setClearingAll(false);
    }
  };

  const showLimitNotice = (msg: string) => {
    setLimitToast(msg);
    setTimeout(() => {
      setLimitToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const toggleSelectPassage = (item: EnrichedPracticeItem) => {
    const key = itemKey(item.type, item.slug);
    if (selectedMap.has(key)) {
      setSelectedEntries((prev) => prev.filter((e) => e.key !== key));
      return;
    }
    if (selectedEntries.length >= 3) {
      showLimitNotice("单次练习最多选择 3 个篇章，请先移出一篇。");
      return;
    }
    setSelectedEntries((prev) => [
      ...prev,
      {
        key,
        item,
        questionTypes: [],
      },
    ]);
  };

  const toggleQuestionTypeOnItem = (item: EnrichedPracticeItem, qType: QuestionType) => {
    const key = itemKey(item.type, item.slug);
    const existing = selectedMap.get(key);

    if (!existing) {
      if (selectedEntries.length >= 3) {
        showLimitNotice("单次练习最多选择 3 个篇章，请先移出一篇。");
        return;
      }
      setSelectedEntries((prev) => [
        ...prev,
        { key, item, questionTypes: [qType] },
      ]);
      return;
    }

    const currentTypes = existing.questionTypes.length > 0 ? existing.questionTypes : item.questionTypes;
    const hasType = currentTypes.includes(qType);
    const nextTypes = hasType
      ? currentTypes.filter((t) => t !== qType)
      : [...currentTypes, qType];

    if (nextTypes.length === 0) {
      setSelectedEntries((prev) => prev.filter((e) => e.key !== key));
      return;
    }

    // Preserve original question order in the passage
    const orderedTypes = item.questionTypes.filter((t) => nextTypes.includes(t));
    setSelectedEntries((prev) =>
      prev.map((e) => (e.key === key ? { ...e, questionTypes: orderedTypes } : e)),
    );
  };

  const removeSelected = (key: string) => {
    setSelectedEntries((prev) => prev.filter((e) => e.key !== key));
  };

  const getEntryQuestionCount = (entry: SelectedEntry): number => {
    if (entry.questionTypes.length === 0) return entry.item.questionCount;
    return entry.item.questionGroupsSummary
      .filter((g) => entry.questionTypes.includes(g.type))
      .reduce((sum, g) => sum + g.questionCount, 0);
  };

  const totalSelectedQuestions = useMemo(
    () => selectedEntries.reduce((sum, entry) => sum + getEntryQuestionCount(entry), 0),
    [selectedEntries],
  );

  const totalSelectedMinutes = useMemo(
    () => selectedEntries.reduce((sum, entry) => sum + entry.item.durationMinutes, 0),
    [selectedEntries],
  );

  const handleStartSelectedPractice = () => {
    if (selectedEntries.length === 0) return;
    const queue: QueuedPracticeEntry[] = selectedEntries.map((entry) => ({
      type: entry.item.type,
      slug: entry.item.slug,
      ...(entry.questionTypes.length > 0 ? { questionTypes: entry.questionTypes } : {}),
    }));
    const url = buildPracticeUrl(queue[0], {
      queue,
      index: 0,
      timed: timedMode,
    });
    router.push(url);
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data.items.filter((item) => {
      if (activeType !== "all" && item.type !== activeType) return false;
      if (activePart !== "all" && item.part !== activePart) return false;
      if (activeFrequency !== "all" && item.frequency !== activeFrequency) return false;
      if (!q) return true;

      const haystack = [
        item.title,
        item.titleZh ?? "",
        item.part,
        item.source ?? "",
        ...item.tags,
        ...item.questionTypes.map(formatQuestionTypeEn),
        ...item.questionTypes.map(formatQuestionTypeZh),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "part_asc") {
        const pDiff = (PART_RANK[a.part] ?? 99) - (PART_RANK[b.part] ?? 99);
        if (pDiff !== 0) return pDiff;
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "title_asc") {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "questions_asc") {
        return a.questionCount - b.questionCount;
      }
      if (sortBy === "questions_desc") {
        return b.questionCount - a.questionCount;
      }
      if (sortBy === "difficulty_asc") {
        const dA = a.difficulty ? DIFFICULTY_RANK[a.difficulty] : 99;
        const dB = b.difficulty ? DIFFICULTY_RANK[b.difficulty] : 99;
        if (dA !== dB) return dA - dB;
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return sorted;
  }, [
    data.items,
    activeType,
    activePart,
    activeFrequency,
    query,
    sortBy,
  ]);

  const progressPct =
    data.summary.totalItems > 0
      ? Math.round((data.summary.practicedCount / data.summary.totalItems) * 100)
      : 0;

  const hasActiveFilter =
    activeType !== "all" ||
    activePart !== "all" ||
    activeFrequency !== "all" ||
    query.trim() !== "";

  const clearFilters = () => {
    setActiveType("all");
    setActivePart("all");
    setActiveFrequency("all");
    setQuery("");
  };

  return (
    <main className="mx-auto max-w-[1220px] px-4 py-6 sm:px-6">
      {/* Compact Stats & Refresh Strip */}
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eae4de] bg-white/85 px-4 py-3 text-xs text-[#6e6775]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[#8a8291]">进度</span>
            <span className="font-semibold text-[#33293d]">
              {data.summary.practicedCount}/{data.summary.totalItems} 篇 ({progressPct}%)
            </span>
          </div>
          <span className="hidden text-[#dfd8d0] sm:inline">|</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[#8a8291]">时长</span>
            <span className="font-semibold text-[#33293d]">
              {formatTotalDuration(data.summary.totalDurationSeconds)}
            </span>
          </div>
          <span className="hidden text-[#dfd8d0] sm:inline">|</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[#8a8291]">正确率</span>
            <span className="font-semibold text-[#33293d]">
              {data.summary.avgAccuracy !== null ? `${data.summary.avgAccuracy}%` : "--"}
            </span>
          </div>
          <span className="hidden text-[#dfd8d0] sm:inline">|</span>
          <Link
            href="/mistakes"
            className="flex items-center gap-1.5 transition hover:text-[#5e506b]"
          >
            <span className="text-[#8a8291]">待攻克错题</span>
            <span className="font-semibold text-[#9f4a4a]">
              {data.summary.unmasteredMistakes} 题
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3ddd7] bg-white px-3 py-1.5 text-xs font-medium text-[#4a4154] transition hover:border-[#cfc7bf] hover:bg-[#faf8f5] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#5e506b] ${refreshing ? "animate-spin" : ""}`} />
          <span>刷新本地题库</span>
        </button>
      </section>

      {/* Practice Header Row with Cozy Cottage & Mode Toggle */}
      <div
        id="practice-library"
        className="relative mb-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
      >
        <div className="relative z-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7c7286]">
            PRACTICE
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1f1d24]">
            选择练习内容
          </h1>
          <p className="mt-1.5 text-xs text-[#6e6775] sm:text-[13px]">
            最多选择三个篇章；按题型练习时，同篇可组合多个题型，并按原题顺序呈现。
          </p>
        </div>

        {/* Center-right Cottage Decoration resting gently above the filter panel */}
        <div className="pointer-events-none hidden lg:block lg:absolute lg:bottom-[-16px] lg:left-[54%] lg:-translate-x-1/2">
          <CozyCottageIllustration className="h-[92px] w-[184px]" />
        </div>

        {/* Right Mode Segmented Control: 按篇章 / 按题型 */}
        <div className="relative z-10 inline-flex shrink-0 self-start rounded-2xl border border-[#e7e0da] bg-[#f4f1ec] p-1 sm:self-end">
          <button
            type="button"
            onClick={() => setPracticeMode("passage")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              practiceMode === "passage"
                ? "bg-white text-[#231d29] shadow-[0_1px_4px_rgba(31,29,36,0.08)]"
                : "text-[#6e6775] hover:text-[#231d29]"
            }`}
          >
            按篇章
          </button>
          <button
            type="button"
            onClick={() => setPracticeMode("question_type")}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              practiceMode === "question_type"
                ? "bg-white text-[#231d29] shadow-[0_1px_4px_rgba(31,29,36,0.08)]"
                : "text-[#6e6775] hover:text-[#231d29]"
            }`}
          >
            按题型
          </button>
        </div>
      </div>

      {/* Unified Filter Panel Card */}
      <section className="relative z-10 mb-5 rounded-[22px] border border-[#e3dcd6] bg-[#faf7f4]/90 p-3.5 shadow-[0_2px_10px_rgba(51,41,61,0.03)] sm:p-4">
        {/* Row 1: Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9a92a1]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索英文或中文标题"
            className="h-11 w-full rounded-xl border border-[#dfd8d1] bg-white pr-3.5 pl-10 text-sm text-[#1f1d24] placeholder:text-[#9a92a1] outline-none transition focus:border-[#5e506b]"
          />
        </div>

        {/* Row 2: 2-Column Filter Groups (篇章 / 频次) */}
        <div className="mt-3.5 grid gap-3.5 border-t border-[#ebe5df] pt-3.5 md:grid-cols-2">
          {/* Column 1: 篇章 */}
          <div>
            <div className="mb-2 text-xs font-medium text-[#7b7383]">篇章</div>
            <div
              className={`grid gap-2 ${
                activeType === "reading" ? "grid-cols-3" : "grid-cols-4"
              }`}
            >
              {(activeType === "reading" ? ["P1", "P2", "P3"] : ["P1", "P2", "P3", "P4"]).map(
                (part) => {
                  const active = activePart === part;
                  return (
                    <button
                      key={part}
                      type="button"
                      onClick={() => setActivePart((prev) => (prev === part ? "all" : part))}
                      className={`h-9 rounded-xl border text-xs font-medium transition sm:text-sm ${
                        active
                          ? "border-[#5e506b] bg-[#f1ecf6] text-[#453654]"
                          : "border-[#dfd8d1] bg-white text-[#4a4351] hover:border-[#c9c0d1] hover:bg-[#fcfbfa]"
                      }`}
                    >
                      {part}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          {/* Column 2: 频次 */}
          <div className="md:border-l md:border-[#ebe5df] md:pl-3.5">
            <div className="mb-2 text-xs font-medium text-[#7b7383]">频次</div>
            <div className="grid grid-cols-3 gap-2">
              {(["high", "medium", "low"] as const).map((freq) => {
                const active = activeFrequency === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setActiveFrequency((prev) => (prev === freq ? "all" : freq))}
                    className={`h-9 rounded-xl border text-xs font-medium transition sm:text-sm ${
                      active
                        ? "border-[#5e506b] bg-[#f1ecf6] text-[#453654]"
                        : "border-[#dfd8d1] bg-white text-[#4a4351] hover:border-[#c9c0d1] hover:bg-[#fcfbfa]"
                    }`}
                  >
                    {FREQUENCY_LABELS[freq]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Limit Toast */}
      {limitToast && (
        <div className="mb-4 rounded-xl border border-[#dfd2e8] bg-[#f6f1fa] px-4 py-2.5 text-xs font-medium text-[#4d3c5e]">
          {limitToast}
        </div>
      )}

      {/* Validation Warnings */}
      {data.errors.length > 0 && (
        <section className="mb-5 rounded-2xl border border-[#ebd7be] bg-[#fdf8f1] p-4 text-sm text-[#7a5429]">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-[#b3752d]" />
            <span>发现 {data.errors.length} 个题库文件校验未通过（已自动跳过，不影响其他单篇）</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-xs text-[#8a6234]">
            {data.errors.map((err, i) => (
              <li key={i}>
                <code className="font-mono">{err.filePath}</code> -- {err.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Main Two-Column Area: Left Library (Toolbar + Cards) + Right Sticky SELECTION Panel */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_316px]">
        {/* Left Column */}
        <div className="min-w-0">
          {/* Toolbar Row */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-0.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#6e6775]">
              <span className="font-semibold text-[#231d29]">
                {filteredItems.length} 篇文章
              </span>
              <span className="text-[#cfc7bf]">·</span>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilter}
                className={`underline decoration-[#c8c0b8] underline-offset-4 transition ${
                  hasActiveFilter
                    ? "text-[#4a4154] hover:text-[#1f1d24]"
                    : "cursor-default text-[#b1a9b8] no-underline"
                }`}
              >
                清空筛选
              </button>
              <button
                type="button"
                onClick={() => setManageOpen((v) => !v)}
                className="text-[#6e6775] transition hover:text-[#231d29]"
              >
                管理练习状态
              </button>

              {/* Compact Subject Switcher */}
              <div className="ml-1 inline-flex items-center rounded-xl border border-[#e4ddd6] bg-white p-0.5">
                {(
                  [
                    { id: "all", label: "全部" },
                    { id: "reading", label: "阅读" },
                    { id: "listening", label: "听力" },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setActiveType(sub.id);
                      if (sub.id === "reading" && activePart === "P4") {
                        setActivePart("all");
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      activeType === sub.id
                        ? "bg-[#f1ecf6] text-[#453654]"
                        : "text-[#7b7383] hover:text-[#231d29]"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Sort Select */}
              <div className="relative">
                <select
                  aria-label="排序方式"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 appearance-none rounded-xl border border-[#e3ddd7] bg-white pr-8 pl-3 text-xs font-medium text-[#3a3342] outline-none transition hover:border-[#cfc5d8]"
                >
                  <option value="part_asc">排序 默认 P1→P3</option>
                  <option value="title_asc">排序 标题 A→Z</option>
                  <option value="questions_asc">排序 题数由少到多</option>
                  <option value="questions_desc">排序 题数由多到少</option>
                  <option value="difficulty_asc">排序 难度由易到难</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6e6775]" />
              </div>

              {/* Card / List Toggle */}
              <div className="inline-flex items-center rounded-xl border border-[#e3ddd7] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("card")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === "card"
                      ? "bg-[#f1ecf6] text-[#453654]"
                      : "text-[#6e6775] hover:text-[#231d29]"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  卡片
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === "list"
                      ? "bg-[#f1ecf6] text-[#453654]"
                      : "text-[#6e6775] hover:text-[#231d29]"
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  列表
                </button>
              </div>
            </div>
          </div>

          {/* Inline Manage Practice Status Drawer */}
          {manageOpen && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e3dce6] bg-white px-4 py-3 text-xs">
              <div className="text-[#564d5f]">
                当前共有 <span className="font-semibold text-[#231d29]">{data.summary.practicedCount}</span> 篇已练习记录，共{" "}
                <span className="font-semibold text-[#231d29]">{data.summary.attemptCount}</span> 次提交。
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/history"
                  className="rounded-lg border border-[#dfd8d1] bg-[#faf8f5] px-3 py-1.5 font-medium text-[#3a3342] transition hover:border-[#5e506b]"
                >
                  前往刷题记录管理
                </Link>
                {data.summary.attemptCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllAttempts}
                    disabled={clearingAll}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#eccaca] bg-[#fdf4f4] px-3 py-1.5 font-medium text-[#a14545] transition hover:bg-[#fae8e8] disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {clearingAll ? "重置中..." : "重置全部练习状态"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setManageOpen(false)}
                  aria-label="关闭管理面板"
                  className="rounded-lg p-1 text-[#8a8291] hover:bg-[#f4f1ec] hover:text-[#231d29]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Items Grid / List */}
          {filteredItems.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-[#d9d2ca] bg-white p-14 text-center">
              <FolderPlus className="mx-auto h-10 w-10 text-[#b4acb9]" />
              <p className="mt-3 text-sm font-medium text-[#33293d]">当前筛选下暂无单篇题目</p>
              <p className="mt-1 text-xs text-[#7b7383]">
                尝试清空部分筛选条件，或将新题放入 <code>content/reading/</code> /{" "}
                <code>content/listening/</code> 后刷新。
              </p>
            </div>
          ) : viewMode === "card" ? (
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredItems.map((item) => {
                const key = itemKey(item.type, item.slug);
                const selectedEntry = selectedMap.get(key);
                const isSelected = Boolean(selectedEntry);
                const isListening = item.type === "listening";
                const isPracticed = item.stats !== null;
                const reviewHref = buildPracticeUrl(
                  { type: item.type, slug: item.slug },
                  { review: true },
                );

                return (
                  <div
                    key={key}
                    className={`group flex flex-col justify-between rounded-[22px] border bg-white p-5 transition ${
                      isSelected
                        ? "border-[1.5px] border-[#5e506b] shadow-[0_6px_22px_rgba(94,80,107,0.1)]"
                        : "border-[#e7e1db] hover:border-[#cfc5d8]"
                    }`}
                  >
                    <div>
                      {/* Title + Part Badge */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-[17px] font-bold leading-snug text-[#1f1d24]">
                            {item.title}
                          </h3>
                          {item.titleZh && (
                            <p className="mt-1 text-xs text-[#7b7383]">{item.titleZh}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-lg border border-[#e3ddd7] bg-[#faf8f5] px-2.5 py-1 text-xs font-semibold text-[#4f4856]">
                          {item.part}
                        </span>
                      </div>

                      {/* Pastel Semantic Pills */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                        {item.frequency && (
                          <span className="rounded-full bg-[#f6e6e4] px-2.5 py-0.5 text-[11px] font-medium text-[#9b5656]">
                            {FREQUENCY_LABELS[item.frequency]}
                          </span>
                        )}

                        {item.difficulty && (
                          <span className="rounded-full bg-[#f5ebd9] px-2.5 py-0.5 text-[11px] font-medium text-[#8a6536]">
                            {DIFFICULTY_LABELS[item.difficulty]}
                            {item.difficultyScore !== undefined
                              ? ` · ${item.difficultyScore.toFixed(1)}`
                              : ""}
                          </span>
                        )}

                        {activeType === "all" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isListening
                                ? "bg-[#f2eef6] text-[#5e506b]"
                                : "bg-[#f6efe6] text-[#946437]"
                            }`}
                          >
                            {isListening ? (
                              <Headphones className="h-3 w-3" />
                            ) : (
                              <BookOpen className="h-3 w-3" />
                            )}
                            {isListening ? "听力" : "阅读"}
                          </span>
                        )}

                        <span className="rounded-full bg-[#edf1f7] px-2.5 py-0.5 text-[11px] font-medium text-[#4b5c73]">
                          {item.questionCount} 题
                        </span>

                        {isPracticed && item.stats && (
                          <>
                            <span className="rounded-full bg-[#f1edf7] px-2.5 py-0.5 text-[11px] font-medium text-[#635178]">
                              已练习
                            </span>
                            <span className="rounded-full bg-[#f4f2f7] px-2.5 py-0.5 text-[11px] font-medium text-[#5e506b]">
                              {item.stats.lastScore}/{item.stats.lastTotal}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Question Types Line or Interactive Selector in "按题型" Mode */}
                      {practiceMode === "question_type" ? (
                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          {item.questionTypes.map((qt) => {
                            const activeQt =
                              selectedEntry &&
                              (selectedEntry.questionTypes.length === 0 ||
                                selectedEntry.questionTypes.includes(qt));
                            return (
                              <button
                                key={qt}
                                type="button"
                                onClick={() => toggleQuestionTypeOnItem(item, qt)}
                                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                  activeQt
                                    ? "border-[#5e506b] bg-[#5e506b] text-white"
                                    : "border-[#e3ddd7] bg-[#faf8f5] text-[#5b5364] hover:border-[#b9adc4]"
                                }`}
                              >
                                {formatQuestionTypeEn(qt)}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="mt-3.5 line-clamp-2 text-xs leading-5 text-[#6f6878]">
                          {item.questionTypes.map(formatQuestionTypeEn).join(" · ")}
                        </p>
                      )}
                    </div>

                    {/* Action Footer */}
                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => toggleSelectPassage(item)}
                        className={`flex h-10 w-full items-center justify-center rounded-xl text-sm font-medium transition ${
                          isSelected
                            ? "bg-[#5e506b] text-white hover:bg-[#4d4059]"
                            : "border border-[#dcd5ce] bg-white text-[#33293d] hover:border-[#5e506b] hover:bg-[#faf8f5]"
                        }`}
                      >
                        {isSelected ? "移出本次练习" : "加入本次练习"}
                      </button>

                      {isPracticed && (
                        <div className="mt-2.5 flex items-center justify-between">
                          <Link
                            href={reviewHref}
                            className="text-xs font-medium text-[#5e506b] underline decoration-[#bfb5c9] underline-offset-4 transition hover:text-[#3b2e47]"
                          >
                            复盘这次作答
                          </Link>
                          <span className="text-[11px] text-[#9b93a3]">
                            {item.durationMinutes} min
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          ) : (
            <section className="divide-y divide-[#f0ebe6] overflow-hidden rounded-[22px] border border-[#e8e2dc] bg-white">
              {filteredItems.map((item) => {
                const key = itemKey(item.type, item.slug);
                const isSelected = selectedMap.has(key);
                const isListening = item.type === "listening";
                const isPracticed = item.stats !== null;
                const reviewHref = buildPracticeUrl(
                  { type: item.type, slug: item.slug },
                  { review: true },
                );

                return (
                  <div
                    key={key}
                    className={`flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition ${
                      isSelected ? "bg-[#f9f6fb]" : "hover:bg-[#fcfaf8]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-[#e3ddd7] bg-[#faf8f5] px-2 py-0.5 text-xs font-semibold text-[#4f4856]">
                          {item.part}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isListening
                              ? "bg-[#f2eef6] text-[#5e506b]"
                              : "bg-[#f6efe6] text-[#946437]"
                          }`}
                        >
                          {isListening ? "听力" : "阅读"}
                        </span>
                        <h3 className="truncate text-sm font-bold text-[#1f1d24]">{item.title}</h3>
                        {item.titleZh && (
                          <span className="truncate text-xs text-[#7b7383]">{item.titleZh}</span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#7b7383]">
                        <span>{item.questionCount} 题</span>
                        <span>·</span>
                        <span className="truncate">
                          {item.questionTypes.map(formatQuestionTypeEn).join(" · ")}
                        </span>
                        {item.hasTranscript && (
                          <span className="inline-flex items-center gap-0.5 text-[#5e506b]">
                            <Sparkles className="h-3 w-3" />
                            精听原文
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {isPracticed && item.stats && (
                        <>
                          <span className="rounded-full bg-[#f1edf7] px-2.5 py-1 text-xs font-medium text-[#5e506b]">
                            {item.stats.lastScore}/{item.stats.lastTotal}
                          </span>
                          <Link
                            href={reviewHref}
                            className="text-xs font-medium text-[#5e506b] underline underline-offset-4 hover:text-[#3b2e47]"
                          >
                            复盘
                          </Link>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleSelectPassage(item)}
                        className={`inline-flex h-9 items-center justify-center rounded-xl px-4 text-xs font-medium transition ${
                          isSelected
                            ? "bg-[#5e506b] text-white hover:bg-[#4d4059]"
                            : "border border-[#ddd6cf] bg-white text-[#33293d] hover:border-[#5e506b]"
                        }`}
                      >
                        {isSelected ? "移出" : "加入本次练习"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>

        {/* Right Sticky SELECTION Sidebar */}
        <aside className="sticky top-20 overflow-hidden rounded-[22px] border border-[#e3dce6] bg-white p-5 shadow-[0_8px_28px_rgba(61,48,74,0.06)]">
          {/* Warm Fairy Lights Decoration */}
          <WarmFairyLightsDecoration className="pointer-events-none absolute -top-1 right-0 h-11 w-44 opacity-90" />

          {/* Header */}
          <div className="relative flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7c7286]">
                SELECTION
              </p>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#1f1d24]">
                本次练习
              </h2>
            </div>
            <span className="mt-1 rounded-full border border-[#e3dce6] bg-[#faf8f6] px-2.5 py-0.5 text-xs font-semibold text-[#5e506b]">
              {selectedEntries.length} / 3 篇
            </span>
          </div>

          {/* Selected List */}
          <div className="mt-4 space-y-2.5">
            {selectedEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#e2dbe6] bg-[#fcfbfe] px-4 py-6 text-center text-xs leading-5 text-[#8a8291]">
                点击左侧「加入本次练习」
                <br />
                可自由组合 1--3 篇连续刷题
              </div>
            ) : (
              selectedEntries.map((entry, idx) => {
                const qCount = getEntryQuestionCount(entry);
                return (
                  <div
                    key={entry.key}
                    className="flex items-start gap-2.5 rounded-2xl border border-[#e7e1ea] bg-[#fcfbfd] p-3"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5e506b] text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-bold leading-snug text-[#1f1d24]">
                        {entry.item.title}
                      </div>
                      <div className="mt-1 text-[11px] text-[#7b7383]">
                        {entry.item.part} · {qCount} 题
                      </div>
                      {entry.questionTypes.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {entry.questionTypes.map((qt) => (
                            <span
                              key={qt}
                              className="rounded-md bg-[#f1ecf6] px-1.5 py-0.5 text-[10px] font-medium text-[#5e506b]"
                            >
                              {formatQuestionTypeZh(qt)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSelected(entry.key)}
                      aria-label={`移出 ${entry.item.title}`}
                      className="rounded-lg p-1 text-[#8a8291] transition hover:bg-[#efeaf3] hover:text-[#231d29]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Timer Toggle Row */}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#eee8f0] pt-4">
            <div>
              <div className="text-sm font-semibold text-[#1f1d24]">练习计时</div>
              <div className="mt-0.5 text-[11px] text-[#8a8291]">
                默认关闭，按需要开启
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={timedMode}
              onClick={() => setTimedMode((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                timedMode ? "bg-[#5e506b]" : "bg-[#dcd6df]"
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition ${
                  timedMode ? "translate-x-[22px]" : "translate-x-[3px]"
                }`}
              />
            </button>
          </div>

          {/* Summary & Start CTA */}
          <div className="mt-4 border-t border-[#eee8f0] pt-4">
            <div className="mb-3 text-xs text-[#6e6775]">
              已选 {selectedEntries.length} / 3 篇 · {totalSelectedQuestions} 题 ·{" "}
              {timedMode ? `限时 ${totalSelectedMinutes} 分钟` : "不限时"}
            </div>
            <button
              type="button"
              onClick={handleStartSelectedPractice}
              disabled={selectedEntries.length === 0}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-[#5e506b] text-sm font-semibold text-white shadow-[0_3px_10px_rgba(94,80,107,0.24)] transition hover:bg-[#4d4059] disabled:cursor-not-allowed disabled:bg-[#cfc7d6] disabled:shadow-none"
            >
              开始练习
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
