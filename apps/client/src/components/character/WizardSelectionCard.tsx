// ---------------------------------------------------------------------------
// WizardSelectionCard — selection tile used in CharacterCreateWizard
// (was previously a separate PixelCard variant; kept as distinct component
//  now that PixelCard is the canvas-animation card from ReactBits)
// ---------------------------------------------------------------------------

interface WizardSelectionCardProps {
  selected: boolean;
  onClick: () => void;
  accentColor?: 'violet' | 'gold' | 'crimson' | 'teal' | string;
  children: React.ReactNode;
}

const ACCENT_MAP: Record<string, string> = {
  violet: '#7c5cbf',
  gold:   '#c9a84c',
  crimson:'#e05252',
  teal:   '#3db87a',
};

export function WizardSelectionCard({ selected, onClick, accentColor = 'violet', children }: WizardSelectionCardProps) {
  const color = ACCENT_MAP[accentColor] ?? accentColor;
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); }}
      style={{
        padding: '0.75rem',
        borderRadius: 8,
        border: `1px solid ${selected ? color : 'var(--color-border)'}`,
        background: selected
          ? `linear-gradient(135deg, ${color}14, ${color}08)`
          : 'linear-gradient(145deg, var(--color-surface), var(--color-surface-alt))',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        outline: 'none',
        boxShadow: selected ? `0 0 14px ${color}30` : 'none',
        position: 'relative',
        overflow: 'hidden',
      }}
      className="wizard-selection-card"
    >
      {selected && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 0, left: 0, right: 0,
            height: 2,
            background: `linear-gradient(90deg, ${color}, transparent)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
