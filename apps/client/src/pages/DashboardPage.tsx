// ---------------------------------------------------------------------------
// DashboardPage — campaigns + characters overview — Fantasy themed
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { Link } from 'react-router';
import { useCampaigns } from '../hooks/useCampaigns';
import { useCharacters } from '../hooks/useCharacters';
import { CampaignList } from '../components/campaign/CampaignList';
import { CharacterList } from '../components/character/CharacterList';
import { CreateCampaignDialog } from '../components/campaign/CreateCampaignDialog';
import { JoinCampaignDialog } from '../components/campaign/JoinCampaignDialog';

function SectionHeader({
  title,
  rune,
  children,
}: {
  title: string;
  rune: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
        <span
          style={{
            fontSize: '12px',
            color: 'var(--color-gold)',
            animation: 'twinkle 2.5s ease-in-out infinite',
          }}
        >
          {rune}
        </span>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.05rem',
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: 'var(--color-text)',
          }}
        >
          {title}
        </h2>
      </div>
      {children && <div style={{ display: 'flex', gap: '0.5rem' }}>{children}</div>}
    </div>
  );
}

export function DashboardPage() {
  const campaignsQuery = useCampaigns();
  const charactersQuery = useCharacters();
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  return (
    <div style={{ maxWidth: '64rem', margin: '0 auto' }}>
      {/* Page heading */}
      <div className="animate-fade-in-up" style={{ marginBottom: '2rem' }}>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.6rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            marginBottom: '0.25rem',
          }}
          className="text-shimmer-gold"
        >
          The Adventurer's Hall
        </h1>
        <p
          style={{
            fontSize: '0.82rem',
            color: 'var(--color-text-dim)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.08em',
          }}
        >
          Your campaigns and champions await
        </p>
      </div>

      {/* Divider */}
      <div className="fantasy-divider animate-fade-in" style={{ marginBottom: '2rem' }}>
        ✦ ✦ ✦
      </div>

      {/* ── Campaigns ───────────────────────────────────────────────── */}
      <section className="animate-fade-in-up delay-100" style={{ marginBottom: '2.5rem' }}>
        <SectionHeader title="Campaigns" rune="◈">
          <button
            onClick={() => setShowJoin(true)}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.875rem' }}
          >
            Join Campaign
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="btn-fantasy"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.875rem' }}
          >
            New Campaign
          </button>
        </SectionHeader>

        {campaignsQuery.isLoading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '1rem 0' }}>
            <span
              style={{
                fontSize: '12px',
                color: 'var(--color-primary-hover)',
                animation: 'rune-spin 2s linear infinite',
              }}
            >
              ◈
            </span>
            <span
              style={{
                fontSize: '0.82rem',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
              }}
            >
              Consulting the ancient scrolls…
            </span>
          </div>
        )}
        {campaignsQuery.error && (
          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            ✕ The scrolls are sealed. Failed to load campaigns.
          </p>
        )}
        {campaignsQuery.data && <CampaignList campaigns={campaignsQuery.data.campaigns} />}
      </section>

      {/* Ornamental section separator */}
      <div
        aria-hidden
        style={{
          height: '1px',
          background: 'linear-gradient(90deg, transparent, var(--color-border), transparent)',
          marginBottom: '2.5rem',
        }}
      />

      {/* ── Characters ──────────────────────────────────────────────── */}
      <section className="animate-fade-in-up delay-200">
        <SectionHeader title="Champions" rune="✦">
          <Link
            to="/characters/import"
            className="btn-fantasy-ghost"
            style={{
              fontSize: '0.75rem',
              padding: '0.35rem 0.875rem',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            Import
          </Link>
          <Link
            to="/characters/new"
            className="btn-fantasy"
            style={{
              fontSize: '0.75rem',
              padding: '0.35rem 0.875rem',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            New Champion
          </Link>
        </SectionHeader>

        {charactersQuery.isLoading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '1rem 0' }}>
            <span
              style={{
                fontSize: '12px',
                color: 'var(--color-primary-hover)',
                animation: 'rune-spin 2s linear infinite',
              }}
            >
              ✦
            </span>
            <span
              style={{
                fontSize: '0.82rem',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
              }}
            >
              Summoning champions…
            </span>
          </div>
        )}
        {charactersQuery.error && (
          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            ✕ The summoning failed. Could not load characters.
          </p>
        )}
        {charactersQuery.data && <CharacterList characters={charactersQuery.data.characters} />}
      </section>

      {/* Dialogs */}
      <CreateCampaignDialog open={showCreate} onClose={() => setShowCreate(false)} />
      <JoinCampaignDialog open={showJoin} onClose={() => setShowJoin(false)} />
    </div>
  );
}
