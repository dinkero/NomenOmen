// ---------------------------------------------------------------------------
// ClassDetail — D&D 5e class detail view with collapsible sections
// ---------------------------------------------------------------------------
// A comprehensive class information display matching the parchment aesthetic.
// Shows hit die, proficiencies, features by level, class table, spellcasting,
// multiclassing requirements, and starting equipment in organized sections.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import './StatBlockClassic.css';

// ── Types ───────────────────────────────────────────────────────────────────

interface ClassDetailProps {
  classData: {
    name: string;
    source?: string;
    hitDie: number;
    primaryAbility?: string;
    spellcastingAbility?: string;
    casterProgression?: string;
    savingThrows?: string[];
    armorProficiencies?: string[];
    weaponProficiencies?: string[];
    toolProficiencies?: string[];
    skillChoices?: { from: string[]; count: number };
    features: Array<{ level: number; name: string; text: string }>;
    classTableGroups?: Array<{
      title?: string;
      colLabels: string[];
      rows: (string | number)[][];
    }>;
    multiclassing?: {
      requirements?: Record<string, number>;
      proficienciesGained?: {
        armor?: string[];
        weapons?: string[];
        tools?: string[];
        skills?: { from: string[]; count: number };
      };
    };
    startingEquipment?: {
      default?: string[];
      goldAlternative?: string;
    };
    cantripProgression?: number[];
    spellsKnownProgression?: number[];
    subclassTitle?: string;
  };
  className?: string;
}

// ── Collapsible Section ─────────────────────────────────────────────────────

function Section({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div style={{ marginBottom: '0.25rem' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="stat-block__section-title"
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          cursor: 'pointer',
          background: 'none',
          border: 'none',
          padding: 0,
          textAlign: 'left',
          borderBottom: open ? '1px solid var(--sb-red, #922610)' : '1px solid transparent',
        }}
      >
        <span
          style={{
            display: 'inline-block',
            transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
            fontSize: '0.6rem',
          }}
        >
          {'\u25B6'}
        </span>
        {title}
      </button>
      {open && <div style={{ marginTop: '0.35rem' }}>{children}</div>}
    </div>
  );
}

// ── Hit Die Badge ───────────────────────────────────────────────────────────

function HitDieBadge({ die }: { die: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '2.2rem',
        height: '2.2rem',
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #c04030 0%, #902020 100%)',
        color: '#fdf1dc',
        fontFamily: "'Libre Baskerville', Georgia, serif",
        fontSize: '0.85rem',
        fontWeight: 700,
        boxShadow: '0 2px 4px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.2)',
        border: '2px solid #e69a28',
      }}
    >
      d{die}
    </span>
  );
}

// ── Property Line ───────────────────────────────────────────────────────────

function Property({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="stat-block__property">
      <span className="stat-block__property-name">{label}</span>{' '}
      <span className="stat-block__property-value">{value}</span>
    </div>
  );
}

// ── Feature Accordion Item ──────────────────────────────────────────────────

function FeatureItem({ feature }: { feature: { level: number; name: string; text: string } }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      style={{
        borderLeft: '2px solid var(--sb-border, #e69a28)',
        paddingLeft: '0.5rem',
        marginBottom: '0.4rem',
      }}
    >
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 0,
          display: 'flex',
          alignItems: 'baseline',
          gap: '0.35rem',
          width: '100%',
          textAlign: 'left',
        }}
      >
        <span
          style={{
            display: 'inline-block',
            transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
            fontSize: '0.55rem',
            color: 'var(--sb-text, #58170d)',
          }}
        >
          {'\u25B6'}
        </span>
        <span
          style={{
            fontWeight: 700,
            fontStyle: 'italic',
            color: 'var(--sb-text, #58170d)',
            fontFamily: "'Libre Baskerville', Georgia, serif",
            fontSize: '0.78rem',
          }}
        >
          {feature.name}
        </span>
        <span
          style={{
            fontSize: '0.65rem',
            color: 'var(--sb-text-body, #333)',
            opacity: 0.6,
            marginLeft: 'auto',
          }}
        >
          Lv. {feature.level}
        </span>
      </button>
      {expanded && (
        <div
          style={{
            marginTop: '0.25rem',
            paddingLeft: '0.75rem',
            fontSize: '0.76rem',
            lineHeight: 1.5,
            color: 'var(--sb-text-body, #333)',
          }}
        >
          {feature.text.split('\n').map((p, i) => (
            <p key={i} style={{ margin: '0 0 0.35rem' }}>{p}</p>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Features grouped by level ───────────────────────────────────────────────

function FeaturesByLevel({ features }: { features: Array<{ level: number; name: string; text: string }> }) {
  // Group features by level
  const byLevel = features.reduce<Record<number, typeof features>>((acc, f) => {
    (acc[f.level] = acc[f.level] ?? []).push(f);
    return acc;
  }, {});

  const levels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  if (levels.length === 0) {
    return (
      <p style={{ fontStyle: 'italic', color: 'var(--sb-text-body, #333)', opacity: 0.6 }}>
        No features available.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {levels.map((level) => (
        <div key={level}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: 'var(--sb-red-dark, #58170d)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: '0.25rem',
              paddingBottom: '0.1rem',
              borderBottom: '1px dashed var(--sb-border, #e69a28)',
            }}
          >
            Level {level}
          </div>
          {(byLevel[level] ?? []).map((f, i) => (
            <FeatureItem key={i} feature={f} />
          ))}
        </div>
      ))}
    </div>
  );
}

// ── Class Table ─────────────────────────────────────────────────────────────

function ClassTable({
  groups,
}: {
  groups: Array<{ title?: string; colLabels: string[]; rows: (string | number)[][] }>;
}) {
  return (
    <div style={{ overflowX: 'auto' }}>
      {groups.map((group, gi) => (
        <div key={gi} style={{ marginBottom: gi < groups.length - 1 ? '0.75rem' : 0 }}>
          {group.title && (
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: 'var(--sb-red-dark, #58170d)',
                marginBottom: '0.25rem',
              }}
            >
              {group.title}
            </div>
          )}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.7rem',
              fontFamily: "'Libre Baskerville', Georgia, serif",
            }}
          >
            <thead>
              <tr>
                {group.colLabels.map((col, ci) => (
                  <th
                    key={ci}
                    style={{
                      padding: '0.25rem 0.35rem',
                      textAlign: ci === 0 ? 'left' : 'center',
                      fontWeight: 700,
                      color: 'var(--sb-red-dark, #58170d)',
                      borderBottom: '2px solid var(--sb-border, #e69a28)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group.rows.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    background: ri % 2 === 0 ? 'var(--sb-bg-alt, #f8e8c8)' : 'transparent',
                  }}
                >
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: '0.2rem 0.35rem',
                        textAlign: ci === 0 ? 'left' : 'center',
                        color: 'var(--sb-text-body, #333)',
                        borderBottom: '1px solid rgba(230, 154, 40, 0.3)',
                      }}
                    >
                      {cell ?? '\u2014'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

// ── Proficiency List ────────────────────────────────────────────────────────

function ProficiencyBadges({ items }: { items: string[] }) {
  if (items.length === 0) return <span style={{ opacity: 0.5, fontStyle: 'italic' }}>None</span>;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.15rem' }}>
      {items.map((item, i) => (
        <span
          key={i}
          style={{
            display: 'inline-block',
            borderRadius: 3,
            padding: '0.1rem 0.4rem',
            fontSize: '0.62rem',
            fontFamily: "'Libre Baskerville', Georgia, serif",
            color: 'var(--sb-text-body, #333)',
            background: 'var(--sb-bg-alt, #f8e8c8)',
            border: '1px solid var(--sb-border, #e69a28)',
          }}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────

export function ClassDetail({ classData, className = '' }: ClassDetailProps) {
  const d = classData;

  const hasSpellcasting = !!(
    d.spellcastingAbility ||
    d.casterProgression ||
    (d.cantripProgression && d.cantripProgression.length > 0) ||
    (d.spellsKnownProgression && d.spellsKnownProgression.length > 0)
  );

  const hasMulticlassing = !!(
    d.multiclassing?.requirements ||
    d.multiclassing?.proficienciesGained
  );

  const hasStartingEquipment = !!(
    (d.startingEquipment?.default && d.startingEquipment.default.length > 0) ||
    d.startingEquipment?.goldAlternative
  );

  const hasProficiencies = !!(
    (d.armorProficiencies && d.armorProficiencies.length > 0) ||
    (d.weaponProficiencies && d.weaponProficiencies.length > 0) ||
    (d.toolProficiencies && d.toolProficiencies.length > 0) ||
    d.skillChoices
  );

  const hasClassTable = d.classTableGroups && d.classTableGroups.length > 0;

  return (
    <div className={`stat-block ${className}`}>
      {/* Top bar */}
      <div className="stat-block__bar stat-block__bar--top" />

      {/* Header with name and hit die */}
      <div className="stat-block__header" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ flex: 1 }}>
          <h2 className="stat-block__name">{d.name}</h2>
          {d.source && (
            <p className="stat-block__meta" style={{ marginTop: '0.15rem' }}>
              Source: {d.source}
            </p>
          )}
        </div>
        <HitDieBadge die={d.hitDie} />
      </div>

      <div className="stat-block__separator" />

      {/* Quick Info */}
      <div className="stat-block__section">
        <Section title="Quick Info" defaultOpen={true}>
          <div className="stat-block__property-block" style={{ padding: 0 }}>
            <Property label="Hit Die" value={`d${d.hitDie}`} />
            {d.primaryAbility && (
              <Property label="Primary Ability" value={d.primaryAbility} />
            )}
            {d.savingThrows && d.savingThrows.length > 0 && (
              <Property label="Saving Throws" value={d.savingThrows.join(', ')} />
            )}
            {d.subclassTitle && (
              <Property label="Subclass" value={d.subclassTitle} />
            )}
          </div>
        </Section>
      </div>

      {/* Proficiencies */}
      {hasProficiencies && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Proficiencies" defaultOpen={true}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {d.armorProficiencies && d.armorProficiencies.length > 0 && (
                  <div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: 'var(--sb-text, #58170d)',
                      }}
                    >
                      Armor
                    </span>
                    <ProficiencyBadges items={d.armorProficiencies} />
                  </div>
                )}
                {d.weaponProficiencies && d.weaponProficiencies.length > 0 && (
                  <div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: 'var(--sb-text, #58170d)',
                      }}
                    >
                      Weapons
                    </span>
                    <ProficiencyBadges items={d.weaponProficiencies} />
                  </div>
                )}
                {d.toolProficiencies && d.toolProficiencies.length > 0 && (
                  <div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: 'var(--sb-text, #58170d)',
                      }}
                    >
                      Tools
                    </span>
                    <ProficiencyBadges items={d.toolProficiencies} />
                  </div>
                )}
                {d.skillChoices && (
                  <div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: 'var(--sb-text, #58170d)',
                      }}
                    >
                      Skills
                    </span>
                    <p
                      style={{
                        margin: '0.1rem 0 0',
                        fontSize: '0.74rem',
                        color: 'var(--sb-text-body, #333)',
                      }}
                    >
                      Choose {d.skillChoices.count} from:{' '}
                      {d.skillChoices.from.join(', ')}
                    </p>
                  </div>
                )}
              </div>
            </Section>
          </div>
        </>
      )}

      {/* Class Table */}
      {hasClassTable && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Class Table" defaultOpen={false}>
              <ClassTable groups={d.classTableGroups!} />
            </Section>
          </div>
        </>
      )}

      {/* Class Features */}
      {d.features && d.features.length > 0 && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Class Features" defaultOpen={true}>
              <FeaturesByLevel features={d.features} />
            </Section>
          </div>
        </>
      )}

      {/* Spellcasting */}
      {hasSpellcasting && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Spellcasting" defaultOpen={true}>
              <div className="stat-block__property-block" style={{ padding: 0 }}>
                {d.spellcastingAbility && (
                  <Property label="Spellcasting Ability" value={d.spellcastingAbility} />
                )}
                {d.casterProgression && (
                  <Property label="Caster Progression" value={d.casterProgression} />
                )}
              </div>
              {d.cantripProgression && d.cantripProgression.length > 0 && (
                <div style={{ marginTop: '0.5rem' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--sb-text, #58170d)',
                    }}
                  >
                    Cantrips Known by Level
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.2rem',
                      marginTop: '0.2rem',
                    }}
                  >
                    {d.cantripProgression.map((count, lvl) => (
                      <span
                        key={lvl}
                        style={{
                          display: 'inline-flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          padding: '0.15rem 0.3rem',
                          fontSize: '0.58rem',
                          background: 'var(--sb-bg-alt, #f8e8c8)',
                          border: '1px solid var(--sb-border, #e69a28)',
                          borderRadius: 2,
                          minWidth: '1.5rem',
                        }}
                      >
                        <span style={{ fontWeight: 700, color: 'var(--sb-red-dark, #58170d)' }}>
                          {lvl + 1}
                        </span>
                        <span style={{ color: 'var(--sb-text-body, #333)' }}>{count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {d.spellsKnownProgression && d.spellsKnownProgression.length > 0 && (
                <div style={{ marginTop: '0.5rem' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--sb-text, #58170d)',
                    }}
                  >
                    Spells Known by Level
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.2rem',
                      marginTop: '0.2rem',
                    }}
                  >
                    {d.spellsKnownProgression.map((count, lvl) => (
                      <span
                        key={lvl}
                        style={{
                          display: 'inline-flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          padding: '0.15rem 0.3rem',
                          fontSize: '0.58rem',
                          background: 'var(--sb-bg-alt, #f8e8c8)',
                          border: '1px solid var(--sb-border, #e69a28)',
                          borderRadius: 2,
                          minWidth: '1.5rem',
                        }}
                      >
                        <span style={{ fontWeight: 700, color: 'var(--sb-red-dark, #58170d)' }}>
                          {lvl + 1}
                        </span>
                        <span style={{ color: 'var(--sb-text-body, #333)' }}>{count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </Section>
          </div>
        </>
      )}

      {/* Multiclassing */}
      {hasMulticlassing && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Multiclassing" defaultOpen={false}>
              {d.multiclassing?.requirements && Object.keys(d.multiclassing.requirements).length > 0 && (
                <div style={{ marginBottom: '0.5rem' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--sb-text, #58170d)',
                    }}
                  >
                    Prerequisites
                  </span>
                  <p
                    style={{
                      margin: '0.1rem 0 0',
                      fontSize: '0.74rem',
                      color: 'var(--sb-text-body, #333)',
                    }}
                  >
                    {Object.entries(d.multiclassing.requirements)
                      .map(([ability, score]) => `${ability} ${score}+`)
                      .join(', ')}
                  </p>
                </div>
              )}
              {d.multiclassing?.proficienciesGained && (
                <div>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'var(--sb-text, #58170d)',
                      display: 'block',
                      marginBottom: '0.25rem',
                    }}
                  >
                    Proficiencies Gained
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {d.multiclassing.proficienciesGained.armor &&
                      d.multiclassing.proficienciesGained.armor.length > 0 && (
                        <div>
                          <span style={{ fontSize: '0.64rem', color: 'var(--sb-text, #58170d)' }}>
                            Armor:{' '}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--sb-text-body, #333)' }}>
                            {d.multiclassing.proficienciesGained.armor.join(', ')}
                          </span>
                        </div>
                      )}
                    {d.multiclassing.proficienciesGained.weapons &&
                      d.multiclassing.proficienciesGained.weapons.length > 0 && (
                        <div>
                          <span style={{ fontSize: '0.64rem', color: 'var(--sb-text, #58170d)' }}>
                            Weapons:{' '}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--sb-text-body, #333)' }}>
                            {d.multiclassing.proficienciesGained.weapons.join(', ')}
                          </span>
                        </div>
                      )}
                    {d.multiclassing.proficienciesGained.tools &&
                      d.multiclassing.proficienciesGained.tools.length > 0 && (
                        <div>
                          <span style={{ fontSize: '0.64rem', color: 'var(--sb-text, #58170d)' }}>
                            Tools:{' '}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--sb-text-body, #333)' }}>
                            {d.multiclassing.proficienciesGained.tools.join(', ')}
                          </span>
                        </div>
                      )}
                    {d.multiclassing.proficienciesGained.skills && (
                      <div>
                        <span style={{ fontSize: '0.64rem', color: 'var(--sb-text, #58170d)' }}>
                          Skills:{' '}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--sb-text-body, #333)' }}>
                          Choose {d.multiclassing.proficienciesGained.skills.count} from{' '}
                          {d.multiclassing.proficienciesGained.skills.from.join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </Section>
          </div>
        </>
      )}

      {/* Starting Equipment */}
      {hasStartingEquipment && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            <Section title="Starting Equipment" defaultOpen={false}>
              {d.startingEquipment?.default && d.startingEquipment.default.length > 0 && (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: '1.2rem',
                    fontSize: '0.74rem',
                    color: 'var(--sb-text-body, #333)',
                    listStyleType: 'disc',
                  }}
                >
                  {d.startingEquipment.default.map((item, i) => (
                    <li key={i} style={{ marginBottom: '0.2rem' }}>
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              {d.startingEquipment?.goldAlternative && (
                <p
                  style={{
                    margin: '0.4rem 0 0',
                    fontSize: '0.72rem',
                    fontStyle: 'italic',
                    color: 'var(--sb-text-body, #333)',
                    opacity: 0.8,
                  }}
                >
                  <strong>Or:</strong> {d.startingEquipment.goldAlternative}
                </p>
              )}
            </Section>
          </div>
        </>
      )}

      {/* Bottom bar */}
      <div className="stat-block__bar stat-block__bar--bottom" style={{ marginTop: '0.25rem' }} />
    </div>
  );
}
