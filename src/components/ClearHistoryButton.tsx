"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export function ClearHistoryButton({ count }: { count: number }) {
  const router = useRouter();
  const [clearing, setClearing] = useState(false);

  if (count === 0) return null;

  const handleClearAll = async () => {
    const confirmed = window.confirm(
      "确定要清空全部刷题记录吗？\n清空后正确率与单篇统计将重新开始计算（不会删除错题本与原文高亮笔记）。",
    );
    if (!confirmed) return;

    setClearing(true);
    try {
      const res = await fetch("/api/attempts", { method: "DELETE" });
      if (!res.ok) {
        window.alert("清空失败，请稍后重试。");
        return;
      }
      router.refresh();
    } catch {
      window.alert("网络或本地服务异常，清空失败。");
    } finally {
      setClearing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClearAll}
      disabled={clearing}
      className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#e8d4d4] bg-white px-3.5 py-2 text-xs font-medium text-[#9f4a4a] transition hover:bg-[#fbf4f4] disabled:opacity-60"
    >
      <Trash2 className="h-3.5 w-3.5" />
      <span>{clearing ? "清空中..." : "清空全部记录"}</span>
    </button>
  );
}
