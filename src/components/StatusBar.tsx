import type { ServiceStatus, ModelMode } from '../types'
import { getNextModelMode, OLLAMA_MODELS } from '../types'
import type { PetSkin } from '../services/petAtlas'
import { getPetSkinLabel } from '../services/petAtlas'
import type { OllamaModelAvailability } from '../services/ollama'

interface StatusBarProps {
  status: ServiceStatus
  modelMode: ModelMode
  onModelToggle: () => void
  ollamaModels?: OllamaModelAvailability
  isResidentSupported?: boolean
  isResidentOpen?: boolean
  onResidentToggle?: () => void | Promise<void>
  petSkin?: PetSkin
  onPetSkinToggle?: () => void
  selectedModel?: string
}

const statusLabel: Record<ServiceStatus['ollama'], string> = {
  connected: 'OK',
  disconnected: 'NG',
  checking: '...',
}

const statusColor: Record<ServiceStatus['ollama'], string> = {
  connected: '#4caf50',
  disconnected: '#f44336',
  checking: '#ff9800',
}

export function StatusBar({
  status,
  modelMode,
  onModelToggle,
  ollamaModels,
  isResidentSupported = false,
  isResidentOpen = false,
  onResidentToggle,
  petSkin = 'png',
  onPetSkinToggle,
  selectedModel,
}: StatusBarProps) {
  const current = OLLAMA_MODELS[modelMode]
  const skinLabel = getPetSkinLabel(petSkin)
  const installedCount = ollamaModels?.requiredModels.length
    ? ollamaModels.requiredModels.length - ollamaModels.missingModels.length
    : 0
  const selectedMissing = status.ollama === 'connected' && ollamaModels?.selectedModelInstalled === false
  const selectedName = selectedModel ?? current.model
  const modelTitle = selectedMissing
    ? `${selectedName} が未取得です。ollama pull ${selectedName} を実行してください。`
    : `クリックで ${OLLAMA_MODELS[getNextModelMode(modelMode)].label} に切替`
  const availabilityLabel = status.ollama === 'connected' && ollamaModels
    ? `${installedCount}/${ollamaModels.requiredModels.length}`
    : ''

  return (
    <div className="status-bar">
      <span className="status-bar__item">
        <span className="status-bar__dot" style={{ backgroundColor: statusColor[status.ollama] }} />
        Ollama ({statusLabel[status.ollama]})
      </span>
      <span className="status-bar__item">
        <span className="status-bar__dot" style={{ backgroundColor: statusColor[status.voicevox] }} />
        VOICEVOX ({statusLabel[status.voicevox]})
      </span>
      {isResidentSupported && onResidentToggle && (
        <button
          className="status-bar__resident-toggle"
          onClick={onResidentToggle}
          title={isResidentOpen ? '常駐表示を閉じる' : '別画面作業用に常駐表示を開く'}
        >
          {isResidentOpen ? '常駐表示中' : '常駐表示'}
        </button>
      )}
      {onPetSkinToggle && (
        <button
          className="status-bar__skin-toggle"
          onClick={onPetSkinToggle}
          title={petSkin === 'atlas-preview' ? 'PNG fallback表示に切替' : 'Atlas表示に戻す'}
        >
          {skinLabel}
        </button>
      )}
      <button
        className={['status-bar__model-toggle', selectedMissing ? 'status-bar__model-toggle--missing' : ''].join(' ')}
        onClick={onModelToggle}
        title={modelTitle}
      >
        {selectedName === current.model ? current.label : selectedName}
        {availabilityLabel && (
          <span className="status-bar__model-availability" aria-label="Ollama model availability">
            {selectedMissing ? '未取得' : availabilityLabel}
          </span>
        )}
      </button>
    </div>
  )
}
