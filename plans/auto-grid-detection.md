# Auto-Grid Detection System for RPG Battle Maps

## Problem Statement

Most uploaded RPG battle maps have a "baked-in" grid — grid lines are drawn directly on the image. When a DM uploads such a map, NomenOmen's overlay grid must align perfectly with the map's existing grid lines. Currently the DM must manually adjust `gridCellPx`, `gridOffsetX`, and `gridOffsetY` by trial and error.

**Goal**: Automatically detect the map's grid parameters (cell size in pixels, X offset, Y offset) on upload, populate the existing `gridCellPx`/`gridOffsetX`/`gridOffsetY` fields, and allow the DM to verify/fine-tune in the existing DmGridPanel.

---

## Existing Architecture (What We Can Reuse)

### Data Model — Already Complete
The `maps` table already stores:
```
gridCellPx  integer  -- pixels per cell (default 70)
gridOffsetX integer  -- horizontal origin offset
gridOffsetY integer  -- vertical origin offset
```
Migration `0005_grid_offset.sql` already applied. **No DB changes needed.**

### Grid Rendering — Already Parameterized
[`GridLayer.ts`](../apps/client/src/components/map/GridLayer.ts) already supports `offsetX`, `offsetY`, and `cellPx`. The overlay simply needs the correct values.

### DM Fine-Tuning UI — Already Exists
[`DmGridPanel.tsx`](../apps/client/src/components/session/DmGridPanel.tsx) with sliders for all three parameters. Auto-detection just pre-fills these values.

---

## Algorithm: Frequency Analysis via Discrete Fourier Transform

### Why DFT/FFT over Edge Detection

Pure edge detection (Canny, Sobel) is fragile — RPG map borders, decorations, and shadows create false positives. A **frequency-domain approach** is more robust:

1. Sum pixel brightness along each column → 1D horizontal signal
2. Sum pixel brightness along each row → 1D vertical signal
3. Apply FFT to each signal
4. The dominant spatial frequency = 1/cellPx
5. Cross-correlate to find phase offset

This works because a regular grid creates a strong periodic signal in both dimensions, regardless of what art fills each cell.

### Algorithm Steps (Server-Side, Node.js)

```
INPUT: image file (PNG/JPEG/WEBP, any resolution)

1. DECODE image to raw RGBA pixel buffer
   - Use sharp (already a common Node dependency) or @canvas/image

2. COMPUTE column sums (horizontal projection)
   - For each x in [0..W]: sum = Σ (1 - brightness(x, y)) for all y
   - Result: 1D array of length W (dark pixels = grid lines = peaks)

3. COMPUTE row sums (vertical projection)
   - For each y in [0..H]: sum = Σ (1 - brightness(x, y)) for all x
   - Result: 1D array of length H

4. AUTOCORRELATION on each 1D signal
   - autocorr[k] = Σ signal[i] * signal[i+k]  for i in range
   - Find the first dominant peak at lag k > MIN_CELL_SIZE (e.g. 40px)
   - That peak lag = candidate cellWidth / cellHeight

5. SNAP to VTT standard sizes
   - Candidate sizes: 40, 50, 60, 70, 80, 100, 110, 120, 140, 150 px
   - Accept if |candidate - standard| < 8px; otherwise use nearest

6. FIND PHASE (offset)
   - Within the first detected period, find the x/y of the first strong peak
   - offsetX = (peak_x) % cellPx
   - offsetY = (peak_y) % cellPx

7. VALIDATE
   - Re-run with detected parameters; score = correlation strength
   - If score < threshold → return confidence: "low", suggest manual alignment
   - If score >= threshold → return confidence: "high"

OUTPUT: { cellPx, offsetX, offsetY, cellCountX, cellCountY, confidence }
```

### Library Choice

| Library | Pros | Cons |
|---|---|---|
| `sharp` | Fast, common, decodes any format | Large binary (~8MB) |
| `jimp` | Pure JS, already available | Slower for large images |
| Canvas API (server) | Standard | Requires `canvas` native module |

**Recommendation**: Use `sharp` if already installed (check `apps/server/package.json`); fall back to `jimp`. Both run in Node.js without browser context.

---

## System Architecture

```
DM uploads map image
       │
       ▼
POST /api/v1/maps/:mapId/image    (existing multipart endpoint)
       │
       ├─ Saves file to disk (existing behavior)
       │
       └─ CALLS analyzeGridFromImage(filePath)  [NEW]
              │
              ▼
       Returns: { cellPx, offsetX, offsetY, confidence }
              │
              ▼
       PATCH maps SET gridCellPx=cellPx,
                       gridOffsetX=offsetX,
                       gridOffsetY=offsetY
              │
              ▼
       Response includes new gridParams + confidence field
              │
              ▼
Client: CampaignPage receives updated map (existing query invalidation)
              │
              ▼
If confidence = "high": toast "Grid auto-detected! Verify in Grid Settings."
If confidence = "low":  toast "Grid not detected — please set manually."
              │
              ▼
DM enters session → opens DmGridPanel → sees pre-filled values → adjusts if needed
```

---

## Implementation Plan

### Phase 1 — Server-Side Detection (3 files)

**New file: `apps/server/src/modules/maps/grid-detection.ts`**
```typescript
export interface GridDetectionResult {
  cellPx: number;
  offsetX: number;
  offsetY: number;
  cellCountX: number;
  cellCountY: number;
  confidence: 'high' | 'medium' | 'low';
  score: number;
}

export async function analyzeGridFromImage(
  filePath: string,
  imageWidthPx: number,
  imageHeightPx: number,
): Promise<GridDetectionResult | null>
```

**Modified: `apps/server/src/modules/maps/maps.routes.ts`**
- In the `POST /maps/:mapId/image` handler (after saving file):
  1. Call `analyzeGridFromImage(savedPath, width, height)`
  2. If result returned, update `gridCellPx`, `gridOffsetX`, `gridOffsetY` in DB
  3. Add `gridDetection: { confidence, cellPx, offsetX, offsetY }` to response body

**Modified: `apps/server/package.json`**
- Add `"sharp": "^0.33.x"` (or `"jimp": "^1.x"`) to dependencies

### Phase 2 — Client-Side Feedback (2 files)

**Modified: `apps/client/src/pages/CampaignPage.tsx`**
- When `uploadMapImage` mutation succeeds and `response.gridDetection.confidence !== 'low'`:
  - Show toast: `"Grid detected (${cellPx}px cells). Fine-tune in Grid Settings if needed."`
- When `confidence === 'low'`:
  - Show toast: `"Grid lines not detected — open Grid Settings to align manually."`

**Modified: `apps/client/src/services/map.service.ts`**
- Extend `uploadMapImage` return type to include optional `gridDetection` field

### Phase 3 — VTT Grid Architect Prompt File (1 file)

**New file: `plans/vtt-grid-architect.md`**
- Reusable AI prompt for manual grid calibration when auto-detection fails
- Structured guide for the DM to identify `cellCountX`, `cellCountY`, `cellPx`, `offsetX`, `offsetY` from an image

---

## UX Flow After Implementation

```
1. DM creates map → uploads image in CampaignPage
2. Server analyzes image → detects gridCellPx=70, offsetX=12, offsetY=8
3. Client shows toast: "Grid detected (70px cells)."
4. DM activates the map → enters session
5. Grid overlay sits on top of map lines ← GOAL ACHIEVED
6. If grid is slightly off: DM opens Grid Settings → fine-tunes sliders → Apply
```

---

## Acceptance Criteria

- [ ] Uploading a map with standard-size grid (70px, 100px, 140px) auto-fills `gridCellPx`
- [ ] Grid overlay visually aligns with the map's drawn grid lines within ≤2px
- [ ] Low-confidence detection shows manual-calibration toast (not a silent failure)
- [ ] Detection does not block or slow the upload — it runs in < 2 seconds for typical maps
- [ ] DM can still override any auto-detected value via the existing DmGridPanel sliders
- [ ] Zero DB schema changes required (all fields already exist)

---

## Risk Assessment

| Risk | Mitigation |
|---|---|
| Decorative map borders confuse edge detection | Crop center 60% of image before analysis |
| Maps with irregular/hex grids return garbage | Snap-to-standard + confidence gate; low confidence → manual mode |
| `sharp` binary not available in Docker | Use `jimp` as pure-JS fallback; or add `sharp` to Dockerfile |
| Very large images (4K+) slow server | Downsample to max 2000px on longest edge before analysis |
| No baked-in grid at all | Algorithm returns null → no DB update, "manual calibration" toast |

---

## Recommended First Implementation Slice

**Phase 1 only** — server detection + DB update + response field.

This is the highest-value change with zero client UI risk:
- DM uploads map → gets correct grid automatically
- If confidence is low, nothing changes from current behavior
- Client toast can be added in a follow-up PR

**Files for first slice:**
1. `apps/server/src/modules/maps/grid-detection.ts` (new, ~200 lines)
2. `apps/server/src/modules/maps/maps.routes.ts` (modify POST image handler, ~15 lines)
3. `apps/server/package.json` (add `sharp` or `jimp`, 1 line)
