// ---------------------------------------------------------------------------
// Schemas barrel — Milestones 1-4
// ---------------------------------------------------------------------------

// ── Auth ───────────────────────────────────────────────────────────────────
export {
  registerSchema,
  loginSchema,
  refreshSchema,
  userResponseSchema,
  authResponseSchema,
  refreshResponseSchema,
  meResponseSchema,
} from './auth.schema.js';
export type { RegisterSchema, LoginSchema, RefreshSchema } from './auth.schema.js';

// ── Campaign ───────────────────────────────────────────────────────────────
export {
  campaignStatusSchema,
  levelingModeSchema,
  campaignRoleSchema,
  createCampaignSchema,
  updateCampaignSchema,
  joinCampaignSchema,
  transferDmSchema,
  setActiveMapSchema,
  assignCharacterSchema,
  campaignEntitySchema,
  campaignPlayerEntitySchema,
  campaignResponseSchema,
  campaignDetailResponseSchema,
  campaignListResponseSchema,
  campaignPlayersResponseSchema,
  campaignPlayerResponseSchema,
} from './campaign.schema.js';
export type {
  CreateCampaignSchema,
  UpdateCampaignSchema,
  JoinCampaignSchema,
  TransferDmSchema,
  SetActiveMapSchema,
  AssignCharacterSchema,
} from './campaign.schema.js';

// ── Character ──────────────────────────────────────────────────────────────
export {
  characterSourceSchema,
  abilityScoresSchema,
  partialAbilityScoresSchema,
  saveProficienciesSchema,
  speedMapSchema,
  createCharacterSchema,
  updateCharacterSchema,
  characterEntitySchema,
  characterAbilityScoresEntitySchema,
  characterClassEntitySchema,
  characterDetailResponseSchema,
  characterResponseSchema,
  characterListResponseSchema,
} from './character.schema.js';
export type {
  CreateCharacterSchema,
  UpdateCharacterSchema,
  AbilityScoresSchema,
} from './character.schema.js';

// ── Map / VTT (Milestone 3) ───────────────────────────────────────────────
export {
  // Enum schemas
  gridTypeSchema,
  fogShapeSchema,
  wallTypeSchema,
  doorStateSchema,
  lightTypeSchema,
  terrainDifficultySchema,
  terrainShapeSchema,
  tokenTypeSchema,
  // Geometry
  pointSchema,
  // Request schemas
  createMapSchema,
  updateMapSchema,
  createTokenSchema,
  updateTokenSchema,
  createFogRegionSchema,
  updateFogRegionSchema,
  createWallSchema,
  updateWallSchema,
  createLightSourceSchema,
  updateLightSourceSchema,
  createTerrainZoneSchema,
  updateTerrainZoneSchema,
  // Entity schemas
  tokenAuraSchema,
  gameMapEntitySchema,
  mapTokenEntitySchema,
  fogRegionEntitySchema,
  wallEntitySchema,
  lightSourceEntitySchema,
  terrainZoneEntitySchema,
  // Response schemas
  mapResponseSchema,
  mapListResponseSchema,
  mapDetailResponseSchema,
  tokenResponseSchema,
  tokenListResponseSchema,
  fogRegionResponseSchema,
  fogRegionListResponseSchema,
  wallResponseSchema,
  wallListResponseSchema,
  lightSourceResponseSchema,
  lightSourceListResponseSchema,
  terrainZoneResponseSchema,
  terrainZoneListResponseSchema,
} from './map.schema.js';
export type {
  CreateMapSchema,
  UpdateMapSchema,
  CreateTokenSchema,
  UpdateTokenSchema,
  CreateFogRegionSchema,
  UpdateFogRegionSchema,
  CreateWallSchema,
  UpdateWallSchema,
  CreateLightSourceSchema,
  UpdateLightSourceSchema,
  CreateTerrainZoneSchema,
  UpdateTerrainZoneSchema,
} from './map.schema.js';

// ── Character depth (Milestone 2) ────────────────────────────────────────
export {
  // Skills
  skillNameSchema,
  characterSkillEntitySchema,
  upsertSkillsSchema,
  // Spells
  characterSpellEntitySchema,
  addSpellSchema,
  updateSpellSchema,
  // Spell slots
  characterSpellSlotEntitySchema,
  updateSpellSlotSchema,
  spellSlotStatusSchema,
  // Resources
  characterResourceEntitySchema,
  createResourceSchema,
  updateResourceSchema,
  // Currencies
  characterCurrenciesEntitySchema,
  updateCurrenciesSchema,
  // Features
  characterFeatureEntitySchema,
  createFeatureSchema,
  updateFeatureSchema,
  // Items
  characterItemEntitySchema,
  addItemSchema,
  updateItemSchema,
  // Attacks
  characterAttackEntitySchema,
  createAttackSchema,
  updateAttackSchema,
  // Proficiencies
  characterProficiencyEntitySchema,
  addProficiencySchema,
  // SRD entity schemas
  srdSpellEntitySchema,
  srdItemEntitySchema,
  srdClassEntitySchema,
  // SRD response schemas
  srdSpellListResponseSchema,
  srdSpellResponseSchema,
  srdItemListResponseSchema,
  srdItemResponseSchema,
  srdClassListResponseSchema,
  srdClassResponseSchema,
  // SRD query schemas
  srdSpellQuerySchema,
  srdItemQuerySchema,
} from './character-depth.schema.js';
export type {
  SkillNameSchema,
  UpsertSkillsSchema,
  AddSpellSchema,
  UpdateSpellSchema,
  UpdateSpellSlotSchema,
  CreateResourceSchema,
  UpdateResourceSchema,
  UpdateCurrenciesSchema,
  CreateFeatureSchema,
  UpdateFeatureSchema,
  AddItemSchema,
  UpdateItemSchema,
  CreateAttackSchema,
  UpdateAttackSchema,
  AddProficiencySchema,
  SrdSpellQuerySchema,
  SrdItemQuerySchema,
} from './character-depth.schema.js';

// ── Realtime / Chat / Dice (Milestone 4) ───────────────────────────────────
export {
  // Enum schemas
  chatMessageTypeSchema,
  // Dice
  dieGroupSchema,
  diceRollResultSchema,
  diceRollInputSchema,
  // Chat entity
  chatMessageEntitySchema,
  // Presence
  presenceEntrySchema,
  // Client → Server payload schemas
  joinCampaignPayloadSchema,
  leaveCampaignPayloadSchema,
  joinMapPayloadSchema,
  leaveMapPayloadSchema,
  tokenMovePayloadSchema,
  chatMessagePayloadSchema,
  diceRollPayloadSchema,
  diceResultPayloadSchema,
  cursorMovePayloadSchema,
  mapPingPayloadSchema,
  // Server → Client broadcast schemas
  mapStatePayloadSchema,
  tokenCreatePayloadSchema,
  tokenUpdatePayloadSchema,
  tokenDeletePayloadSchema,
  fogCreatePayloadSchema,
  fogUpdatePayloadSchema,
  fogDeletePayloadSchema,
  wallCreatePayloadSchema,
  wallUpdatePayloadSchema,
  wallDeletePayloadSchema,
  lightCreatePayloadSchema,
  lightUpdatePayloadSchema,
  lightDeletePayloadSchema,
  terrainCreatePayloadSchema,
  terrainUpdatePayloadSchema,
  terrainDeletePayloadSchema,
  chatMessageBroadcastSchema,
  diceRollBroadcastSchema,
  cursorMoveBroadcastSchema,
  presenceUpdatePayloadSchema,
  wsErrorPayloadSchema,
  mapChangePayloadSchema,
  campaignPlayersUpdatePayloadSchema,
  initiativeEntryPayloadSchema,
  initiativeSetPayloadSchema,
  combatStartPayloadSchema,
  combatEndPayloadSchema,
  tokenHpEntrySchema,
  tokenHpUpdatePayloadSchema,
  sessionStartPayloadSchema,
  sessionEndPayloadSchema,
  longRestPayloadSchema,
  shortRestPayloadSchema,
  contentImportStartedPayloadSchema,
  contentImportProgressPayloadSchema,
  contentImportCompletedPayloadSchema,
  contentSourceRemovedPayloadSchema,
  contentOverrideUpdatedPayloadSchema,
  combatAttackRollPayloadSchema,
  combatDeathSaveRollPayloadSchema,
  combatConcentrationSetPayloadSchema,
} from './realtime.schema.js';
export type {
  ChatMessagePayloadSchema,
  DiceRollPayloadSchema,
  DiceResultPayloadSchema,
  DiceRollInputSchema,
  JoinCampaignPayloadSchema,
  JoinMapPayloadSchema,
  TokenMovePayloadSchema,
  CursorMovePayloadSchema,
  MapChangePayloadSchema,
  CampaignPlayersUpdatePayloadSchema,
} from './realtime.schema.js';

// ── Content Library (5etools) ─────────────────────────────────────────────
export {
  contentTypeSchema,
  contentImportRequestSchema,
  contentBrowseQuerySchema,
  contentOverrideRequestSchema,
} from './content-library.schema.js';
export type {
  ContentImportRequestSchema,
  ContentBrowseQuerySchema,
  ContentOverrideRequestSchema,
} from './content-library.schema.js';
