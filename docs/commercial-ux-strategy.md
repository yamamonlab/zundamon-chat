# Commercial UX Strategy

## Direction

zundamon-chat は、派手なランディングページではなく「常駐して仕事を邪魔しないローカルAI相棒」として商用品質へ寄せる。UIの主目的は、ユーザーが3秒で次の判断をできること。

- 何が利用可能か
- 何が未接続か
- そのまま続けられるか
- 直すなら何を起動すべきか

## Phase A: Readiness Onboarding

最初に強化するのは、初回起動から会話開始までの信頼性UX。

- Ollama / Whisper / VOICEVOX / microphone support を分離して表示する
- Ollama未接続時はAI応答不可として明確に止める
- WhisperやVOICEVOX未接続時は、テキスト相談を継続できる degraded mode として案内する
- 失敗状態は原因、影響、復旧手段を同じ場所に出す
- `alert()` 依存を減らし、画面内の行動導線へ寄せる

## Phase B: Resident Companion Polish

次は常駐ペットらしさを磨く。

- `PetAnimationState` ごとの身体反応を、商用UI用の小さな状態HUDと統合する
- 待機 / 聞き取り / 思考 / 発話 / 接続注意の差を、色だけでなく文言、形、動きで表す
- 中央の会話体験を邪魔しないよう、game-labs のHUD原則に従って情報密度を端へ寄せる
- reduced-motion を尊重し、状態変化を支える動きだけ残す

### Sprite Atlas-Inspired Motion Strategy

game-labs の spritesheet 方針を、既存PNGを入力にしたAtlas rendererへ転用する。

- `PetAnimationState` から `motionRow` / `frames` / `frameMs` / `anchor` を引く
- 既存PNGには `data-motion-row` / `data-motion-slot` と motion class を付ける
- Atlas rendererを正式なデフォルトとして `src/services/petAtlas.ts` で8スロットのフレーム列を固定する
- `speaking` は音量由来の口開き状態から開始し、`thinking` / `failed` は状態優先の表情に切り替える
- reduced-motion 時はフレーム進行を止め、先頭フレームだけを表示する
- Atlas契約は `public/images/zundamon/motion-manifest.json` に沿って維持する。既存PNGは明示fallbackとして残す
- 新規ずんだもんsprite生成は、seed frame・利用規約・クレジット方針を確認してから行う

これは「かわいい絵を増やす」工程ではなく、motion row / slot とQA可能なmanifestを先に作る工程。

### Atlas Sprite Artifacts

既存PNGのみを使う決定論的なAtlasを生成した。初期の単一12行atlasは表示が小さく解像感も落ちたため、`base` / `reaction` / `resident` の3分割へ変更した。

- Generator: `scripts/generate-zundamon-preview-atlas.mjs`
- Manifest: `public/images/zundamon/generated/zundamon-preview-manifest.json`
- Base atlas: `public/images/zundamon/generated/zundamon-existing-png-base-atlas.png`
- Reaction atlas: `public/images/zundamon/generated/zundamon-existing-png-reaction-atlas.png`
- Resident atlas: `public/images/zundamon/generated/zundamon-existing-png-resident-atlas.png`
- Contact sheets: `public/images/zundamon/generated/zundamon-existing-png-*-contact-sheet.png`

このAtlasはruntimeの正式デフォルトである。contact sheetは320x360固定セル、8列、row/slot表現、split atlasを確認するQA専用で、runtime assetとして読み込まない。

### Runtime Atlas Renderer

split atlas は正式なdefault表示へ昇格した。PNG renderer はfallbackとして残す。

- Default: 3分割Atlas renderer
- Fallback toggle: StatusBar の `Atlas` / `PNG` ボタン
- Direct atlas URL: `http://localhost:5173/?petSkin=atlas`
- Direct PNG fallback URL: `http://localhost:5173/?petSkin=png`
- Stored opt-in: `localStorage.zundamon-pet-skin = "atlas-preview"`
- Contract: `docs/zundamon-atlas-contract.md`

runtime側は `src/services/petAtlas.ts` で `PetAnimationState` から atlas group/row を引き、`src/components/PetAtlasSprite.tsx` で background-position を計算して固定セルを切り抜く。StatusBar toggle は `localStorage` に保存し、PNGは明示fallbackとして選択できる。

正式な維持条件は、生成manifestとruntime mappingが一致し、contact sheet QAで隣フレーム混入・scale jump・row違いがないこと。PNG fallbackはライセンス確認済みの明示的な代替として残す。

## Phase C: Image Generation Asset Pipeline

画像生成は、UIの構造が固まってから入れる。背景やボタンを先に画像化すると、状態設計やアクセシビリティが置いていかれる。

### Candidate Assets

- `public/images/ui/background-panel.webp`: アプリ全体の抽象的な companion cockpit texture
- `public/images/ui/readiness-surface.webp`: readiness panel の薄い質感。primary runtime asset
- `public/images/ui/readiness-surface.png`: PNG fallback と provenance-preserving reference
- `public/images/ui/button-primary-sheen.webp`: primary button 用の微細な光沢/縁取り
- `public/images/ui/status-chip-texture.webp`: READY / TEXT MODE / SETUP NEEDED の状態chip質感

### Prompt Direction

生成する画像は、ずんだもん本人や既存ブランド表現を直接描かず、抽象化したUI素材にする。

```text
Use case: stylized-concept
Asset type: compact app UI texture for a local AI desktop companion
Primary request: create a subtle premium cockpit-like surface texture for a resident companion app
Scene/backdrop: dark glass, zunda-green accents, cyan service telemetry lines, soft depth, no text
Constraints: no characters, no logos, no readable text, no brand imitation, no heavy glare, no busy details
Output intent: small WebP background layer behind CSS-controlled UI
```

### Asset Policy

game-labs の方針を転用する。

- Gitに入れる: runtimeで実際に参照する軽量WebP、必要最小限のPNG fallback、manifest、生成プロンプト
- Gitに入れない: raw generations、rejected variants、大きな比較画像、動画、録画
- raw outputs は `YAMAMON_ARTIFACT_ROOT/dev-labs/zundamon-chat/generated-assets/` に置く
- runtime asset は `public/images/ui/` に置き、`docs/commercial-ux-strategy.md` または manifest に生成プロンプトと用途を残す
- CSSだけで表現できる状態、focus、disabled、hover は画像にしない

### Runtime Assets

現在のruntime asset:

- `public/images/ui/readiness-surface.webp`
- `public/images/ui/readiness-surface.png`
- `public/images/ui/asset-manifest.json`

`readiness-surface.webp` は `cwebp -q 82` で生成した primary runtime texture。PNG は fallback と生成履歴保持のために残す。AVIF はローカル環境に `avifenc` が無かったため未生成。

## Quality Gates

- 3秒で主目的と次actionが分かる
- keyboard focus が見える
- icon-only / image-backed controls に accessible name がある
- mobile幅で文言が重ならない
- service failure に原因、影響、復旧手段がある
- generated asset が読み込めなくてもUIが破綻しない

## Commercial License Preflight

商用化前に、UIUXとは別ゲートとしてライセンス確認を通す。

- VOICEVOXずんだもん等の音源利用規約: https://zunko.jp/con_ongen_kiyaku.html
- VOICEVOX音声ライブラリ規約集: https://github.com/VOICEVOX/voicevox_vvm/blob/main/TERMS.txt

確認すること:

- アプリ紹介画面や設定画面に必要なクレジットを表示する
- 音声ライブラリごとの利用条件を混同しない
- 公式キャラクター画像やブランド表現を画像生成プロンプトに直接混ぜない
- 法人提供、スポンサー、広告、課金、再配布の形態が決まった時点で再確認する
