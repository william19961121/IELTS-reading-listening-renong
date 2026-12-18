import fs from "node:fs";
import path from "node:path";
import {
  getAllQuestions,
  ListeningItemSchema,
  ReadingItemSchema,
  type ContentValidationError,
  type ItemType,
  type ListeningItem,
  type PracticeItem,
  type PracticeItemSummary,
  type ReadingItem,
} from "./schema";

const SAFE_SLUG_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-_]*$/;

export function getContentRoot(): string {
  if (process.env.IELTS_CONTENT_DIR) {
    return path.resolve(process.env.IELTS_CONTENT_DIR);
  }
  return path.resolve(process.cwd(), "content");
}

export function isValidSlug(slug: string): boolean {
  return SAFE_SLUG_PATTERN.test(slug);
}

/**
 * Resolve a media file path strictly within content/<type>/<slug>/
 * Returns null if any path traversal or boundary violation is detected.
 */
export function resolveSafeMediaPath(
  type: ItemType,
  slug: string,
  relativeSegments: string[],
): string | null {
  if ((type !== "reading" && type !== "listening") || !isValidSlug(slug)) {
    return null;
  }
  if (relativeSegments.length === 0) {
    return null;
  }
  for (const seg of relativeSegments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\") || seg.includes("\0")) {
      return null;
    }
  }

  const baseDir = path.resolve(getContentRoot(), type, slug);
  const targetPath = path.resolve(baseDir, ...relativeSegments);

  if (targetPath !== baseDir && !targetPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return targetPath;
}

function summarizeItem(item: PracticeItem, slug: string): PracticeItemSummary {
  const questionTypes = Array.from(new Set(item.questionGroups.map((g) => g.type)));
  const questionGroupsSummary = item.questionGroups.map((g) => ({
    id: g.id,
    title: g.title,
    type: g.type,
    questionCount: g.questions.length,
  }));

  return {
    id: item.id,
    slug,
    type: item.type,
    title: item.title,
    titleZh: item.titleZh,
    part: item.part,
    source: item.source,
    difficulty: item.difficulty,
    difficultyScore: item.difficultyScore,
    frequency: item.frequency,
    tags: item.tags,
    questionTypes,
    questionGroupsSummary,
    durationMinutes: item.durationMinutes,
    questionCount: getAllQuestions(item).length,
    hasTranscript: item.type === "listening" && item.transcript.length > 0,
    isSample: slug.startsWith("sample-"),
  };
}

function loadJsonFile<T>(
  filePath: string,
  type: ItemType,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } } },
): { data?: T; error?: ContentValidationError } {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, "utf-8");
  } catch (err) {
    return {
      error: {
        filePath,
        type,
        message: `无法读取文件: ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      error: {
        filePath,
        type,
        message: `JSON 格式错误: ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const detail = result.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.map(String).join(".") || "root"}: ${i.message}`)
      .join("; ");
    return {
      error: {
        filePath,
        type,
        message: `Schema 校验失败: ${detail}`,
      },
    };
  }

  return { data: result.data };
}

export function listPracticeItems(): {
  items: PracticeItemSummary[];
  errors: ContentValidationError[];
} {
  const root = getContentRoot();
  const items: PracticeItemSummary[] = [];
  const errors: ContentValidationError[] = [];

  // 1. Scan reading: supports both content/reading/<slug>.json and content/reading/<slug>/item.json
  const readingDir = path.join(root, "reading");
  if (fs.existsSync(readingDir)) {
    const entries = fs.readdirSync(readingDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isFile() && entry.name.endsWith(".json")) {
        const slug = entry.name.slice(0, -5);
        const filePath = path.join(readingDir, entry.name);
        if (!isValidSlug(slug)) {
          errors.push({ filePath, type: "reading", message: `文件名 slug 非法: ${slug}` });
          continue;
        }
        const loaded = loadJsonFile<ReadingItem>(filePath, "reading", ReadingItemSchema);
        if (loaded.data) {
          items.push(summarizeItem(loaded.data, slug));
        } else if (loaded.error) {
          errors.push(loaded.error);
        }
      } else if (entry.isDirectory()) {
        const slug = entry.name;
        const filePath = path.join(readingDir, slug, "item.json");
        if (!fs.existsSync(filePath)) continue;
        if (!isValidSlug(slug)) {
          errors.push({ filePath, type: "reading", message: `目录名 slug 非法: ${slug}` });
          continue;
        }
        const loaded = loadJsonFile<ReadingItem>(filePath, "reading", ReadingItemSchema);
        if (loaded.data) {
          items.push(summarizeItem(loaded.data, slug));
        } else if (loaded.error) {
          errors.push(loaded.error);
        }
      }
    }
  }

  // 2. Scan listening: content/listening/<slug>/item.json + audio file check
  const listeningDir = path.join(root, "listening");
  if (fs.existsSync(listeningDir)) {
    const entries = fs.readdirSync(listeningDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".") || !entry.isDirectory()) continue;
      const slug = entry.name;
      const filePath = path.join(listeningDir, slug, "item.json");
      if (!fs.existsSync(filePath)) continue;
      if (!isValidSlug(slug)) {
        errors.push({ filePath, type: "listening", message: `目录名 slug 非法: ${slug}` });
        continue;
      }
      const loaded = loadJsonFile<ListeningItem>(filePath, "listening", ListeningItemSchema);
      if (loaded.data) {
        const audioPath = resolveSafeMediaPath("listening", slug, loaded.data.audio.split("/"));
        if (!audioPath || !fs.existsSync(/* turbopackIgnore: true */ audioPath)) {
          errors.push({
            filePath,
            type: "listening",
            message: `缺少音频文件: ${loaded.data.audio}`,
          });
          continue;
        }
        items.push(summarizeItem(loaded.data, slug));
      } else if (loaded.error) {
        errors.push(loaded.error);
      }
    }
  }

  items.sort((a, b) => {
    if (a.isSample !== b.isSample) return a.isSample ? 1 : -1;
    if (a.part !== b.part) return a.part.localeCompare(b.part);
    return a.title.localeCompare(b.title);
  });

  return { items, errors };
}

export function getPracticeItem(
  type: ItemType,
  slug: string,
): { item: PracticeItem; slug: string; mediaBaseUrl: string } | null {
  if (!isValidSlug(slug)) return null;
  const root = getContentRoot();

  if (type === "reading") {
    const singleFile = path.join(root, "reading", `${slug}.json`);
    const dirFile = path.join(root, "reading", slug, "item.json");
    const target = fs.existsSync(singleFile)
      ? singleFile
      : fs.existsSync(dirFile)
        ? dirFile
        : null;
    if (!target) return null;
    const loaded = loadJsonFile<ReadingItem>(target, "reading", ReadingItemSchema);
    if (!loaded.data) return null;
    return {
      item: loaded.data,
      slug,
      mediaBaseUrl: `/api/media/reading/${encodeURIComponent(slug)}`,
    };
  }

  const dirFile = path.join(root, "listening", slug, "item.json");
  if (!fs.existsSync(dirFile)) return null;
  const loaded = loadJsonFile<ListeningItem>(dirFile, "listening", ListeningItemSchema);
  if (!loaded.data) return null;
  return {
    item: loaded.data,
    slug,
    mediaBaseUrl: `/api/media/listening/${encodeURIComponent(slug)}`,
  };
}

export function parseTimestampToSeconds(ts: string): number {
  const parts = ts
    .trim()
    .split(":")
    .map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}
