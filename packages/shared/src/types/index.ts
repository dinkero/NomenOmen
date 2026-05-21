// ---------------------------------------------------------------------------
// Types barrel — re-exports all domain types for Milestones 1-4
// ---------------------------------------------------------------------------

export type {
  User,
  JwtPayload,
  RegisterInput,
  LoginInput,
  RefreshInput,
  AuthResponse,
  RefreshResponse,
  MeResponse,
} from './user.js';

export type {
  CampaignStatus,
  LevelingMode,
  CampaignRole,
  Campaign,
  CampaignPlayer,
  CreateCampaignInput,
  UpdateCampaignInput,
  JoinCampaignInput,
  TransferDmInput,
  SetActiveMapInput,
  AssignCharacterInput,
  CampaignResponse,
  CampaignDetailResponse,
  CampaignListResponse,
  CampaignPlayersResponse,
  CampaignPlayerResponse,
} from './campaign.js';

export type {
  CharacterSource,
  SpeedMap,
  Character,
  CharacterAbilityScores,
  CharacterClass,
  AbilityScoreMap,
  SaveProficiencyMap,
  CreateCharacterInput,
  UpdateCharacterInput,
  CharacterDetailResponse,
  CharacterResponse,
  CharacterListResponse,
} from './character.js';

// ── Map / VTT (Milestone 3) ───────────────────────────────────────────────

export type {
  GridType,
  FogShape,
  WallType,
  DoorState,
  LightType,
  TerrainDifficulty,
  TerrainShape,
  TokenType,
  Point,
  TokenAura,
  GameMap,
  MapToken,
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  CreateMapInput,
  UpdateMapInput,
  CreateTokenInput,
  UpdateTokenInput,
  CreateFogRegionInput,
  UpdateFogRegionInput,
  CreateWallInput,
  UpdateWallInput,
  CreateLightSourceInput,
  UpdateLightSourceInput,
  CreateTerrainZoneInput,
  UpdateTerrainZoneInput,
  MapResponse,
  MapListResponse,
  MapDetailResponse,
  TokenResponse,
  TokenListResponse,
  FogRegionResponse,
  FogRegionListResponse,
  WallResponse,
  WallListResponse,
  LightSourceResponse,
  LightSourceListResponse,
  TerrainZoneResponse,
  TerrainZoneListResponse,
} from './map.js';

// ── Realtime / Chat / Dice (Milestone 4) ───────────────────────────────────

export type {
  ChatMessageType,
  ChatMessage,
  DieGroup,
  DiceRollResult,
  DiceRollInput,
  WsEventName,
  JoinCampaignPayload,
  LeaveCampaignPayload,
  JoinMapPayload,
  LeaveMapPayload,
  MapStatePayload,
  TokenCreatePayload,
  TokenUpdatePayload,
  TokenDeletePayload,
  TokenMovePayload,
  FogCreatePayload,
  FogUpdatePayload,
  FogDeletePayload,
  WallCreatePayload,
  WallUpdatePayload,
  WallDeletePayload,
  LightCreatePayload,
  LightUpdatePayload,
  LightDeletePayload,
  TerrainCreatePayload,
  TerrainUpdatePayload,
  TerrainDeletePayload,
  ChatMessagePayload,
  DiceRollPayload,
  ChatMessageBroadcast,
  DiceRollBroadcast,
  DiceRollAckPayload,
  DiceResultPayload,
  DiceRollChatBroadcast,
  CursorMovePayload,
  CursorMoveBroadcast,
  PresenceEntry,
  PresenceUpdatePayload,
  MapChangePayload,
  CampaignPlayersUpdatePayload,
  WsErrorPayload,
  ServerToClientEvents,
  ClientToServerEvents,
  InitiativeEntryPayload,
  InitiativeSetPayload,
  InitiativeUpdatePayload,
  CombatStartPayload,
  CombatStartedPayload,
  CombatEndPayload,
  CombatEndedPayload,
  MapPingPayload,
  MapPingBroadcast,
  TokenHpEntry,
  TokenHpUpdatePayload,
  TokenHpBroadcastPayload,
  SessionStartPayload,
  SessionEndPayload,
  SessionStartedPayload,
  SessionEndedPayload,
  CustomContentSyncedPayload,
  ShopStockItem,
  ShopState,
  ShopOpenedPayload,
  ShopClosedPayload,
  ShopUpdatedPayload,
  ShopPurchaseSuccessPayload,
} from './realtime.js';

export { WS_EVENTS } from './realtime.js';

export type {
  LongRestPayload,
  LongRestCompletedPayload,
  ShortRestPayload,
  ShortRestCompletedPayload,
  ActionUsedPayload,
  TokenConditionEntry,
  ConditionExpirePayload,
  ContentImportStartedPayload,
  ContentImportProgressPayload,
  ContentImportCompletedPayload,
  ContentSourceRemovedPayload,
  ContentOverrideUpdatedPayload,
} from './realtime.js';

// ── Custom content / Shop (Milestone 5) ────────────────────────────────────

/** Payload for the POST /api/v1/custom-content/import endpoint. */
export interface CustomContentImportPayload {
  type: 'spell' | 'monster' | 'item' | 'class' | 'subclass';
  campaignId: string;
  data: unknown;
}

// ── Character depth (Milestone 2) ──────────────────────────────────────────

export type {
  ActionType,
  CharacterSkill,
  CharacterSpell,
  CharacterSpellSlot,
  SpellSlotStatus,
  CharacterResource,
  CharacterCurrencies,
  UpdateCurrenciesInput,
  CharacterFeature,
  CharacterItem,
  CharacterAttack,
  CharacterProficiency,
  SrdSpell,
  SrdItem,
  SrdClass,
  CharacterFullDetailResponse,
  UpsertSkillsInput,
  AddSpellInput,
  UpdateSpellInput,
  UpdateSpellSlotInput,
  CreateResourceInput,
  UpdateResourceInput,
  CreateFeatureInput,
  UpdateFeatureInput,
  AddItemInput,
  UpdateItemInput,
  CreateAttackInput,
  UpdateAttackInput,
  AddProficiencyInput,
  SrdSpellListResponse,
  SrdSpellResponse,
  SrdItemListResponse,
  SrdItemResponse,
  SrdClassListResponse,
  SrdClassResponse,
  MonsterAction,
  SrdMonster,
  SrdMonsterListResponse,
  SrdMonsterResponse,
} from './character-depth.js';

// ── Content Library (5etools) ──────────────────────────────────────────────
export type {
  ContentType,
  CampaignContent,
  CampaignContentResolved,
  CampaignContentSource,
  AvailableSource,
  ContentImportRequest,
  ContentImportProgress,
  ContentBrowseQuery,
  ContentListResponse,
  ContentOverrideRequest,
  AvailableSourcesResponse,
  ImportedSourcesResponse,
  ContentDetailResponse,
  ContentImportResponse,
} from './content-library.js';

// ── Combat Engine (Phase C) ────────────────────────────────────────────────

export type {
  AdvantageState,
  AttackRoll,
  AttackResult,
  DamageApplication,
  DeathSaveRoll,
  DeathSaveResult,
  ConcentrationCheck,
  ConcentrationState,
  CombatantState,
  CombatState,
} from './combat.js';

export type {
  DeathSaveState as CombatDeathSaveState,
  CombatModifiers as CombatEngineModifiers,
} from './combat.js';

// ── Campaign Settings (Phase D) ────────────────────────────────────────────

export type { CampaignSettings } from './campaign-settings.js';
export { defaultCampaignSettings } from './campaign-settings.js';
