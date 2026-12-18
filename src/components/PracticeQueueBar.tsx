"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { buildPracticeUrl, type PracticeSessionContext } from "@/lib/practiceSession";

export function PracticeQueueBar({ session }: { session?: PracticeSessionContext }) {
  if (!session || session.queue.length <= 1) return null;

  const { queue, currentIndex, timed } = session;
  const prevEntry = currentIndex > 0 ? queue[currentIndex - 1] : null;
  const nextEntry = currentIndex < queue.length - 1 ? queue[currentIndex + 1] : null;

  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#dfd8e6] bg-[#f7f4fa] px-2 py-1 text-xs">
      {prevEntry ? (
        <Link
          href={buildPracticeUrl(prevEntry, {
            queue,
            index: currentIndex - 1,
            timed,
          })}
          className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium text-[#5e506b] transition hover:bg-white"
          title="切换到上一篇"
        >
          <ArrowLeft className="h-3 w-3" />
          <span className="hidden md:inline">上一篇</span>
        </Link>
      ) : (
        <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[#bdb5c4]">
          <ArrowLeft className="h-3 w-3" />
        </span>
      )}

      <span className="px-1 font-semibold text-[#453654]">
        第 {currentIndex + 1}/{queue.length} 篇
      </span>

      {nextEntry ? (
        <Link
          href={buildPracticeUrl(nextEntry, {
            queue,
            index: currentIndex + 1,
            timed,
          })}
          className="inline-flex items-center gap-0.5 rounded-md bg-[#5e506b] px-2 py-0.5 font-medium text-white transition hover:bg-[#4d4059]"
          title="切换到下一篇"
        >
          <span className="hidden md:inline">下一篇</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      ) : (
        <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[#bdb5c4]">
          <ArrowRight className="h-3 w-3" />
        </span>
      )}
    </div>
  );
}
