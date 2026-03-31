// ---------------------------------------------------------------------------
// Schemas barrel — Milestone 1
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
export type {
  RegisterSchema,
  LoginSchema,
  RefreshSchema,
} from './auth.schema.js';

// ── Campaign ───────────────────────────────────────────────────────────────
export {
  campaignStatusSchema,
  levelingModeSchema,
  campaignRoleSchema,
  createCampaignSchema,
  updateCampaignSchema,
  joinCampaignSchema,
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
