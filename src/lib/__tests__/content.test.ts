import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getPracticeItem,
  listPracticeItems,
  parseTimestampToSeconds,
  resolveSafeMediaPath,
} from "../content";

describe("content loader & security boundaries", () => {
  let tmpDir: string;
  const prevEnv = process.env.IELTS_CONTENT_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ielts-content-test-"));
    process.env.IELTS_CONTENT_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevEnv === undefined) {
      delete process.env.IELTS_CONTENT_DIR;
    } else {
      process.env.IELTS_CONTENT_DIR = prevEnv;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("blocks path traversal in resolveSafeMediaPath", () => {
    expect(resolveSafeMediaPath("listening", "../etc", ["passwd"])).toBeNull();
    expect(resolveSafeMediaPath("listening", "unit-1", ["..", "secret.txt"])).toBeNull();
    expect(resolveSafeMediaPath("listening", "unit-1", ["a/b.mp3"])).toBeNull();
    expect(resolveSafeMediaPath("reading", "unit-1", [])).toBeNull();

    const ok = resolveSafeMediaPath("listening", "unit-1", ["audio.mp3"]);
    expect(ok).toBe(path.resolve(tmpDir, "listening", "unit-1", "audio.mp3"));
  });

  it("discovers single-file reading, folder reading, listening with audio, and reports broken items", () => {
    fs.mkdirSync(path.join(tmpDir, "reading", "folder-reading"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "listening", "unit-good"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "listening", "unit-no-audio"), { recursive: true });

    const validReading = {
      id: "single-reading",
      type: "reading",
      title: "Single File Reading",
      part: "P1",
      passage: {
        title: "P",
        paragraphs: [
          { label: "A", text: "Hello world.", translationZh: "你好，世界。" },
        ],
      },
      questionGroups: [
        {
          id: "g1",
          title: "Q1",
          type: "fill_blank",
          questions: [{ id: "q1", number: 1, answer: "world" }],
        },
      ],
    };

    fs.writeFileSync(
      path.join(tmpDir, "reading", "single-reading.json"),
      JSON.stringify(validReading),
    );
    fs.writeFileSync(
      path.join(tmpDir, "reading", "folder-reading", "item.json"),
      JSON.stringify({ ...validReading, id: "folder-reading", title: "Folder Reading" }),
    );
    fs.writeFileSync(path.join(tmpDir, "reading", "broken.json"), "{ not valid json");

    const validListening = {
      id: "unit-good",
      type: "listening",
      title: "Good Listening",
      part: "P1",
      audio: "audio.mp3",
      transcript: [{ start: "00:00", end: "00:05", text: "Hello." }],
      questionGroups: [
        {
          id: "g1",
          title: "Q1",
          type: "fill_blank",
          questions: [{ id: "q1", number: 1, answer: "hello" }],
        },
      ],
    };

    fs.writeFileSync(
      path.join(tmpDir, "listening", "unit-good", "item.json"),
      JSON.stringify(validListening),
    );
    fs.writeFileSync(path.join(tmpDir, "listening", "unit-good", "audio.mp3"), "fake-mp3");

    fs.writeFileSync(
      path.join(tmpDir, "listening", "unit-no-audio", "item.json"),
      JSON.stringify({ ...validListening, id: "unit-no-audio" }),
    );

    const { items, errors } = listPracticeItems();
    expect(items.map((i) => i.slug).sort()).toEqual([
      "folder-reading",
      "single-reading",
      "unit-good",
    ]);
    expect(errors.length).toBe(2);
    expect(errors.some((e) => e.message.includes("JSON"))).toBe(true);
    expect(errors.some((e) => e.message.includes("缺少音频文件"))).toBe(true);

    const loaded = getPracticeItem("reading", "single-reading");
    expect(loaded?.item.title).toBe("Single File Reading");
    expect(getPracticeItem("reading", "../outside")).toBeNull();
  });

  it("parses MM:SS and HH:MM:SS timestamps safely", () => {
    expect(parseTimestampToSeconds("02:15")).toBe(135);
    expect(parseTimestampToSeconds("01:02:03")).toBe(3723);
    expect(parseTimestampToSeconds("invalid")).toBe(0);
  });
});
