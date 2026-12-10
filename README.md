# ずんだもん AI Companion (`zundamon-chat`)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri&logoColor=black)](https://tauri.app/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Whisper_Backend-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)

> **100% Local-First AITuber-Style Voice AI Companion** powered by **Ollama + Whisper (`mlx-whisper` / `faster-whisper`) + VOICEVOX**.  
> Runs as a Web/PWA stage (with Document Picture-in-Picture) or a Tauri v2 desktop resident app—zero cloud APIs required.

### English Overview

- **Real-time Voice Loop:** Speak into your mic → local Whisper transcription (Apple Silicon `mlx-whisper` with `faster-whisper` fallback) → streaming local LLM via Ollama (`gemma4` QAT 2B / 4B / 12B) → VOICEVOX speech synthesis with Web Audio API lip-sync.
- **Expressive Character Stage:** 8-emotion inference, layered bust animations (blinking, lip-sync, idle motion, `prefers-reduced-motion` support), plus a compact floating resident companion view (`?view=companion` / Tauri) and customizable scenario/keyword response mode.
- **Production-Grade Quality Gates:**
  - Frontend: ESLint + TypeScript strict + Vitest (**217 unit tests, 99%+ line coverage**) + Playwright E2E
  - Backend: FastAPI Whisper service (**29 pytest tests, ~90% coverage**), bounded upload size & concurrency, Origin validation
  - Guardrails: Tauri CSP checks & runtime artifact boundary guards (`pnpm test:guards`)
- **Credits & License:** Source code is licensed under [MIT](LICENSE). Voice synthesis uses `VOICEVOX:ずんだもん`; see [CREDITS.md](CREDITS.md) for character and voice usage guidelines.

---

## 日本語ドキュメント

> Ollama + Whisper + VOICEVOX で動く、完全ローカルのAITuber型ずんだもんパーソナルAIコンパニオン

## ビジョン

**「どの画面にいても、ずんだもんが端にいて、いつでも声をかけて相談できる」**

AITuberのように、ずんだもんが常に画面の端に配置されたパーソナルAIコンパニオン。
ホットキー一つで音声会話が始まり、相談、雑談、質問に即座に応える。
完全ローカル動作でプライバシーも安心。

## 現在の状態（MVP）

現在の主画面はずんだもん中心のWebステージです。`/`で表示し、既存の常駐UIは`?view=companion`またはTauriで利用します。笑顔はv5上半身素材に置き換え、口パク・まばたき・連続微動を備えています。

保守担当者は最初に[保守ガイド：構成・言語・バージョン・運用](docs/maintenance.md)を参照してください。以下の機能一覧には既存の常駐画面専用機能も含みます。リリース前のサービス実機確認は、起動したローカルサービス環境ごとに別途行います。

- **リアルタイム音声会話**: マイクで話しかける → Whisperで文字起こし → AI応答 → ずんだもんが喋る
- **会話ループ**: AIの発話完了後、自動でマイクリスンを再開し、継続的な対話が可能
- **感情表現**: テキストから感情を自動推定し、8種の表情差分で反映
- **常駐ペット状態**: 表情とは別に `PetAnimationState` を導入し、待機・聞き取り・思考・発話・失敗・ドラッグ等の身体アニメーションをCSSで表現
- **状態契約テスト**: Vitestで `derivePetAnimationState` の優先順位と責務分離をユニットテスト
- **リアルタイム口パク**: Web Audio APIで音声波形を解析し、ずんだもんの口を同期
- **ストリーミング応答**: OllamaのストリーミングAPIで文字単位のリアルタイム表示
- **完全ローカル**: クラウドAPI不要。Ollama + Whisper + VOICEVOX だけで動作
- **フローティングUI**: 画面端に常駐、ドラッグ移動、最小化/展開可能
- **Picture-in-Picture**: タブを跨いでずんだもんをオーバーレイ表示（ブラウザ）
- **PWA対応**: インストール可能なWebアプリ、Service Worker登録済み
- **Tauriデスクトップアプリ**: OSレベルのグローバルショートカット + ネイティブ通知
- **キーボードショートカット**: `Cmd+Shift+M/R/Z` で即座に操作
- **モデル切替**: Speed (2B) / Accuracy (4B) / Quality (12B) のQATモデル切り替え対応

## ロードマップ

| Phase | 目標 | 状態 |
|:------|:-----|:-----|
| **1. リアルタイム音声会話** | VAD + 自動ループ + Whisper + VOICEVOX | **Done** |
| **2. フローティングUI** | 画面端に常駐、ドラッグ移動、最小化/展開 | **Done** |
| **3. Document PiP** | Picture-in-Picture API でタブを跨いでオーバーレイ | **Done** |
| **4. PWA + ホットキー** | インストール可能、キーボードショートカットで即会話 | **Done** |
| **5. デスクトップ常駐** | Tauri化でOS全体にオーバーレイ | **Done** |
| **6. Resident Companion Experience** | hatch-pet風の状態アニメーション契約 + CSSペット挙動 | **Done** |

## Kiro Spec

- [Requirements](.kiro/specs/zundamon-chat/requirements.md)
- [Design](.kiro/specs/zundamon-chat/design.md)
- [Tasks](.kiro/specs/zundamon-chat/tasks.md)

## Research Notes

- [hatch-pet Applied Research: Resident Companion Experience](docs/hatch-pet-resident-companion-research.md)
- [Runtime Artifact Policy](docs/runtime-artifact-policy.md)

### ドキュメント運用

機能、サービス構成、起動手順、ショートカット、モデル名、外部ローカルサービスの前提が変わった場合は、README と Kiro Spec を同じ変更で同期する。

- README: 利用者向けの概要、セットアップ、操作方法、起動コマンドを更新する
- Kiro Requirements: ユーザー価値、要件、制約、受け入れ条件を更新する
- Kiro Design: アーキテクチャ、状態遷移、サービス境界、リスクを更新する
- Kiro Tasks: 実装済み項目、未対応のハードニング、検証コマンドを更新する

## アーキテクチャ

```
┌────────────────────────────────────────────────────────┐
│  Frontend (React 19 + Vite 8 + TypeScript 5.9)         │
│                                                         │
│  ┌──────────┐  ┌──────────┐  ┌───────────────────────┐ │
│  │ マイク入力│  │ チャット  │  │ ずんだもん             │ │
│  │ MediaRec.│  │ 履歴表示  │  │ 8感情×口パク (PNG)    │ │
│  └─────┬────┘  └──────────┘  └───────────┬───────────┘ │
│        │                                   │             │
│  ┌─────▼──────────────────────────────────┘             │
│  │ useVoiceInput   useOllama    useVoicevox             │
│  │ (録音+送信)     (ストリーム)  (音声+振幅)            │
│  └────┬───────────────┬───────────────┬─────────────────┘
└───────┼───────────────┼───────────────┼─────────────────┘
        │               │               │
  ┌─────▼─────┐  ┌──────▼──────┐  ┌────▼──────────┐
  │  Whisper  │  │   Ollama    │  │  VOICEVOX     │
  │ mlx-      │  │gemma4:e2b/e4b│  │  Speaker:3    │
  │ whisper   │  │   :11434    │  │   :50021      │
  │ :5100     │  │             │  │               │
  │ (auto)    │  │             │  │               │
  └───────────┘  └─────────────┘  └───────────────┘
```

## 操作方法

### ショートカットキー

| キー | 動作 |
|------|------|
| `Cmd+Shift+M` | マイク ON/OFF（手動モード） |
| `Cmd+Shift+R` | リアルタイム会話 ON/OFF |
| `Cmd+Shift+Z` | PiPモード切替（ブラウザのみ） |

TauriデスクトップアプリではOSレベルのグローバルショートカットとして動作。

ブラウザ/PWAでは`/api/ollama`、`/api/voicevox`、`/api/whisper`をVite開発プロキシ経由で利用する。Tauriでは本番bundleがプロキシを経由せず、Ollama `http://127.0.0.1:11434`、VOICEVOX `http://127.0.0.1:50021`、Whisper `http://127.0.0.1:5100`へ直接接続する。

### 実行環境

| 環境 | 起動方法 | 特徴 |
|------|---------|------|
| ブラウザ (PWA) | `pnpm dev` → localhost:5173 | PiPモード対応、インストール可能 |
| Tauri デスクトップ | `pnpm tauri:dev` | OSグローバルショートカット、ネイティブ通知 |

Tauriのrelease bundleはPythonやWhisperモデルを同梱しない。Tauriでは、既存の`ollama serve`（または常駐Ollama daemon）を起動元で終了してから、webview Originを許可する`make ollama-tauri`で再起動する。release版で音声入力を使う場合は別途`make whisper`でWhisperサービスを起動する。release UIはアプリ内起動ボタンを表示せず、外部サービスの起動コマンドを案内する。

## 前提条件

| サービス | バージョン | 用途 | 必須 |
|----------|-----------|------|------|
| **Ollama** | 最新 | ローカルLLM (Gemma4 QAT: e2b/e4b/12b) | Yes |
| **faster-whisper** | 1.1+ | 音声認識バックエンド（fallback） | Yes |
| **mlx-whisper** | 0.4+ | Apple Silicon向けWhisper backend | Yes |
| **VOICEVOX** | 最新 | ずんだもん音声合成 | No (テキストのみ可) |
| **Node.js** | 20.19+（または22.12+） | Vite 8フロントエンド開発 | Yes |
| **pnpm** | v10+ | パッケージマネージャ | Yes |
| **Python** | 3.12+ | Whisperバックエンド（mlx-whisper要件） | Yes |

## セットアップ

```bash
# 1. 依存関係インストール
pnpm install

# 2. Python仮想環境（Whisperバックエンド用）
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd ..

# 3. Ollamaモデル取得（未取得の場合）
ollama pull gemma4:e2b-it-qat
ollama pull gemma4:e4b-it-qat
ollama pull gemma4:12b-it-qat

# 4. VOICEVOX起動（音声が必要な場合）
# VOICEVOXアプリを起動 → http://localhost:50021 で待機
```

ブラウザ版は通常の`ollama serve`で利用できる。Tauri版へ切り替えるときは、既存のOllama daemonを起動元（ターミナルなら`Ctrl-C`）で終了してから、別ターミナルで`make ollama-tauri`を実行してアプリを起動する。既存daemonを残したままでは、Tauri用の`OLLAMA_ORIGINS`が反映されない。

## 起動方法

### 一括起動（推奨）

```bash
make dev-all
```

Whisperバックエンド (port 5100) とフロントエンド (port 5173) が同時に立ち上がる。

### 個別起動

```bash
# タブ1: Whisperバックエンド
make whisper

# タブ2: フロントエンド
make frontend

# タブ3: Ollama（ブラウザ版、未起動の場合）
ollama serve

# Tauriを使う場合: 既存のOllama daemonを終了してから実行
make ollama-tauri
```

ブラウザで http://localhost:5173 を開く。

## テストと品質ゲート

```bash
pnpm install --frozen-lockfile
python3 -m pip install -r backend/requirements-dev.txt
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm test:coverage:inventory
pnpm test:backend
pnpm test:rust
pnpm test:guards
pnpm test:e2e
pnpm build
pnpm audit --audit-level moderate
```

Vitestの`pnpm test:coverage`は、状態導出・アトラス配置・モーションフレーム・文チャンカーと、Ollama/VOICEVOX/Whisper endpoint resolverを含むcritical source scopeを計測し、lines/functions/branches/statements 80%以上を要求する。外部サービス・ブラウザ/OS API本体はcritical scopeの対象外とする承認済み例外であり、全`src/`の閾値なしinventoryは`pnpm test:coverage:inventory`で別途生成し、CI artifactに保存する。Playwrightは外部サービスをモックした決定的なproduction preview smokeを実行する。

Pythonのモデル推論そのもの、Ollama/Whisper/VOICEVOXの実サービス接続、TauriのOSレベル操作はローカル環境依存の手動確認であり、CIのDone判定には含めない。

### Whisper upload contract

`POST /api/whisper/transcribe` は5 MiB以下の音声だけを受け付ける。拡張子とMIME typeの組み合わせを許可リストで検証し、空ファイルは400、超過は413、未対応形式は415を返す。一時ファイルは成功・失敗の両方で削除され、Apple SiliconでMLXが使えない場合は解決済みのfaster-whisperへフォールバックする。`WHISPER_BACKEND=mlx-whisper`を明示してMLXが利用できない場合、`/health`は503/degradedを返して正常と誤認させない。

multipart overheadを含むASGI request bodyにも上限を設け、chunked uploadは超過時点で413にする。信頼されないOriginのPOSTは403、推論同時実行数は`WHISPER_MAX_CONCURRENCY`（最大4）で上限化する。上限到達時はmultipart parse前に429を返す。faster-whisperが未導入の場合は、auto/明示指定のいずれも`/health`が503/degraded（`resolved_backend=unavailable`）となり、`/transcribe`も503で明示的に失敗する。

### Character asset contract

Atlasが正式なデフォルト renderer で、既存PNGは明示的なfallback。contact sheet はQA確認専用でruntime assetとして読み込まない。契約の詳細は`public/images/zundamon/motion-manifest.json`を参照する。

### Runtime artifacts

依存ツリー、`dist/`、`coverage/`、`coverage-inventory/`、`.coverage`、`test-results/`、Tauri target、ローカルログ、録音・動画キャプチャはリポジトリへ追加しない。デモ動画は workspace の `artifacts/zundamon-chat/` に出力し、`node scripts/ci/check-runtime-artifact-boundaries.mjs` で境界を確認する。詳細は [Runtime Artifact Policy](docs/runtime-artifact-policy.md) を参照。

補足: Tauri plugin の型解決が bundler 設定と噛み合わん環境向けに、`src/types/tauri-plugins.d.ts` で `plugin-autostart` / `plugin-notification` の補助型宣言を置いてる。

## 使い方

### 環境変数

Whisperバックエンドは環境変数で制御可能。

| 変数 | デフォルト | 説明 |
|------|-----------|------|
| `WHISPER_BACKEND` | `auto` | `auto` / `mlx-whisper` / `faster-whisper` |
| `WHISPER_MODEL` | `small` | faster-whisper用モデルサイズ |
| `WHISPER_MLX_MODEL` | `mlx-community/whisper-large-v3-turbo` | mlx-whisper用HuggingFaceモデル |
| `WHISPER_LANGUAGE` | `ja` | 文字起こし言語 |
| `WHISPER_BEAM_SIZE` | `4` | faster-whisperのbeam size |
| `WHISPER_VAD_FILTER` | `true` | faster-whisperのVADフィルター |
| `WHISPER_MAX_CONCURRENCY` | `1` | 推論同時実行数の上限 |

`auto` の場合、Apple Silicon (arm64) Mac は mlx-whisper、それ以外は faster-whisper を自動選択。

### テキストチャット
チャット入力欄にテキストを入力 → Enterで送信 → ずんだもんが応答

### リアルタイム音声会話
1. 受話器ボタン（緑）を押す → 音声会話モード開始
2. 話しかける → VADが自動で発声を検出
3. 話し終わると自動で認識 → AIが応答 → ずんだもんが喋る
4. 応答後、自動でリスニング再開 → 継続的に会話
5. 赤い受話器ボタンで終了

### 会話のこつ
- 話し終わった後、少し間を置けば自動で認識される（600msの無音で区切る）
- 長く話し続けると30秒で自動的に区切られる
- 静かな環境で使うと認識精度が上がる

## ディレクトリ構造

```
zundamon-chat/
├── backend/
│   ├── main.py                  # FastAPI + Whisper (mlx/faster 自動切替) サーバー
│   └── requirements.txt         # Python依存関係
├── public/
│   └── images/zundamon/         # ずんだもん立ち絵 (8感情×口開閉=16枚)
├── src/
│   ├── types/
│   │   ├── index.ts             # 共通型定義 + ずんだもんプロンプト + 設定
│   │   ├── pwa.d.ts             # PWA型宣言
│   │   ├── pip.d.ts             # Picture-in-Picture型宣言
│   │   └── tauri-plugins.d.ts   # Tauriプラグイン補助型
│   ├── services/
│   │   ├── serviceEndpoints.ts # browser proxy / Tauri loopback resolver
│   │   ├── ollama.ts            # Ollama ストリーミングチャットAPI
│   │   ├── voicevox.ts          # VOICEVOX 音声合成API
│   │   ├── audioAnalyser.ts     # Web Audio API 振幅解析
│   │   ├── speechRecognition.ts # MediaRecorder + Whisper API
│   │   ├── vad.ts               # Voice Activity Detection (RMSエネルギー監視)
│   │   ├── sentenceChunker.ts   # 日本語文境界検出
│   │   ├── audioQueue.ts        # 音声逐次再生キュー
│   │   ├── notifications.ts     # ブラウザ通知 + 定期挨拶
│   │   └── swRegistration.ts    # Service Worker登録 (PWA)
│   ├── hooks/
│   │   ├── useOllama.ts         # チャット状態管理
│   │   ├── useVoicevox.ts       # 音声合成 + 再生 + 口パク制御
│   │   ├── useVoiceInput.ts     # マイク録音 + Whisper文字起こし（手動モード用）
│   │   ├── useRealtimeConversation.ts # リアルタイム会話ループ統合フック
│   │   ├── usePiPWindow.ts      # Document PiP ウィンドウ管理
│   │   ├── useHotkey.ts         # キーボードショートカット (Cmd+Shift+M/R/Z)
│   │   ├── useTauriBridge.ts    # Tauriデスクトップブリッジ (グローバルショートカット/通知)
│   │   └── useFloatingPosition.ts # フローティングUI位置管理
│   ├── components/
│   │   ├── ZundamonCharacter.tsx # ずんだもん立ち絵 + 口パク + 8感情
│   │   ├── ChatInput.tsx        # テキスト入力 + マイク + リアルタイム通話ボタン
│   │   ├── MessageList.tsx      # チャット履歴表示
│   │   ├── StatusBar.tsx        # サービス接続状態 + モデル切替
│   │   ├── FloatingContainer.tsx # PiP/フローティングコンテナ (常駐UI)
│   │   ├── MiniZundamon.tsx     # PiP用ミニずんだもん表示
│   │   └── ExpandedPanel.tsx    # 展開パネル (会話履歴等)
│   ├── App.tsx                  # メインアプリ + 手動/リアルタイム切替
│   ├── App.css                  # ダークテーマ
│   ├── main.tsx                 # エントリポイント
│   └── vite-env.d.ts            # Vite型宣言
├── Makefile                     # 起動コマンド (dev-all / ollama-tauri / whisper / frontend)
├── vite.config.ts               # プロキシ設定 (Ollama/VOICEVOX/Whisper)
├── package.json
└── tsconfig.json
```

## データフロー

### リアルタイム音声会話（メイン）

```
[受話器ON] getUserMedia → AudioContext.resume()
    ↓
VAD開始 (requestAnimationFrame + RMS energy)
    ↓ energy >= 0.015 が 200ms 連続
speechStart → MediaRecorder録音開始
    ↓ energy < 0.015 が 600ms 連続（or 30秒タイムアウト）
speechEnd → MediaRecorder停止 → Whisper文字起こし
    ↓
Ollama streaming → 文チャンカー（。？！…で分割）
    ↓ 各文 → VOICEVOX並列合成
AudioPlaybackQueue → 順次再生 + 口パク + 感情切替
    ↓ キュー空 + 200ms猶予 + VAD resume(200ms)
リスニング再開 → ループ継続
```

### テキストチャット（サブ）

```
テキスト入力 → Ollama /api/chat (streaming)
    → 文字単位リアルタイム表示
    → 応答完了 → VOICEVOX音声合成 → 再生 + 口パク
```

## コマンド

| コマンド | 説明 |
|---------|------|
| `make dev-all` | Whisper + Frontend 同時起動 |
| `make ollama-tauri` | Tauri用に`OLLAMA_ORIGINS`を設定してOllama起動 |
| `make whisper` | Whisperバックエンド起動 (port 5100, `WHISPER_BACKEND=auto`対応) |
| `make frontend` | Vite開発サーバー起動 (port 5173) |
| `pnpm lint` | ESLint（React/TypeScript） |
| `pnpm typecheck` | TypeScript project references |
| `pnpm test:coverage` | critical source scopeの80%以上カバレッジ |
| `pnpm test:coverage:inventory` | 全`src/`の閾値なしcoverage inventoryを生成 |
| `pnpm test:backend` | FastAPI契約テスト + Pythonカバレッジ |
| `pnpm test:e2e` | 決定的なPlaywright smoke |
| `pnpm build` | プロダクションビルド |
| `pnpm tauri:build` | macOSを含むTauri release bundle |
| `pnpm preview` | ビルドプレビュー |
| `pnpm preview:e2e` | production build + previewを起動（Playwright用） |

## 技術スタック

| 層 | 技術 |
|----|------|
| **Frontend** | React 19, TypeScript 5.9, Vite 8, framer-motion |
| **LLM** | Ollama Gemma4 QAT（`gemma4:e2b-it-qat` デフォルト） |
| **Speech-to-Text** | mlx-whisper（Apple Silicon優先） / faster-whisper（fallback）, FastAPI backend |
| **Text-to-Speech** | VOICEVOX Engine (ずんだもん Speaker ID: 3) |
| **Lip Sync** | Web Audio API AnalyserNode |
| **VAD** | RMSエネルギーベース (requestAnimationFrame) |
| **Audio Capture** | MediaRecorder API (WebM/Opus) |

## 感情一覧

ずんだもんのテキストから感情を自動推定し、表情を切り替え：

| 感情 | 画像 | トリガー |
|:---|:---|:---|
| normal | mouth_open/close | デフォルト |
| happy | happy_open/close | ！感嘆符 |
| excited | excited_open/close | ！！連続感嘆符 |
| angry | angry_open/close | 怒り |
| surprised | surprised_open/close | ？疑問 |
| thinking | thinking_open/close | …省略 |
| sad | sad_open/close | 残念 |
| smug | smug_open/close | ドヤ顔 |

## 参考

- [Ollama](https://ollama.com/)
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
- [mlx-whisper](https://pypi.org/project/mlx-whisper/)
- [VOICEVOX](https://voicevox.hiroshiba.jp/)
- [ずんだもん利用規約](https://zunko.jp/con_illust.html)
- [Document Picture-in-Picture API](https://developer.chrome.com/docs/capabilities/web-apis/document-picture-in-picture)
- [Tauri v2](https://v2.tauri.app/)
