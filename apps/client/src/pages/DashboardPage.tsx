// ---------------------------------------------------------------------------
// DashboardPage — redesigned: full-width, big buttons, fantasy animations
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { Link } from 'react-router';
import { useCampaigns } from '../hooks/useCampaigns';
import { useCharacters } from '../hooks/useCharacters';
import { CampaignList } from '../components/campaign/CampaignList';
import { CharacterList } from '../components/character/CharacterList';
import { CreateCampaignDialog } from '../components/campaign/CreateCampaignDialog';
import { JoinCampaignDialog } from '../components/campaign/JoinCampaignDialog';

// ── Decorative rune loader ────────────────────────────────────────────────
function RuneLoader({ label }: { label: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.875rem',
        padding: '2rem 0',
        color: 'var(--color-text-muted)',
      }}
    >
      <div style={{ position: 'relative', width: 28, height: 28, flexShrink: 0 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '1.5px solid var(--color-primary)',
            borderTopColor: 'transparent',
            animation: 'rune-spin 1s linear infinite',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 5,
            borderRadius: '50%',
            border: '1px solid rgba(201,168,76,0.5)',
            borderBottomColor: 'transparent',
            animation: 'rune-spin 1.6s linear infinite reverse',
          }}
        />
      </div>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '0.82rem',
          letterSpacing: '0.1em',
          color: 'var(--color-text-dim)',
        }}
      >
        {label}
      </span>
    </div>
  );
}

// ── Section header with ornamental divider ────────────────────────────────
function SectionHeader({
  title,
  rune,
  children,
  delay = '0s',
}: {
  title: string;
  rune: string;
  children?: React.ReactNode;
  delay?: string;
}) {
  return (
    <div
      className="animate-reveal-up"
      style={{
        animationDelay: delay,
        display: 'flex',
        alignItems: 'center',
        gap: '1.25rem',
        marginBottom: '1.75rem',
      }}
    >
      {/* Icon + title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
        <span
          style={{
            fontSize: '1.1rem',
            color: 'var(--color-gold)',
            animation: 'twinkle 2.5s ease-in-out infinite',
            display: 'block',
            lineHeight: 1,
          }}
        >
          {rune}
        </span>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.2rem',
            fontWeight: 600,
            letterSpacing: '0.12em',
            color: 'var(--color-text)',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </h2>
      </div>

      {/* Extending line */}
      <div
        style={{
          flex: 1,
          height: '1px',
          background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
        }}
      />

      {/* Action buttons */}
      {children && (
        <div style={{ display: 'flex', gap: '0.625rem', flexShrink: 0 }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────
export function DashboardPage() {
  const campaignsQuery = useCampaigns();
  const charactersQuery = useCharacters();
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  return (
    <div style={{ maxWidth: '80rem', margin: '0 auto' }}>

      {/* ── Hero heading ──────────────────────────────────────────────── */}
      <div
        className="animate-reveal-up"
        style={{
          marginBottom: '3rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          position: 'relative',
          paddingTop: '1.5rem',
        }}
      >
        {/* Decorative rune rings behind the title */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 300,
            height: 300,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px solid rgba(124,92,191,0.07)',
              animation: 'rune-spin 30s linear infinite',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 30,
              borderRadius: '50%',
              border: '1px dashed rgba(201,168,76,0.06)',
              animation: 'rune-spin 20s linear infinite reverse',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 60,
              borderRadius: '50%',
              border: '1px solid rgba(124,92,191,0.05)',
              animation: 'rune-spin 14s linear infinite',
            }}
          />
        </div>

        {/* Sub-label */}
        <p
          className="animate-reveal-up delay-100"
          style={{
            fontSize: '0.68rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.35em',
            color: 'var(--color-gold)',
            textTransform: 'uppercase',
            marginBottom: '0.75rem',
            position: 'relative',
          }}
        >
          ✦ &nbsp; D&amp;D 5e Virtual Tabletop &nbsp; ✦
        </p>

        {/* Main title */}
        <h1
          className="text-shimmer-gold animate-reveal-up delay-150"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(2rem, 5vw, 3.25rem)',
            fontWeight: 700,
            letterSpacing: '0.1em',
            lineHeight: 1.1,
            marginBottom: '0.75rem',
            position: 'relative',
          }}
        >
          The Adventurer's Hall
        </h1>

        <p
          className="animate-reveal-up delay-250"
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: '1.1rem',
            color: 'var(--color-text-muted)',
            letterSpacing: '0.03em',
            position: 'relative',
            fontStyle: 'italic',
          }}
        >
          Your campaigns and champions await beyond the veil
        </p>

        {/* Decorative divider */}
        <div
          className="animate-reveal-up delay-350"
          style={{
            marginTop: '1.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            width: '100%',
            maxWidth: '480px',
            position: 'relative',
          }}
        >
          <div
            style={{
              flex: 1,
              height: '1px',
              background: 'linear-gradient(90deg, transparent, var(--color-border-glow))',
            }}
          />
          <span style={{ fontSize: '0.7rem', color: 'var(--color-text-dim)', letterSpacing: '0.3em' }}>
            ✦ ✦ ✦
          </span>
          <div
            style={{
              flex: 1,
              height: '1px',
              background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
            }}
          />
        </div>
      </div>

      {/* ── Campaigns ─────────────────────────────────────────────────── */}
      <section style={{ marginBottom: '4rem' }}>
        <SectionHeader title="Campaigns" rune="◈" delay="0.35s">
          <button
            onClick={() => setShowJoin(true)}
            className="btn-fantasy-ghost-lg"
            style={{ fontSize: '0.78rem', padding: '0.6rem 1.25rem' }}
          >
            <span style={{ fontSize: '0.8rem' }}>⟡</span>
            Join Campaign
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="btn-fantasy-lg"
            style={{ fontSize: '0.78rem', padding: '0.6rem 1.25rem' }}
          >
            <span style={{ fontSize: '0.9rem' }}>◈</span>
            New Campaign
          </button>
        </SectionHeader>

        {campaignsQuery.isLoading && (
          <RuneLoader label="Consulting the ancient scrolls…" />
        )}
        {campaignsQuery.error && (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
              padding: '1rem 0',
            }}
          >
            ✕ &nbsp; The scrolls are sealed. Failed to load campaigns.
          </p>
        )}
        {campaignsQuery.data && (
          <CampaignList campaigns={campaignsQuery.data.campaigns} />
        )}
      </section>

      {/* ── Separator ─────────────────────────────────────────────────── */}
      <div
        aria-hidden
        style={{
          height: '1px',
          background: 'linear-gradient(90deg, transparent, var(--color-border-glow), rgba(201,168,76,0.3), var(--color-border-glow), transparent)',
          marginBottom: '4rem',
        }}
      />

      {/* ── Characters ────────────────────────────────────────────────── */}
      <section style={{ marginBottom: '4rem' }}>
        <SectionHeader title="Champions" rune="✦" delay="0.45s">
          <Link
            to="/characters/import"
            className="btn-fantasy-ghost-lg"
            style={{
              fontSize: '0.78rem',
              padding: '0.6rem 1.25rem',
              textDecoration: 'none',
            }}
          >
            <span style={{ fontSize: '0.8rem' }}>↑</span>
            Import
          </Link>
          <Link
            to="/characters/new"
            className="btn-fantasy-gold-lg"
            style={{
              fontSize: '0.78rem',
              padding: '0.6rem 1.25rem',
              textDecoration: 'none',
            }}
          >
            <span style={{ fontSize: '0.9rem' }}>✦</span>
            New Champion
          </Link>
        </SectionHeader>

        {charactersQuery.isLoading && (
          <RuneLoader label="Summoning your champions…" />
        )}
        {charactersQuery.error && (
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
              padding: '1rem 0',
            }}
          >
            ✕ &nbsp; The summoning failed. Could not load characters.
          </p>
        )}
        {charactersQuery.data && (
          <CharacterList characters={charactersQuery.data.characters} />
        )}
      </section>

      {/* Dialogs */}
      <CreateCampaignDialog open={showCreate} onClose={() => setShowCreate(false)} />
      <JoinCampaignDialog open={showJoin} onClose={() => setShowJoin(false)} />
    </div>
  );
}
