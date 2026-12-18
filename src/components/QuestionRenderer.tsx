"use client";

import React from "react";
import { Bookmark, CheckCircle2, MapPin, XCircle } from "lucide-react";
import { renderTextWithHighlights } from "./HighlightContextMenu";
import type { QuestionGradeResult, UserAnswersMap, UserAnswerValue } from "@/lib/grading";
import type { HighlightRecord } from "@/lib/highlight";
import type { ContentBlock, PracticeQuestion, QuestionGroup } from "@/lib/schema";

export type ReviewMode = "self_correct" | "explanation" | "evidence";

interface QuestionRendererProps {
  group: QuestionGroup;
  mediaBaseUrl: string;
  answers: UserAnswersMap;
  onChangeAnswer: (questionId: string, value: UserAnswerValue) => void;
  gradeMap: Map<string, QuestionGradeResult> | null;
  disabled: boolean;
  highlights?: HighlightRecord[];
  onLocateEvidence?: (question: PracticeQuestion) => void;
  focusedQuestionId?: string | null;
  onFocusQuestion?: (question: PracticeQuestion) => void;
  flaggedIds?: Set<string>;
  onToggleFlag?: (questionId: string) => void;
  reviewMode?: ReviewMode;
  textSizeClass?: string;
}

function renderInlineMarkdown(
  text: string,
  highlights: HighlightRecord[] = [],
): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-[#1f1d24]">
          {renderTextWithHighlights(part.slice(2, -2), highlights)}
        </strong>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderTextWithHighlights(part, highlights)}
      </React.Fragment>
    );
  });
}

export function QuestionRenderer({
  group,
  mediaBaseUrl,
  answers,
  onChangeAnswer,
  gradeMap,
  disabled,
  highlights = [],
  onLocateEvidence,
  focusedQuestionId,
  onFocusQuestion,
  flaggedIds,
  onToggleFlag,
  reviewMode = "explanation",
  textSizeClass = "text-[15px] leading-7",
}: QuestionRendererProps) {
  const questionById = new Map(group.questions.map((q) => [q.id, q]));

  const showAnswerDetails = !gradeMap || reviewMode !== "self_correct";

  const renderFillInput = (question: PracticeQuestion) => {
    const val = typeof answers[question.id] === "string" ? (answers[question.id] as string) : "";
    const graded = gradeMap?.get(question.id);
    const isFocused = focusedQuestionId === question.id;

    const stateClass = graded
      ? graded.isCorrect
        ? "border-emerald-600 bg-emerald-50/80 text-emerald-950"
        : "border-rose-500 bg-rose-50/80 text-rose-950"
      : isFocused
        ? "border-[#2563eb] bg-white text-[#1f1d24] ring-2 ring-[#2563eb]/15"
        : "border-[#c9c3bc] bg-white text-[#1f1d24] focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/15";

    return (
      <span
        id={`question-${question.id}`}
        onClick={() => onFocusQuestion?.(question)}
        className="mx-1 inline-flex items-center gap-1.5 align-middle"
      >
        <span
          className={`inline-flex h-6 min-w-6 items-center justify-center rounded-[3px] border px-1 text-xs font-bold ${
            isFocused
              ? "border-[#2563eb] bg-white text-[#1f1d24]"
              : "border-[#cfc9c2] bg-[#f7f5f2] text-[#1f1d24]"
          }`}
        >
          {question.number}
        </span>
        <input
          type="text"
          value={val}
          disabled={disabled}
          autoComplete="off"
          placeholder={`Q${question.number}`}
          onFocus={() => onFocusQuestion?.(question)}
          onChange={(e) => onChangeAnswer(question.id, e.target.value)}
          className={`h-8 w-36 rounded border px-2.5 text-sm font-medium outline-none transition ${stateClass}`}
        />
        {graded && !graded.isCorrect && showAnswerDetails && (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-800">
            {graded.correctAnswer}
          </span>
        )}
      </span>
    );
  };

  const renderTextWithBlanks = (line: string) => {
    const tokens = line.split(/(\{\{[a-zA-Z0-9_-]+\}\})/g);
    return tokens.map((token, idx) => {
      const match = /^\{\{([a-zA-Z0-9_-]+)\}\}$/.exec(token);
      if (match) {
        const q = questionById.get(match[1]);
        if (q) {
          return <React.Fragment key={idx}>{renderFillInput(q)}</React.Fragment>;
        }
      }
      return <React.Fragment key={idx}>{renderInlineMarkdown(token, highlights)}</React.Fragment>;
    });
  };

  const renderBlock = (block: ContentBlock, idx: number) => {
    if (block.kind === "heading") {
      return (
        <h4 key={idx} className="mt-4 mb-2 text-sm font-bold text-[#1f1d24]">
          {renderTextWithHighlights(block.text, highlights)}
        </h4>
      );
    }
    if (block.kind === "paragraph") {
      return (
        <p key={idx} className={`mb-2.5 text-[#2d2932] ${textSizeClass}`}>
          {renderTextWithBlanks(block.text)}
        </p>
      );
    }
    if (block.kind === "bullets") {
      return (
        <ul key={idx} className={`mb-3 list-disc space-y-2 pl-5 text-[#2d2932] ${textSizeClass}`}>
          {block.items.map((item, i) => (
            <li key={i}>{renderTextWithBlanks(item)}</li>
          ))}
        </ul>
      );
    }
    return (
      <div key={idx} className="my-3 overflow-x-auto rounded-lg border border-[#e5dfd9]">
        <table className="w-full border-collapse text-left text-sm">
          {block.headers && block.headers.length > 0 && (
            <thead className="bg-[#f4f3ef] text-[#2d2932]">
              <tr>
                {block.headers.map((h, i) => (
                  <th key={i} className="border-b border-[#e5dfd9] px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {block.rows.map((row, rIdx) => (
              <tr key={rIdx} className="border-b border-[#f0ebe6] last:border-b-0">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2.5 align-top leading-7 text-[#2d2932]">
                    {renderTextWithBlanks(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderFeedbackBar = (q: PracticeQuestion) => {
    const graded = gradeMap?.get(q.id);
    if (!graded) return null;

    return (
      <div
        className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs ${
          graded.isCorrect
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : "border-rose-200 bg-rose-50/70 text-rose-950"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold">
            {graded.isCorrect ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <XCircle className="h-3.5 w-3.5 text-rose-600" />
            )}
            <span>
              {graded.isCorrect
                ? "回答正确"
                : showAnswerDetails
                  ? `正确答案：${graded.correctAnswer}`
                  : "回答有误（自主订正模式：请先回原文排查，或切换「答案解析」）"}
            </span>
          </div>

          {onLocateEvidence && (q.evidence || q.evidenceParagraph) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLocateEvidence(q);
              }}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold transition ${
                reviewMode === "evidence"
                  ? "bg-[#5e506b] text-white hover:bg-[#4d4059]"
                  : "border border-[#d8cfe2] bg-white text-[#5e506b] hover:bg-[#f3eff6]"
              }`}
            >
              <MapPin className="h-3 w-3" />
              原文定位
            </button>
          )}
        </div>

        {showAnswerDetails && reviewMode === "explanation" && q.explanation && (
          <p className="mt-2 leading-5 text-[#3b3542]">{q.explanation}</p>
        )}
        {showAnswerDetails && q.evidence && (
          <p className="mt-1.5 text-[11px] italic text-[#6e6775]">
            出处：{q.evidence}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="border-b border-[#ece7e1] pb-7 last:border-b-0">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-bold tracking-tight text-[#1f1d24]">{group.title}</h3>
        <span className="rounded-full bg-[#f3eff6] px-2.5 py-0.5 text-[11px] font-medium text-[#5e506b]">
          {group.type === "fill_blank" && "填空题"}
          {group.type === "single_choice" && "单选题"}
          {group.type === "multiple_choice" && "多选题"}
          {group.type === "tfng" && "T / F / NG"}
          {group.type === "ynng" && "Y / N / NG"}
          {group.type === "matching" && "配对题"}
          {group.type === "heading_matching" && "段落标题匹配"}
        </span>
      </div>

      {group.instructions && (
        <div className="mb-4 text-[14.5px] leading-6 text-[#2d2932] whitespace-pre-line">
          {renderInlineMarkdown(group.instructions, highlights)}
        </div>
      )}

      {group.image && (
        <div className="mb-4 overflow-hidden rounded-xl border border-[#e5dfd9] bg-[#faf8f5] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${mediaBaseUrl}/${group.image}`}
            alt={group.title}
            className="mx-auto max-h-96 object-contain"
          />
        </div>
      )}

      {group.options && group.options.length > 0 && (
        <div className="mb-4 rounded-xl border border-[#e5dfd9] bg-[#faf8f5] p-3.5">
          {group.optionsTitle && (
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6e6775]">
              {group.optionsTitle}
            </div>
          )}
          <div className="grid gap-1.5 text-sm text-[#2d2932] sm:grid-cols-2">
            {group.options.map((opt) => (
              <div key={opt.key} className="flex gap-2">
                <span className="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded border border-[#dcd6cf] bg-white px-1.5 text-xs font-bold text-[#1f1d24]">
                  {opt.key}
                </span>
                <span className="leading-5">{renderTextWithHighlights(opt.text, highlights)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fill in the blank with rich structured blocks */}
      {group.type === "fill_blank" && group.bodyBlocks && group.bodyBlocks.length > 0 ? (
        <div>
          <div className="rounded-xl border border-[#ece7e1] bg-[#fcfbfa] p-4">
            {group.bodyBlocks.map((b, i) => renderBlock(b, i))}
          </div>
          {gradeMap && (
            <div className="mt-4 space-y-2">
              {group.questions.map((q) => {
                const graded = gradeMap.get(q.id);
                if (!graded) return null;
                return (
                  <div
                    key={q.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      graded.isCorrect
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-rose-200 bg-rose-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-bold text-[#1f1d24]">Q{q.number}</span>
                      <span className="text-[#6e6775]">
                        你的答案：<strong className="text-[#1f1d24]">{graded.userAnswer || "(未填)"}</strong>
                      </span>
                      {showAnswerDetails && (
                        <span className="text-[#6e6775]">
                          标准答案：<strong className="text-emerald-700">{graded.correctAnswer}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {showAnswerDetails && reviewMode === "explanation" && q.explanation && (
                        <span className="text-[#4f4856]">{q.explanation}</span>
                      )}
                      {onLocateEvidence && (q.evidence || q.evidenceParagraph) && (
                        <button
                          type="button"
                          onClick={() => onLocateEvidence(q)}
                          className="inline-flex items-center gap-1 rounded border border-[#d8cfe2] bg-white px-2 py-0.5 text-[11px] font-medium text-[#5e506b] hover:bg-[#f3eff6]"
                        >
                          <MapPin className="h-3 w-3" />
                          定位
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {group.questions.map((q) => {
            const currentVal = answers[q.id];
            const graded = gradeMap?.get(q.id);
            const isFocused = focusedQuestionId === q.id;
            const isFlagged = flaggedIds?.has(q.id) ?? false;

            return (
              <div
                key={q.id}
                id={`question-${q.id}`}
                onClick={() => onFocusQuestion?.(q)}
                className={`rounded-xl px-3.5 py-3 transition ${
                  isFocused
                    ? "bg-[#f4f5f8]"
                    : "bg-transparent hover:bg-[#faf8f6]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={`flex flex-1 items-start gap-2.5 text-[#1f1d24] ${textSizeClass}`}>
                    <span
                      className={`mt-0.5 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-[3px] border px-1 text-xs font-bold transition ${
                        isFocused
                          ? "border-[#2563eb] bg-white text-[#1f1d24] shadow-[0_0_0_1px_#2563eb]"
                          : "border-transparent bg-transparent text-[#1f1d24]"
                      }`}
                    >
                      {q.number}
                    </span>
                    <span className="font-normal">
                      {q.prompt ? renderInlineMarkdown(q.prompt, highlights) : `Question ${q.number}`}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {/* Matching / Heading matching selector */}
                    {(group.type === "matching" || group.type === "heading_matching") && (
                      <select
                        disabled={disabled}
                        value={typeof currentVal === "string" ? currentVal : ""}
                        onFocus={() => onFocusQuestion?.(q)}
                        onChange={(e) => onChangeAnswer(q.id, e.target.value)}
                        className={`h-9 min-w-28 rounded-lg border px-2.5 text-sm font-medium outline-none transition ${
                          graded
                            ? graded.isCorrect
                              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                              : "border-rose-500 bg-rose-50 text-rose-900"
                            : "border-[#d4cec7] bg-white text-[#1f1d24] focus:border-[#2563eb]"
                        }`}
                      >
                        <option value="">请选择</option>
                        {(q.options ?? group.options ?? []).map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.key}
                            {opt.text ? ` - ${opt.text.slice(0, 32)}` : ""}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Standalone fill blank without bodyBlocks */}
                    {group.type === "fill_blank" && (
                      <input
                        type="text"
                        disabled={disabled}
                        value={typeof currentVal === "string" ? currentVal : ""}
                        onFocus={() => onFocusQuestion?.(q)}
                        onChange={(e) => onChangeAnswer(q.id, e.target.value)}
                        placeholder="输入答案..."
                        className={`h-9 w-44 rounded-lg border px-3 text-sm font-medium outline-none transition ${
                          graded
                            ? graded.isCorrect
                              ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                              : "border-rose-500 bg-rose-50 text-rose-900"
                            : "border-[#d4cec7] bg-white text-[#1f1d24] focus:border-[#2563eb]"
                        }`}
                      />
                    )}

                    {/* Bookmark / Flag Toggle Button */}
                    {onToggleFlag && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFlag(q.id);
                        }}
                        title={isFlagged ? "取消旗标标记" : "标记存疑题目"}
                        aria-label={isFlagged ? "取消旗标标记" : "标记存疑题目"}
                        className={`mt-0.5 rounded p-1 transition ${
                          isFlagged
                            ? "text-[#5e506b] hover:bg-[#ebe6f0]"
                            : "text-[#b0a8b6] hover:bg-[#eeeae5] hover:text-[#5e506b]"
                        }`}
                      >
                        <Bookmark
                          className="h-4 w-4"
                          fill={isFlagged ? "currentColor" : "none"}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Single choice options (IELTS computer-delivered row style) */}
                {group.type === "single_choice" && (
                  <div className="mt-2.5 space-y-1 pl-8">
                    {(q.options ?? group.options ?? []).map((opt) => {
                      const checked = currentVal === opt.key;
                      return (
                        <label
                          key={opt.key}
                          className={`flex cursor-pointer items-start gap-2.5 rounded px-3 py-2 text-[14.5px] transition ${
                            checked
                              ? "bg-[#e3e3e6] text-[#1f1d24] font-medium"
                              : "text-[#2d2932] hover:bg-[#efedf0]"
                          } ${disabled ? "cursor-default" : ""}`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt.key}
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              onFocusQuestion?.(q);
                              onChangeAnswer(q.id, opt.key);
                            }}
                            className="mt-1 accent-[#5e506b]"
                          />
                          <span>
                            <strong className="mr-1.5 font-semibold">{opt.key}.</strong>
                            {renderTextWithHighlights(opt.text, highlights)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Multiple choice options */}
                {group.type === "multiple_choice" && (
                  <div className="mt-2.5 space-y-1 pl-8">
                    {(q.options ?? group.options ?? []).map((opt) => {
                      const selectedArr = Array.isArray(currentVal) ? currentVal : [];
                      const checked = selectedArr.includes(opt.key);
                      return (
                        <label
                          key={opt.key}
                          className={`flex cursor-pointer items-start gap-2.5 rounded px-3 py-2 text-[14.5px] transition ${
                            checked
                              ? "bg-[#e3e3e6] text-[#1f1d24] font-medium"
                              : "text-[#2d2932] hover:bg-[#efedf0]"
                          } ${disabled ? "cursor-default" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              onFocusQuestion?.(q);
                              const next = checked
                                ? selectedArr.filter((v) => v !== opt.key)
                                : [...selectedArr, opt.key].sort();
                              onChangeAnswer(q.id, next);
                            }}
                            className="mt-1 accent-[#5e506b]"
                          />
                          <span>
                            <strong className="mr-1.5 font-semibold">{opt.key}.</strong>
                            {renderTextWithHighlights(opt.text, highlights)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* TFNG / YNNG classic vertical radio rows (matching screenshot 1) */}
                {(group.type === "tfng" || group.type === "ynng") && (
                  <div className="mt-2.5 space-y-1 pl-8">
                    {(group.type === "tfng"
                      ? ["TRUE", "FALSE", "NOT GIVEN"]
                      : ["YES", "NO", "NOT GIVEN"]
                    ).map((choice) => {
                      const checked = currentVal === choice;
                      return (
                        <label
                          key={choice}
                          className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2 text-[14.5px] transition ${
                            checked
                              ? "bg-[#e3e3e6] text-[#1f1d24] font-medium"
                              : "text-[#2d2932] hover:bg-[#efedf0]"
                          } ${disabled ? "cursor-default" : ""}`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={choice}
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              onFocusQuestion?.(q);
                              onChangeAnswer(q.id, choice);
                            }}
                            className="accent-[#5e506b]"
                          />
                          <span>{choice}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {renderFeedbackBar(q)}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
