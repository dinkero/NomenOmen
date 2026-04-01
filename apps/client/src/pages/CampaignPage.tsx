// ---------------------------------------------------------------------------
// CampaignPage — campaign detail with player list + map management
// Milestones 1 + 3-4 integration pass
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCampaign,
  useDeleteCampaign,
  useTransferDm,
} from '../hooks/useCampaigns';
import { useMaps, useCreateMap, useDeleteMap } from '../hooks/useMaps';
import { CampaignPlayerList } from '../components/campaign/CampaignPlayerList';
import { useAuthStore } from '../stores/authStore';
import { useMapSocket } from '../hooks/useMapSocket';
import { capitalize, formatDate } from '../utils/format';
import type { CampaignPlayersUpdatePayload } from '../types';

// ── Create Map dialog (inline, modal-less for simplicity) ─────────────────

interface CreateMapFormProps {
  onSubmit: (name: string) => void;
  onCancel: () => void;
  isPending: boolean;
}

function CreateMapForm({ onSubmit, onCancel, isPending }: CreateMapFormProps) {
  const [name, setName] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSubmit(name.trim());
      }}
      className="flex items-center gap-2"
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Map name…"
        maxLength={80}
        required
        className="flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
      />
      <button
        type="submit"
        disabled={isPending || !name.trim()}
        className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {isPending ? 'Creating…' : 'Create'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
      >
        Cancel
      </button>
    </form>
  );
}

// ── Invite Code copy widget ─────────────────────────────────────────────────

function InviteCodeDisplay({ inviteCode }: { inviteCode: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="flex items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex-1">
        <p className="mb-0.5 text-xs font-medium text-[var(--color-text-muted)]">
          Invite Code — share this with players
        </p>
        <code className="rounded bg-[var(--color-surface-alt)] px-3 py-1.5 font-mono text-base font-bold tracking-widest text-[var(--color-primary)]">
          {inviteCode}
        </code>
      </div>
      <button
        onClick={handleCopy}
        className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
        title="Copy invite code"
      >
        {copied ? '✓ Copied' : 'Copy'}
      </button>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────

export function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const campaignQuery = useCampaign(id!);
  const deleteMutation = useDeleteCampaign();
  const transferDmMutation = useTransferDm(id!);
  const currentUserId = useAuthStore((s) => s.user?.id);

  // ── Maps ───────────────────────────────────────────────────────────────
  const mapsQuery = useMaps(id!);
  const createMapMutation = useCreateMap(id!);
  const deleteMapMutation = useDeleteMap(id!);
  const [showCreateMap, setShowCreateMap] = useState(false);

  // ── Socket: listen for campaign:players_update to refresh player list ───
  // We only need the campaign room join for this page — no map room needed.
  const handlePlayersUpdate = useCallback(
    (_payload: CampaignPlayersUpdatePayload) => {
      // Invalidate campaign query so player list refreshes automatically
      queryClient.invalidateQueries({ queryKey: ['campaigns', id] });
    },
    [id, queryClient],
  );

  useMapSocket({
    campaignId: id!,
    mapId: null, // campaign lobby only — no map room on the campaign page
    onPlayersUpdate: handlePlayersUpdate,
  });

  if (campaignQuery.isLoading) {
    return <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>;
  }

  if (campaignQuery.error || !campaignQuery.data) {
    return (
      <p className="text-sm text-red-400">
        Failed to load campaign.{' '}
        <Link to="/" className="underline">
          Back to dashboard
        </Link>
      </p>
    );
  }

  const { campaign, players } = campaignQuery.data;
  const isDM = campaign.dmUserId === currentUserId;

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this campaign?')) return;
    await deleteMutation.mutateAsync(campaign.id);
    navigate('/');
  };

  const handleCreateMap = (name: string) => {
    createMapMutation.mutate(
      { name },
      {
        onSuccess: () => {
          setShowCreateMap(false);
        },
      },
    );
  };

  const handleDeleteMap = (mapId: string, mapName: string) => {
    if (!confirm(`Delete map "${mapName}"? This cannot be undone.`)) return;
    deleteMapMutation.mutate(mapId);
  };

  const handleTransferDm = (newDmUserId: string, newDmUsername: string) => {
    if (!confirm(`Transfer DM role to ${newDmUsername}? You will become a player.`))
      return;
    transferDmMutation.mutate(newDmUserId, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['campaigns', campaign.id] });
      },
    });
  };

  const maps = mapsQuery.data ?? [];

  // Determine session launch target: the campaign session route.
  const sessionUrl = `/campaigns/${campaign.id}/session`;

  return (
    <div className="space-y-6">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{campaign.name}</h1>
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${
                campaign.status === 'active'
                  ? 'bg-green-900/50 text-green-300'
                  : campaign.status === 'paused'
                    ? 'bg-yellow-900/50 text-yellow-300'
                    : 'bg-gray-700/50 text-gray-300'
              }`}
            >
              {capitalize(campaign.status)}
            </span>
          </div>
          {campaign.description && (
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">
              {campaign.description}
            </p>
          )}
          <div className="mt-2 text-xs text-[var(--color-text-muted)]">
            Created {formatDate(campaign.createdAt)} · Leveling:{' '}
            {capitalize(campaign.levelingMode)}
          </div>
        </div>

        <div className="flex gap-2">
          <Link
            to="/"
            className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
          >
            ← Back
          </Link>
          {isDM && (
            <button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-danger-hover)] disabled:opacity-50"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete Campaign'}
            </button>
          )}
        </div>
      </div>

      {/* ── Invite code — prominently displayed for DM ──────────────────── */}
      {isDM ? (
        <InviteCodeDisplay inviteCode={campaign.inviteCode} />
      ) : (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <span className="text-sm text-[var(--color-text-muted)]">
            Invite Code:{' '}
          </span>
          <code className="rounded bg-[var(--color-surface-alt)] px-2 py-1 font-mono text-sm text-[var(--color-primary)]">
            {campaign.inviteCode}
          </code>
        </div>
      )}

      {/* ── Session launch ───────────────────────────────────────────────── */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Campaign Session</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {campaign.activeMapId
                ? `Active map: ${maps.find((m) => m.id === campaign.activeMapId)?.name ?? campaign.activeMapId}`
                : isDM
                  ? 'No active map set. Select a map below to start the session.'
                  : 'Waiting for DM to set an active map.'}
            </p>
          </div>
          <Link
            to={sessionUrl}
            className="shrink-0 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            ▶ Join Session
          </Link>
        </div>
      </div>

      {/* ── Maps section ────────────────────────────────────────────────── */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Maps
            {mapsQuery.isLoading && (
              <span className="ml-2 text-xs font-normal text-[var(--color-text-muted)]">
                Loading…
              </span>
            )}
            {!mapsQuery.isLoading && (
              <span className="ml-2 text-xs font-normal text-[var(--color-text-muted)]">
                ({maps.length})
              </span>
            )}
          </h2>
          {isDM && !showCreateMap && (
            <button
              onClick={() => setShowCreateMap(true)}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
            >
              + New Map
            </button>
          )}
        </div>

        {/* Inline create form */}
        {isDM && showCreateMap && (
          <div className="mb-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <p className="mb-2 text-sm font-medium">New Map</p>
            <CreateMapForm
              onSubmit={handleCreateMap}
              onCancel={() => setShowCreateMap(false)}
              isPending={createMapMutation.isPending}
            />
            {createMapMutation.isError && (
              <p className="mt-2 text-xs text-red-400">
                Failed to create map. Please try again.
              </p>
            )}
          </div>
        )}

        {/* Map list */}
        {mapsQuery.error && (
          <p className="text-sm text-red-400">Failed to load maps.</p>
        )}

        {!mapsQuery.isLoading && maps.length === 0 && !showCreateMap && (
          <div className="rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center">
            <p className="text-sm text-[var(--color-text-muted)]">
              {isDM
                ? 'No maps yet. Create your first map to start a session.'
                : 'No maps have been created for this campaign yet.'}
            </p>
            {isDM && (
              <button
                onClick={() => setShowCreateMap(true)}
                className="mt-3 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
              >
                Create Map
              </button>
            )}
          </div>
        )}

        {maps.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {maps.map((map) => {
              const isActive = campaign.activeMapId === map.id;
              return (
                <div
                  key={map.id}
                  className={`group relative overflow-hidden rounded-lg border bg-[var(--color-surface)] transition ${
                    isActive
                      ? 'border-[var(--color-primary)]'
                      : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'
                  }`}
                >
                  {/* Active indicator */}
                  {isActive && (
                    <div className="absolute right-2 top-2 z-10 rounded-full bg-[var(--color-primary)] px-2 py-0.5 text-[10px] font-semibold text-white">
                      Active
                    </div>
                  )}

                  {/* Map thumbnail placeholder */}
                  <div className="flex h-28 items-center justify-center bg-[var(--color-surface-alt)] text-4xl text-[var(--color-text-muted)]">
                    {map.imageUrl ? (
                      <img
                        src={map.imageUrl}
                        alt={map.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      '🗺'
                    )}
                  </div>

                  {/* Map info */}
                  <div className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{map.name}</p>
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          {map.gridWidth}×{map.gridHeight} grid · {map.gridType}
                        </p>
                      </div>
                      {isDM && (
                        <button
                          onClick={() => handleDeleteMap(map.id, map.name)}
                          disabled={deleteMapMutation.isPending}
                          title="Delete map"
                          className="shrink-0 rounded p-1 text-[10px] text-[var(--color-text-muted)] opacity-0 transition hover:text-red-400 group-hover:opacity-100 disabled:opacity-50"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Launch session button — navigates to the campaign session route */}
                    <Link
                      to={sessionUrl}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-90"
                    >
                      ▶ {isActive ? 'Join Session' : 'Launch Session'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Player list ─────────────────────────────────────────────────── */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">
          Players ({players.length})
        </h2>
        {transferDmMutation.isError && (
          <p className="mb-2 text-xs text-red-400">
            Failed to transfer DM role. Please try again.
          </p>
        )}
        <CampaignPlayerList
          players={players}
          currentUserId={currentUserId}
          dmUserId={campaign.dmUserId}
          onTransferDm={isDM ? handleTransferDm : undefined}
          isTransferPending={transferDmMutation.isPending}
        />
      </div>
    </div>
  );
}
