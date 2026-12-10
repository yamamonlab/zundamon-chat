#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const allowlist = new Set([
  "scripts/ci/check-runtime-artifact-boundaries.mjs",
  "scripts/ci/check-runtime-artifact-boundaries.test.mjs",
]);

const textExtensions = new Set([
  ".css",
  ".html",
  ".js",
  ".json",
  ".jsonl",
  ".md",
  ".mjs",
  ".py",
  ".rs",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
]);

function normalizePath(input) {
  return input.replaceAll("\\", "/").replace(/^\.\//, "");
}

function collectPaths(argv) {
  if (argv.length > 0) return argv;
  const stdin = fs.readFileSync(0, "utf8");
  return stdin
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function pathFailures(rawPath) {
  const normalized = normalizePath(rawPath);
  if (allowlist.has(normalized)) return [];

  const failures = [];

  if (/^(node_modules|dist|coverage|coverage-inventory|\.vite|\.turbo|backend\/\.venv|\.venv|src-tauri\/target|src-tauri\/gen\/schemas)(\/|$)/i.test(normalized)) {
    failures.push(`${rawPath} -> build or dependency output must stay outside Git`);
  }

  if (normalized === ".coverage" || /^(test-results)(\/|$)/i.test(normalized)) {
    failures.push(`${rawPath} -> coverage and test reports must stay outside Git`);
  }

  if (normalized === ".claude/settings.local.json") {
    failures.push(`${rawPath} -> local agent settings must stay outside Git`);
  }

  if (/^(recordings|transcripts|captures|screenshots|logs|tmp|cache|runtime)(\/|$)/i.test(normalized)) {
    failures.push(`${rawPath} -> recordings and transcripts are runtime artifacts`);
  }

  if (/\.(wav|webm|mp3|ogg|mp4|mov)$/i.test(normalized) && !normalized.startsWith("public/")) {
    failures.push(`${rawPath} -> generated audio/video must stay outside Git unless explicitly promoted`);
  }

  return failures;
}

function contentFailures(rawPath) {
  const normalized = normalizePath(rawPath);
  if (allowlist.has(normalized)) return [];
  if (!fs.existsSync(rawPath) || !fs.statSync(rawPath).isFile()) return [];
  if (!textExtensions.has(path.extname(rawPath).toLowerCase())) return [];

  const text = fs.readFileSync(rawPath, "utf8");
  const failures = [];
  const patterns = [
    [/(WHISPER|VOICEVOX|OLLAMA|MODEL|CACHE|RECORDING|TRANSCRIPT)[A-Z0-9_]*\s*=\s*\/(?:Users|private|tmp)\//, "local absolute service path must not be committed"],
    [/\/(?:Users|private|tmp)\/[^ \t'")]+\/(?:recordings|transcripts|voicevox|whisper|ollama|models|cache)\b/i, "local runtime/cache path must not be committed"],
  ];

  for (const [index, line] of text.split(/\r?\n/).entries()) {
    for (const [pattern, message] of patterns) {
      if (pattern.test(line)) {
        failures.push(`${rawPath}:${index + 1} -> ${message}`);
      }
    }
  }

  return failures;
}

const failures = [];
for (const filePath of collectPaths(process.argv.slice(2))) {
  failures.push(...pathFailures(filePath));
  failures.push(...contentFailures(filePath));
}

if (failures.length > 0) {
  console.error("Runtime artifact boundary check failed.");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Runtime artifact boundary check passed.");
