/**
 * 日本語テキストの文境界検出
 * LLMストリームのトークンを蓄積し、完全な文が完成した時点で返却する
 */

// 文の区切り文字
const SENTENCE_BOUNDARIES = /[。？！…\n?!]/

// 最大蓄積長（この長さを超えると強制分割）
const MAX_BUFFER_LENGTH = 80

// 先頭の感情タグを透過的に扱うための正規表現
const EMOTION_TAG_PATTERN = /^\[emotion:[\w]+\]/

export interface SentenceChunker {
  /** トークンを投入し、文が完成していればその文を返す。未完成ならnull */
  feed(token: string): string | null
  /** バッファに残っているテキストを強制的に返却し、バッファをクリアする */
  flush(): string | null
}

/**
 * 文チャンカーを生成する
 * トークンを内部バッファに蓄積し、文境界文字で分割して返す
 */
export function createSentenceChunker(): SentenceChunker {
  let buffer = ''

  /**
   * バッファから完成文を切り出す
   * 境界文字が見つかればその位置までを返し、残りはバッファに戻す
   */
  const tryExtractSentence = (): string | null => {
    // 感情タグを退避（先頭にある場合のみ）
    const emotionMatch = buffer.match(EMOTION_TAG_PATTERN)
    const emotionTag = emotionMatch ? emotionMatch[0] : ''
    const searchText = emotionMatch ? buffer.slice(emotionTag.length) : buffer

    // 検索対象テキストで最初の境界文字を探す
    const match = searchText.search(SENTENCE_BOUNDARIES)
    if (match === -1) return null

    // 境界文字を含めて切り出し
    const sentenceBody = searchText.slice(0, match + 1)
    const remaining = searchText.slice(match + 1)

    // バッファを残りのテキストで更新（感情タグは残り側には戻さない）
    buffer = remaining

    // 感情タグ + 文本体を返却
    return emotionTag + sentenceBody
  }

  /**
   * 最大長フォールバック: 境界がなく80文字を超えた場合の強制分割
   * 最後の境界文字位置を探し、なければそのまま80文字で切る
   */
  const forceSplit = (): string => {
    // 感情タグを退避
    const emotionMatch = buffer.match(EMOTION_TAG_PATTERN)
    const emotionTag = emotionMatch ? emotionMatch[0] : ''
    const searchText = emotionMatch ? buffer.slice(emotionTag.length) : buffer

    // 全角・半角スペース、読点も分割候補に含める
    const softBoundaryPattern = /[、，,\s]/
    let splitIndex = -1

    // 後ろから柔らかい境界を探す
    for (let i = searchText.length - 1; i >= 0; i--) {
      if (softBoundaryPattern.test(searchText[i] ?? '')) {
        splitIndex = i
        break
      }
    }

    // 柔らかい境界がなければMAX_BUFFER_LENGTHで強制切断
    const cutPoint = splitIndex > 0 ? splitIndex + 1 : Math.min(MAX_BUFFER_LENGTH, searchText.length)

    const sentenceBody = searchText.slice(0, cutPoint)
    const remaining = searchText.slice(cutPoint)

    buffer = remaining

    return emotionTag + sentenceBody
  }

  return {
    feed(token: string): string | null {
      buffer += token

      // バッファが空 or トークンだけならスキップ
      if (buffer.length === 0) return null

      // 境界文字による文の抽出を試みる
      const sentence = tryExtractSentence()
      if (sentence !== null) return sentence

      // 最大長フォールバック: 80文字超過で強制分割
      if (buffer.length > MAX_BUFFER_LENGTH) {
        return forceSplit()
      }

      return null
    },

    flush(): string | null {
      if (buffer.length === 0) return null
      const remaining = buffer
      buffer = ''
      return remaining
    },
  }
}
