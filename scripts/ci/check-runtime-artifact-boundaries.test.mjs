import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const checker = path.join(root, "scripts/ci/check-runtime-artifact-boundaries.mjs");

function runChecker(...paths) {
  return spawnSync(process.execPath, [checker, ...paths], {
    cwd: root,
    encoding: "utf8",
  });
}

test("runtime artifact guard allows product source images and tauri icons", () => {
  const result = runChecker(
    "public/images/zundamon/happy_open.png",
    "src-tauri/icons/icon.png",
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Runtime artifact boundary check passed/);
});

test("runtime artifact guard rejects build and dependency outputs", () => {
  const result = runChecker("dist/assets/index.js", "src-tauri/target/debug/app", "src-tauri/gen/schemas/desktop-schema.json");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /build or dependency output must stay outside Git/);
});

test("runtime artifact guard rejects coverage and browser test reports", () => {
  const result = runChecker(".coverage", "coverage-inventory/coverage-summary.json", "test-results/results.json");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /coverage and test reports must stay outside Git/);
});

test("runtime artifact guard rejects local agent settings", () => {
  const result = runChecker(".claude/settings.local.json");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /local agent settings must stay outside Git/);
});

test("runtime artifact guard rejects local service transcripts and recordings", () => {
  const result = runChecker("recordings/session.webm", "transcripts/whisper-output.json");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /recordings and transcripts are runtime artifacts/);
});

test("runtime artifact guard rejects local service absolute paths in text files", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "zundamon-boundary-"));
  const file = path.join(dir, "notes.md");
  writeFileSync(file, "WHISPER_MODEL_PATH=/Users/example/models/whisper.bin\nVOICEVOX_CACHE=/private/tmp/voicevox-cache\n");

  const result = runChecker(file);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /local absolute service path must not be committed/);
});
