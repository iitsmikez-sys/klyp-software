import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as clipExtras from "../lib/clip-extras.ts";

const nativeRequire = createRequire(import.meta.url);
const source = await readFile(new URL("../lib/analyze-pipeline.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;

function pipelineHarness({ denyBudget = false } = {}) {
  const calls = { download: 0, transcription: 0, ai: 0 };
  let providerSubmissions = 0;
  let submittedOptions = null;
  const provider = class {
    constructor() { calls.transcription++; this.transcripts = { transcribe: async (options) => { providerSubmissions++; submittedOptions = options; return { status: "completed", words: [{ text: "hello", start: 0, end: 500 }], audio_duration: 10 }; } }; }
  };
  const modules = {
    "@/lib/clip-extras": clipExtras,
    "@anthropic-ai/sdk": class { constructor() { calls.ai++; } },
    "@anthropic-ai/sdk/helpers/zod": { zodOutputFormat: () => ({}) },
    "@/lib/anthropic-rate-limits": { logAnthropicRateLimits: () => {} },
    assemblyai: { AssemblyAI: provider },
    "@/lib/language-hint": { isMostlyEnglish: () => true, languageSection: () => '' },
    "@/lib/loud-moments": { detectLoudMoments: async () => [], readLoudSamples: async () => [], formatLoudMomentsForPrompt: () => '', isQuietStream: () => false },
    "@/lib/best-window": { bestWindowStart: () => 0 },
    "@/lib/clips": { DEFAULT_CONTENT_TYPE: "gaming", CLIP_TYPES_BY_CONTENT: { gaming: [] } },
    "@/lib/bin": { run: async () => { calls.download++; }, runCapture: async () => "10", runYtDlpWithRetry: async () => { calls.download++; }, resolveBin: () => "ffmpeg", FFMPEG_THREADS: 1, ffmpegLocationArgs: () => [], ytDlpThreadCapArgs: () => [] },
    "@/lib/twitch-chat": { twitchVideoId: () => null, detectChatSpikes: async () => null },
    "@/lib/vision-validation": { validateFinalistVisuals: async (clips) => clips },
    "@/lib/anthropic-credit": { anthropicCreditGate: { assertAvailable: () => {} } },
    "@/lib/provider-cost": { recordProviderUsage: () => {} },
    "@/lib/vod-candidates": { reviewClipBatch: (clips) => ({ ready: clips, flagged: [] }) },
    "@/lib/clip-boundaries": { reviewClipBatch: (clips) => ({ ready: clips, flagged: [] }) },
    "@/lib/clip-cut-snap": { trimClipBatch: (clips) => clips },
    "@/lib/clip-rescue": { deliverableClips: (review) => review.ready },
    "./clip-rescue": { deliverableClips: (review) => review.ready },
    "@/lib/format-transcript": { formatTranscript: (words) => words.map((word) => word.text).join(" ") },
    "@/lib/discovery-pool": { discoveryPoolSize: () => 10 },
    "@/lib/analysis-result-cache": { createResultCache: () => null, resultCacheKey: () => "cache", selectReviewedCachedClips: () => ({ clips: [], flagged: [], readyCount: 0 }) },
    "@/lib/vod-budget": { reviewProcessingBudget: () => ({ requiresReview: false }) },
    "@/lib/live-download": { liveDownloadDetected: () => false, LIVE_DOWNLOAD_REASON: "x" },
    "@/lib/detect-content-type": { detectContentFromTranscript: () => null },
    "@/lib/provider-budget": { budgetForRun: () => ({ call: async (_stage, _amount, fn) => {
      if (denyBudget) throw new Error('provider budget exceeded');
      return fn();
    } }) },
    "@/lib/provider-budget-core": { quoteTranscription: () => 1167, quoteTextMessage: () => 1000, quoteSelectMessage: async () => ({ microUsd: 1000, basis: "bytes" }) },
  };
  const context = { exports: {}, require: (id) => modules[id] ?? nativeRequire(id), process, console, Buffer, setTimeout, clearTimeout };
  vm.runInNewContext(code, context, { filename: "analyze-pipeline.ts" });
  return { run: context.exports.runAnalysisPipeline, calls, get providerSubmissions() { return providerSubmissions; }, get submittedOptions() { return submittedOptions; } };
}

test("completed transcript bypasses download and paid transcription", async () => {
  const { run, calls } = pipelineHarness();
  const stop = new Error("stop before AI");
  await assert.rejects(run({ uploadedPath: null, url: "https://example.test/vod", clipCount: 3,
    workDir: "/unused", cachedTranscript: { words: [{ text: "hello", start: 0, end: 500 }], durationSeconds: 10, coverageMode: "full" },
    onProgress(stage, status) { if (stage === "analyze" && status === "running") throw stop; },
  }), (err) => err === stop);
  assert.deepEqual(calls, { download: 0, transcription: 0, ai: 0 });
});

test("fresh transcription uses supported speech models before AI analysis", async () => {
  const harness = pipelineHarness();
  const { run, calls } = harness;
  const stop = new Error("checkpointed");
  let checkpoint = null;
  await assert.rejects(run({ uploadedPath: "/fake/local.mp4", url: "", clipCount: 3,
    workDir: "/unused", onTranscript: async (value) => { checkpoint = value; throw stop; },
  }), (err) => err === stop);
  assert.equal(calls.download, 1);
  assert.equal(calls.transcription, 1);
  assert.equal(calls.ai, 0);
  assert.equal(checkpoint.words[0].text, "hello");
  assert.deepEqual(Array.from(harness.submittedOptions.speech_models ?? []), ["universal-3-5-pro", "universal-2"]);
  assert.equal(harness.submittedOptions.speech_model, undefined);
});

test('transcription never reaches AssemblyAI if the budget reservation fails', async () => {
  const harness = pipelineHarness({ denyBudget: true });
  await assert.rejects(harness.run({ uploadedPath: '/fake/local.mp4', url: '', clipCount: 3,
    workDir: '/unused', costRunId: '11111111-1111-4111-8111-111111111111' }), /provider budget exceeded/);
  assert.equal(harness.providerSubmissions, 0);
  assert.equal(harness.calls.ai, 0);
});
