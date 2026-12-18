"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Headphones,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { MistakeRow } from "@/db/schema";

export function MistakesClient({ initialMistakes }: { initialMistakes: MistakeRow[] }) {
  const [items, setItems] = useState<MistakeRow[]>(initialMistakes);
  const [typeFilter, setTypeFilter] = useState<"all" | "listening" | "reading">("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "mastered" | "all">("active");

  const filtered = useMemo(() => {
    return items.filter((m) => {
      if (typeFilter !== "all" && m.itemType !== typeFilter) return false;
      if (statusFilter === "active" && m.mastered) return false;
      if (statusFilter === "mastered" && !m.mastered) return false;
      return true;
    });
  }, [items, typeFilter, statusFilter]);

  const activeCount = useMemo(() => items.filter((m) => !m.mastered).length, [items]);
  const masteredCount = useMemo(() => items.filter((m) => m.mastered).length, [items]);

  const toggleMastered = async (row: MistakeRow) => {
    const next = !row.mastered;
    setItems((prev) => prev.map((m) => (m.id === row.id ? { ...m, mastered: next } : m)));
    await fetch(`/api/mistakes/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mastered: next }),
    });
  };

  const handleDelete = async (id: number) => {
    setItems((prev) => prev.filter((m) => m.id !== id));
    await fetch(`/api/mistakes/${id}`, { method: "DELETE" });
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a8291]">
            MISTAKES
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#1f1d24]">
            本地错题本
          </h1>
          <p className="mt-1 text-sm text-[#6e6775]">
            每次交卷自动归集答错题目，支持标记已掌握或一键回原篇重练。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#e8e2dc] bg-[#f4f1ec] p-1">
            {(
              [
                { id: "active", label: `待攻克 (${activeCount})` },
                { id: "mastered", label: `已掌握 (${masteredCount})` },
                { id: "all", label: "全部" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === s.id
                    ? "bg-white text-[#231d29] shadow-xs"
                    : "text-[#6e6775] hover:text-[#231d29]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-[#e8e2dc] bg-[#f4f1ec] p-1">
            {(
              [
                { id: "all", label: "全科" },
                { id: "listening", label: "听力" },
                { id: "reading", label: "阅读" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  typeFilter === t.id
                    ? "bg-white text-[#5e506b] shadow-xs"
                    : "text-[#6e6775] hover:text-[#231d29]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[#d9d2ca] bg-white p-14 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#6c9477]" />
          <p className="mt-3 text-sm font-medium text-[#33293d]">当前筛选下没有错题</p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center rounded-xl bg-[#5e506b] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#4d4059]"
          >
            回题库大厅刷一篇
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((m) => (
            <div
              key={m.id}
              className="rounded-[20px] border border-[#e8e2dc] bg-white p-5 transition hover:border-[#d8cfe2]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      m.itemType === "listening"
                        ? "bg-[#f2eef6] text-[#5e506b]"
                        : "bg-[#f6efe6] text-[#946437]"
                    }`}
                  >
                    {m.itemType === "listening" ? (
                      <Headphones className="h-3 w-3" />
                    ) : (
                      <BookOpen className="h-3 w-3" />
                    )}
                    {m.itemType === "listening" ? "听力" : "阅读"} {m.part}
                  </span>
                  <span className="font-bold text-[#1f1d24]">{m.itemTitle}</span>
                  <span className="rounded-md border border-[#dcd6cf] bg-[#faf8f5] px-1.5 py-0.5 text-xs font-bold text-[#33293d]">
                    Q{m.questionNumber}
                  </span>
                  {m.wrongCount > 1 && (
                    <span className="rounded-full bg-[#f8ecec] px-2.5 py-0.5 text-[11px] font-medium text-[#9f4a4a]">
                      错 {m.wrongCount} 次
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/practice/${m.itemType}/${encodeURIComponent(m.itemSlug)}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#dfd8d0] bg-white px-3 py-1.5 text-xs font-medium text-[#33293d] transition hover:border-[#5e506b] hover:bg-[#faf8f5]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    重练此篇
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleMastered(m)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      m.mastered
                        ? "border border-[#dfd8d0] bg-[#faf8f5] text-[#6e6775] hover:bg-[#f2eee9]"
                        : "bg-[#5e506b] text-white hover:bg-[#4d4059]"
                    }`}
                  >
                    {m.mastered ? (
                      <>
                        <RotateCcw className="h-3 w-3" />
                        恢复待攻克
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        标记已掌握
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="rounded-xl p-1.5 text-[#9a92a1] transition hover:bg-[#f8ecec] hover:text-[#9f4a4a]"
                    title="移除错题"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3.5 grid gap-2 rounded-xl border border-[#f0ebe6] bg-[#faf8f5] p-3.5 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-[#7b7383]">你的作答：</span>
                  <span className="font-semibold text-[#9f4a4a]">{m.userAnswer}</span>
                </div>
                <div>
                  <span className="text-xs text-[#7b7383]">正确答案：</span>
                  <span className="font-semibold text-emerald-700">{m.correctAnswer}</span>
                </div>
              </div>

              {(m.explanation || m.evidence) && (
                <div className="mt-3 space-y-1.5 border-l-2 border-[#d8cfe2] pl-3 text-xs text-[#4f4856]">
                  {m.explanation && <p className="leading-5">{m.explanation}</p>}
                  {m.evidence && <p className="italic text-[#7b7383]">出处：{m.evidence}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
