import {
  getAllQuestions,
  type PracticeItem,
  type PracticeQuestion,
  type QuestionType,
} from "./schema";

export type UserAnswerValue = string | string[];
export type UserAnswersMap = Record<string, UserAnswerValue>;

export interface QuestionGradeResult {
  questionId: string;
  questionNumber: number;
  questionType: QuestionType;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  evidence?: string;
  evidenceParagraph?: string;
  explanation?: string;
}

export interface GradingSummary {
  score: number;
  total: number;
  accuracy: number;
  results: QuestionGradeResult[];
}

export function normalizeFillBlank(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[£$€¥]\s*/, "")
    .replace(/[.,;:!?]+$/, "")
    .trim();
}

export function normalizeBooleanAnswer(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (cleaned === "T" || cleaned === "TRUE") return "TRUE";
  if (cleaned === "F" || cleaned === "FALSE") return "FALSE";
  if (cleaned === "NG" || cleaned === "NOT GIVEN" || cleaned === "NOTGIVEN") {
    return "NOT GIVEN";
  }
  if (cleaned === "Y" || cleaned === "YES") return "YES";
  if (cleaned === "N" || cleaned === "NO") return "NO";
  return cleaned;
}

function isPlainNumber(s: string): boolean {
  return /^\d+(\.\d+)?$/.test(s);
}

function expandAcceptableFillAnswers(question: PracticeQuestion): string[] {
  const rawList: string[] = [];
  if (Array.isArray(question.answer)) {
    rawList.push(...question.answer);
  } else {
    rawList.push(question.answer);
  }
  if (question.acceptableAnswers) {
    rawList.push(...question.acceptableAnswers);
  }

  const expanded: string[] = [];
  for (const entry of rawList) {
    for (const part of entry.split(/\s*\/\s*/)) {
      const normalized = normalizeFillBlank(part);
      if (normalized) {
        expanded.push(normalized);
      }
    }
  }
  return Array.from(new Set(expanded));
}

function normalizeMultiSelection(value: UserAnswerValue | undefined): string[] {
  if (!value) return [];
  const rawItems = Array.isArray(value)
    ? value
    : value
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
  return Array.from(new Set(rawItems.map((v) => v.trim().toUpperCase()))).sort();
}

export function formatCorrectAnswer(question: PracticeQuestion, groupType: QuestionType): string {
  if (groupType === "multiple_choice") {
    const arr = normalizeMultiSelection(question.answer);
    return arr.join(", ");
  }
  if (Array.isArray(question.answer)) {
    return question.answer.join(" / ");
  }
  if (question.acceptableAnswers && question.acceptableAnswers.length > 0) {
    const unique = Array.from(new Set([question.answer, ...question.acceptableAnswers]));
    return unique.join(" / ");
  }
  return question.answer;
}

export function formatUserAnswer(value: UserAnswerValue | undefined): string {
  if (!value) return "";
  if (Array.isArray(value)) {
    return value
      .map((v) => v.trim())
      .filter(Boolean)
      .join(", ");
  }
  return value.trim();
}

export function gradeQuestion(
  question: PracticeQuestion,
  groupType: QuestionType,
  rawUserAnswer: UserAnswerValue | undefined,
): QuestionGradeResult {
  const displayUser = formatUserAnswer(rawUserAnswer);
  const displayCorrect = formatCorrectAnswer(question, groupType);
  let isCorrect = false;

  if (groupType === "fill_blank") {
    const userStr = Array.isArray(rawUserAnswer)
      ? rawUserAnswer.join(" ")
      : rawUserAnswer ?? "";
    const normUser = normalizeFillBlank(userStr);
    if (normUser.length > 0) {
      const candidates = expandAcceptableFillAnswers(question);
      isCorrect = candidates.some((cand) => {
        if (cand === normUser) return true;
        if (isPlainNumber(cand) && isPlainNumber(normUser)) {
          return Number(cand) === Number(normUser);
        }
        return false;
      });
    }
  } else if (groupType === "tfng" || groupType === "ynng") {
    const userStr = Array.isArray(rawUserAnswer)
      ? rawUserAnswer[0] ?? ""
      : rawUserAnswer ?? "";
    const expectedRaw = Array.isArray(question.answer)
      ? question.answer[0] ?? ""
      : question.answer;
    const normUser = normalizeBooleanAnswer(userStr);
    const normExpected = normalizeBooleanAnswer(expectedRaw);
    isCorrect = normUser.length > 0 && normUser === normExpected;
  } else if (groupType === "multiple_choice") {
    const userSet = normalizeMultiSelection(rawUserAnswer);
    const expectedSet = normalizeMultiSelection(question.answer);
    isCorrect =
      expectedSet.length > 0 &&
      userSet.length === expectedSet.length &&
      userSet.every((v, idx) => v === expectedSet[idx]);
  } else {
    // single_choice, matching, heading_matching
    const userStr = Array.isArray(rawUserAnswer)
      ? rawUserAnswer[0] ?? ""
      : rawUserAnswer ?? "";
    const normUser = userStr.trim().toLowerCase();
    const expectedList = Array.isArray(question.answer)
      ? question.answer
      : [question.answer, ...(question.acceptableAnswers ?? [])];
    isCorrect =
      normUser.length > 0 &&
      expectedList.some((ans) => ans.trim().toLowerCase() === normUser);
  }

  return {
    questionId: question.id,
    questionNumber: question.number,
    questionType: groupType,
    userAnswer: displayUser,
    correctAnswer: displayCorrect,
    isCorrect,
    evidence: question.evidence,
    evidenceParagraph: question.evidenceParagraph,
    explanation: question.explanation,
  };
}

export function gradeItem(
  item: PracticeItem,
  userAnswers: UserAnswersMap,
  activeQuestionTypes?: QuestionType[],
): GradingSummary {
  const typeSet =
    activeQuestionTypes && activeQuestionTypes.length > 0
      ? new Set(activeQuestionTypes)
      : null;
  const flat = getAllQuestions(item).filter(({ group }) =>
    typeSet ? typeSet.has(group.type) : true,
  );
  const results = flat.map(({ group, question }) =>
    gradeQuestion(question, group.type, userAnswers[question.id]),
  );
  const score = results.filter((r) => r.isCorrect).length;
  const total = results.length;
  const accuracy = total > 0 ? Math.round((score / total) * 1000) / 10 : 0;

  return {
    score,
    total,
    accuracy,
    results,
  };
}
