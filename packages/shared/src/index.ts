// ---------------------------------------------------------------------------
// @baldur/shared — package entry point (Milestone 1)
// ---------------------------------------------------------------------------

// ── Domain types ───────────────────────────────────────────────────────────
export type {
  // User / Auth
  User,
  JwtPayload,
  RegisterInput,
  LoginInput,
  RefreshInput,
  AuthResponse,
  RefreshResponse,
  MeResponse,
  // Campaign
  CampaignStatus,
  LevelingMode,
  CampaignRole,
  Campaign,
  CampaignPlayer,
  CreateCampaignInput,
  UpdateCampaignInput,
  JoinCampaignInput,
  CampaignResponse,
  CampaignDetailResponse,
  CampaignListResponse,
  CampaignPlayersResponse,
  CampaignPlayerResponse,
  // Character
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
} from './types/index.js';

// ── Zod schemas ────────────────────────────────────────────────────────────
export {
  // Auth
  registerSchema,
  loginSchema,
  refreshSchema,
  userResponseSchema,
  authResponseSchema,
  refreshResponseSchema,
  meResponseSchema,
  // Campaign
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
  // Character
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
} from './schemas/index.js';
export type {
  RegisterSchema,
  LoginSchema,
  RefreshSchema,
  CreateCampaignSchema,
  UpdateCampaignSchema,
  JoinCampaignSchema,
  CreateCharacterSchema,
  UpdateCharacterSchema,
  AbilityScoresSchema,
} from './schemas/index.js';

// ── Constants ──────────────────────────────────────────────────────────────
export {
  ABILITY_NAMES,
  ABILITY_ABBREVIATIONS,
  ABILITY_LABELS,
  DEFAULT_ABILITY_SCORE,
  MIN_ABILITY_SCORE,
  MAX_ABILITY_SCORE,
  CLASS_NAMES,
  CLASS_HIT_DICE,
  RACE_NAMES,
  RACE_BASE_SPEED,
  RACE_SIZE,
} from './constants/index.js';
export type { AbilityName, ClassName, RaceName } from './constants/index.js';

// ── Rules / utilities ──────────────────────────────────────────────────────
export { abilityModifier, proficiencyBonus } from './rules/index.js';
