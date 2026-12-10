# 保守ガイド：構成・バージョン・運用

確認日: 2026-09-12。アプリ版: **0.1.0**。リリース保証ではなく、現行コードとロックファイルの棚卸し。
仕様変更時はこの文書、README、関連設計を同じ変更で更新する。依存更新は今回行っていない。

## 1. アーキテクチャと責務

Webを主画面とし、既存の常駐コンパニオン／Tauriは別画面として保持する。

```text
src/main.tsx → App.tsx → appSurface.ts
  ├─ ブラウザ /                 → WebApp / VtuberStage
  └─ ?view=companion またはTauri → lazy LegacyCompanionApp

文字入力 → useOllama → Ollama streaming → 応答完了 → useVoicevox → 再生
マイク   → useRealtimeConversation
         → VAD / MediaRecorder → Whisper文字起こし
         → Ollama streaming → sentenceChunker → VOICEVOX合成
         → AudioPlaybackQueue → 振幅解析 → 口パク → 聞き取り再開
```

| 層 | 主なファイル | 責務・変更時の注意 |
|---|---|---|
| Web画面 | `src/App.tsx`, `components/VtuberStage.tsx` | 会話、設定、履歴。常駐画面と混同しない |
| 会話統合 | `hooks/useOllama.ts`, `hooks/useRealtimeConversation.ts` | 別々の会話状態。停止・キャンセル・古い応答の混入防止 |
| API境界 | `services/ollama.ts`, `voicevox.ts`, `speechRecognition.ts`, `serviceEndpoints.ts` | HTTP、stream、ブラウザ／Tauri接続先切替 |
| 音声処理 | `services/vad.ts`, `sentenceChunker.ts`, `audioQueue.ts`, `audioAnalyser.ts` | 発話区切り、文単位合成、順次再生、口パク |
| 待ち時間 | `services/conversationLatency.ts`, `components/ConversationSettings.tsx` | 音声ターンの累積時刻。合算しない |
| キャラクター | `components/VtuberPortrait.tsx`, `HappyBustLayer.tsx`, `BustExpressionLayer.tsx` | 表情／目／口の描画。音声APIを持ち込まない |
| 連続モーション | `hooks/useBustMotion.ts`, `services/bustMotion.ts` | RAFでCSS変数を更新。reduced-motion対応 |
| STTサーバー | `backend/main.py` | FastAPI、音声入力検証、mlx/faster Whisper選択、推論同時数制限 |
| デスクトップ | `src-tauri/`, `hooks/useTauriBridge.ts` | Tauri shell、トレイ、ショートカット、通知。Web開発の必須条件ではない |

### 接続・保存

| サービス | ブラウザ側パス | 開発プロキシの転送先 |
|---|---|---|
| Ollama | `/api/ollama` | `http://localhost:11434` |
| VOICEVOX | `/api/voicevox` | `http://localhost:50021` |
| Whisper | `/api/whisper` | `http://localhost:5100` |

正本は`vite.config.ts`と`src/services/serviceEndpoints.ts`。Tauriは127.0.0.1の各ポートへ直接接続する。
静的な`dist/`を公開するだけではローカルサービスへの接続経路は用意されない。Web本番化では別途プロキシ／配置設計が必要。
PythonやモデルはTauri bundleに同梱されない。公開サーバー用の認証付き多人数サービスではない。

- 文字履歴: `localStorage`の`zundamon-chat-messages`（最大100件）。暗号化DBではない。
- 音声会話: 独立したメモリ内履歴。文字会話と文脈は統合されていない。
- モデルモード／thinking設定はlocalStorage。取得済みモデルの一時選択と遅延計測値はメモリ内。
- アプリ専用DBは使用していない。ブラウザデータ削除で保存履歴・設定が失われる。

## 2. 言語・依存バージョン

「ロック」は再インストール対象の確定値、「要件」は許容範囲、「実測」はこの端末だけの値。

| 対象 | 確認値 | 正本／意味 |
|---|---|---|
| TypeScript | 5.9.3 | `pnpm-lock.yaml`。宣言は`~5.9.3` |
| JavaScript | ESM | `package.json`の`type: module`。独立した言語版固定なし |
| React / React DOM | 19.2.4 | pnpm lock |
| Vite / React plugin | 8.3.0 / 6.0.1 | pnpm lock |
| Framer Motion | 12.38.0 | pnpm lock。上半身の微動自体は独自RAF |
| Vitest / coverage-v8 | 4.1.11 | pnpm lock |
| Playwright | 1.63.0 | pnpm lock |
| ESLint | 9.39.5 | pnpm lock |
| Tauri JS API / CLI | 2.10.1 | pnpm lock |
| Rust | edition 2021、宣言最小1.77.2 | `Cargo.toml`。現在の依存全体が最小版で通る保証ではない |
| Tauri Rust / tauri-build | 2.10.3 / 2.5.6 | `src-tauri/Cargo.lock` |
| tauri-nspanel | 2.1.0 | Cargo lockのgit rev `a3122e894383aa068ec5365a42994e3ac94ba1b6` |
| Python | CI 3.12 | `.github/workflows/ci.yml`。backendと素材加工に使用 |
| FastAPI / Uvicorn | `>=0.115.0` / `>=0.34.0` | `backend/requirements.txt`。固定ロックなし |
| faster-whisper | `>=1.1.0` | 同上 |
| mlx-whisper | `>=0.4.2` | 同上。macOS arm64のみ条件付き |
| python-multipart | `>=0.0.18` | 同上 |
| Pillow / NumPy | 実測12.2.0 / 2.4.4 | 素材加工用。backend要件に含まれず、固定ファイルもない |

### ツールチェーンと外部サービス

| 対象 | CI | この端末の実測 |
|---|---|---|
| Node.js | 22系（パッチ未固定） | 26.0.0 |
| pnpm | 10.27.0 | 10.27.0 |
| Python | 3.12系 | 3.12.13 |
| Rust / Cargo | stable（固定なし） | 1.94.1 / 1.94.1 |
| Ollama | 実モデル推論はCI対象外 | HTTP `/api/version`: 0.33.2 |
| VOICEVOX | 実エンジンはCI対象外 | HTTP `/version`: 0.25.1 |

NodeのREADME記載下限だけで判断せず、ロックされた推移依存の`engines`も確認する。
現ロックの`eslint-visitor-keys@5`は22系では22.13.0以上を要求する。
`packageManager`、`engines`、Rust toolchainファイルは未固定。CI環境と手元のバージョンは同一ではない。
この端末ではrepo標準の`backend/.venv`を確認できなかったため、実稼働WhisperのPython依存版は未確認。

モデルのプリセット定義・選択値の解決は`src/types/index.ts`。利用側は`src/App.tsx`と`src/LegacyCompanionApp.tsx`。プリセットは`gemma4:e2b-it-qat`、`gemma4:e4b-it-qat`、`gemma4:12b-it-qat`。
タグはモデルの完全な同一性を保証しない。再現性が必要な計測では実際の選択名・digest・設定・マシン情報も記録する。
Webの応答モードは既定でthinking無効。詳細・計測限界は[Webステージ仕様](web-vtuber-stage.md)を参照。

## 3. 表情素材の保守

現行仕様は[表情v5](bust-expressions-v5.md)。AI生成元と加工後PNGを別ファイルとして保持する。

| 対象 | 現行 | 注意 |
|---|---|---|
| happy / smug | `expressions-v5/happy-bust.png`、4×640×724 | 完成上半身のみ描画。旧bodyを背面に置かない |
| その他の表情 | `portrait-sheet-v1.png` + `expressions-v5/faces.png` | 5×4、セル280×190、anchor(180,235) |
| 描画情報 | `src/assets/*bust*manifest.json`、`bust-expression-manifest.json` | 座標変更はrendererとテストを同時更新 |
| 加工 | `scripts/prepare-happy-bust-v5.py`, `prepare-face-mask-v5.py` | Python/Pillow/NumPy。固定入力から決定論的に生成 |
| v2 / v3 | 比較・再生成入力／独立プレビュー | 削除前に参照箇所を調査する |
| v4 | 不具合調査用の履歴 | 全透明になる旧マスク。旧scriptを現行生成手順として実行しない |

公開配布前のキャラクター利用条件・音声クレジット確認は別ゲート。生成画像を公式素材と表記しない。
`public/images/zundamon/`の製品用素材はGit保存対象。contact sheet、録画、logs、dist、依存ツリーは対象外。

## 4. 起動・検証

```sh
pnpm install --frozen-lockfile
# backend環境がない場合のみ。Python 3.12を選ぶ
make setup-whisper PYTHON=python3.12
# OllamaとVOICEVOXは別途起動。モデル未取得なら必要なものだけ取得
make dev-all
```

`make dev-all`はWhisper:5100とVite:5173だけを起動する。Ollama／VOICEVOXの起動やモデル取得はしない。
Webのみ確認するなら`pnpm dev`。Tauriは`make ollama-tauri`とWhisperを別途起動し`pnpm tauri:dev`。
既存OllamaにTauri用Origin設定を後付けすることはできないため、起動元と設定を確認する。

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm test:guards
pnpm build
pnpm test:e2e
```

Playwright未導入環境では先に`pnpm exec playwright install chromium`（Linux CIは`--with-deps`）。
coverageは指定critical scopeの80%ゲートであり、全srcの80%を意味しない。全src棚卸しは`pnpm test:coverage:inventory`。
音声E2Eは合成音声入力とモックHTTPを利用するため、実マイク・実モデル速度・音質の証明ではない。
backend変更時は`requirements-test.txt`をテスト用環境へ導入して`pnpm test:backend`、Rust変更時は`pnpm test:rust`を追加する。

### 変更別の確認ポイント

- 表情: 4状態／各感情の可視性、旧顔の二重描画、境界色、明暗背景、サイズ、まばたき、口パク。
- 音声: 停止・権限拒否・遅延応答・連続会話・無音。遅延の累積指標を合算しない。
- 依存更新: lock差分、Node engines、型、build、tests、audit。PythonとRust stableの未固定部分に注意。
- Web配布: `/api/*`の転送設計、CORS、PWAキャッシュ、端末サービスとの境界を確認。
- デスクトップ配布: Webの合格と分けてOS統合／実サービスを確認。今回の表情作業はネイティブ再リリースを意味しない。

未対応の保守課題は、Python依存ロック、素材加工環境の固定、CIとローカルのtoolchain統一、文字／音声文脈の統合、字幕の発話時刻同期。
これらは課題の記録であり、今回のコミットで自動的に設定変更したものではない。
