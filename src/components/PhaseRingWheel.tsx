import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Hourglass,
  Rocket,
  Sailboat,
  Sun,
  Wind,
  X,
  Zap
} from 'lucide-react';
import { SHOT_PHASES, type ShotPhaseInfo } from '../lib/clinical-data.js';
import type { ShotCycleState } from '../lib/pk-engine.js';

interface PhaseRingWheelProps {
  cycle: ShotCycleState;
  accentColor: string;
  accentLightColor: string;
  phaseAnimation: string;
}

const NODE_ANGLES = [0, 60, 120, 180, 240, 300];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const clampedEnd = Math.min(359.5, Math.max(startAngle + 1, endAngle));
  const start = polarToCartesian(cx, cy, r, clampedEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = clampedEnd - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function PhaseIcon({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case 'launch':
      return <Rocket className={className} />;
    case 'rising':
      return <Zap className={className} />;
    case 'peak':
      return <Sun className={className} />;
    case 'cruise':
      return <Sailboat className={className} />;
    case 'waning':
      return <Wind className={className} />;
    default:
      return <Hourglass className={className} />;
  }
}

export function PhaseRingWheel({
  cycle,
  accentColor,
  accentLightColor,
  phaseAnimation
}: PhaseRingWheelProps) {
  const [selectedPhaseIdx, setSelectedPhaseIdx] = useState<number | null>(null);
  const [expandedGuidance, setExpandedGuidance] = useState(true);
  const [showAllModal, setShowAllModal] = useState(false);

  const displayedPhase: ShotPhaseInfo =
    selectedPhaseIdx !== null
      ? SHOT_PHASES[selectedPhaseIdx]
      : cycle.currentPhase;

  const progressAngle = cycle.hasShots ? Math.max(8, (cycle.cyclePercent / 100) * 360) : 0;
  const cx = 130;
  const cy = 122;
  const radius = 90;

  return (
    <section className="dc-card rounded-3xl p-5 relative overflow-hidden">
      {/* Ambient Aurora / Glow */}
      {phaseAnimation !== 'minimal' && (
        <div
          className="pointer-events-none absolute inset-0 opacity-20 transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle at 50% 34%, ${accentColor} 0%, transparent 65%)`
          }}
        />
      )}

      <div className="relative flex items-start justify-between mb-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{displayedPhase.name}</h2>
          <p className="text-sm text-[var(--dc-muted)]">
            Shot phase {displayedPhase.index} of 6
            {selectedPhaseIdx !== null && selectedPhaseIdx + 1 !== cycle.currentPhase.index && (
              <button
                type="button"
                onClick={() => setSelectedPhaseIdx(null)}
                className="ml-2 text-xs underline hover:opacity-80"
                style={{ color: accentLightColor }}
              >
                Reset to current
              </button>
            )}
          </p>
        </div>
        <span
          className="text-xs font-medium px-2.5 py-1 rounded-full"
          style={{
            backgroundColor: 'var(--dc-accent-soft)',
            color: accentLightColor
          }}
        >
          {cycle.hasShots ? `Cycle ${cycle.cyclePercent}%` : 'Ready'}
        </span>
      </div>

      {/* Circular 6-Phase Ring */}
      <div className="relative flex justify-center my-2">
        <div className="relative w-[260px] h-[244px]">
          <svg viewBox="0 0 260 244" className="w-full h-full">
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.16"
              strokeWidth="4"
            />
            {cycle.hasShots && (
              <path
                d={describeArc(cx, cy, radius, 0, progressAngle)}
                fill="none"
                stroke={accentColor}
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            )}
          </svg>

          {/* Center Countdown */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="text-3xl font-bold tracking-tight tabular-nums">
              {cycle.hasShots ? cycle.countdownText : 'No Shot'}
            </div>
            <div className="text-xs text-[var(--dc-muted)] mt-0.5">
              {cycle.hasShots ? 'until next shot' : 'Log a shot to begin'}
            </div>
          </div>

          {/* 6 Clickable Phase Nodes */}
          {SHOT_PHASES.map((phase, idx) => {
            const pos = polarToCartesian(cx, cy, radius, NODE_ANGLES[idx]);
            const isReached = cycle.hasShots && phase.index <= cycle.currentPhase.index;
            const isCurrent = phase.index === displayedPhase.index;
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() => setSelectedPhaseIdx(idx)}
                title={`${phase.name} (${phase.startPct}%–${phase.endPct}%)`}
                style={{
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: isReached || isCurrent ? accentColor : 'var(--dc-card-elevated)',
                  color: isReached || isCurrent ? '#ffffff' : 'var(--dc-muted)',
                  borderColor: isCurrent ? accentLightColor : 'var(--dc-border-strong)',
                  boxShadow: isCurrent ? `0 0 0 5px ${accentColor}33` : undefined
                }}
                className="absolute w-11 h-11 rounded-full border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
              >
                <PhaseIcon id={phase.id} className="w-5 h-5" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Phase Metrics Row */}
      <div className="relative grid grid-cols-2 gap-3 mb-3">
        <div className="dc-card-elevated rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-[var(--dc-muted)]">
            Next phase in {cycle.nextPhaseCountdownText}
          </div>
          <div className="text-base font-semibold mt-0.5">{cycle.nextPhase.name}</div>
        </div>
        <div className="dc-card-elevated rounded-2xl px-3.5 py-2.5">
          <div className="text-xs text-[var(--dc-muted)]">Shot cycle</div>
          <div className="text-base font-semibold tabular-nums mt-0.5">{cycle.cyclePercent}%</div>
        </div>
      </div>

      {/* Expandable Now / Watch / Do Guidance */}
      <div className="relative dc-card-elevated rounded-2xl p-4">
        <button
          type="button"
          onClick={() => setExpandedGuidance((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <span className="text-sm font-semibold">Now</span>
          {expandedGuidance ? (
            <ChevronUp className="w-4 h-4 text-[var(--dc-muted)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--dc-muted)]" />
          )}
        </button>

        {expandedGuidance && (
          <div className="mt-2 space-y-3 text-sm leading-relaxed">
            <p className="text-[var(--dc-text)]/90">{displayedPhase.nowSummary}</p>
            <div>
              <div className="font-semibold mb-0.5">Watch</div>
              <p className="text-[var(--dc-muted)]">{displayedPhase.watchSummary}</p>
            </div>
            <div>
              <div className="font-semibold mb-0.5">Do</div>
              <p className="text-[var(--dc-muted)]">{displayedPhase.doSummary}</p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowAllModal(true)}
          className="mt-3 px-4 py-1.5 rounded-full text-xs font-medium border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] transition"
        >
          Show all shot phases
        </button>
      </div>

      {/* Show All 6 Phases Modal */}
      {showAllModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="dc-card w-full max-w-lg max-h-[85vh] rounded-3xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
              <h3 className="text-lg font-bold">All 6 Shot Cycle Phases</h3>
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                className="p-1.5 rounded-full hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 space-y-3">
              {SHOT_PHASES.map((phase) => {
                const isActive = cycle.currentPhase.index === phase.index;
                return (
                  <div
                    key={phase.id}
                    className="dc-card-elevated rounded-2xl p-4 space-y-1.5"
                    style={
                      isActive
                        ? { borderColor: accentColor, boxShadow: `0 0 0 1px ${accentColor}` }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white"
                          style={{ backgroundColor: isActive ? accentColor : '#3f3f46' }}
                        >
                          <PhaseIcon id={phase.id} className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="font-semibold text-sm">
                            {phase.index}. {phase.name}
                          </div>
                          <div className="text-xs text-[var(--dc-muted)]">
                            {phase.startPct}% – {phase.endPct}% of cycle
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <span
                          className="text-xs font-medium px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: 'var(--dc-accent-soft)', color: accentLightColor }}
                        >
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--dc-text)]/90 pt-1">{phase.nowSummary}</p>
                    <p className="text-xs text-[var(--dc-muted)]">
                      <strong className="text-[var(--dc-text)]">Do:</strong> {phase.doSummary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
