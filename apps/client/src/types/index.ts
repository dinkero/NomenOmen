// ---------------------------------------------------------------------------
// Client-side type re-exports from @baldur/shared — Milestone 1
// ---------------------------------------------------------------------------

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
} from '@baldur/shared';
