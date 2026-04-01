# Session Workflow Redesign — DM vs Player Experience

## Problem Statement

Currently, both DMs and players see the same campaign page UI: a Maps section with per-map "Launch Session" buttons, and a generic "Join Session" card. This creates several issues:

1. **Players can see maps** — they shouldn't; map management is a DM concern.
2. **Each map has a "Launch Session" button** — confusing; there should be one session entry point.
3. **DM and player session views are identical on the "no active map" screen** — the DM should be able to select a map inline, not be told to go back to the campaign page.
4. **No character selection** — players join sessions without selecting which character they're playing. The `campaign_players.characterId` column exists in the DB but is never set.
5. **Player token assignment is a hack** — just picks the first character token, instead of using the player's assigned character.

## Designed Workflow

### DM Flow

```mermaid
flowchart TD
    A[Dashboard] --> B[Campaign Page]
    B --> C{Maps Section - DM Only}
    C --> D[Create / Delete Maps]
    C --> E[Set Active Map - click on map card]
    B --> F[Start Session button]
    F --> G{Active Map Set?}
    G -- Yes --> H[MapPage - Full VTT Session]
    G -- No --> I[Inline Map Selector in MapPage]
    I --> H
    H --> J[Top Bar: switch active map dropdown]
    H --> K[DM Toolbar: walls, fog, light, measure, ping]
    H --> L[Manage Tokens, initiative]
```

### Player Flow

```mermaid
flowchart TD
    A[Dashboard] --> B[Campaign Page]
    B --> C[Select Character Dropdown]
    C --> D[Character assigned to campaign_players.characterId]
    B --> E[Join Session button]
    E --> F{Active Map Set by DM?}
    F -- Yes --> G[MapPage - VTT Session]
    F -- No --> H[Waiting Screen: DM has not started the session yet]
    G --> I[See own token auto-placed via characterId match]
    G --> J[Chat, dice rolls, view party]
```

## Architecture Changes

### 1. CampaignPage Restructure

**Current state:** Single page showing all content to all roles.

**New state:**

| Section | DM sees | Player sees |
|---------|---------|-------------|
| Header + Status | ✅ | ✅ |
| Invite Code | ✅ full display | ✅ read-only |
| Session Card | "Start Session" button + active map status | "Join Session" button + waiting indicator if no active map |
| Maps Section | ✅ Create/delete/set-active | ❌ Hidden entirely |
| Character Select | ❌ Not applicable | ✅ Dropdown of own characters |
| Player List | ✅ With transfer-DM + character names | ✅ With character names |

**Map card changes for DM:**
- Remove "Launch Session" / "Join Session" link from each map card
- Add "Set as Active" button on non-active map cards
- Active map card gets a prominent "Active" badge (already exists) but no separate launch button
- Single "Start Session" button in the Session Card section handles navigation

### 2. New API: Assign Character to Campaign

**Endpoint:** `PATCH /api/v1/campaigns/:id/players/me/character`

**Body:**
```json
{ "characterId": "uuid-here" }
```

**Behavior:**
- Validates the character belongs to the requesting user
- Updates `campaign_players.characterId`
- Broadcasts `campaign:players_update` so other clients see the assignment

**Shared types addition:**
```typescript
export interface AssignCharacterInput {
  characterId: string | null;
}
```

### 3. Server: Include characterId in Player DTOs

The `getCampaign` and `getCampaignPlayers` service functions already SELECT `characterId` from `campaign_players`. This is already included in the `CampaignPlayer` type. No change needed — the data flows correctly, just need to verify it shows up in the API response.

### 4. MapPage NoActiveMapScreen for DM

**Current:** DM sees "Select a map from the campaign page to start the session" with a back link.

**New:** DM sees an inline map selector dropdown + "Start" button, so they never need to leave the session screen. This calls `emitMapChange` (which the server persists via `setActiveMap` and broadcasts).

### 5. Player Token Assignment Improvement

**Current** (in [`MapPage.tsx:555-558`](apps/client/src/pages/MapPage.tsx:555)):
```typescript
const playerToken = !session.isDm && userId
  ? tokens.find(t => t.tokenType === 'character' && t.characterId !== null)
  : undefined;
```

**New:** Use the player's `campaign_players.characterId` to find their specific token:
```typescript
// Get the current player's assigned characterId from the campaign players list
const myPlayer = campaignQuery.data?.players?.find(p => p.userId === userId);
const myCharacterId = myPlayer?.characterId;

const playerToken = !session.isDm && myCharacterId
  ? tokens.find(t => t.characterId === myCharacterId)
  : undefined;
```

### 6. CampaignPlayerList Enhancement

Show the assigned character name next to each player. This requires either:
- a) Joining character names in the server query, OR
- b) Client-side lookup from a characters list

Option (a) is cleaner. Add `character_name` to the player query by joining the `characters` table.

### 7. Socket: setActiveMap should broadcast map:change

The HTTP endpoint `POST /campaigns/:id/active-map` currently only persists to DB. It should also emit `map:change` through the socket so all connected session clients receive the update in real-time. The realtime handler already does this for socket-originated `map:change` events — we need to also trigger it from the HTTP path.

**Approach:** After updating the DB in `setActiveMap`, emit `map:change` to the campaign room via the Socket.io server instance (accessible from the Fastify app decoration).

## File Change Summary

| File | Change |
|------|--------|
| [`CampaignPage.tsx`](apps/client/src/pages/CampaignPage.tsx) | Hide maps from players; replace per-map session buttons with "Set Active"; add character selector for players |
| [`MapPage.tsx`](apps/client/src/pages/MapPage.tsx) | Inline map selector for DM on NoActiveMapScreen; improve player token assignment |
| [`CampaignPlayerList.tsx`](apps/client/src/components/campaign/CampaignPlayerList.tsx) | Show assigned character name |
| [`campaigns.routes.ts`](apps/server/src/modules/campaigns/campaigns.routes.ts) | Add `PATCH /:id/players/me/character` |
| [`campaigns.service.ts`](apps/server/src/modules/campaigns/campaigns.service.ts) | Add `assignCharacter()` service; join character name in player queries |
| [`campaign.ts`](packages/shared/src/types/campaign.ts) | Add `AssignCharacterInput`; add optional `characterName` to `CampaignPlayer` |
| [`campaign.service.ts`](apps/client/src/services/campaign.service.ts) | Add `assignCharacter()` API call |
| [`useCampaigns.ts`](apps/client/src/hooks/useCampaigns.ts) | Add `useAssignCharacter()` mutation hook |
| [`campaigns.routes.ts`](apps/server/src/modules/campaigns/campaigns.routes.ts) | Emit socket `map:change` from `setActiveMap` HTTP handler |
