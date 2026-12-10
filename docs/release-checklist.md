# zundamon-chat release checklist

このチェックリストは、自動検証で確認できる範囲と、ローカルサービス/OS依存の手動確認を分ける。

## Automated gate

- [ ] `pnpm install --frozen-lockfile`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm test:coverage`（critical source scope 80%以上）
- [ ] `pnpm test:coverage:inventory`（全`src/`の閾値なしsummary）
- [ ] `pnpm test:backend`（Python coverage 80%以上）
- [ ] `pnpm test:rust`
- [ ] `pnpm test:guards`
- [ ] `pnpm test:e2e`
- [ ] `pnpm build`
- [ ] `pnpm audit --audit-level moderate`
- [ ] `python -m pip_audit -r backend/requirements.txt`
- [ ] `pnpm tauri:build`（対象プラットフォームのbundle）

## Local service verification

- [ ] ブラウザ版: `ollama serve` が稼働し、`gemma4:e2b-it-qat`、`gemma4:e4b-it-qat`、`gemma4:12b-it-qat` が取得済み（Vite proxy経由）
- [ ] Tauri版: 既存の`ollama serve`/Ollama daemonを起動元で終了してから、`make ollama-tauri`を別ターミナルで起動し、`OLLAMA_ORIGINS`に`tauri.localhost`/`tauri://localhost`が設定されている
- [ ] `make setup-whisper` 後に `curl -s http://127.0.0.1:5100/health` が成功
- [ ] Apple SiliconでMLXが利用できない場合、`/health` の `resolved_backend` が `faster-whisper`
- [ ] `WHISPER_BACKEND=mlx-whisper`でMLXが利用できない場合、`/health` が503/degradedを返す
- [ ] faster-whisperが未導入の場合、`/health` が503/degradedかつ`resolved_backend=unavailable`、`/transcribe`が503を返す
- [ ] 推論枠が満員の場合、`/transcribe`がmultipart parse前に429を返す
- [ ] VOICEVOX `http://127.0.0.1:50021/version` が成功
- [ ] ブラウザでテキスト応答と音声合成を実サービス経由で確認
- [ ] マイク権限、手動録音、リアルタイムVAD、30秒上限、停止後のリソース解放を確認

## Tauri/macOS verification

- [ ] trayの表示/隠す/終了が動作
- [ ] `Cmd+Shift+Z/M/R` のOSレベルショートカットが動作
- [ ] close requestで終了せず隠れる
- [ ] release bundleに`--reload`が含まれない
- [ ] release bundleはPython/Whisperを同梱せず、外部`make whisper`とTauri用`make ollama-tauri`を前提にする
- [ ] explicit CSPがIPC/loopback/media/blob/assetsだけを許可し、wildcard/`unsafe-eval`を含まない

## Artifact hygiene

- [ ] `node_modules/`、`dist/`、`coverage/`、`coverage-inventory/`、`.coverage`、`backend/.venv/`、`src-tauri/target/`、`test-results/`をcommitしない
- [ ] デモ動画・スクリーンショット・ログはworkspace artifact rootに置く
- [ ] `pnpm test:guards`を通過
