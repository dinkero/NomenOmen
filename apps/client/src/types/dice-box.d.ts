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

  export interface RollResult {
    /** Die notation (e.g. "2d20") */
    notation: string;
    /** Individual die values */
    value: number;
    sides: number;
    /** All results in the roll group */
    results?: RollResult[];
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
     * Roll dice using standard NdM notation.
     * To predetermine results use the `@value` syntax:
     *   "2d20@17,4"  → dice land on 17 and 4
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
