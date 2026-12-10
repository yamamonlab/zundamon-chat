import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const configPath = path.join(root, "src-tauri", "tauri.conf.json");
const config = JSON.parse(readFileSync(configPath, "utf8"));
const libSource = readFileSync(path.join(root, "src-tauri", "src", "lib.rs"), "utf8");
const makefileSource = readFileSync(path.join(root, "Makefile"), "utf8");

function readCsp() {
  const csp = config.app?.security?.csp;
  assert.equal(typeof csp, "string", "Tauri CSP must be an explicit string");
  assert.ok(csp.trim(), "Tauri CSP must not be empty");
  return csp;
}

function sourcesFor(csp, directiveName) {
  const directive = csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.split(/\s+/)[0] === directiveName);

  assert.ok(directive, `CSP must define ${directiveName}`);
  return directive.split(/\s+/).slice(1);
}

function assertLoopbackService(sources, port) {
  assert.ok(
    sources.some((source) =>
      [`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(source),
    ),
    `CSP must allow a loopback origin on port ${port}`,
  );
}

test("Tauri CSP is explicit and excludes wildcard and unsafe-eval policies", () => {
  const csp = readCsp();
  const defaultSources = sourcesFor(csp, "default-src");
  const scriptSources = sourcesFor(csp, "script-src");

  assert.equal(csp.includes("*"), false, "CSP must not contain wildcard sources");
  assert.equal(csp.includes("'unsafe-eval'"), false, "CSP must not allow unsafe-eval");
  assert.ok(defaultSources.includes("'self'"));
  assert.ok(scriptSources.includes("'self'"));
});

test("Tauri CSP allows IPC and required local service connections", () => {
  const sources = sourcesFor(readCsp(), "connect-src");

  assert.ok(sources.includes("ipc:"));
  assert.ok(sources.includes("http://ipc.localhost"));
  assertLoopbackService(sources, 11434);
  assertLoopbackService(sources, 5100);
  assertLoopbackService(sources, 50021);
});

test("Tauri CSP allows blob-backed media playback", () => {
  const sources = sourcesFor(readCsp(), "media-src");

  assert.ok(sources.includes("'self'"));
  assert.ok(sources.includes("blob:"));
});

test("release Tauri keeps Whisper external and reaps its child process", () => {
  assert.match(libSource, /external prerequisite/i);
  assert.doesNotMatch(libSource, /make dev-all/);
  assert.match(libSource, /RunEvent::Exit/);
  assert.match(libSource, /\.kill\(\)/);
  assert.match(libSource, /\.wait\(\)/);
  assert.doesNotMatch(libSource, /args\.push\(\s*"--reload"/);
});

test("Tauri local stack documents the Ollama CORS launch contract", () => {
  assert.match(makefileSource, /^ollama-tauri:/m);
  assert.match(makefileSource, /OLLAMA_TAURI_ORIGINS\s*\?=.*tauri\.localhost/);
  assert.match(makefileSource, /OLLAMA_ORIGINS=.*OLLAMA_TAURI_ORIGINS/);
  assert.match(makefileSource, /tauri-dev:[\s\S]*make ollama-tauri/);
});
