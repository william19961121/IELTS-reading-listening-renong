#!/usr/bin/env node
/**
 * Validate one or all reading JSON files in content/reading/ against project schema rules.
 * Usage:
 *   node scripts/validate-reading.mjs content/reading/p1-a-brief-history-of-tea.json
 *   node scripts/validate-reading.mjs --all
 */

import fs from "node:fs";
import path from "node:path";

const VALID_PARTS = new Set(["P1", "P2", "P3"]);
const VALID_QTYPES = new Set([
  "fill_blank",
  "single_choice",
  "multiple_choice",
  "tfng",
  "ynng",
  "matching",
  "heading_matching",
]);
const SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9-_]*$/;

function validateFile(filePath) {
  const errors = [];
  let data;
  try {
    data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    return [`JSON 解析失败: ${e.message}`];
  }

  const expectedSlug = path.basename(filePath, ".json");
  if (!data || typeof data !== "object") return ["根节点必须是对象"];
  if (!SLUG_RE.test(String(data.id || ""))) errors.push(`id 非法: ${data.id}`);
  if (data.id !== expectedSlug) errors.push(`id (${data.id}) 与文件名 (${expectedSlug}) 不一致`);
  if (data.type !== "reading") errors.push(`type 必须为 "reading"`);
  if (!VALID_PARTS.has(data.part)) errors.push(`part 必须为 P1/P2/P3，当前: ${data.part}`);
  if (!data.title || typeof data.title !== "string") errors.push("缺少 title");

  if (!data.passage || typeof data.passage !== "object") {
    errors.push("缺少 passage");
  } else {
    if (!data.passage.title) errors.push("缺少 passage.title");
    if (!Array.isArray(data.passage.paragraphs) || data.passage.paragraphs.length === 0) {
      errors.push("passage.paragraphs 不能为空");
    } else {
      data.passage.paragraphs.forEach((p, idx) => {
        if (!p.text || typeof p.text !== "string" || !p.text.trim()) {
          errors.push(`段落 ${idx + 1} 缺少 text`);
        }
        if (!p.translationZh || typeof p.translationZh !== "string" || !p.translationZh.trim()) {
          errors.push(`段落 ${idx + 1} 缺少 translationZh`);
        }
      });
    }
  }

  if (!Array.isArray(data.questionGroups) || data.questionGroups.length === 0) {
    errors.push("questionGroups 不能为空");
  } else {
    const seenQIds = new Set();
    for (const [gi, g] of data.questionGroups.entries()) {
      if (!g.id) errors.push(`题组 ${gi + 1} 缺少 id`);
      if (!g.title) errors.push(`题组 ${gi + 1} 缺少 title`);
      if (!VALID_QTYPES.has(g.type)) errors.push(`题组 ${gi + 1} 非法 type: ${g.type}`);
      if (!Array.isArray(g.questions) || g.questions.length === 0) {
        errors.push(`题组 ${gi + 1} questions 不能为空`);
        continue;
      }

      if (g.type === "fill_blank" && Array.isArray(g.bodyBlocks)) {
        const blocksStr = JSON.stringify(g.bodyBlocks);
        for (const q of g.questions) {
          if (!blocksStr.includes(`{{${q.id}}}`)) {
            errors.push(`填空题组 ${g.id} 的 bodyBlocks 缺少占位符 {{${q.id}}}`);
          }
        }
      }

      for (const q of g.questions) {
        if (!q.id || typeof q.id !== "string") {
          errors.push(`题组 ${g.id} 存在缺少 id 的题目`);
        } else if (seenQIds.has(q.id)) {
          errors.push(`重复题号 id: ${q.id}`);
        } else {
          seenQIds.add(q.id);
        }
        if (!Number.isInteger(q.number) || q.number <= 0) {
          errors.push(`题目 ${q.id} number 必须为正整数`);
        }
        const hasAns =
          (typeof q.answer === "string" && q.answer.trim().length > 0) ||
          (Array.isArray(q.answer) && q.answer.length > 0 && q.answer.every((a) => typeof a === "string" && a.trim().length > 0));
        if (!hasAns) {
          errors.push(`题目 ${q.id} 缺少有效 answer`);
        }
        if (g.type === "single_choice" || g.type === "multiple_choice") {
          const opts = q.options ?? g.options;
          if (!Array.isArray(opts) || opts.length < 2) {
            errors.push(`选择题 ${q.id} 缺少 options`);
          }
        }
        if (g.type === "matching" || g.type === "heading_matching") {
          const opts = q.options ?? g.options;
          if (!Array.isArray(opts) || opts.length < 2) {
            errors.push(`配对题 ${q.id} 缺少 options`);
          }
        }
      }
    }
  }

  return errors;
}

function main() {
  const args = process.argv.slice(2);
  let files = [];
  if (args.includes("--all")) {
    const dir = path.resolve(process.cwd(), "content", "reading");
    files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => path.join(dir, f));
  } else {
    files = args.map((a) => path.resolve(a));
  }

  if (files.length === 0) {
    console.error("Usage: node scripts/validate-reading.mjs <file.json...> | --all");
    process.exit(1);
  }

  let failed = 0;
  for (const f of files) {
    const errs = validateFile(f);
    if (errs.length > 0) {
      failed++;
      console.error(`[FAIL] ${path.basename(f)}:`);
      for (const e of errs) console.error(`  - ${e}`);
    } else if (!args.includes("--all")) {
      console.log(`[OK] ${path.basename(f)}`);
    }
  }

  if (args.includes("--all")) {
    console.log(`Validated ${files.length} reading files: passed=${files.length - failed}, failed=${failed}`);
  }
  if (failed > 0) process.exit(1);
}

main();
