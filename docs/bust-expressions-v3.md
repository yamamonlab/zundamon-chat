# 上半身の表情差分 v3

履歴資料。現行の描画・生成手順は[表情v5](bust-expressions-v5.md)を参照する。以下はv3時点の仕様。

通常・喜び・怒り・哀しみ・楽しさを、既存上半身の顔領域だけに重ねる。
胴体・髪の外形・連続モーションは既存素材とuseBustMotionを維持。
既存Emotionのexcitedはfun、smugはhappy、thinking/surprisedはnormalへ対応する。

## 素材契約

- Runtime: public/images/zundamon/vtuber/expressions-v3/faces.png
- 1120×950 RGBA、セル280×190、5行×4列。
- 行: normal/happy/angry/sad/fun。
- 列: 目開口閉、目開口開、目閉口閉、目閉口開。
- 元body内anchor=(180,235)。周囲6pxは境界をぼかす。
- src/assets/bust-expression-manifest.jsonが描画座標の正本。
- 口は実再生振幅、blinkは既存周期に従う。動きを減らす設定でも感情は残る。

## 生成・再現

組み込みimage_genでv1シートを参照編集。変更を顔の目・眉・口に限定し、
左右位置・髪・姿勢・衣装・肌色を保持するよう指定。
左列は目開口閉、中列は目開口開、右列は目閉口閉。
喜び／楽しさは初回の差が小さかったため強調して再生成した。

game-sprite-atlas-pipelineに沿って顔登録座標を検証し、
scripts/prepare-bust-expressions.pyで顔領域を固定座標抽出・正規化・合成。
通常はv1原本、他は生成編集画像。第4状態は閉眼部分と開口部分の決定論的合成。
全身の可視bboxではなく、編集で保持した顔の登録座標を使い、顔以外を取り込まない。
元画像の市松模様や背景は顔の抽出範囲外であり、runtimeへ入れない。

元画像対応表・採用プロンプト・ラベル付き全20状態contactはworkspace artifactsの
zundamon-chat/bust-expressions-v3に保存。再生成は同ディレクトリsources.jsonを
--sourcesに渡し、--outと--contactを指定する。Pillow/NumPyが必要。

生成イラストの試作であり公式素材とは称さない。公開時の権利確認は別途必要。
目閉じ時は細かな目元の感情差が弱まる。真正な頭・髪の独立リグは未実装。

## 検証

20件の表情選択テスト、4状態の描画コンポーネントテスト、実App5表情の座標/胴体不変E2E、既存連続motion/音声E2Eを実行。
ラベル付きcontactと本体重ね合わせを目視確認。幅320pxで横はみ出しなし。
