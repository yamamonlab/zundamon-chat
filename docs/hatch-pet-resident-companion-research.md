# hatch-pet Applied Research: Resident Companion Experience

## Purpose

This note researches how the `hatch-pet` skill can improve zundamon-chat from a floating voice UI into a richer resident pet experience.

The goal is not to replace the current Zundamon character. The goal is to borrow the strongest parts of the Codex pet model: compact stateful animation, low-distraction presence, clear activity feedback, visual QA discipline, and packageable sprite assets.

## Current zundamon-chat Baseline

zundamon-chat currently provides:

- Floating companion UI with minimized and expanded modes.
- Manual text chat.
- Manual voice input.
- Realtime voice conversation loop.
- Ollama response streaming.
- Whisper transcription backend.
- VOICEVOX synthesis and amplitude-driven mouth state.
- Tauri desktop residency, tray behavior, notifications, and global shortcuts.
- Zundamon expression assets for eight emotions with open/closed mouth variants.

Current character assets are static expression pairs:

- `normal`
- `happy`
- `excited`
- `angry`
- `surprised`
- `thinking`
- `sad`
- `smug`

This already works well as an AITuber-like face layer, but it is still closer to a floating avatar than a resident pet. The pet-like behaviors are implicit in app state, not expressed as persistent body animation.

## hatch-pet Concepts Worth Reusing

### Fixed State Atlas

`hatch-pet` targets a fixed animated atlas:

- Grid: `8 columns x 9 rows`
- Cell: `192x208`
- Atlas: `1536x1872`
- Transparent background
- Unused cells fully transparent

Rows:

- `idle`: calm breathing/blinking
- `running-right`: moving right
- `running-left`: moving left
- `waving`: greeting/attention
- `jumping`: delight/activation
- `failed`: error/sad/deflated
- `waiting`: patient idle variant
- `running`: active work loop, not literal locomotion
- `review`: focused/inspecting/thinking

This maps cleanly to zundamon-chat's existing app states.

### Low-Distraction Idle

The `hatch-pet` rubric is strict about idle: calm, low-distraction, small breathing/blinking, no large gestures. This is important for a resident companion because it may sit on screen for hours.

For zundamon-chat, idle should feel alive but not steal attention.

### State-Specific Motion

The current app shows badges like `LISTENING`, `RECOGNIZING`, `THINKING`, and `SPEAKING`. A pet layer can show those states visually:

- listening: attentive waiting pose
- transcribing: focused/review pose
- generating: working/running pose
- speaking: mouth animation plus subtle body bounce
- error: failed pose
- notification/greeting: waving pose

### Visual QA Rules

`hatch-pet` treats visual consistency as a first-class acceptance criterion:

- Same silhouette and proportions across rows.
- Same face, palette, outline language, and prop design.
- No detached effects.
- No shadows, glows, dust, speed lines, or noisy particles.
- First idle frame works as a reduced-motion fallback.

This should become the QA bar for any future Zundamon resident-pet sprite sheet.

## Recommended Experience Direction

### 1. Add a Pet State Layer

Introduce a distinct `PetAnimationState` instead of overloading emotion.

Suggested state model:

```ts
export type PetAnimationState =
  | 'idle'
  | 'waiting'
  | 'listening'
  | 'transcribing'
  | 'generating'
  | 'speaking'
  | 'waving'
  | 'jumping'
  | 'failed'
  | 'review'
  | 'running-right'
  | 'running-left'
```

Then derive it from existing app state:

| App signal | Pet animation |
| --- | --- |
| minimized and inactive | `idle` |
| expanded and inactive | `waiting` |
| realtime `listening` | `waiting` or `review` |
| realtime `transcribing` | `review` |
| realtime `generating` | `running` |
| realtime `speaking` | `idle` with mouth overlay, or a dedicated talking variant |
| service error | `failed` |
| periodic greeting | `waving` |
| successful start | `jumping` |
| drag movement | `running-left` / `running-right` depending on pointer direction |

Keep emotion as a separate overlay or expression modifier. State answers "what is the pet doing?" Emotion answers "how does the pet feel?"

### 2. Replace Static Face Swaps With a Sprite Renderer

Add a `PetSprite` component that reads a Codex-compatible atlas and animates rows by CSS background position.

This makes zundamon-chat compatible with the same mental model as Codex pets:

- One atlas file.
- One manifest.
- Deterministic frame counts.
- Low-cost animation in web and Tauri.

Initial implementation can support:

- `spritesheet.webp`
- row/column metadata hardcoded from the hatch-pet contract
- per-row durations from `animation-rows.md`
- `prefers-reduced-motion` fallback to first idle frame

### 3. Keep Mouth Sync as a Separate Overlay

Codex pet sprites are not designed for realtime phoneme-level mouth sync. zundamon-chat already has amplitude-driven open/closed mouth assets.

Recommended path:

- Use the atlas for body/state animation.
- Keep the existing open/closed mouth expression layer as an overlay for speaking.
- Or generate a future Zundamon pet atlas with a neutral mouth and place mouth sprites above it.

This avoids exploding the atlas into state x emotion x mouth combinations.

### 4. Add Resident-Pet Micro Behaviors

Small behaviors can improve presence without adding major product complexity:

- Occasional blink or idle variant while inactive.
- Waving when the app starts, when a greeting notification fires, or when the user expands the mini view.
- Jumping on successful realtime start.
- Failed pose when Ollama, Whisper, or VOICEVOX health check fails.
- Review pose while transcribing or when the assistant is thinking.
- Working/running pose during long generation.
- Edge-aware glance when snapped to left or right side.
- Tiny "sleepy" idle after long inactivity, implemented as `waiting` or a future extra row.

Avoid detached icons, speech bubbles, floating symbols, or noisy particle effects. The pet should communicate mostly through pose and timing.

### 5. Make Minimized Mode Feel Like the Primary Pet

The current minimized mode is a circular avatar button. For a resident pet, minimized mode should be the living default, not just a launcher.

Suggested changes:

- Render the sprite without a circular badge by default in desktop mode.
- Keep a subtle hit area, but let the character silhouette be the visual object.
- Show a small state ring only while listening or when a service is unavailable.
- Use hover to invite expansion, not constant decoration.
- Preserve drag-to-edge behavior and stored position.

### 6. Add Pet Preferences

Useful settings:

- Animation intensity: `full`, `subtle`, `reduced`
- Idle greetings: on/off
- Auto-minimize after inactivity: on/off
- Always-on-top: on/off in Tauri
- Start at login: on/off in Tauri
- Pet skin: current expression PNG mode vs sprite atlas mode

These should be local settings only.

## Asset Strategy Options

### Option A: Use hatch-pet to Generate a New Zundamon-Style Atlas

Pros:

- Best pet experience.
- Aligns with Codex pet animation contract.
- Produces packageable assets and QA outputs.

Cons:

- Requires image generation workflow.
- Needs careful visual approval for Zundamon identity.
- Existing mouth-sync layer needs integration decisions.

Recommended when the product wants a real resident-pet identity.

### Option B: Build Sprite-Like Motion From Existing PNGs

Pros:

- Fastest implementation.
- No new image generation required.

Cons:

- Not truly hatch-pet quality.
- Body animation will be limited to transforms.
- QA cannot guarantee row-level animation consistency.

Recommended as a short prototype only.

### Option C: Hybrid

Use existing PNGs now, but implement the renderer and state model as if an atlas exists. Later, generate a proper atlas with hatch-pet.

Pros:

- Low-risk architecture first.
- Future assets can drop in without changing conversation logic.
- Keeps current Zundamon identity while improving behavior.

Cons:

- First version still lacks full pet animation.

This is the recommended implementation path.

## Proposed Implementation Plan

### Phase 1: Pet State Architecture

- Add `PetAnimationState` type.
- Add `derivePetAnimationState(...)` utility.
- Add tests for state mapping.
- Update Kiro requirements/design/tasks with pet-state behavior.
- Add a development-only debug overlay so long-running resident sessions can inspect pet state, emotion, voice playback, realtime state, service connectivity, minimized state, and dragging state without mixing those concerns.

### Manual Verification Checklist

- Startup: pet state settles to `waiting` or `idle`, while emotion remains a facial expression.
- Microphone standby: realtime listening maps to `listening`.
- User speech: VAD activity does not override `failed` or `dragging`.
- Whisper processing: transcription maps to `waiting`.
- Ollama response: generation maps to `thinking`.
- VOICEVOX playback: voice playback maps to `speaking`; mouth motion remains amplitude-driven.
- Dragging: drag gesture maps to `dragging`, unless service failure forces `failed`.
- Minimized: minimized companion maps to `minimized`, unless a higher-priority state applies.
- Ollama stopped: pet state is `failed`.
- Whisper stopped: pet state is `failed`.
- VOICEVOX stopped: pet state is `failed`.
- Response completion: pet state returns to the correct post-response state.
- Notification/greeting: future greeting events can map to `waving`.
- Success event: future success events can map to `jumping`.

### Phase 2: Resident Pet Renderer

- Add `PetSprite` component with atlas support.
- Add reduced-motion fallback.
- Add CSS variables for cell size, row, column, and frame timing.
- Keep existing PNG expression renderer as fallback.

### Phase 3: Micro Behaviors

- Trigger `waving` on expand/startup greeting.
- Trigger `jumping` on realtime start success.
- Trigger `failed` on service disconnection.
- Trigger `review` while transcribing.
- Trigger `running` while generating.
- Add drag-direction hints for `running-left` and `running-right`.

### Phase 4: Asset Production With hatch-pet

- Prepare a hatch-pet run for a compact Zundamon-inspired resident companion.
- Generate base and row strips using the official hatch-pet workflow.
- Review contact sheet, validation, and preview videos.
- Package the pet atlas.
- Integrate atlas as an optional skin in zundamon-chat.

### Phase 5: Desktop Polish

- Add local settings for animation intensity, idle greetings, autostart, and always-on-top.
- Make minimized desktop mode silhouette-first.
- Verify Tauri transparency and click/drag behavior.

## Technical Notes

### Suggested Files

- `src/types/pet.ts`
- `src/services/petState.ts`
- `src/components/PetSprite.tsx`
- `src/components/ResidentPet.tsx`
- `src/hooks/usePetMicroBehavior.ts`
- `public/pets/zundamon/pet.json`
- `public/pets/zundamon/spritesheet.webp`

### Pet Manifest Shape

Use a web-friendly manifest compatible with the Codex custom pet contract:

```json
{
  "id": "zundamon",
  "displayName": "Zundamon",
  "description": "A local-first resident Zundamon companion.",
  "spritesheetPath": "spritesheet.webp"
}
```

### Reduced Motion

If `prefers-reduced-motion: reduce` is active:

- Render the first `idle` frame.
- Keep mouth sync optional and subtle.
- Disable jumping, running, and waving loops unless user explicitly enables them.

## Risks

- A generated atlas may drift from the official Zundamon visual identity.
- Existing mouth-sync and atlas animation can conflict visually if layered poorly.
- Too much idle animation will make the companion distracting.
- Tauri transparent windows can make hit testing and drag behavior tricky.
- Asset licensing must be checked before distributing generated or derived Zundamon art.

## Recommendation

Adopt the hybrid path:

1. Implement pet-state architecture first.
2. Add an atlas-capable renderer behind the current UI.
3. Prototype micro behaviors with existing assets.
4. Generate a proper hatch-pet atlas only after the renderer and state mapping are stable.

This gives immediate UX improvement while keeping the expensive visual-generation step focused and testable.
