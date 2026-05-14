// ---------------------------------------------------------------------------
// Content Library types — 5etools campaign content system
// ---------------------------------------------------------------------------

/** All supported content types in the campaign content library */
export type ContentType =
  | 'spell'
  | 'monster'
  | 'item'
  | 'base_item'
  | 'class'
  | 'subclass'
  | 'class_feature'
  | 'subclass_feature'
  | 'race'
  | 'background'
  | 'feat'
  | 'condition'
  | 'optional_feature'
  | 'deity'
  | 'action'
  | 'variant_rule'
  | 'vehicle'
  | 'trap_hazard'
  | 'reward'
  | 'loot_table'
  | 'encounter_table';

/** A single campaign content entry */
export interface CampaignContent {
  id: string;
  campaignId: string;
  contentType: ContentType;
  source: string;
  name: string;
  /** Full normalized entity data */
  data: Record<string, unknown>;
  /** DM override data — merged on top of data at read time */
  overrideData?: Record<string, unknown> | null;
  /** 'classic' | 'one' D&D edition */
  edition?: string | null;
  isSrd: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Campaign content with override applied (data merged with overrideData) */
export interface CampaignContentResolved extends Omit<CampaignContent, 'data' | 'overrideData'> {
  /** Merged: { ...data, ...overrideData } */
  resolvedData: Record<string, unknown>;
  hasOverride: boolean;
}

/** A record of an imported source book for a campaign */
export interface CampaignContentSource {
  id: string;
  campaignId: string;
  source: string;
  sourceName: string;
  sourceGroup?: string | null;
  importedAt: string;
  contentCounts?: Record<string, number> | null;
}

/** An available (not yet imported) source book */
export interface AvailableSource {
  source: string;
  sourceName: string;
  sourceGroup: 'core' | 'supplement' | 'adventure' | 'other';
  edition?: 'classic' | 'one';
  /** Content counts available for import */
  availableCounts: Record<string, number>;
}

// ── Request / Response DTOs ─────────────────────────────────────────────────

/** Request body for importing source books */
export interface ContentImportRequest {
  sources: string[];
}

/** Progress event payload during import */
export interface ContentImportProgress {
  campaignId: string;
  source: string;
  contentType: ContentType;
  processed: number;
  total: number;
}

/** Query parameters for browsing campaign content */
export interface ContentBrowseQuery {
  search?: string;
  source?: string;
  page?: number;
  limit?: number;
  // Spell-specific filters
  level?: number;
  school?: string;
  concentration?: boolean;
  ritual?: boolean;
  className?: string;
  // Monster-specific filters
  crMin?: string;
  crMax?: string;
  monsterType?: string;
  // Item-specific filters
  rarity?: string;
  itemType?: string;
  requiresAttunement?: boolean;
}

/** Paginated list response for content browsing */
export interface ContentListResponse {
  items: CampaignContentResolved[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

/** Request body for creating/updating a DM override */
export interface ContentOverrideRequest {
  overrideData: Record<string, unknown>;
}

/** Response for available sources list */
export interface AvailableSourcesResponse {
  sources: AvailableSource[];
  dataDirectory?: string;
}

/** Response for imported sources list */
export interface ImportedSourcesResponse {
  sources: CampaignContentSource[];
}

/** Response for a single content entry */
export interface ContentDetailResponse {
  content: CampaignContentResolved;
}

/** Response after import completes */
export interface ContentImportResponse {
  source: string;
  counts: Record<string, number>;
  importedAt: string;
}
