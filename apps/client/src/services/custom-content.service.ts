// ---------------------------------------------------------------------------
// Custom Content Service — 5etools JSON import — Milestone 5
// ---------------------------------------------------------------------------

import { apiFetch } from './api';

export type ContentType = 'spell' | 'monster' | 'item' | 'class' | 'subclass';

export interface ImportPayload {
  type: ContentType;
  campaignId: string;
  data: unknown;
}

export interface ImportResult {
  success: boolean;
  type: string;
  count: number;
  message: string;
}

export function importCustomContent(payload: ImportPayload): Promise<ImportResult> {
  return apiFetch<ImportResult>('/custom-content/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
