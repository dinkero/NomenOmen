// ---------------------------------------------------------------------------
// Type declarations for @3d-dice/dice-box (no upstream types available)
// ---------------------------------------------------------------------------

declare module '@3d-dice/dice-box' {
  export interface DiceBoxConfig {
    /**
     * CSS selector string of the container element to attach the canvas to.
     * Used by the v1.1.0+ single-object constructor API:
     *   new DiceBox({ container: '#my-div', assetPath: '...' })
     * Previously this was the first positional argument.
     */
    container?: string;
    /** Path to the static assets directory (served from public/) */
    assetPath: string;
    /** Canvas element id (auto-generated if not provided) */
    id?: string;
    /** Scale of the dice (default 6) */
    scale?: number;
    /** Gravity multiplier (default 1) */
    gravity?: number;
    /** Spin force applied on throw (default 6) */
    spinForce?: number;
    /** Throw force applied on throw (default 5) */
    throwForce?: number;
    /** Theme name from assets/themes (default 'default') */
    theme?: string;
    /** Die colour override (CSS colour string) */
    themeColor?: string;
    /** Enable offscreen rendering via Worker (default true if supported) */
    offscreen?: boolean;
  }

  /** Shape of a single die result within a roll group */
  export interface DieResult {
    /** The face-up value this die landed on */
    value: number;
    sides: number | string;
    dieType: string;
  }

  /**
   * Shape of a roll group returned by getRollResults() / onRollComplete.
   * One group per distinct die notation term (e.g. "2d6" = one group with qty=2).
   */
  export interface RollResult {
    /** Die notation (e.g. "2d20") */
    notation: string;
    /** die type string, e.g. "d20" */
    dieType?: string;
    /** Number of dice in this group */
    qty: number;
    /** Number of faces on each die */
    sides: number | string;
    /** Flat modifier for this group */
    modifier: number;
    /** Total value of this group (sum of die values + modifier) */
    value: number;
    /** Individual die results */
    rolls: DieResult[];
  }

  export default class DiceBox {
    /**
     * v1.1.0+ API: pass a single config object that includes `container`.
     * Legacy two-argument form: new DiceBox(selector, config) — still works
     * but triggers a console.warn and mutates the config object.
     */
    constructor(config: DiceBoxConfig);
    /** @deprecated Use single-object constructor. Pass selector as config.container. */
    constructor(selector: string, config?: DiceBoxConfig);

    /**
     * Initialize the physics worker and set up the canvas.
     * Must be called once before any roll().
     */
    init(): Promise<DiceBox>;

    /**
     * Roll dice using standard NdM notation, e.g. "2d20" or "2d6+4".
     * Note: @3d-dice/dice-box does NOT support @value face-forcing syntax.
     * The physics simulation is non-deterministic; face-up values are returned
     * via onRollComplete and can be captured to display the visible result.
     */
    roll(notation: string | string[]): Promise<RollResult[]>;

    /**
     * Clear the canvas and remove all dice.
     */
    clear(): Promise<void>;

    /**
     * Hide the canvas.
     */
    hide(): void;

    /**
     * Show the canvas.
     */
    show(): void;

    /**
     * Called when all dice have settled.
     */
    onRollComplete: ((results: RollResult[]) => void) | null;

    /**
     * Called when a die is picked up (interaction starts).
     */
    onDieClick: ((result: RollResult) => void) | null;
  }
}
