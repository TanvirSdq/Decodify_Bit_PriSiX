/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind clean action intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`,
 * `input.consumeDash()`, `input.consumePhase()`, `input.consumeMute()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyC'];
const PHASE_KEYS = ['KeyX', 'KeyE'];
const MUTE_KEYS = ['KeyM'];

const CAPTURED = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...DOWN_KEYS,
  ...JUMP_KEYS,
  ...DASH_KEYS,
  ...PHASE_KEYS,
  ...MUTE_KEYS,
]);

export interface ScriptedInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed?: boolean;
  phasePressed?: boolean;
}

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private phaseQueued = false;
  private muteQueued = false;
  private touch = { left: false, right: false, jump: false, dash: false };
  private scripted: ScriptedInput | null = null;
  private scriptedJumpQueued = false;
  private scriptedDashQueued = false;
  private scriptedPhaseQueued = false;
  private gameplayActive = false;

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /** Only preventDefault during active gameplay so menu scenes receive Arrow/Space/M keys. */
  setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    if (!active) this.clearTransient();
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      if (this.gameplayActive) event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (DASH_KEYS.includes(event.code)) this.dashQueued = true;
      if (PHASE_KEYS.includes(event.code)) this.phaseQueued = true;
      if (MUTE_KEYS.includes(event.code)) this.muteQueued = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      this.held.delete(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left = this.touch.right = this.touch.jump = this.touch.dash = false;
  };

  get left(): boolean {
    return this.scripted
      ? this.scripted.left
      : this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.scripted
      ? this.scripted.right
      : this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.scripted
      ? this.scripted.jumpHeld
      : this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (this.scripted) {
      if (!this.scriptedJumpQueued) return false;
      this.scriptedJumpQueued = false;
      return true;
    }
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /** Returns true exactly once per dash press (Shift / C). */
  consumeDash(): boolean {
    if (this.scripted) {
      if (!this.scriptedDashQueued) return false;
      this.scriptedDashQueued = false;
      return true;
    }
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  /** Returns true exactly once per phase-shift press (X / E). */
  consumePhase(): boolean {
    if (this.scripted) {
      if (!this.scriptedPhaseQueued) return false;
      this.scriptedPhaseQueued = false;
      return true;
    }
    if (!this.phaseQueued) return false;
    this.phaseQueued = false;
    return true;
  }

  /** Returns true exactly once per mute press (M). */
  consumeMute(): boolean {
    if (!this.muteQueued) return false;
    this.muteQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: 'left' | 'right' | 'jump' | 'dash' | 'phase', down: boolean): void {
    if (action === 'phase') {
      if (down) this.phaseQueued = true;
      return;
    }
    this.touch[action] = down;
    if (action === 'jump' && down) this.jumpQueued = true;
    if (action === 'dash' && down) this.dashQueued = true;
  }

  /** Replaces manual movement with a scripted route while autoplay is active. */
  setScriptedInput(state: ScriptedInput | null): void {
    if (state?.jumpPressed) this.scriptedJumpQueued = true;
    if (state?.dashPressed) this.scriptedDashQueued = true;
    if (state?.phasePressed) this.scriptedPhaseQueued = true;
    this.scripted = state;
    if (!state) {
      this.scriptedJumpQueued = false;
      this.scriptedDashQueued = false;
      this.scriptedPhaseQueued = false;
    }
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.dashQueued = false;
    this.phaseQueued = false;
    this.muteQueued = false;
    this.scripted = null;
    this.scriptedJumpQueued = false;
    this.scriptedDashQueued = false;
    this.scriptedPhaseQueued = false;
    this.touch.left = this.touch.right = this.touch.jump = this.touch.dash = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
