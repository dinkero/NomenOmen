// ---------------------------------------------------------------------------
// WizardStepper — vertical progress stepper for NomenOmen character creation
// Inspired by reactbits.dev/components/stepper
// Features: animated connector line fill, arcane glyph step icons, fantasy font
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react';

export interface StepDef {
  label: string;
  icon?: string; // SVG path or unicode glyph (optional)
  sublabel?: string;
}

interface WizardStepperProps {
  steps: StepDef[];
  currentStep: number;           // 0-indexed
  onStepClick?: (index: number) => void;
  orientation?: 'horizontal' | 'vertical';
}

// Arcane rune paths for each step type
const STEP_ICONS: Record<string, ReactNode> = {
  Race: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 2C9.2 2 7 4.2 7 7c0 2.2 1.3 4.1 3.2 5L9 14H6l-2 6h16l-2-6h-3l-1.2-2C15.7 11.1 17 9.2 17 7c0-2.8-2.2-5-5-5z" />
    </svg>
  ),
  Class: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6L12 2z" />
    </svg>
  ),
  Abilities: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
    </svg>
  ),
  Background: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 19.5A2.5 2.5 0 016.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
    </svg>
  ),
  Equipment: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M14.5 10l5.5-5.5L18.5 3 13 8.5M14.5 10L8 16.5l-4 1 1-4 6.5-6.5" />
      <path d="M3 21l4-1" />
    </svg>
  ),
  Details: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="8" r="4" />
      <path d="M6 20v-2a6 6 0 0112 0v2" />
    </svg>
  ),
  Review: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M9 12l2 2 4-4" />
      <path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z" />
    </svg>
  ),
};

export function WizardStepper({
  steps,
  currentStep,
  onStepClick,
  orientation = 'horizontal',
}: WizardStepperProps) {
  if (orientation === 'vertical') {
    return <VerticalStepper steps={steps} currentStep={currentStep} onStepClick={onStepClick} />;
  }
  return <HorizontalStepper steps={steps} currentStep={currentStep} onStepClick={onStepClick} />;
}

function HorizontalStepper({
  steps,
  currentStep,
  onStepClick,
}: Omit<WizardStepperProps, 'orientation'>) {
  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* Track */}
      <div style={{
        position: 'absolute',
        top: 16,
        left: '3%',
        right: '3%',
        height: 1,
        background: 'var(--color-border)',
      }} />
      {/* Filled track */}
      <div style={{
        position: 'absolute',
        top: 16,
        left: '3%',
        width: `${(currentStep / (steps.length - 1)) * 94}%`,
        height: 1,
        background: 'linear-gradient(90deg, var(--color-primary), var(--color-primary-hover))',
        boxShadow: '0 0 8px var(--color-primary-glow)',
        transition: 'width 0.5s cubic-bezier(0.4,0,0.2,1)',
      }} />

      {/* Steps row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative' }}>
        {steps.map((step, i) => {
          const done = i < currentStep;
          const active = i === currentStep;
          const clickable = done && !!onStepClick;

          return (
            <button
              key={step.label}
              onClick={() => clickable && onStepClick(i)}
              disabled={!clickable}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'none',
                border: 'none',
                cursor: clickable ? 'pointer' : 'default',
                padding: '0 0.25rem',
                position: 'relative',
              }}
            >
              {/* Circle node */}
              <div style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `1px solid ${active ? 'var(--color-primary-hover)' : done ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: active
                  ? 'linear-gradient(135deg, var(--color-primary) 0%, #5a3fa0 100%)'
                  : done
                  ? 'rgba(124,92,191,0.2)'
                  : 'var(--color-surface)',
                boxShadow: active ? '0 0 16px var(--color-primary-glow)' : done ? '0 0 6px rgba(124,92,191,0.2)' : 'none',
                transition: 'all 0.3s ease',
                color: active ? '#e8e4d9' : done ? 'var(--color-primary-hover)' : 'var(--color-text-dim)',
                position: 'relative',
              }}>
                {done ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  STEP_ICONS[step.label] ?? <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-display)' }}>{i + 1}</span>
                )}

                {/* Active pulse ring */}
                {active && (
                  <span style={{
                    position: 'absolute',
                    inset: -4,
                    borderRadius: '50%',
                    border: '1px solid rgba(124,92,191,0.4)',
                    animation: 'pulse-ring 2s ease-in-out infinite',
                    pointerEvents: 'none',
                  }} />
                )}
              </div>

              {/* Label */}
              <span style={{
                fontSize: '0.6rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
                color: active ? 'var(--color-text)' : done ? 'var(--color-text-muted)' : 'var(--color-text-dim)',
                transition: 'color 0.3s ease',
                whiteSpace: 'nowrap',
                textTransform: 'uppercase',
              }}>
                {step.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function VerticalStepper({
  steps,
  currentStep,
  onStepClick,
}: Omit<WizardStepperProps, 'orientation'>) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {steps.map((step, i) => {
        const done = i < currentStep;
        const active = i === currentStep;
        const clickable = done && !!onStepClick;
        const isLast = i === steps.length - 1;

        return (
          <div key={step.label} style={{ display: 'flex', gap: '0.75rem', alignItems: 'stretch' }}>
            {/* Left track column */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 32, flexShrink: 0 }}>
              <button
                onClick={() => clickable && onStepClick(i)}
                disabled={!clickable}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  border: `1px solid ${active ? 'var(--color-primary-hover)' : done ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  background: active
                    ? 'linear-gradient(135deg, var(--color-primary) 0%, #5a3fa0 100%)'
                    : done
                    ? 'rgba(124,92,191,0.2)'
                    : 'var(--color-surface)',
                  boxShadow: active ? '0 0 16px var(--color-primary-glow)' : 'none',
                  cursor: clickable ? 'pointer' : 'default',
                  transition: 'all 0.3s ease',
                  color: active ? '#e8e4d9' : done ? 'var(--color-primary-hover)' : 'var(--color-text-dim)',
                  position: 'relative',
                }}
              >
                {done ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  STEP_ICONS[step.label] ?? <span style={{ fontSize: '0.65rem' }}>{i + 1}</span>
                )}
                {active && (
                  <span style={{
                    position: 'absolute',
                    inset: -4,
                    borderRadius: '50%',
                    border: '1px solid rgba(124,92,191,0.35)',
                    animation: 'pulse-ring 2s ease-in-out infinite',
                    pointerEvents: 'none',
                  }} />
                )}
              </button>

              {/* Connector line */}
              {!isLast && (
                <div style={{ flex: 1, width: 1, position: 'relative', marginTop: 4, marginBottom: 4, minHeight: 20 }}>
                  <div style={{ position: 'absolute', inset: 0, background: 'var(--color-border)' }} />
                  {done && (
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, var(--color-primary), rgba(124,92,191,0.4))',
                      boxShadow: '0 0 4px var(--color-primary-glow)',
                    }} />
                  )}
                </div>
              )}
            </div>

            {/* Step content */}
            <div style={{ paddingBottom: isLast ? 0 : '1.25rem', paddingTop: 4 }}>
              <p style={{
                fontSize: '0.72rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: active ? 'var(--color-text)' : done ? 'var(--color-text-muted)' : 'var(--color-text-dim)',
                margin: 0,
                lineHeight: 1.2,
                transition: 'color 0.3s ease',
              }}>
                {step.label}
              </p>
              {step.sublabel && (
                <p style={{
                  fontSize: '0.65rem',
                  color: 'var(--color-text-dim)',
                  margin: '0.15rem 0 0',
                  fontFamily: 'var(--font-ui)',
                }}>
                  {step.sublabel}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
