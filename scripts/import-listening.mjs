#!/usr/bin/env node
/**
 * Universal importer for single-unit IELTS listening folders (containing *.html + audio.mp3)
 * into content/listening/<slug>/item.json + audio.mp3.
 *
 * Supports:
 *   1. Data-driven <script id="test-data" type="application/json"> templates
 *   2. CONFIG_DATA / CONFIG + questionsPage() / renderQuestions() templates
 *   3. ANSWER_KEY / ANSWERS + inline DOM (.group / .question-block) templates
 *   4. Fill-in-the-blank (notes, tables, form rows), single choice, multiple choice (checkbox),
 *      drag matching, matrix matching, and select matching.
 *
 * Usage:
 *   node scripts/import-listening.mjs "/Users/lin/Downloads/听力"
 *   node scripts/import-listening.mjs "/Users/lin/Downloads/听力" --only "Film club"
 *   node scripts/import-listening.mjs "/Users/lin/Downloads/听力" --limit 10
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function slugify(input) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&pound;/gi, "£")
    .replace(/&ndash;/gi, "-")
    .replace(/&mdash;/gi, "--");
}

function stripTags(html) {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function extractBalanced(src, startIndex, openCh = "{", closeCh = "}") {
  const openIdx = src.indexOf(openCh, startIndex);
  if (openIdx === -1) return null;
  let depth = 0;
  let inStr = null;
  let escaped = false;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      inStr = ch;
    } else if (ch === openCh) {
      depth++;
    } else if (ch === closeCh) {
      depth--;
      if (depth === 0) {
        return src.slice(openIdx, i + 1);
      }
    }
  }
  return null;
}

function evalJsLiteral(literal) {
  try {
    return vm.runInNewContext(`(${literal})`, {}, { timeout: 500 });
  } catch {
    return null;
  }
}

function extractBacktickAfter(src, startIdx) {
  const tickStart = src.indexOf("`", startIdx);
  if (tickStart === -1) return null;
  let i = tickStart + 1;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "`") {
      return src.slice(tickStart + 1, i);
    }
    i++;
  }
  return null;
}

function extractConfig(html) {
  const regex = /(?:const|let|var)\s+(CONFIG_DATA|CONFIG|ANSWER_KEY|ANSWERS)\s*=/g;
  const found = {};
  let match;
  while ((match = regex.exec(html)) !== null) {
    const varName = match[1];
    const literal = extractBalanced(html, match.index + match[0].length, "{", "}");
    if (!literal) continue;
    const obj = evalJsLiteral(literal);
    if (obj && typeof obj === "object") {
      found[varName] = obj;
    }
  }
  return found;
}

function flattenAnswerKey(answerKey) {
  const flat = new Map();
  if (!answerKey || typeof answerKey !== "object") return flat;

  const addEntry = (rawKey, val) => {
    const k = String(rawKey).trim().toLowerCase();
    flat.set(k, val);
    // Also register normalized aliases: "21" <-> "q21", "q27-28" <-> "q27_28", "group21" -> "q21"
    if (/^\d+$/.test(k)) flat.set(`q${k}`, val);
    if (/^q\d+$/.test(k)) flat.set(k.slice(1), val);
    if (k.includes("-")) flat.set(k.replace(/-/g, "_"), val);
    if (k.includes("_")) flat.set(k.replace(/_/g, "-"), val);
    const gm = /^group(\d+)$/.exec(k);
    if (gm) {
      flat.set(`q${gm[1]}`, val);
      flat.set(gm[1], val);
    }
  };

  for (const [k, v] of Object.entries(answerKey)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [subK, subV] of Object.entries(v)) {
        addEntry(subK, subV);
      }
    } else {
      addEntry(k, v);
    }
  }
  return flat;
}

function normalizeSrtTime(raw) {
  const m = /(\d{2}):(\d{2}):(\d{2})/.exec(raw);
  if (!m) return raw.trim();
  const hh = Number(m[1]);
  const mm = Number(m[2]) + hh * 60;
  return `${String(mm).padStart(2, "0")}:${m[3]}`;
}

function parseTranscriptFromHtml(html, configs) {
  // 1. CONFIG_DATA / CONFIG transcriptLines or rawTranscript
  const cfg = configs.CONFIG_DATA || configs.CONFIG;
  if (cfg && Array.isArray(cfg.transcriptLines)) {
    return parseTranscriptArray(cfg.transcriptLines);
  }
  if (cfg && Array.isArray(cfg.rawTranscript)) {
    return cfg.rawTranscript
      .map((line) => {
        const s = String(line);
        const highlights = extractAnswerHighlights(s);
        const text = stripTags(s);
        return text
          ? {
              start: "00:00",
              end: "00:00",
              text,
              ...(highlights.length > 0 ? { highlights } : {}),
            }
          : null;
      })
      .filter(Boolean);
  }

  // 2. const FULL_TRANSCRIPT = `...`
  const ftMatch = /(?:const|let|var)\s+FULL_TRANSCRIPT\s*=/.exec(html);
  if (ftMatch) {
    const rawHtml = extractBacktickAfter(html, ftMatch.index + ftMatch[0].length);
    if (rawHtml) {
      const lines = [];
      const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
      let pm;
      while ((pm = pRegex.exec(rawHtml)) !== null) {
        const inner = pm[1];
        const srtMatch = /(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*--&gt;?\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})|(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/i.exec(inner);
        let start = "00:00";
        let end = "00:00";
        let bodyHtml = inner;
        if (srtMatch) {
          start = normalizeSrtTime(srtMatch[1] || srtMatch[3]);
          end = normalizeSrtTime(srtMatch[2] || srtMatch[4]);
          bodyHtml = inner.replace(srtMatch[0], "");
        }
        const highlights = extractAnswerHighlights(bodyHtml);
        const text = stripTags(bodyHtml);
        if (text) {
          lines.push({
            start,
            end,
            text,
            ...(highlights.length > 0 ? { highlights } : {}),
          });
        }
      }
      if (lines.length > 0) return lines;
    }
  }

  // 3. const TRANSCRIPT_PARAGRAPHS = [...]
  const tpMatch = /(?:const|let|var)\s+TRANSCRIPT_PARAGRAPHS\s*=/.exec(html);
  if (tpMatch) {
    const arrLit = extractBalanced(html, tpMatch.index + tpMatch[0].length, "[", "]");
    const arr = arrLit ? evalJsLiteral(arrLit) : null;
    if (Array.isArray(arr)) {
      return arr
        .map((p) => {
          const s = String(p);
          const highlights = extractAnswerHighlights(s);
          const text = stripTags(s);
          return text
            ? {
                start: "00:00",
                end: "00:00",
                text,
                ...(highlights.length > 0 ? { highlights } : {}),
              }
            : null;
        })
        .filter(Boolean);
    }
  }

  // 4. Static transcript div in DOM (#transcript-content / #transcriptPane / .transcript-pane)
  const domMatch = /<div\b[^>]*(?:id=["'](?:transcript-content|transcriptPane|transcript)["']|class=["'][^"']*transcript[^"']*["'])[^>]*>([\s\S]*?)<\/div>/i.exec(
    html,
  );
  if (domMatch) {
    const lines = [];
    const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRegex.exec(domMatch[1])) !== null) {
      const highlights = extractAnswerHighlights(pm[1]);
      const text = stripTags(pm[1]);
      if (text) {
        lines.push({
          start: "00:00",
          end: "00:00",
          text,
          ...(highlights.length > 0 ? { highlights } : {}),
        });
      }
    }
    if (lines.length > 0) return lines;
  }

  return [];
}

function extractAnswerHighlights(htmlText) {
  const highlights = [];
  const hlRegex =
    /<span[^>]*class=['"][^'"]*(?:answer-highlight|hl-ans|key-highlight)[^'"]*['"][^>]*>([\s\S]*?)<\/span>/gi;
  let m;
  while ((m = hlRegex.exec(htmlText)) !== null) {
    const kw = stripTags(m[1]);
    if (kw && !/^\d{2}:\d{2}/.test(kw)) {
      highlights.push(kw);
    }
  }
  return highlights;
}

function parseTranscriptArray(rawLines) {
  if (!Array.isArray(rawLines)) return [];
  return rawLines
    .filter((line) => Array.isArray(line) && line.length >= 3)
    .map(([start, end, htmlText]) => {
      const highlights = extractAnswerHighlights(String(htmlText));
      return {
        start: String(start).trim(),
        end: String(end).trim(),
        text: stripTags(String(htmlText)),
        ...(highlights.length > 0 ? { highlights } : {}),
      };
    })
    .filter((line) => line.text.length > 0);
}

function extractQuestionsHtml(html) {
  // Priority 1: Scan all backtick template literals inside <script> blocks and pick the one containing question groups
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let bestTpl = null;
  let sm;
  while ((sm = scriptRegex.exec(html)) !== null) {
    const code = sm[1];
    let i = 0;
    while (i < code.length) {
      if (code[i] === "`") {
        let j = i + 1;
        while (j < code.length) {
          if (code[j] === "\\") {
            j += 2;
            continue;
          }
          if (code[j] === "`") break;
          j++;
        }
        const tpl = code.slice(i + 1, j);
        if (
          /class=["'][^"']*\b(?:group|question-group|question-block|section-box|notes-section)\b/i.test(tpl) &&
          /<(?:input|select|span[^>]*match-slot|span[^>]*flow-chart-slot)/i.test(tpl)
        ) {
          if (!bestTpl || tpl.length > bestTpl.length) {
            bestTpl = tpl;
          }
        }
        i = j + 1;
      } else {
        i++;
      }
    }
  }
  if (bestTpl) return bestTpl;

  // Priority 2: Static HTML inside <body> (strip <script> tags)
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  if (bodyMatch) {
    return bodyMatch[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  }
  return null;
}

function splitBalancedDivs(pageHtml, classRegex) {
  const results = [];
  const startRegex = new RegExp(`<div\\s+[^>]*class="[^"]*\\b(?:${classRegex})\\b[^"]*"[^>]*>`, "gi");
  let match;
  while ((match = startRegex.exec(pageHtml)) !== null) {
    let depth = 1;
    let pos = match.index + match[0].length;
    const tagRegex = /<\/?div\b[^>]*>/gi;
    tagRegex.lastIndex = pos;
    let tagMatch;
    let endPos = pageHtml.length;
    while ((tagMatch = tagRegex.exec(pageHtml)) !== null) {
      if (tagMatch[0].startsWith("</")) {
        depth--;
        if (depth === 0) {
          endPos = tagMatch.index;
          break;
        }
      } else {
        depth++;
      }
    }
    results.push({ openTag: match[0], inner: pageHtml.slice(pos, endPos) });
  }
  return results;
}

function resolveAnswer(answerMap, ...keys) {
  for (const raw of keys) {
    if (raw === undefined || raw === null) continue;
    const k = String(raw).trim().toLowerCase();
    if (answerMap.has(k)) return answerMap.get(k);
  }
  return undefined;
}

function formatAnswerValue(ans) {
  if (Array.isArray(ans)) {
    const clean = ans.map((v) => String(v).trim()).filter(Boolean);
    return clean.length === 1 ? clean[0] : clean;
  }
  return String(ans).trim();
}

function parseFillBlankGroup(groupHtml, groupIdx, title, instructions, answerMap) {
  const qIds = [];
  const replaced = groupHtml.replace(
    /<input\b[^>]*type=["']text["'][^>]*>|<input\b(?![^>]*type=)[^>]*class=["'][^"']*blank[^"']*["'][^>]*>/gi,
    (tag) => {
      const m =
        /name=["']q?(\d+)["']/i.exec(tag) ||
        /data-q(?:num)?=["'](\d+)["']/i.exec(tag) ||
        /id=["']q?(\d+)["']/i.exec(tag);
      if (!m) return "";
      const num = Number(m[1]);
      const id = `q${num}`;
      if (!qIds.some((x) => x.id === id)) {
        qIds.push({ id, number: num });
      }
      return `{{${id}}}`;
    },
  );

  let body = replaced
    .replace(/<h[234][^>]*>[\s\S]*?<\/h[234]>/i, "")
    .replace(/<div\s+class="[^"]*group-title[^"]*"[^>]*>[\s\S]*?<\/div>/i, "")
    .replace(/<(?:p|div)\s+class="[^"]*instructions?[^"]*"[^>]*>[\s\S]*?<\/(?:p|div)>/i, "");

  // Remove redundant bold question number directly before {{qN}}
  body = body.replace(
    /<(?:b|strong|span[^>]*class="[^"]*q-num[^"]*"[^>]*)>\s*\d+[.)]?\s*<\/(?:b|strong|span)>\s*(?=(?:[£$€¥])?\{\{q\d+\}\})/gi,
    "",
  );

  const bodyBlocks = [];
  // Match structured blocks: headings, paragraphs, lists, tables, and form/question rows
  const blockRegex =
    /<(h4|h5|p|ul|ol|table)\b[^>]*>[\s\S]*?<\/\1>|<div\b[^>]*class="[^"]*(?:form-row|note-row|q-row|item-row|question-item|sub-title|section-title|sub-bullet|fill-item)[^"]*"[^>]*>[\s\S]*?<\/div>/gi;
  let bm;
  while ((bm = blockRegex.exec(body)) !== null) {
    const full = bm[0];
    const tag = (bm[1] || "div").toLowerCase();
    if (tag === "h4" || tag === "h5" || /class="[^"]*(?:sub-title|section-title)[^"]*"/i.test(full)) {
      const t = stripTags(full);
      if (t) bodyBlocks.push({ kind: "heading", text: t });
    } else if (tag === "p" || tag === "div") {
      const t = stripTags(full);
      if (t) bodyBlocks.push({ kind: "paragraph", text: t });
    } else if (tag === "ul" || tag === "ol") {
      const items = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let lm;
      while ((lm = liRegex.exec(full)) !== null) {
        const parts = lm[1]
          .split(/<br\s*\/?>/gi)
          .map((seg) => stripTags(seg))
          .filter(Boolean);
        items.push(...parts);
      }
      if (items.length > 0) bodyBlocks.push({ kind: "bullets", items });
    } else if (tag === "table") {
      const headers = [];
      const rows = [];
      const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let tm;
      while ((tm = trRegex.exec(full)) !== null) {
        const ths = [...tm[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((x) =>
          stripTags(x[1]),
        );
        const tds = [...tm[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
          stripTags(x[1]),
        );
        if (ths.length > 0 && headers.length === 0) {
          headers.push(...ths);
        } else if (tds.length > 0) {
          rows.push(tds);
        }
      }
      if (rows.length > 0) {
        bodyBlocks.push({
          kind: "table",
          ...(headers.length > 0 ? { headers } : {}),
          rows,
        });
      }
    }
  }

  // Fallback: if inputs were inside plain <div> lines without form-row class, extract lines containing {{qN}}
  const allBlocksText = JSON.stringify(bodyBlocks);
  const missingFromBlocks = qIds.filter((q) => !allBlocksText.includes(`{{${q.id}}}`));
  if (missingFromBlocks.length > 0 && bodyBlocks.length === 0) {
    const plainLines = body
      .split(/<\/(?:div|p|li|tr)>|<br\s*\/?>/gi)
      .map((seg) => stripTags(seg))
      .filter((s) => s.length > 0);
    if (plainLines.length > 0) {
      bodyBlocks.push({ kind: "bullets", items: plainLines });
    }
  }

  const questions = qIds
    .sort((a, b) => a.number - b.number)
    .map(({ id, number }) => {
      const ans = resolveAnswer(answerMap, id, number);
      if (ans === undefined) return null;
      const formatted = formatAnswerValue(ans);
      if (Array.isArray(formatted)) {
        return {
          id,
          number,
          answer: formatted[0],
          acceptableAnswers: formatted.slice(1),
        };
      }
      return { id, number, answer: formatted };
    })
    .filter(Boolean);

  if (questions.length === 0) return null;

  return {
    id: `g${groupIdx + 1}`,
    title,
    instructions,
    type: "fill_blank",
    ...(bodyBlocks.length > 0 ? { bodyBlocks } : {}),
    questions,
  };
}

function stripSpoilerBadges(html) {
  return html.replace(/<span\b[^>]*class=["'][^"']*correct-ans-label[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, "");
}

function parseMultipleChoiceGroup(groupHtml, openTag, groupIdx, title, instructions, answerMap) {
  groupHtml = stripSpoilerBadges(groupHtml);
  // Group checkboxes by name attribute (e.g., name="q27_28" or name="group21")
  const optionsByName = new Map();
  const labelRegex = /<label\b[^>]*>([\s\S]*?)<\/label>/gi;
  let lm;
  while ((lm = labelRegex.exec(groupHtml)) !== null) {
    const inner = lm[1];
    const cbMatch = /<input\b[^>]*type=["']checkbox["'][^>]*>/i.exec(inner);
    if (!cbMatch) continue;
    const nameMatch = /name=["']([^"']+)["']/i.exec(cbMatch[0]);
    const valMatch = /value=["']([^"']+)["']/i.exec(cbMatch[0]);
    if (!nameMatch || !valMatch) continue;
    const name = nameMatch[1].trim();
    const key = valMatch[1].trim();
    const rawText = stripTags(inner.replace(cbMatch[0], ""));
    const cleanText = rawText.replace(new RegExp(`^${key}[.)\\s]+`, "i"), "").trim();
    if (!optionsByName.has(name)) optionsByName.set(name, []);
    optionsByName.get(name).push({ key, text: cleanText || key });
  }

  // Extract question prompts from <p> tags (excluding .instructions)
  const prompts = [];
  const pRegex = /<p\b(?![^>]*class="[^"]*instructions[^"]*")[^>]*>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = pRegex.exec(groupHtml)) !== null) {
    const txt = stripTags(pm[1]);
    if (txt && txt.length > 6) prompts.push(txt);
  }

  const questions = [];
  let promptIdx = 0;
  for (const [name, opts] of optionsByName.entries()) {
    const numMatch = /(\d+)/.exec(name);
    const num = numMatch ? Number(numMatch[1]) : 1;
    const openDataQ = /data-q=["']([^"']+)["']/i.exec(openTag)?.[1];
    const ans = resolveAnswer(
      answerMap,
      name,
      openDataQ ? `q${openDataQ}` : undefined,
      openDataQ,
      `q${num}`,
      num,
    );
    if (ans === undefined) continue;
    const ansArr = Array.isArray(ans)
      ? ans.map((v) => String(v).trim().toUpperCase())
      : String(ans)
          .split(/[\s,;&]+/)
          .map((v) => v.trim().toUpperCase())
          .filter(Boolean);
    if (ansArr.length === 0) continue;

    const promptText = prompts[promptIdx] || title;
    promptIdx++;

    questions.push({
      id: name.toLowerCase().replace(/[^a-z0-9_-]/g, "_"),
      number: num,
      prompt: promptText,
      options: opts,
      answer: ansArr,
    });
  }

  if (questions.length === 0) return null;

  return {
    id: `g${groupIdx + 1}`,
    title,
    instructions,
    type: "multiple_choice",
    questions: questions.sort((a, b) => a.number - b.number),
  };
}

function parseMatrixMatchingGroup(groupHtml, groupIdx, title, instructions, answerMap) {
  const options = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let pm;
  while ((pm = pRegex.exec(groupHtml)) !== null) {
    const txt = stripTags(pm[1]);
    const optMatch = /^([A-Z])\s+(.+)$/.exec(txt);
    if (optMatch && !/^Write\b/i.test(txt)) {
      options.push({ key: optMatch[1], text: optMatch[2].trim() });
    }
  }

  const questions = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let tm;
  while ((tm = trRegex.exec(groupHtml)) !== null) {
    const rowHtml = tm[1];
    if (!/type=["']radio["']/i.test(rowHtml)) continue;
    const radioMatch = /name=["']q?(\d+)["']/i.exec(rowHtml);
    if (!radioMatch) continue;
    const num = Number(radioMatch[1]);
    const id = `q${num}`;
    const ans = resolveAnswer(answerMap, id, num);
    if (ans === undefined) continue;

    const firstTd = /<td\b[^>]*>([\s\S]*?)<\/td>/i.exec(rowHtml);
    const prompt = firstTd
      ? stripTags(firstTd[1]).replace(new RegExp(`^${num}[.)\\s]+`), "").trim()
      : `Question ${num}`;

    if (options.length === 0) {
      const vals = [...rowHtml.matchAll(/value=["']([^"']+)["']/gi)].map((m) => m[1].trim());
      for (const v of vals) {
        if (!options.some((o) => o.key === v)) {
          options.push({ key: v, text: "" });
        }
      }
    }

    questions.push({
      id,
      number: num,
      prompt: prompt || `Question ${num}`,
      answer: formatAnswerValue(ans),
    });
  }

  if (questions.length === 0) return null;

  return {
    id: `g${groupIdx + 1}`,
    title,
    instructions,
    type: "matching",
    ...(options.length > 0 ? { options } : {}),
    questions: questions.sort((a, b) => a.number - b.number),
  };
}

function parseSingleChoiceGroup(groupHtml, groupIdx, title, instructions, answerMap) {
  groupHtml = stripSpoilerBadges(groupHtml);
  const optionsByQ = new Map();
  const labelRegex = /<label\b[^>]*>([\s\S]*?)<\/label>/gi;
  let lm;
  while ((lm = labelRegex.exec(groupHtml)) !== null) {
    const inner = lm[1];
    const radioMatch = /<input\b[^>]*type=["']radio["'][^>]*>/i.exec(inner);
    if (!radioMatch) continue;
    const nameMatch = /name=["'](?:q|group)?(\d+)["']/i.exec(radioMatch[0]);
    const valMatch = /value=["']([^"']+)["']/i.exec(radioMatch[0]);
    if (!nameMatch || !valMatch) continue;
    const num = Number(nameMatch[1]);
    const key = valMatch[1].trim();
    const rawText = stripTags(inner.replace(radioMatch[0], ""));
    const cleanText = rawText.replace(new RegExp(`^${key}[.)\\s]+`, "i"), "").trim();
    if (!optionsByQ.has(num)) optionsByQ.set(num, []);
    optionsByQ.get(num).push({ key, text: cleanText || key });
  }

  const promptByQ = new Map();
  const pRegex = /<(?:p|div)\b[^>]*>([\s\S]*?)<\/(?:p|div)>/gi;
  let pm;
  while ((pm = pRegex.exec(groupHtml)) !== null) {
    if (pm[1].includes("<input")) continue;
    const txt = stripTags(pm[1]);
    const m = /^(\d+)[.)]?\s+(.+)$/.exec(txt);
    if (m && !promptByQ.has(Number(m[1]))) {
      promptByQ.set(Number(m[1]), m[2].trim());
    }
  }

  const questions = [...optionsByQ.keys()]
    .sort((a, b) => a - b)
    .map((num) => {
      const id = `q${num}`;
      const ans = resolveAnswer(answerMap, id, num);
      if (ans === undefined) return null;
      return {
        id,
        number: num,
        prompt: promptByQ.get(num) ?? `Question ${num}`,
        options: optionsByQ.get(num),
        answer: formatAnswerValue(ans),
      };
    })
    .filter(Boolean);

  if (questions.length === 0) return null;

  return {
    id: `g${groupIdx + 1}`,
    title,
    instructions,
    type: "single_choice",
    questions,
  };
}

function parseMatchingGroup(groupHtml, groupIdx, title, instructions, answerMap) {
  const options = [];
  const optRegex =
    /<div\b[^>]*class="[^"]*drag-option[^"]*"[^>]*data-value=["']([^"']+)["'][^>]*>([\s\S]*?)<\/div>/gi;
  let om;
  while ((om = optRegex.exec(groupHtml)) !== null) {
    const key = om[1].trim();
    const text = stripTags(om[2]).replace(new RegExp(`^${key}[.)\\s]+`, "i"), "").trim();
    options.push({ key, text: text || key });
  }

  // Fallback for <select> matching groups
  if (options.length === 0) {
    const optListRegex = /<(?:p|li|div)\b[^>]*>([\s\S]*?)<\/(?:p|li|div)>/gi;
    let m;
    while ((m = optListRegex.exec(groupHtml)) !== null) {
      if (m[1].includes("<select") || m[1].includes("<input")) continue;
      const txt = stripTags(m[1]);
      const om2 = /^([A-H])[.)]?\s+(.+)$/.exec(txt);
      if (om2 && !options.some((o) => o.key === om2[1])) {
        options.push({ key: om2[1], text: om2[2].trim() });
      }
    }
  }

  const optionsTitleMatch =
    /<div\b[^>]*class="[^"]*matching-options[^"]*"[^>]*>[\s\S]*?<(?:strong|b|h5)>([\s\S]*?)<\/(?:strong|b|h5)>/i.exec(
      groupHtml,
    );
  const optionsTitle = optionsTitleMatch ? stripTags(optionsTitleMatch[1]) : undefined;

  const questions = [];
  const rowRegex = /<div\b[^>]*class="[^"]*match-row[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  let rm;
  while ((rm = rowRegex.exec(groupHtml)) !== null) {
    const rowInner = rm[1];
    const qMatch = /data-q=["'](\d+)["']/i.exec(rowInner);
    if (!qMatch) continue;
    const num = Number(qMatch[1]);
    const id = `q${num}`;
    const ans = resolveAnswer(answerMap, id, num);
    if (ans === undefined) continue;
    const prompt = stripTags(rowInner).replace(new RegExp(`^${num}[.)\\s]+`), "").trim();
    questions.push({
      id,
      number: num,
      prompt: prompt || `Question ${num}`,
      answer: formatAnswerValue(ans),
    });
  }

  // Fallback for flow-chart-slot / drop-slot with data-q="N"
  if (questions.length === 0) {
    const slotRegex = /<(?:span|div)\b[^>]*class="[^"]*(?:flow-chart-slot|drop-slot|map-slot|match-slot)[^"]*"[^>]*data-q=["'](\d+)["'][^>]*>/gi;
    let fm;
    while ((fm = slotRegex.exec(groupHtml)) !== null) {
      const num = Number(fm[1]);
      const id = `q${num}`;
      if (questions.some((q) => q.id === id)) continue;
      const ans = resolveAnswer(answerMap, id, num);
      if (ans === undefined) continue;
      // Extract brief context right before this slot
      const before = groupHtml.slice(Math.max(0, fm.index - 180), fm.index);
      const segments = before.split(/<br\s*\/?>|<\/?(?:div|p|li)[^>]*>/i).map(stripTags).filter(Boolean);
      const context = segments.slice(-2).join(" ").trim();
      questions.push({
        id,
        number: num,
        prompt: context ? `${context} [______]` : `Question ${num}`,
        answer: formatAnswerValue(ans),
      });
    }
  }

  // Fallback for <select name="qN">
  if (questions.length === 0 && /<select\b/i.test(groupHtml)) {
    const selRegex = /<select\b[^>]*name=["']q?(\d+)["'][^>]*>([\s\S]*?)<\/select>/gi;
    let sm;
    while ((sm = selRegex.exec(groupHtml)) !== null) {
      const num = Number(sm[1]);
      const id = `q${num}`;
      const ans = resolveAnswer(answerMap, id, num);
      if (ans === undefined) continue;
      if (options.length === 0) {
        for (const optM of sm[2].matchAll(/<option\b[^>]*value=["']([^"']+)["'][^>]*>([\s\S]*?)<\/option>/gi)) {
          const k = optM[1].trim();
          if (k && !options.some((o) => o.key === k)) {
            options.push({ key: k, text: stripTags(optM[2]) });
          }
        }
      }
      questions.push({
        id,
        number: num,
        prompt: `Question ${num}`,
        answer: formatAnswerValue(ans),
      });
    }
  }

  if (questions.length === 0) return null;

  return {
    id: `g${groupIdx + 1}`,
    title,
    instructions,
    type: "matching",
    ...(optionsTitle ? { optionsTitle } : {}),
    ...(options.length > 0 ? { options } : {}),
    questions: questions.sort((a, b) => a.number - b.number),
  };
}

function parseDataDrivenHtml(html, folderPath, folderName, audioFile) {
  const m = /<script[^>]*id=["']test-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!m) return null;
  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return null;
  }

  const partMatch = /\b(P[1-4])\b/i.exec(folderName);
  const part = partMatch ? partMatch[1].toUpperCase() : "P1";
  const cleanTitle = folderName
    .replace(/^\d+\.\s*/, "")
    .replace(/^P[1-4]\s*[-–]?\s*/i, "")
    .trim();
  const slug = slugify(`${part}-${cleanTitle}`) || slugify(folderName);

  const answerMap = flattenAnswerKey(data.answerKey || {});
  const questionGroups = [];

  for (let i = 0; i < (data.groups || []).length; i++) {
    const g = data.groups[i];
    const gTitle = g.title || `Questions Group ${i + 1}`;
    const gInst = g.instruction || g.instructions || "";

    if (g.type === "single" && Array.isArray(g.questions)) {
      const questions = g.questions
        .map((q) => {
          const num = Number(q.id);
          const id = `q${num}`;
          const ans = resolveAnswer(answerMap, id, num);
          if (ans === undefined) return null;
          return {
            id,
            number: num,
            prompt: q.text || `Question ${num}`,
            options: (q.options || []).map(([k, txt]) => ({
              key: String(k),
              text: String(txt),
            })),
            answer: formatAnswerValue(ans),
          };
        })
        .filter(Boolean);
      if (questions.length > 0) {
        questionGroups.push({
          id: `g${i + 1}`,
          title: gTitle,
          instructions: gInst,
          type: "single_choice",
          questions,
        });
      }
    } else if (g.type === "multiple" || g.type === "multi") {
      const rawQs = Array.isArray(g.questions) ? g.questions : [g];
      const questions = rawQs
        .map((q) => {
          const rawId = String(q.id || g.id || "");
          const num = Number((/\d+/.exec(rawId) || ["1"])[0]);
          const normKey = rawId.startsWith("q") ? rawId : `q${rawId}`;
          const ans = resolveAnswer(answerMap, normKey, rawId, `q${num}`);
          if (ans === undefined) return null;
          const ansArr = Array.isArray(ans) ? ans.map(String) : [String(ans)];
          return {
            id: normKey.toLowerCase().replace(/[^a-z0-9_-]/g, "_"),
            number: num,
            prompt: q.text || q.prompt || gTitle,
            options: (q.options || g.options || []).map(([k, txt]) => ({
              key: String(k),
              text: String(txt),
            })),
            answer: ansArr,
          };
        })
        .filter(Boolean);
      if (questions.length > 0) {
        questionGroups.push({
          id: `g${i + 1}`,
          title: gTitle,
          instructions: gInst,
          type: "multiple_choice",
          questions,
        });
      }
    } else if (g.type === "fill" || g.type === "notes" || g.type === "table" || g.type === "form") {
      // Collect fill blank questions from lines/rows/items/questions
      const qIds = [];
      const bodyBlocks = [];
      const replaceBlank = (str) =>
        String(str).replace(/\{\{q?(\d+)\}\}|\[(\d+)\]|___(\d+)___/g, (_, a, b, c) => {
          const num = Number(a || b || c);
          const id = `q${num}`;
          if (!qIds.some((x) => x.id === id)) qIds.push({ id, number: num });
          return `{{${id}}}`;
        });

      if (Array.isArray(g.sections)) {
        for (const sec of g.sections) {
          if (sec.heading || sec.title) {
            bodyBlocks.push({ kind: "heading", text: String(sec.heading || sec.title) });
          }
          if (Array.isArray(sec.items)) {
            bodyBlocks.push({
              kind: "bullets",
              items: sec.items.map((it) => replaceBlank(typeof it === "string" ? it : it.text || "")),
            });
          }
        }
      } else if (Array.isArray(g.rows)) {
        const rows = g.rows.map((row) =>
          (Array.isArray(row) ? row : Object.values(row)).map((c) => replaceBlank(c)),
        );
        bodyBlocks.push({
          kind: "table",
          ...(Array.isArray(g.headers) ? { headers: g.headers.map(String) } : {}),
          rows,
        });
      } else if (Array.isArray(g.items)) {
        bodyBlocks.push({
          kind: "bullets",
          items: g.items.map((it) => replaceBlank(typeof it === "string" ? it : it.text || "")),
        });
      } else if (Array.isArray(g.questions)) {
        for (const q of g.questions) {
          const num = Number(q.id);
          const id = `q${num}`;
          if (!qIds.some((x) => x.id === id)) qIds.push({ id, number: num });
        }
      }

      const questions = qIds
        .sort((a, b) => a.number - b.number)
        .map(({ id, number }) => {
          const ans = resolveAnswer(answerMap, id, number);
          if (ans === undefined) return null;
          const qObj = Array.isArray(g.questions)
            ? g.questions.find((x) => Number(x.id) === number)
            : null;
          return {
            id,
            number,
            ...(qObj?.text ? { prompt: String(qObj.text) } : {}),
            answer: formatAnswerValue(ans),
          };
        })
        .filter(Boolean);

      if (questions.length > 0) {
        questionGroups.push({
          id: `g${i + 1}`,
          title: gTitle,
          instructions: gInst,
          type: "fill_blank",
          ...(bodyBlocks.length > 0 ? { bodyBlocks } : {}),
          questions,
        });
      }
    } else if (g.type === "matching" || g.type === "map") {
      const options = (g.options || []).map((opt) =>
        Array.isArray(opt)
          ? { key: String(opt[0]), text: String(opt[1] ?? "") }
          : { key: String(opt.key || opt.value || opt), text: String(opt.text || "") },
      );
      const questions = (g.questions || g.items || [])
        .map((q) => {
          const num = Number(q.id || q.q);
          const id = `q${num}`;
          const ans = resolveAnswer(answerMap, id, num);
          if (ans === undefined) return null;
          return {
            id,
            number: num,
            prompt: String(q.text || q.label || `Question ${num}`),
            answer: formatAnswerValue(ans),
          };
        })
        .filter(Boolean);
      if (questions.length > 0) {
        questionGroups.push({
          id: `g${i + 1}`,
          title: gTitle,
          instructions: gInst,
          type: "matching",
          ...(options.length > 0 ? { options } : {}),
          questions,
        });
      }
    }
  }

  if (questionGroups.length === 0) return null;

  const tags = Array.from(
    new Set(
      questionGroups.map((g) => {
        if (g.type === "fill_blank") return "填空题";
        if (g.type === "single_choice") return "单选题";
        if (g.type === "multiple_choice") return "多选题";
        if (g.type === "matching") return "配对题";
        return g.type;
      }),
    ),
  );

  return {
    slug,
    audioSource: path.join(folderPath, audioFile),
    item: {
      id: slug,
      type: "listening",
      title: cleanTitle || folderName,
      part,
      source: folderName,
      tags,
      durationMinutes: 10,
      audio: "audio.mp3",
      transcript: parseTranscriptArray(data.transcriptLines || []),
      questionGroups,
    },
  };
}

function parseListeningFolder(folderPath, folderName) {
  const files = fs.readdirSync(folderPath);
  const htmlFile = files.find((f) => f.toLowerCase().endsWith(".html"));
  const audioFile = files.find((f) => f.toLowerCase().endsWith(".mp3"));
  if (!htmlFile || !audioFile) {
    return { error: "缺少 .html 或 .mp3 文件" };
  }

  const html = fs.readFileSync(path.join(folderPath, htmlFile), "utf-8");

  // Strategy 1: Data-driven JSON script (#test-data)
  if (html.includes('id="test-data"')) {
    const dataDriven = parseDataDrivenHtml(html, folderPath, folderName, audioFile);
    if (dataDriven) return dataDriven;
  }

  // Strategy 2: JS Config + Template or Static DOM
  const configs = extractConfig(html);
  const rawAnswerSource =
    configs.CONFIG_DATA?.answerKey ||
    configs.CONFIG_DATA?.answers ||
    configs.CONFIG?.answerKey ||
    configs.CONFIG?.answers ||
    configs.ANSWER_KEY ||
    configs.ANSWERS;

  if (!rawAnswerSource) {
    return { error: "未提取到答案配置 (CONFIG_DATA / CONFIG / ANSWER_KEY / ANSWERS)" };
  }

  const pageHtml = extractQuestionsHtml(html);
  if (!pageHtml) {
    return { error: "未提取到题目 HTML 区域" };
  }

  const partMatch = /\b(P[1-4])\b/i.exec(folderName);
  const part = partMatch ? partMatch[1].toUpperCase() : "P1";
  const cleanTitle = folderName
    .replace(/^\d+\.\s*/, "")
    .replace(/^P[1-4]\s*[-–]?\s*/i, "")
    .trim();
  const slug = slugify(`${part}-${cleanTitle}`) || slugify(folderName);

  const answerMap = flattenAnswerKey(rawAnswerSource);

  let groupContainers = splitBalancedDivs(
    pageHtml,
    "group|question-group|question-block|section-box|notes-section",
  );
  if (groupContainers.length === 0) {
    // Fallback: treat entire questions area as one group
    groupContainers = [{ openTag: "<div>", inner: pageHtml }];
  }

  const questionGroups = [];

  for (let i = 0; i < groupContainers.length; i++) {
    const { openTag, inner: gHtml } = groupContainers[i];
    const hMatch =
      /<(?:h[234]|strong)[^>]*>([\s\S]*?)<\/(?:h[234]|strong)>/i.exec(gHtml) ||
      /<div\b[^>]*class="[^"]*group-title[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(gHtml);
    const title = hMatch ? stripTags(hMatch[1]) : `Questions Group ${i + 1}`;
    const instMatch =
      /<(?:p|div)\s+class="[^"]*instructions?[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div)>/i.exec(gHtml);
    const instructions = instMatch ? stripTags(instMatch[1]) : "";

    let parsedGroup = null;
    if (
      /class="[^"]*(?:match-slot|flow-chart-slot|drop-slot|map-slot)/i.test(gHtml) ||
      /<select\b[^>]*name=["']q?\d+["']/i.test(gHtml)
    ) {
      parsedGroup = parseMatchingGroup(gHtml, i, title, instructions, answerMap);
    } else if (/type=["']checkbox["']/i.test(gHtml)) {
      parsedGroup = parseMultipleChoiceGroup(gHtml, openTag, i, title, instructions, answerMap);
    } else if (/type=["']radio["']/i.test(gHtml) && /<table\b/i.test(gHtml)) {
      parsedGroup = parseMatrixMatchingGroup(gHtml, i, title, instructions, answerMap);
    } else if (/type=["']radio["']/i.test(gHtml)) {
      parsedGroup = parseSingleChoiceGroup(gHtml, i, title, instructions, answerMap);
    } else if (/type=["']text["']/i.test(gHtml) || /class=["'][^"']*blank[^"']*["']/i.test(gHtml)) {
      parsedGroup = parseFillBlankGroup(gHtml, i, title, instructions, answerMap);
    }

    if (parsedGroup) {
      questionGroups.push(parsedGroup);
    }
  }

  if (questionGroups.length === 0) {
    // Fallback for dynamic fields-array form templates (e.g., const fields = [{ id: 'q1', label: '...', suffix: '...' }])
    const fieldsMatch = /(?:const|let|var)\s+fields\s*=/.exec(html);
    if (fieldsMatch) {
      const arrLit = extractBalanced(html, fieldsMatch.index + fieldsMatch[0].length, "[", "]");
      const fieldsArr = arrLit ? evalJsLiteral(arrLit) : null;
      if (Array.isArray(fieldsArr) && fieldsArr.length > 0) {
        const items = [];
        const questions = [];
        fieldsArr.forEach((f, idx) => {
          const numMatch = /(\d+)/.exec(String(f.id ?? idx + 1));
          const num = numMatch ? Number(numMatch[1]) : idx + 1;
          const id = `q${num}`;
          const ans = resolveAnswer(answerMap, f.id, id, num);
          if (ans === undefined) return;
          const line = `${f.label ?? ""} {{${id}}} ${f.suffix ?? ""}`.replace(/\s+/g, " ").trim();
          items.push(line);
          questions.push({ id, number: num, answer: formatAnswerValue(ans) });
        });
        if (questions.length > 0) {
          questionGroups.push({
            id: "g1",
            title: `Questions 1-${questions.length}`,
            instructions: "Complete the form below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.",
            type: "fill_blank",
            bodyBlocks: [{ kind: "bullets", items }],
            questions,
          });
        }
      }
    }
  }

  if (questionGroups.length === 0) {
    return { error: "未能从题目 HTML 中解析出有效题组" };
  }

  // Deduplicate identical question ids across nested groups if any
  const seenQ = new Set();
  const dedupedGroups = [];
  for (const g of questionGroups) {
    const kept = g.questions.filter((q) => {
      if (seenQ.has(q.id)) return false;
      seenQ.add(q.id);
      return true;
    });
    if (kept.length > 0) {
      dedupedGroups.push({ ...g, questions: kept });
    }
  }

  const tags = Array.from(
    new Set(
      dedupedGroups.map((g) => {
        if (g.type === "fill_blank") return "填空题";
        if (g.type === "single_choice") return "单选题";
        if (g.type === "multiple_choice") return "多选题";
        if (g.type === "matching") return "配对题";
        return g.type;
      }),
    ),
  );

  return {
    slug,
    audioSource: path.join(folderPath, audioFile),
    item: {
      id: slug,
      type: "listening",
      title: cleanTitle || folderName,
      part,
      source: folderName,
      tags,
      durationMinutes: 10,
      audio: "audio.mp3",
      transcript: parseTranscriptFromHtml(html, configs),
      questionGroups: dedupedGroups,
    },
  };
}

function detectFrequencyFromPath(folderPath) {
  const segments = folderPath.split(path.sep);
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (trimmed === "高频") return "high";
    if (trimmed === "次高频" || trimmed === "中频") return "medium";
    if (trimmed === "非高频" || trimmed === "低频") return "low";
  }
  return undefined;
}

function collectListeningUnitFolders(rootDir) {
  const results = [];
  const walk = (dir) => {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith("."))
      .sort((a, b) => a.name.localeCompare(b.name));

    const hasHtml = entries.some((e) => e.isFile() && e.name.toLowerCase().endsWith(".html"));
    const hasMp3 = entries.some((e) => e.isFile() && e.name.toLowerCase().endsWith(".mp3"));
    if (hasHtml && hasMp3 && dir !== rootDir) {
      results.push({
        folderPath: dir,
        folderName: path.basename(dir),
        frequency: detectFrequencyFromPath(dir),
      });
      return;
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name));
      }
    }
  };
  walk(rootDir);
  return results;
}

function loadExistingListeningIndex(targetRoot) {
  const existingSlugs = new Set();
  const existingTitleKeys = new Set();
  if (!fs.existsSync(targetRoot)) {
    return { existingSlugs, existingTitleKeys };
  }
  for (const entry of fs.readdirSync(targetRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    existingSlugs.add(entry.name);
    const itemPath = path.join(targetRoot, entry.name, "item.json");
    if (!fs.existsSync(itemPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(itemPath, "utf-8"));
      if (parsed?.part && parsed?.title) {
        existingTitleKeys.add(`${String(parsed.part).toUpperCase()}::${slugify(String(parsed.title))}`);
      }
    } catch {
      // ignore malformed existing file
    }
  }
  return { existingSlugs, existingTitleKeys };
}

function main() {
  const args = process.argv.slice(2);
  const sourceDir = args.find((a) => !a.startsWith("--"));
  if (!sourceDir) {
    console.error(
      "Usage: node scripts/import-listening.mjs <source-dir> [--only <keyword>] [--limit <n>] [--skip-existing]",
    );
    process.exit(1);
  }

  const onlyIdx = args.indexOf("--only");
  const onlyKeyword = onlyIdx !== -1 ? args[onlyIdx + 1]?.toLowerCase() : null;
  const limitIdx = args.indexOf("--limit");
  const limit = limitIdx !== -1 ? Number(args[limitIdx + 1]) : Infinity;
  const skipExisting = args.includes("--skip-existing");

  const targetRoot = path.resolve(process.cwd(), "content", "listening");
  fs.mkdirSync(targetRoot, { recursive: true });

  const { existingSlugs, existingTitleKeys } = loadExistingListeningIndex(targetRoot);
  const unitFolders = collectListeningUnitFolders(sourceDir);

  let imported = 0;
  let duplicateSkipped = 0;
  let failed = 0;
  const failures = [];
  const lowCount = [];

  for (const unit of unitFolders) {
    if (onlyKeyword && !unit.folderName.toLowerCase().includes(onlyKeyword)) continue;
    if (imported >= limit) break;

    const result = parseListeningFolder(unit.folderPath, unit.folderName);
    if (result.error) {
      failed++;
      failures.push({ folder: unit.folderName, reason: result.error });
      continue;
    }

    const titleKey = `${String(result.item.part).toUpperCase()}::${slugify(String(result.item.title))}`;
    if (skipExisting && (existingSlugs.has(result.slug) || existingTitleKeys.has(titleKey))) {
      duplicateSkipped++;
      continue;
    }

    if (unit.frequency && !result.item.frequency) {
      result.item.frequency = unit.frequency;
    }

    const qCount = result.item.questionGroups.reduce((s, g) => s + g.questions.length, 0);
    if (qCount < 8) {
      lowCount.push({ folder: unit.folderName, slug: result.slug, qCount });
    }

    const outDir = path.join(targetRoot, result.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, "item.json"),
      JSON.stringify(result.item, null, 2),
      "utf-8",
    );
    fs.copyFileSync(result.audioSource, path.join(outDir, "audio.mp3"));
    existingSlugs.add(result.slug);
    existingTitleKeys.add(titleKey);
    imported++;
  }

  console.log(
    `\nDone: discovered=${unitFolders.length}, imported=${imported}, duplicateSkipped=${duplicateSkipped}, failed=${failed}`,
  );
  if (failures.length > 0) {
    console.log("Failed details:");
    for (const f of failures) {
      console.log(`  - ${f.folder}: ${f.reason}`);
    }
  }
  if (lowCount.length > 0) {
    console.log(
      `Items with <8 question entries (may include multi-choice pairs, check if any missed): ${lowCount.length}`,
    );
    for (const x of lowCount) {
      console.log(`  * ${x.folder} -> ${x.slug} (${x.qCount} entries)`);
    }
  }
}

main();
