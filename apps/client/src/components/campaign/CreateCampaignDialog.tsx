// ---------------------------------------------------------------------------
// CreateCampaignDialog — modal form to create a campaign — Milestone 1
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { createCampaignSchema } from '@nomenomen/shared';
import { useCreateCampaign } from '../../hooks/useCampaigns';
import { ApiRequestError } from '../../services/api';

interface CreateCampaignDialogProps {
  open: boolean;
  onClose: () => void;
}

export function CreateCampaignDialog({
  open,
  onClose,
}: CreateCampaignDialogProps) {
  const createMutation = useCreateCampaign();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors({});

    const result = createCampaignSchema.safeParse({
      name,
      description: description || undefined,
    });
    if (!result.success) {
      const errs: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0];
        if (key) errs[String(key)] = issue.message;
      }
      setValidationErrors(errs);
      return;
    }

    try {
      await createMutation.mutateAsync(result.data);
      setName('');
      setDescription('');
      onClose();
    } catch {
      // Error captured in mutation
    }
  };

  const serverMessage =
    createMutation.error instanceof ApiRequestError
      ? createMutation.error.message
      : createMutation.error
        ? 'Failed to create campaign'
        : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <h2 className="mb-4 text-lg font-semibold">Create Campaign</h2>

        {serverMessage && (
          <div className="mb-4 rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
            {serverMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="campaign-name" className="text-sm font-medium">
              Campaign Name
            </label>
            <input
              id="campaign-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
              placeholder="My Epic Campaign"
              required
            />
            {validationErrors['name'] && (
              <p className="text-xs text-red-400">
                {validationErrors['name']}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="campaign-desc" className="text-sm font-medium">
              Description (optional)
            </label>
            <textarea
              id="campaign-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
              rows={3}
              placeholder="A brief description…"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--color-border)] px-4 py-2 text-sm transition hover:bg-[var(--color-surface-alt)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
