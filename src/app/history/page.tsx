import Link from "next/link";
import { desc } from "drizzle-orm";
import { BookOpen, Clock, ExternalLink, Headphones, History } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { ClearHistoryButton } from "@/components/ClearHistoryButton";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";

export const dynamic = "force-dynamic";

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m} 分 ${String(s).padStart(2, "0")} 秒`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function HistoryPage() {
  const db = getDb();
  const rows = db.select().from(attempts).orderBy(desc(attempts.id)).limit(100).all();

  const totalSecs = rows.reduce((acc, r) => acc + r.durationSeconds, 0);
  const totalQ = rows.reduce((acc, r) => acc + r.total, 0);
  const avgAcc =
    rows.length > 0
      ? Math.round((rows.reduce((acc, r) => acc + r.accuracy, 0) / rows.length) * 10) / 10
      : null;

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <TopNav />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a8291]">
              RECORDS
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#1f1d24]">
              刷题记录
            </h1>
            <p className="mt-1 text-sm text-[#6e6775]">
              本地 SQLite 持久记录每次单篇作答的得分、正确率与用时。
            </p>
          </div>
          <ClearHistoryButton count={rows.length} />
        </div>

        {/* Unified Summary Strip */}
        {rows.length > 0 && (
          <section className="mb-6 overflow-hidden rounded-[20px] border border-[#e8e2dc] bg-white">
            <div className="grid grid-cols-2 divide-y divide-[#eee9e4] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="px-5 py-4">
                <div className="text-xs text-[#7b7383]">累计交卷</div>
                <div className="mt-1 text-xl font-bold text-[#33293d]">{rows.length} 次</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-[#7b7383]">累计作答</div>
                <div className="mt-1 text-xl font-bold text-[#33293d]">{totalQ} 题</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-[#7b7383]">平均正确率</div>
                <div className="mt-1 text-xl font-bold text-[#33293d]">
                  {avgAcc !== null ? `${avgAcc}%` : "--"}
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-xs text-[#7b7383]">总用时</div>
                <div className="mt-1 text-xl font-bold text-[#33293d]">
                  {formatDuration(totalSecs)}
                </div>
              </div>
            </div>
          </section>
        )}

        {rows.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-[#d9d2ca] bg-white p-14 text-center">
            <History className="mx-auto h-10 w-10 text-[#b4acb9]" />
            <p className="mt-3 text-sm font-medium text-[#33293d]">还没有交卷记录</p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center rounded-xl bg-[#5e506b] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#4d4059]"
            >
              去挑一篇开始练习
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#e8e2dc] bg-white px-5 py-4 transition hover:border-[#d8cfe2]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        row.itemType === "listening"
                          ? "bg-[#f2eef6] text-[#5e506b]"
                          : "bg-[#f6efe6] text-[#946437]"
                      }`}
                    >
                      {row.itemType === "listening" ? (
                        <Headphones className="h-3 w-3" />
                      ) : (
                        <BookOpen className="h-3 w-3" />
                      )}
                      {row.itemType === "listening" ? "听力" : "阅读"} {row.part}
                    </span>
                    <span className="font-bold text-[#1f1d24]">{row.itemTitle}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-[#7b7383]">
                    <span>{formatDate(row.createdAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      用时 {formatDuration(row.durationSeconds)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-lg font-bold text-[#1f1d24]">
                      {row.score} / {row.total}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        row.accuracy >= 80
                          ? "text-emerald-700"
                          : row.accuracy >= 60
                            ? "text-[#946437]"
                            : "text-[#9f4a4a]"
                      }`}
                    >
                      正确率 {row.accuracy}%
                    </div>
                  </div>
                  <Link
                    href={`/practice/${row.itemType}/${encodeURIComponent(row.itemSlug)}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#dfd8d0] bg-white px-3.5 py-2 text-xs font-medium text-[#33293d] transition hover:border-[#5e506b] hover:bg-[#faf8f5]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    再刷一遍
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
