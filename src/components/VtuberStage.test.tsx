import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { VtuberStage } from './VtuberStage'

describe('character-only conversation stage', () => {
  it('does not render the response panel underneath the character', () => {
    const html = renderToStaticMarkup(<VtuberStage
      amplitude={0} isSpeaking={false} isThinking={false} emotion="normal"
      messages={[]} subtitle="この返答をステージに表示しない" status="待機中"
      active={false} busy={false} starting={false} canText canVoice notice={null}
      settings={null} onSend={() => {}} onVoice={() => {}} onStop={() => {}}
    />)
    expect(html).not.toContain('この返答をステージに表示しない')
    expect(html).not.toContain('aria-label="ずんだもんの返事"')
    expect(html).toContain('会話の履歴')
    expect(html).toContain('音声で話す')
  })
})
