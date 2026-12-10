import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { Emotion } from '../types'
import {
  validateScenarioConfig,
  type ScenarioConfig,
  type ScenarioTemplate,
} from '../services/scenario'
import './ScenarioSettings.css'

interface Props {
  config: ScenarioConfig
  disabled: boolean
  cursor: number
  onSave: (config: ScenarioConfig) => string | null
  onReset: () => void
}

type Feedback = { kind: 'success' | 'error'; message: string }

const MAX_TEMPLATES = 20
const MAX_TRIGGERS = 8
const MAX_TRIGGER_LENGTH = 300
const MAX_TITLE_LENGTH = 80
const MAX_RESPONSE_LENGTH = 1000

const emotionOptions: readonly { value: Emotion; label: string }[] = [
  { value: 'normal', label: '通常' },
  { value: 'happy', label: '喜び' },
  { value: 'excited', label: '楽しさ' },
  { value: 'angry', label: '怒り' },
  { value: 'surprised', label: '驚き' },
  { value: 'thinking', label: '考え中' },
  { value: 'sad', label: '哀しみ' },
  { value: 'smug', label: '得意げ' },
]

function cloneConfig(config: ScenarioConfig): ScenarioConfig {
  return {
    version: 1,
    enabled: config.enabled,
    mode: config.mode ?? 'sequential',
    templates: config.templates.map((template) => ({
      ...template,
      triggers: [...template.triggers],
    })),
    fallbackResponse: config.fallbackResponse,
    fallbackEmotion: config.fallbackEmotion,
  }
}

function createTemplate(index: number): ScenarioTemplate {
  return {
    id: `scenario-${Date.now()}-${index}`,
    title: '',
    triggers: [''],
    response: '',
    emotion: 'normal',
  }
}

function isEmotion(value: string): value is Emotion {
  return emotionOptions.some((option) => option.value === value)
}

function normalizeConfig(config: ScenarioConfig): ScenarioConfig {
  return {
    ...config,
    templates: config.templates.map((template) => ({
      ...template,
      id: template.id.trim(),
      title: template.title.trim(),
      triggers: template.triggers.map((trigger) => trigger.trim()),
      response: template.response,
    })),
    fallbackResponse: config.fallbackResponse,
  }
}

function getValidationMessage(config: ScenarioConfig): string | null {
  const triggerLabel = config.mode === 'keyword' ? '反応キーワード' : '呼びかけ例'
  if (config.templates.length > MAX_TEMPLATES) return `シナリオは${MAX_TEMPLATES}件まで登録できます。`
  for (const [index, template] of config.templates.entries()) {
    const row = index + 1
    if (!template.id) return `${row}行目のIDが空です。`
    if (!template.title.trim()) return `${row}行目のタイトルを入力してください。`
    if (template.title.length > MAX_TITLE_LENGTH) return `${row}行目のタイトルは${MAX_TITLE_LENGTH}文字以内です。`
    if (template.triggers.length === 0 || template.triggers.length > MAX_TRIGGERS) {
      return `${row}行目の${triggerLabel}は1〜${MAX_TRIGGERS}件にしてください。`
    }
    if (template.triggers.some((trigger) => !trigger.trim())) return `${row}行目に空の${triggerLabel}があります。`
    if (template.triggers.some((trigger) => trigger.length > MAX_TRIGGER_LENGTH)) {
      return `${row}行目の${triggerLabel}は1件${MAX_TRIGGER_LENGTH}文字以内です。`
    }
    if (!template.response.trim()) return `${row}行目の固定する返答を入力してください。`
    if (template.response.length > MAX_RESPONSE_LENGTH) return `${row}行目の返答は${MAX_RESPONSE_LENGTH}文字以内です。`
    if (!isEmotion(template.emotion)) return `${row}行目の表情が不正です。`
  }
  if (!config.fallbackResponse.trim()) return '一致しないときの固定返答を入力してください。'
  if (config.fallbackResponse.length > MAX_RESPONSE_LENGTH) {
    return `一致しないときの返答は${MAX_RESPONSE_LENGTH}文字以内です。`
  }
  if (!isEmotion(config.fallbackEmotion)) return '一致しないときの表情が不正です。'
  if (!validateScenarioConfig(config)) return '台本の内容を確認してください。'
  return null
}

function progressLabel(cursor: number, total: number): string {
  if (total === 0) return '進行: 0 / 0'
  const completed = Math.min(Math.max(cursor, 0), total)
  return `進行: ${completed === total ? total : completed + 1} / ${total}`
}

function progressMessage(cursor: number, templates: readonly ScenarioTemplate[]): string {
  const current = templates[cursor]
  return current
    ? `次のシナリオ: ${current.title || 'タイトル未入力'}`
    : '台本は最後まで進みました。再演は進行を先頭に戻してください。'
}

function updateTemplate(
  config: ScenarioConfig,
  index: number,
  update: (template: ScenarioTemplate) => ScenarioTemplate,
): ScenarioConfig {
  return {
    ...config,
    templates: config.templates.map((template, templateIndex) =>
      templateIndex === index ? update(template) : template),
  }
}

function EmotionSelect({
  ariaLabel,
  value,
  disabled,
  onChange,
}: {
  ariaLabel: string
  value: Emotion
  disabled: boolean
  onChange: (emotion: Emotion) => void
}) {
  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value
    if (isEmotion(value)) onChange(value)
  }
  return <select aria-label={ariaLabel} value={value} disabled={disabled} onChange={handleChange}>
    {emotionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>
}

function TemplateRow({
  template,
  index,
  total,
  disabled,
  keyword,
  onChange,
  onMove,
  onRemove,
}: {
  template: ScenarioTemplate
  index: number
  total: number
  disabled: boolean
  keyword: boolean
  onChange: (update: (template: ScenarioTemplate) => ScenarioTemplate) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}) {
  const row = index + 1
  return <fieldset className="scenario-settings__row" disabled={disabled}>
    <legend>{row}. {template.title || '新しいシナリオ'}</legend>
    <label className="scenario-settings__field">タイトル
      <input aria-label={`シナリオ${row}のタイトル`} value={template.title} maxLength={MAX_TITLE_LENGTH}
        onChange={(event) => {
          const value = event.target.value
          onChange((current) => ({ ...current, title: value }))
        }} />
      <small>{template.title.length} / {MAX_TITLE_LENGTH}</small>
    </label>
    <label className="scenario-settings__field">{keyword ? '反応キーワード' : '呼びかけ例'}（1行1件）
      <textarea aria-label={`シナリオ${row}の${keyword ? '反応キーワード' : '呼びかけ例'}`} value={template.triggers.join('\n')} rows={3}
        maxLength={MAX_TRIGGERS * (MAX_TRIGGER_LENGTH + 1)}
        onChange={(event) => {
          const value = event.target.value
          onChange((current) => ({ ...current, triggers: value.split(/\r?\n/) }))
        }} />
      <small>最大{MAX_TRIGGERS}件・1件{MAX_TRIGGER_LENGTH}文字</small>
    </label>
    <label className="scenario-settings__field">固定する返答
      <textarea aria-label={`シナリオ${row}の固定する返答`} value={template.response} rows={4}
        maxLength={MAX_RESPONSE_LENGTH}
        onChange={(event) => {
          const value = event.target.value
          onChange((current) => ({ ...current, response: value }))
        }} />
      <small>{template.response.length} / {MAX_RESPONSE_LENGTH}</small>
    </label>
    <label className="scenario-settings__field">表情
      <EmotionSelect ariaLabel={`シナリオ${row}の表情`} value={template.emotion} disabled={disabled}
        onChange={(emotion) => onChange((current) => ({ ...current, emotion }))} />
    </label>
    <div className="scenario-settings__row-actions" aria-label={`シナリオ${row}の操作`}>
      <button type="button" disabled={disabled || index === 0} onClick={() => onMove(-1)}>上へ</button>
      <button type="button" disabled={disabled || index === total - 1} onClick={() => onMove(1)}>下へ</button>
      <button type="button" disabled={disabled} onClick={onRemove}>この行を削除</button>
    </div>
  </fieldset>
}

export function ScenarioSettings({ config, disabled, cursor, onSave, onReset }: Props) {
  const [draft, setDraft] = useState<ScenarioConfig>(() => cloneConfig(config))
  const [dirty, setDirty] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const changeDraft = (update: (current: ScenarioConfig) => ScenarioConfig) => {
    if (disabled) return
    setDraft((current) => update(current))
    setDirty(true)
    setFeedback(null)
  }

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled) return
    const normalized = normalizeConfig(draft)
    const validationError = getValidationMessage(normalized)
    if (validationError) {
      setFeedback({ kind: 'error', message: validationError })
      return
    }
    const saveError = onSave(normalized)
    if (saveError) {
      setFeedback({ kind: 'error', message: saveError })
      return
    }
    setDraft(normalized)
    setDirty(false)
    setFeedback({ kind: 'success', message: '台本を保存しました。' })
  }

  const handleReset = () => {
    if (disabled) return
    onReset()
    setFeedback({ kind: 'success', message: '進行を先頭に戻しました。' })
  }

  const addTemplate = () => {
    if (draft.templates.length >= MAX_TEMPLATES) return
    changeDraft((current) => ({
      ...current,
      templates: [...current.templates, createTemplate(current.templates.length)],
    }))
  }

  const removeTemplate = (index: number) => changeDraft((current) => ({
    ...current,
    templates: current.templates.filter((_, templateIndex) => templateIndex !== index),
  }))

  const moveTemplate = (index: number, offset: -1 | 1) => changeDraft((current) => {
    const target = index + offset
    if (target < 0 || target >= current.templates.length) return current
    const templates = [...current.templates]
    const [moved] = templates.splice(index, 1)
    if (!moved) return current
    templates.splice(target, 0, moved)
    return { ...current, templates }
  })

  const safeCursor = Math.min(Math.max(cursor, 0), draft.templates.length)
  const keyword = draft.mode === 'keyword'
  return <section className="scenario-settings" aria-disabled={disabled} data-scenario-disabled={disabled ? 'true' : 'false'}>
    <details>
      <summary>台本・固定セリフ</summary>
      <form onSubmit={handleSave}>
        <p className="scenario-settings__lead">
          呼びかけに応じて登録したセリフを返します。音声・文字の両方で使います。変更は保存後に反映されます。
        </p>
        <label className="scenario-settings__toggle">
          <input type="checkbox" checked={draft.enabled} disabled={disabled}
            onChange={(event) => {
              const checked = event.target.checked
              changeDraft((current) => ({ ...current, enabled: checked }))
            }} />
          <span>シナリオ応答を有効にする</span>
        </label>
        <label className="scenario-settings__field">反応モード
          <select aria-label="反応モード" value={draft.mode ?? 'sequential'} disabled={disabled}
            onChange={(event) => {
              const mode = event.target.value
              if (mode === 'sequential' || mode === 'keyword') changeDraft((current) => ({ ...current, mode }))
            }}>
            <option value="sequential">順番に進む（自然言語判定）</option>
            <option value="keyword">キーワード反応（順不同）</option>
          </select>
          <small>{keyword
            ? '発言にいずれかのキーワードを含むと何度でも反応します。複数一致は一覧の上側を優先。LLM判定は使いません。'
            : '現在の段への呼びかけを自然言語で判定し、返答するたびに次の段へ進みます。'}</small>
        </label>
        {!keyword && <div className="scenario-settings__progress" aria-label="台本の進行">
          <strong>{progressLabel(safeCursor, draft.templates.length)}</strong>
          <span>{progressMessage(safeCursor, draft.templates)}</span>
        </div>}
        <div className="scenario-settings__toolbar">
          <button type="button" disabled={disabled || draft.templates.length >= MAX_TEMPLATES} onClick={addTemplate}>
            シナリオを追加
          </button>
          {!keyword && <button type="button" disabled={disabled} onClick={handleReset}>進行を先頭に戻す</button>}
        </div>
        <div className="scenario-settings__rows">
          {draft.templates.map((template, index) => <TemplateRow key={template.id || index} template={template}
            index={index} total={draft.templates.length} disabled={disabled} keyword={keyword}
            onChange={(update) => changeDraft((current) => updateTemplate(current, index, update))}
            onMove={(offset) => moveTemplate(index, offset)} onRemove={() => removeTemplate(index)} />)}
        </div>
        {draft.templates.length === 0 && <p className="scenario-settings__empty">シナリオがありません。追加して台本を作成してください。</p>}
        <fieldset className="scenario-settings__fallback" disabled={disabled}>
          <legend>台本に一致しないとき</legend>
          <label className="scenario-settings__field">固定する返答
            <textarea aria-label="台本に一致しないときの固定する返答" value={draft.fallbackResponse} rows={3}
              maxLength={MAX_RESPONSE_LENGTH}
              onChange={(event) => {
                const value = event.target.value
                changeDraft((current) => ({ ...current, fallbackResponse: value }))
              }} />
            <small>{draft.fallbackResponse.length} / {MAX_RESPONSE_LENGTH}</small>
          </label>
          <label className="scenario-settings__field">表情
            <EmotionSelect ariaLabel="台本に一致しないときの表情" value={draft.fallbackEmotion} disabled={disabled}
              onChange={(fallbackEmotion) => changeDraft((current) => ({ ...current, fallbackEmotion }))} />
          </label>
        </fieldset>
        <div className="scenario-settings__footer">
          <span className={dirty ? 'scenario-settings__dirty' : 'scenario-settings__saved'}>
            {dirty ? '未保存の変更があります' : '保存済み'}
          </span>
          <button type="submit" disabled={disabled || !dirty}>保存</button>
        </div>
        {feedback && <p className={`scenario-settings__feedback scenario-settings__feedback--${feedback.kind}`}
          role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
      </form>
    </details>
  </section>
}
