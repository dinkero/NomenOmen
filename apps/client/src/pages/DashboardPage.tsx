// ---------------------------------------------------------------------------
// DashboardPage — campaigns + characters overview — Milestone 1
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { Link } from 'react-router';
import { useCampaigns } from '../hooks/useCampaigns';
import { useCharacters } from '../hooks/useCharacters';
import { CampaignList } from '../components/campaign/CampaignList';
import { CharacterList } from '../components/character/CharacterList';
import { CreateCampaignDialog } from '../components/campaign/CreateCampaignDialog';
import { JoinCampaignDialog } from '../components/campaign/JoinCampaignDialog';

export function DashboardPage() {
  const campaignsQuery = useCampaigns();
  const charactersQuery = useCharacters();
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  return (
    <div className="space-y-8">
      {/* ── Campaigns ─────────────────────────────────────────────────── */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Campaigns</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setShowJoin(true)}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
            >
              Join Campaign
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)]"
            >
              New Campaign
            </button>
          </div>
        </div>

        {campaignsQuery.isLoading && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Loading campaigns…
          </p>
        )}
        {campaignsQuery.error && (
          <p className="text-sm text-red-400">
            Failed to load campaigns.
          </p>
        )}
        {campaignsQuery.data && (
          <CampaignList campaigns={campaignsQuery.data.campaigns} />
        )}
      </section>

      {/* ── Characters ────────────────────────────────────────────────── */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Characters</h2>
          <div className="flex gap-2">
            <Link
              to="/characters/import"
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
              title="Import character from D&D Beyond or HeroDiary PDF"
            >
              📄 Import Character
            </Link>
            <Link
              to="/characters/new"
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)]"
            >
              New Character
            </Link>
          </div>
        </div>

        {charactersQuery.isLoading && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Loading characters…
          </p>
        )}
        {charactersQuery.error && (
          <p className="text-sm text-red-400">
            Failed to load characters.
          </p>
        )}
        {charactersQuery.data && (
          <CharacterList characters={charactersQuery.data.characters} />
        )}
      </section>

      {/* Dialogs */}
      <CreateCampaignDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
      />
      <JoinCampaignDialog
        open={showJoin}
        onClose={() => setShowJoin(false)}
      />
    </div>
  );
}
