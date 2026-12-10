---
surface: product-ui
source_kind: product-ui
routing_rule: R-FRONTEND-DESIGN-001
audience: 日本語でキャラクターと気軽に話したい人
primary_job: ずんだもんの顔を見ながら話しかけ、返事を聞く
visual_thesis: やわらかい生成り色の空間に、目が合うずんだもんを大きく置く。
design_dials:
  visual_variance: low
  motion_intensity: low
  information_density: low
  editorial_warmth: high
  product_sharpness: medium
motion_template_policy:
  intent: state-change
  frontend:
    family: css-transitions
    signature_moment: none
    reduced_motion: static-state
---

# Web VTuber stage

## Product context

Web版の最初のインクリメント。ローカルのOllama、Whisper、VOICEVOXに接続する。
完成したLive2Dモデル、全二重会話、音素同期、ネイティブ配布を示すものではない。

## Inventory / preserve / introduce

- Preserve: React 19 / Vite / TypeScript、ローカルサービス契約、緑のキャラクター識別、既存履歴データ。
- Existing CSS: `App.css` のlegacy UIは独立した既存部品に維持。新しい画面は `.vtuber-app` にscope。
- Fonts: 既存system Japanese sansのみ。追加font取得なし。
- Introduce: 生成り背景、深緑の本文、枝豆色のaction、1つの大きなportrait。
- Prototype illustration: `public/images/zundamon/vtuber/`。利用条件は公開前確認が必要。

## Composition

MF-04 Product / Workbenchを会話ステージに変形する。
主役はportrait、下に1つの主要action。字幕・応答本文はステージに置かず、履歴dialogで確認する。
設定dialogには順序付き台本・キーワード応答の編集欄を置き、呼びかけ例・固定返答・聞き返しを保存する。
台本の保存結果・未保存状態・進行位置を明示し、会話中の編集は無効化する。
反応モードは順番／キーワードを選択できる。キーワードでは呼びかけ欄を「反応キーワード」とし、進行表示・リセットの代わりに部分一致・上側優先・繰り返し可能の説明を出す。既存フォームの色・余白・44px操作域を維持し、新規モーションは追加しない。
入力欄は「文字で話す」から開く。初回接続失敗は短い案内と設定への導線で示す。
カードグリッド、開発モデル名の常時表示、装飾用影、無意味な数字を置かない。

## Tokens

背景 `--stage-paper: #f5f3eb`、本文 `--stage-ink: #203d31`、accent `--stage-accent: #557d35`。
補助本文 `--stage-muted: #667367`、境界 `--stage-line: #d8ddcf`。
Spacing: 4/8/12/16/24/32/48。タッチ操作44px以上。

## Motion contract

- 表情・口パク・瞬き・連続微動は `prefers-reduced-motion` に配慮し、発話終了で閉口・通常表情へ戻る。既存の色・フォント・レイアウト・字幕非表示を維持する。
- 以下の上半身v5契約は通常personaに適用する。旧companionも既存描画を維持する。
- 工数優先の上半身連続モーション試作。v1の通常上半身と独立した口・目差分を使用する。
- 全身2ポーズ切替は主画面で停止。v2の感情素材と独立プレビューは保持する。
- 現行はv5。喜び（happy/smug）は完成上半身のみを描画し、旧body/顔を重ねない。他の表情は原本body+v5顔差分。仕様はdocs/bust-expressions-v5.md、保守構成はdocs/maintenance.md。
- 上半身全体を最大1.45度・2.45pxの連続変形で動かす。頭・髪・胴体の独立リグではない。
- requestAnimationFrameでCSS変数のみ更新し、発話強度は240msで平滑化。定期blinkは140ms / 4.7秒。
- 口は実再生中かつ音量閾値超過で開く。無音時と停止時は閉じる。
- reduced-motion時は呼吸・ポーズ切替停止。口は発話情報として維持。
- ステージ上の字幕は表示しない。応答本文は履歴に保持し、音声とキャラクターの動作を主役にする。

## Anti-slop / acceptance

320px幅で横overflowなし。1280x800でportrait・次のaction・状態が判読可能。
長文は折り返し、履歴へ逃がす。dialogはEsc、focus trap、閉じた後のfocus復帰。
接続不能を成功として見せず、権限要求はユーザーの会話開始操作から行う。
