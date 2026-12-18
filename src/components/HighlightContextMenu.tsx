"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Eraser, Highlighter, StickyNote } from "lucide-react";
import {
  extractWordAroundOffset,
  splitTextByHighlights,
  type HighlightRecord,
} from "@/lib/highlight";

export interface ContextMenuState {
  x: number;
  y: number;
  quote: string;
  existingHighlightId?: number;
}

function getWordFromClientPoint(clientX: number, clientY: number): string {
  if (typeof document === "undefined") return "";

  const doc = document as Document & {
    caretPositionFromPoint?: (
      x: number,
      y: number,
    ) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };

  let node: Node | null = null;
  let offset = 0;

  if (typeof doc.caretRangeFromPoint === "function") {
    const range = doc.caretRangeFromPoint(clientX, clientY);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  } else if (typeof doc.caretPositionFromPoint === "function") {
    const pos = doc.caretPositionFromPoint(clientX, clientY);
    if (pos) {
      node = pos.offsetNode;
      offset = pos.offset;
    }
  }

  if (!node || node.nodeType !== Node.TEXT_NODE) return "";
  const content = node.textContent ?? "";
  return extractWordAroundOffset(content, offset);
}

export function useHighlightContextMenu() {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const closeMenu = useCallback(() => {
    setMenu(null);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    const onClickOutside = () => setMenu(null);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("click", onClickOutside);
    window.addEventListener("scroll", onClickOutside, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("click", onClickOutside);
      window.removeEventListener("scroll", onClickOutside, true);
    };
  }, [menu]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // Never hijack right-click inside form controls
    if (target.closest("input, textarea, select, [contenteditable='true']")) {
      return;
    }

    const markEl = target.closest("mark[data-highlight-id]") as HTMLElement | null;
    const existingHighlightId = markEl
      ? Number.parseInt(markEl.dataset.highlightId ?? "", 10)
      : undefined;

    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed
      ? sel.toString().replace(/\s+/g, " ").trim()
      : "";

    let quote = selectedText;
    if (!quote && markEl) {
      quote = (markEl.textContent ?? "").trim();
    }
    if (!quote) {
      quote = getWordFromClientPoint(e.clientX, e.clientY);
    }

    if (!quote && !existingHighlightId) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    // Clamp menu inside viewport
    const menuWidth = 210;
    const menuHeight = 140;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);

    setMenu({
      x: Math.max(8, x),
      y: Math.max(8, y),
      quote,
      existingHighlightId:
        existingHighlightId && !Number.isNaN(existingHighlightId)
          ? existingHighlightId
          : undefined,
    });
  }, []);

  return { menu, closeMenu, handleContextMenu };
}

interface HighlightContextMenuProps {
  menu: ContextMenuState | null;
  onHighlightYellow: (quote: string) => void;
  onHighlightNote?: (quote: string) => void;
  onRemoveHighlight: (id: number) => void;
  onClose: () => void;
}

export function HighlightContextMenu({
  menu,
  onHighlightYellow,
  onHighlightNote,
  onRemoveHighlight,
  onClose,
}: HighlightContextMenuProps) {
  if (!menu) return null;

  const preview =
    menu.quote.length > 30 ? `${menu.quote.slice(0, 30)}...` : menu.quote;

  return (
    <div
      role="menu"
      style={{ left: menu.x, top: menu.y }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-52 overflow-hidden rounded-xl border border-[#e3ddd7] bg-white py-1.5 shadow-xl ring-1 ring-[#1f1d24]/5"
    >
      {preview && (
        <div className="border-b border-[#f0ebe6] px-3 py-1.5 text-[11px] font-medium text-[#7b7383] truncate">
          “{preview}”
        </div>
      )}

      {menu.quote && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onHighlightYellow(menu.quote);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-800 transition hover:bg-yellow-50"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-yellow-200 text-amber-900">
            <Highlighter className="h-3.5 w-3.5" />
          </span>
          <span>高亮变黄</span>
        </button>
      )}

      {menu.quote && onHighlightNote && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onHighlightNote(menu.quote);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-800 transition hover:bg-blue-50"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-sky-100 text-blue-700">
            <StickyNote className="h-3.5 w-3.5" />
          </span>
          <span>高亮并记笔记</span>
        </button>
      )}

      {menu.existingHighlightId !== undefined && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onRemoveHighlight(menu.existingHighlightId!);
            onClose();
          }}
          className="flex w-full items-center gap-2.5 border-t border-slate-100 px-3 py-2 text-left text-xs font-medium text-rose-700 transition hover:bg-rose-50"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-rose-100 text-rose-700">
            <Eraser className="h-3.5 w-3.5" />
          </span>
          <span>取消高亮</span>
        </button>
      )}
    </div>
  );
}

export function renderTextWithHighlights(
  text: string,
  highlights: HighlightRecord[],
  extraNeedles?: Array<{ text: string; color: "evidence" | "answer" }>,
): React.ReactNode {
  const needles: Array<{
    text: string;
    highlightId?: number;
    color: "yellow" | "blue" | "evidence" | "answer";
  }> = [];

  if (extraNeedles) {
    for (const ex of extraNeedles) {
      needles.push(ex);
    }
  }
  for (const hl of highlights) {
    needles.push({
      text: hl.quote,
      highlightId: hl.id,
      color: hl.color === "blue" ? "blue" : "yellow",
    });
  }

  const segments = splitTextByHighlights(text, needles);
  if (segments.length === 1 && !segments[0].color) {
    return text;
  }

  return segments.map((seg, i) => {
    if (!seg.color) {
      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
    }

    let cls = "rounded bg-yellow-200 px-0.5 text-slate-900";
    if (seg.color === "blue") {
      cls = "rounded bg-sky-200/80 px-0.5 text-slate-900";
    } else if (seg.color === "evidence") {
      cls = "rounded bg-blue-200/85 px-0.5 text-blue-950 ring-1 ring-blue-300";
    } else if (seg.color === "answer") {
      cls = "rounded bg-blue-100 px-1 py-0.5 font-medium text-blue-900 ring-1 ring-blue-200";
    }

    return (
      <mark
        key={i}
        data-highlight-id={seg.highlightId !== undefined ? String(seg.highlightId) : undefined}
        className={cls}
      >
        {seg.text}
      </mark>
    );
  });
}
