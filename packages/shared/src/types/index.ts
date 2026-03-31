// ---------------------------------------------------------------------------
// Types barrel — re-exports all domain types for Milestone 1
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
