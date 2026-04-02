# Map Management & Token Spawning — Implementation Spec

> **Scope:** Map image upload reliability/feedback, DM session-setup workflow,
> token spawning for PCs and mobs/NPCs, token size controls.
>
> **Status:** Planning / Spec — no application code changes.

---

## 1. Current State Analysis

### 1.1 Map Image Upload

The map image upload in [`CampaignPage.tsx:209-216`](apps/client/src/pages/CampaignPage.tsx:209)
converts a local file to a **base64 data-URL** via `FileReader.readAsDataURL()`,
then PATCHes `imageUrl` on the map record through
[`mapService.updateMap()`](apps/client/src/services/map.service.ts:51).

**Problems identified:**

| # | Issue | Root Cause |
|---|-------|------------|
| 1 | **No upload progress or success/error toast** | `handleMapImageUpload` fires `.catch(() => {})` — failure is entirely silent. Success invalidates the query cache but gives no visual feedback. |
| 2 | **Data-URL payload can be huge** | A 5 MB PNG produces a ~6.7 MB base64 string sent as JSON body. Fastify's default JSON body limit is 1 MB. The `@fastify/multipart` plugin is registered with a 20 MB limit but is only used by the PDF import route. Map updates go through the regular JSON body parser, so large images silently fail with a 413 or connection reset. |
| 3 | **Image stored as a DB text column** | [`maps.imageUrl`](apps/server/src/db/schema/maps.ts:26) is `text`. Storing multi-megabyte data-URLs in Postgres is functional but slow (large row, no CDN caching, no resizing). |
| 4 | **Canvas background may not refresh after upload** | [`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx:93) loads the image via `Assets.load(map.imageUrl)` only during the init effect keyed on `map.id`. If the imageUrl changes after mount, the background is never re-rendered unless the page is fully reloaded. |
| 5 | **No thumbnail generation** | Map cards on CampaignPage render the raw data-URL in an `<img>` tag. Huge images cause layout jank and slow rendering. |

### 1.2 DM Session Setup Workflow

The [`session-workflow-redesign.md`](plans/session-workflow-redesign.md) plan has already been
**partially implemented** — the key pieces now in place:

- DM-only Maps section on [`CampaignPage.tsx:365`](apps/client/src/pages/CampaignPage.tsx:365)
- Player character selection dropdown
- "Set as Active" per-map button
- [`NoActiveMapScreen`](apps/client/src/pages/MapPage.tsx:194) inline map selector for DM
- `map:change` socket broadcast when DM switches maps

**Remaining gaps:**

| # | Gap | Details |
|---|-----|---------|
| 1 | No dedicated "DM prep" mode | DM must open the live session to place tokens. There's no way to set up a map before players see it. |
| 2 | No map image upload from session view | DM can only upload from CampaignPage; if they're already in the session, they must navigate away. |
| 3 | No map settings editor in-session | Grid size, cell px, fog toggle — all unchangeable after creation. |

### 1.3 Token Spawning

The current [`DmTokenPanel`](apps/client/src/pages/MapPage.tsx:101) in MapPage only spawns
**player character tokens** — it filters `players.filter(p => p.characterId && p.role !== 'dm')`.

- Uses [`createTokenMutation`](apps/client/src/pages/MapPage.tsx:838) via HTTP POST
- Hard-codes spawn at grid position `(5, 5)` with no size choice
- No mob/NPC spawn UI at all
- No socket-based optimistic creation — uses HTTP only, then relies on query invalidation

### 1.4 Token Size

The DB schema supports [`width`](apps/server/src/db/schema/map-tokens.ts:42) and
[`height`](apps/server/src/db/schema/map-tokens.ts:44) in grid cells (1–10).
[`TokenSprite._render()`](apps/client/src/components/map/TokenSprite.ts:134) already reads
`width` and `height` to compute pixel dimensions. The
[`updateTokenSchema`](packages/shared/src/schemas/map.schema.ts:86) accepts optional `width`
and `height`. **However, there is no UI to change token size.**

---

## 2. Desired UX Flows

### 2.1 Map Image Upload Flow

```mermaid
flowchart TD
    A[DM clicks upload icon on map card] --> B[File picker opens]
    B --> C[File selected]
    C --> D{File > 10 MB?}
    D -- Yes --> E[Show error toast: file too large]
    D -- No --> F[Show uploading spinner on map card]
    F --> G[Client sends multipart POST to /maps/:mapId/image]
    G --> H{Server processes}
    H -- Success --> I[Server stores file - returns URL]
    I --> J[Map card shows thumbnail + success toast]
    H -- Failure --> K[Show error toast with message]
    K --> L[Map card reverts to previous state]
```

### 2.2 DM Session Setup Flow

```mermaid
flowchart TD
    A[DM on CampaignPage] --> B[Create map + upload image]
    B --> C[Set map as Active]
    C --> D[Click Start Session]
    D --> E[MapPage loads with active map]
    E --> F{DM Prep Panel open}
    F --> G[Place PC tokens from party list]
    F --> H[Spawn NPCs/mobs from NPC creator]
    F --> I[Adjust token sizes via context menu]
    F --> J[Upload/change map image in-session]
    F --> K[Edit grid settings]
    K --> L[Close prep panel - session is live]
```

### 2.3 Token Spawn Flow — Player Characters

```mermaid
flowchart TD
    A[DM opens Token Panel] --> B[See list of party members with assigned characters]
    B --> C{Character already has token on map?}
    C -- Yes --> D[Show Remove button]
    C -- No --> E[Show Place button]
    E --> F[DM clicks Place]
    F --> G[Token appears at map center with size 1x1]
    G --> H[DM can drag token to desired position]
    H --> I[DM can right-click to change size]
```

### 2.4 Token Spawn Flow — Mobs/NPCs

```mermaid
flowchart TD
    A[DM opens Token Panel] --> B[NPC/Mob section]
    B --> C[DM enters label e.g. Goblin]
    C --> D[DM selects token type: NPC or Object]
    D --> E[DM picks size from D&D presets: Tiny 0.5 / Small 1 / Medium 1 / Large 2 / Huge 3 / Gargantuan 4]
    E --> F[DM optionally sets quantity 1-20]
    F --> G[DM clicks Spawn]
    G --> H[Tokens appear in a cluster near map center]
    H --> I[Each token gets label with index: Goblin 1, Goblin 2, etc.]
```

### 2.5 Token Size Editing

```mermaid
flowchart TD
    A[DM clicks token on canvas] --> B[Token selected - ring appears]
    B --> C[Token context popover appears]
    C --> D[Shows: label, type, size, visibility toggle, conditions]
    D --> E[DM changes size via dropdown]
    E --> F[PATCH token width/height via HTTP + socket broadcast]
    F --> G[All clients see token resize]
```

---

## 3. State Model

### 3.1 Map Image Storage Strategy

**Recommended approach: Server-side file upload with local/S3 storage.**

Phase 1 — local disk storage:

```
Server receives multipart file upload
  → Validates file type + size
  → Generates unique filename: maps/{mapId}/{uuid}.{ext}
  → Writes to UPLOAD_DIR/maps/...
  → Stores relative path in maps.imageUrl
  → Serves files via Fastify static plugin at /uploads/...
```

Phase 2 — S3/R2 migration (future):

```
Same flow but writes to object storage
  → Returns CDN URL for imageUrl
```

### 3.2 Token State Model — No Schema Changes Required

The existing [`map_tokens`](apps/server/src/db/schema/map-tokens.ts:20) table already
supports everything needed:

| Column | Type | Used For |
|--------|------|----------|
| `tokenType` | `text` | `character`, `npc`, `object` |
| `characterId` | `uuid nullable` | Links PC tokens to characters |
| `label` | `varchar(255)` | Display name |
| `width` | `integer` | Grid cells wide (1-10) |
| `height` | `integer` | Grid cells tall (1-10) |
| `visible` | `boolean` | DM can hide tokens from players |
| `conditions` | `jsonb` | Status conditions array |
| `imageUrl` | `text` | Token image override |

### 3.3 D&D 5e Size Presets

| Size | Grid Cells | Token Type Default |
|------|-----------|-------------------|
| Tiny | 0.5×0.5 → round to 1×1 | object |
| Small | 1×1 | npc |
| Medium | 1×1 | character/npc |
| Large | 2×2 | npc |
| Huge | 3×3 | npc |
| Gargantuan | 4×4 | npc |

Note: The current schema uses `integer` for width/height with min 1.
Tiny creatures sharing a space can be handled as 1×1 with a visual indicator.

---

## 4. API & Data Changes

### 4.1 New Endpoint: Upload Map Image

```
POST /api/v1/campaigns/:campaignId/maps/:mapId/image
Content-Type: multipart/form-data

Body: file (image/png, image/jpeg, image/webp)
```

**Server logic** in [`maps.routes.ts`](apps/server/src/modules/maps/maps.routes.ts):

1. Authenticate + verify DM role for the campaign
2. Consume the multipart file via `@fastify/multipart`
3. Validate: file type in allowlist, file size <= 10 MB
4. Generate filename: `uploads/maps/${mapId}/${uuid}.${ext}`
5. Write to disk (using `UPLOAD_DIR` from env config)
6. Update `maps.imageUrl` to `/uploads/maps/${mapId}/${uuid}.${ext}`
7. Return `{ map: GameMap }` with the new imageUrl

**Static file serving:** Register `@fastify/static` to serve `UPLOAD_DIR` at `/uploads`.

**Config addition** in [`env.ts`](apps/server/src/config/env.ts):

```typescript
UPLOAD_DIR: z.string().default('./data/uploads')
```

### 4.2 Client Service Update

Add to [`map.service.ts`](apps/client/src/services/map.service.ts):

```typescript
export async function uploadMapImage(
  campaignId: string,
  mapId: string,
  file: File,
): Promise<GameMap> {
  const formData = new FormData();
  formData.append('file', file);
  // Use raw fetch — apiFetch assumes JSON
  const token = useAuthStore.getState().accessToken;
  const res = await fetch(
    `/api/v1/campaigns/${campaignId}/maps/${mapId}/image`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    },
  );
  if (!res.ok) throw new ApiRequestError(await res.json());
  const data = await res.json();
  return data.map;
}
```

### 4.3 Existing Endpoints — No Changes Needed

- `POST /maps/:mapId/tokens` — already supports `tokenType`, `width`, `height`
- `PATCH /maps/:mapId/tokens/:tokenId` — already supports `width`, `height`, `visible`, `conditions`
- Socket events `token:create`, `token:update` — already functional

### 4.4 JSON Body Size Limit

Currently Fastify uses the default 1 MB body limit. Even with the new file upload
endpoint, the `PATCH /maps/:mapId` endpoint still accepts `imageUrl` as a JSON field.
Two options:

- **Option A (recommended):** Remove `imageUrl` from `updateMapSchema` to prevent
  data-URL uploads entirely. Images only go through the new multipart endpoint.
- **Option B:** Increase JSON body limit to 10 MB (wasteful, not recommended).

---

## 5. Component Changes

### 5.1 Map Upload Feedback — CampaignPage

**File:** [`CampaignPage.tsx`](apps/client/src/pages/CampaignPage.tsx)

Replace the current `handleMapImageUpload` with:

```
1. Call new uploadMapImage() service (multipart)
2. Track upload state per map: idle | uploading | success | error
3. Show spinner overlay on the map card during upload
4. Show green checkmark flash on success
5. Show red error message on failure (with retry option)
6. Invalidate map list query on success to refresh thumbnail
```

**UI states for map card thumbnail area:**

| State | Visual |
|-------|--------|
| No image | 🗺 emoji + hover overlay "Upload Image" |
| Has image | Thumbnail `<img>` + hover overlay "Replace Image" |
| Uploading | Spinner overlay + "Uploading..." text |
| Error | Red overlay + error message + "Retry" button |
| Success flash | Brief green border pulse, then returns to "Has image" |

### 5.2 Enhanced DmTokenPanel — MapPage

**File:** [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) — refactor `DmTokenPanel` into a
standalone component at
`apps/client/src/components/session/DmTokenPanel.tsx`

**New panel structure:**

```
┌──────────────────────────────┐
│ 🎭 Tokens               ▲/▼ │
├──────────────────────────────┤
│ PLAYER CHARACTERS            │
│ ┌─ Gandalf [✕ Remove]──────┐│
│ └─ Frodo   [+ Place] ──────┘│
├──────────────────────────────┤
│ SPAWN NPC / MOB              │
│ Label: [________]            │
│ Type:  [NPC ▼]               │
│ Size:  [Medium ▼]            │
│ Count: [1 ▼]                 │
│ [Spawn]                      │
├──────────────────────────────┤
│ ON MAP (3 tokens)            │
│ ┌─ 🔵 Gandalf    1×1  👁 ┐  │
│ │  🟠 Goblin 1   1×1  👁 │  │
│ │  🟠 Goblin 2   1×1  👁 │  │
│ └─ [Click to select/edit]─┘  │
└──────────────────────────────┘
```

**Sections:**

1. **Player Characters** — existing functionality, unchanged
2. **Spawn NPC/Mob** — new form with label, type dropdown, size preset, count
3. **On Map** — live list of all tokens currently on the map, with:
   - Click to select the token on canvas
   - Inline visibility toggle (eye icon)
   - Quick-delete button

### 5.3 Token Context Popover — MapCanvas

**New component:** `apps/client/src/components/map/TokenContextMenu.tsx`

When the DM clicks a token on the canvas (DM sees all tokens as clickable):

```
┌─────────────────────────┐
│ Goblin 1          [✕]   │
├─────────────────────────┤
│ Size: [Large 2×2 ▼]     │
│ Visible: [✓]            │
│ Conditions: [+ Add]     │
│ ┌ Poisoned  ✕ ┐         │
│ └─────────────┘         │
├─────────────────────────┤
│ [Delete Token]          │
└─────────────────────────┘
```

This is an HTML overlay positioned relative to the token's screen coordinates,
not a PixiJS element. The popover:

1. Reads the selected token from the `tokens` array
2. Shows editable fields that dispatch `updateToken` mutations
3. Updates propagate via socket `token:update` broadcast

### 5.4 MapCanvas Background Refresh

**File:** [`MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx)

**Problem:** Background image only loads in the init effect keyed on `map.id`.

**Fix:** Add a secondary `useEffect` watching `map.imageUrl`:

```typescript
useEffect(() => {
  if (!worldRef.current || !map.imageUrl) return;
  Assets.load(map.imageUrl).then(texture => {
    if (bgSpriteRef.current) {
      bgSpriteRef.current.texture = texture;
    } else {
      const sprite = new Sprite(texture);
      sprite.width = map.gridWidth * map.gridCellPx;
      sprite.height = map.gridHeight * map.gridCellPx;
      sprite.zIndex = 0;
      worldRef.current!.addChild(sprite);
      bgSpriteRef.current = sprite;
    }
  });
}, [map.imageUrl]);
```

### 5.5 DM Token Dragging

**Current:** Only the player's own token is draggable
([`TokenLayer.sync()`](apps/client/src/components/map/TokenLayer.ts:67) sets
`draggable: isPlayerToken`).

**Change:** If the current user is the DM, all tokens should be draggable. Pass
a new `isDm` prop to `MapCanvas` → `TokenLayer`, and set `draggable: isDm || isPlayerToken`.

---

## 6. Phased Implementation Plan

### Phase 1: Map Image Upload Reliability

**Goal:** Map images upload reliably with clear feedback.

- [ ] Add `UPLOAD_DIR` to server env config
- [ ] Create `POST /campaigns/:campaignId/maps/:mapId/image` multipart endpoint
- [ ] Register `@fastify/static` to serve uploaded files at `/uploads`
- [ ] Add `uploadMapImage()` to client map service
- [ ] Add `useUploadMapImage()` React Query mutation hook
- [ ] Refactor CampaignPage map card to use new upload endpoint with progress states
- [ ] Add upload state UI: spinner, success flash, error message
- [ ] Fix MapCanvas to reactively update background when `map.imageUrl` changes
- [ ] Remove `imageUrl` from `updateMapSchema` to prevent data-URL uploads
- [ ] Add Vite proxy rule for `/uploads` path in dev mode

### Phase 2: DM Token Spawning — NPC/Mob Creator

**Goal:** DM can spawn arbitrary NPCs and mobs on the map.

- [ ] Extract `DmTokenPanel` into standalone component `apps/client/src/components/session/DmTokenPanel.tsx`
- [ ] Add NPC/Mob spawn form: label, tokenType dropdown, size preset, count input
- [ ] Implement batch token creation: loop `createToken` for each mob in count
- [ ] Add D&D 5e size preset constant to `packages/shared/src/constants/token-sizes.ts`
- [ ] Auto-number spawned tokens: Goblin 1, Goblin 2, etc.
- [ ] Position spawned tokens in a cluster near map center, offset by index
- [ ] Add On Map token list section showing all tokens with visibility toggle
- [ ] Wire socket `token:create` for optimistic spawn display

### Phase 3: Token Size Controls & Context Menu

**Goal:** DM can edit token properties including size after placement.

- [ ] Create `TokenContextMenu.tsx` component as HTML overlay
- [ ] Position popover relative to selected token's screen coordinates
- [ ] Include size dropdown with D&D 5e presets
- [ ] Include visibility toggle
- [ ] Include conditions list with add/remove
- [ ] Include label editing
- [ ] Include delete button
- [ ] Wire all edits through `updateToken` mutation + socket broadcast
- [ ] Make all tokens DM-draggable by passing `isDm` to TokenLayer

### Phase 4: DM Session Prep Polish

**Goal:** Smooth DM experience setting up a map before players arrive.

- [ ] Add in-session map image upload button in DmToolbar or map settings panel
- [ ] Add grid settings editor: grid width/height, cell size, grid type
- [ ] Add map rename capability in-session
- [ ] Consider "DM Prep Mode" indicator: visual cue that players cannot yet see the map
- [ ] Add keyboard shortcuts for common DM actions: delete selected token, toggle visibility

---

## 7. Acceptance Criteria

### Map Image Upload

- [ ] DM can upload PNG/JPEG/WebP images up to 10 MB
- [ ] Upload shows spinner during progress
- [ ] Upload shows success confirmation toast/flash
- [ ] Upload shows actionable error message on failure
- [ ] Uploaded image appears as map background within 2 seconds of success
- [ ] Map card thumbnail updates without page reload
- [ ] Image persists across page refreshes and server restarts
- [ ] Canvas background updates reactively when imageUrl changes without full re-init

### Token Spawning — Player Characters

- [ ] DM sees list of players with assigned characters
- [ ] DM can place a PC token with one click
- [ ] DM can remove a PC token with one click
- [ ] Placed token appears immediately on all connected clients via socket

### Token Spawning — NPCs/Mobs

- [ ] DM can enter a custom label for the NPC/mob
- [ ] DM can select token type: NPC or Object
- [ ] DM can select D&D size preset: Small through Gargantuan
- [ ] DM can specify a count from 1 to 20
- [ ] Spawned tokens appear with auto-numbered labels
- [ ] Spawned tokens use the correct grid cell dimensions
- [ ] Spawned tokens appear near map center, offset to avoid overlap

### Token Size Controls

- [ ] DM can click any token to open a context popover
- [ ] Popover shows current size and allows changing it
- [ ] Size change is immediately reflected on canvas for all clients
- [ ] DM can toggle token visibility from the popover
- [ ] DM can add/remove conditions from the popover
- [ ] DM can delete the token from the popover
- [ ] DM can drag any token on the map, not just their own

### General

- [ ] No regressions: player token movement, chat, dice rolling, map switching
- [ ] Mobile/tablet: upload and token panel work at >=768px viewport width

---

## 8. File Change Matrix

| File | Phase | Change Description |
|------|-------|--------------------|
| [`apps/server/src/config/env.ts`](apps/server/src/config/env.ts) | 1 | Add `UPLOAD_DIR` env var |
| [`apps/server/src/app.ts`](apps/server/src/app.ts) | 1 | Register `@fastify/static` for `/uploads` |
| [`apps/server/src/modules/maps/maps.routes.ts`](apps/server/src/modules/maps/maps.routes.ts) | 1 | Add `POST /:campaignId/maps/:mapId/image` |
| [`apps/server/src/modules/maps/maps.service.ts`](apps/server/src/modules/maps/maps.service.ts) | 1 | Add `uploadMapImage()` service function |
| [`packages/shared/src/schemas/map.schema.ts`](packages/shared/src/schemas/map.schema.ts) | 1 | Remove `imageUrl` from `updateMapSchema` |
| [`apps/client/src/services/map.service.ts`](apps/client/src/services/map.service.ts) | 1 | Add `uploadMapImage()` |
| [`apps/client/src/hooks/useMaps.ts`](apps/client/src/hooks/useMaps.ts) | 1 | Add `useUploadMapImage()` mutation |
| [`apps/client/src/pages/CampaignPage.tsx`](apps/client/src/pages/CampaignPage.tsx) | 1 | Refactor map card upload with feedback states |
| [`apps/client/src/components/map/MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx) | 1 | Add `useEffect` for reactive `map.imageUrl` background |
| [`apps/client/vite.config.ts`](apps/client/vite.config.ts) | 1 | Add proxy for `/uploads` |
| `packages/shared/src/constants/token-sizes.ts` | 2 | New: D&D 5e size presets |
| `apps/client/src/components/session/DmTokenPanel.tsx` | 2 | New: extracted + enhanced token panel |
| [`apps/client/src/pages/MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | 2 | Import new DmTokenPanel, remove inline version |
| `apps/client/src/components/map/TokenContextMenu.tsx` | 3 | New: token property editor popover |
| [`apps/client/src/components/map/MapCanvas.tsx`](apps/client/src/components/map/MapCanvas.tsx) | 3 | Pass `isDm` prop, expose selected token position |
| [`apps/client/src/components/map/TokenLayer.ts`](apps/client/src/components/map/TokenLayer.ts) | 3 | Accept `isDm` option, set all tokens draggable for DM |
| [`apps/client/src/components/map/types.ts`](apps/client/src/components/map/types.ts) | 3 | Add `isDm` to `MapCanvasProps` |
| [`apps/client/src/components/session/DmToolbar.tsx`](apps/client/src/components/session/DmToolbar.tsx) | 4 | Add map settings / image upload tool |

---

## 9. Risk Assessment

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Large image uploads timeout | Medium | Server-side 10 MB hard limit; client-side pre-validation; consider client resize to max 4096px before upload |
| Data-URL images already in DB break after schema change | Low | Migration: convert existing data-URLs to files; or keep `imageUrl` column accepting both formats |
| Socket `token:create` race with HTTP response | Low | Already handled — query invalidation + socket `token:create` handler has dedup |
| Token context menu Z-index conflicts with PixiJS canvas | Medium | Render popover as React portal outside canvas container; absolute positioning based on token screen coords |
| Batch mob spawn of 20 tokens causes lag | Low | Sequential HTTP calls with 50ms delay; or batch endpoint in future |
| Upload directory permissions on deployment | Medium | Document required `UPLOAD_DIR` setup in README; ensure Docker volume mount |

---

## 10. Open Questions

1. **Image optimization:** Should the server generate thumbnails for map cards, or rely on CSS `object-fit: cover` for the full-size image? Thumbnails improve list page performance but add complexity.

2. **Token images for NPCs:** Should the NPC spawn form allow uploading a token image, or is a colored circle sufficient for now? The schema supports `imageUrl` on tokens.

3. **Batch spawn API:** Should we add a `POST /maps/:mapId/tokens/batch` endpoint that creates multiple tokens in one request, or is client-side looping acceptable for the first iteration?

4. **DM prep mode:** Should there be an explicit "prep mode" toggle that hides all DM changes from connected players until published, or is the current approach of instant broadcast acceptable?
