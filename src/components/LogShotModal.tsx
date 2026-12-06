import { useMemo, useState } from 'react';
import { AlertTriangle, Check, FlaskConical, Syringe, Trash2, X } from 'lucide-react';
import {
  MEDICATIONS,
  PAIN_LEVEL_LABELS
} from '../lib/clinical-data.js';
import { getNextRotationSite } from '../lib/pk-engine.js';
import type { MedicationId, ShotLog, SupplyItem, UserProfile } from '../lib/types.js';
import { DoseBadge } from './DoseBadge.js';

interface LogShotModalProps {
  profile: UserProfile;
  shots: ShotLog[];
  supplyItems: SupplyItem[];
  editingShot?: ShotLog | null;
  onClose: () => void;
  onSave: (payload: Partial<ShotLog> & { linkOnly?: boolean }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

function toLocalDateInput(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function toLocalTimeInput(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(11, 16);
}

function formatMl(val: number): string {
  if (val <= 0) return '0.00';
  const rounded3 = Math.round(val * 1000) / 1000;
  const rounded2 = Math.round(val * 100) / 100;
  if (Math.abs(rounded3 - rounded2) < 0.002) {
    return rounded2.toFixed(2);
  }
  return rounded3.toFixed(3);
}

function pickDefaultVialId(
  medication: MedicationId,
  availableVials: SupplyItem[],
  shots: ShotLog[],
  editingSupplyId?: string | null
): string {
  if (editingSupplyId && availableVials.some((v) => v.id === editingSupplyId)) {
    return editingSupplyId;
  }
  if (!availableVials.length) return '';

  // 1. Prefer previously used vial for this medication if it still has stock
  const sortedShots = [...shots]
    .filter((s) => s.medication === medication && Boolean(s.supplyId))
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime());

  for (const shot of sortedShots) {
    if (shot.supplyId && availableVials.some((v) => v.id === shot.supplyId)) {
      return shot.supplyId;
    }
  }

  // 2. Otherwise pick soonest expiring vial based on BUD (open vials break equal-BUD ties)
  const sortedByBud = [...availableVials].sort((a, b) => {
    const expA = a.expiryDate || '9999-12-31';
    const expB = b.expiryDate || '9999-12-31';
    if (expA !== expB) return expA.localeCompare(expB);
    if (a.status === 'open' && b.status !== 'open') return -1;
    if (b.status === 'open' && a.status !== 'open') return 1;
    return 0;
  });

  return sortedByBud[0]?.id ?? '';
}

export function LogShotModal({
  profile,
  shots,
  supplyItems,
  editingShot,
  onClose,
  onSave,
  onDelete
}: LogShotModalProps) {
  const initialIso = editingShot?.loggedAt ?? new Date().toISOString();
  const [dateStr, setDateStr] = useState(toLocalDateInput(initialIso));
  const [timeStr, setTimeStr] = useState(toLocalTimeInput(initialIso));
  const [medication, setMedication] = useState<MedicationId>(
    editingShot?.medication ?? profile.medication
  );

  // Only show shot sites enabled in the user's profile
  const siteChoices = useMemo(
    () =>
      profile.activeSites.length > 0
        ? profile.activeSites
        : ['Abdomen: Upper Right'],
    [profile.activeSites]
  );

  const availableVials = useMemo(() => {
    return supplyItems
      .filter(
        (s) =>
          s.medication === medication &&
          ((s.status !== 'empty' && s.remainingMg > 0) ||
            (editingShot?.supplyId && s.id === editingShot.supplyId))
      )
      .sort((a, b) => {
        const expA = a.expiryDate || '9999-12-31';
        const expB = b.expiryDate || '9999-12-31';
        return expA.localeCompare(expB);
      });
  }, [supplyItems, medication, editingShot?.supplyId]);

  const [useAssistant, setUseAssistant] = useState<boolean>(
    editingShot ? Boolean(editingShot.supplyId) : profile.shotAssistantEnabled
  );
  const [selectedVialId, setSelectedVialId] = useState<string>(() =>
    pickDefaultVialId(medication, availableVials, shots, editingShot?.supplyId)
  );

  const sortedShotsDesc = useMemo(
    () =>
      [...shots].sort(
        (a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime()
      ),
    [shots]
  );

  // Standard titration doses plus at most the single most-recent custom dose used by this user
  const dosagePresets = useMemo(() => {
    const standard = MEDICATIONS[medication].standardDoses;
    const isStandard = (val: number) => standard.some((d) => Math.abs(d - val) < 1e-6);

    const lastUniqueFromHistory = sortedShotsDesc.find(
      (s) => s.medication === medication && s.dosageMg > 0 && !isStandard(s.dosageMg)
    )?.dosageMg;

    const editingCustom =
      editingShot &&
      editingShot.medication === medication &&
      editingShot.dosageMg > 0 &&
      !isStandard(editingShot.dosageMg)
        ? editingShot.dosageMg
        : undefined;

    const uniqueDose = editingCustom ?? lastUniqueFromHistory;
    if (uniqueDose === undefined) return standard;
    return [...standard, uniqueDose].sort((a, b) => a - b);
  }, [medication, sortedShotsDesc, editingShot]);

  const lastDoseForMed = sortedShotsDesc.find((s) => s.medication === medication)?.dosageMg;
  const [dosageStr, setDosageStr] = useState(
    String(editingShot?.dosageMg ?? lastDoseForMed ?? MEDICATIONS[medication].standardDoses[0])
  );
  const [site, setSite] = useState(() => {
    if (editingShot?.site && siteChoices.includes(editingShot.site)) {
      return editingShot.site;
    }
    return getNextRotationSite(shots, siteChoices);
  });
  const [painLevel, setPainLevel] = useState<number>(editingShot?.painLevel ?? 0);
  const [notes, setNotes] = useState(editingShot?.notes ?? '');
  const [linkOnly, setLinkOnly] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedVial =
    availableVials.find((v) => v.id === selectedVialId) ?? availableVials[0] ?? null;

  const selectedVialRefDate = selectedVial
    ? selectedVial.receivedDate || selectedVial.createdAt.slice(0, 10)
    : '';
  const isBackdatedForVial = Boolean(
    !editingShot && selectedVial && selectedVialRefDate && dateStr < selectedVialRefDate
  );

  const numericDose = Number(dosageStr) || 0;
  const accent = profile.appearance.accentColor;

  // U-100 Syringe Draw Calculations for Shot Assistant
  const vialMgPerMl = selectedVial
    ? selectedVial.concentrationFormat === 'mg/0.5mL'
      ? selectedVial.concentrationValue * 2
      : selectedVial.concentrationValue
    : 0;
  const drawMl = vialMgPerMl > 0 ? numericDose / vialMgPerMl : 0;
  const u100Units = drawMl * 100;
  const remainingAfterShot = selectedVial
    ? isBackdatedForVial && linkOnly
      ? selectedVial.remainingMg
      : Math.max(0, Math.round((selectedVial.remainingMg - numericDose) * 100) / 100)
    : 0;
  const exceedsVialStock = Boolean(
    selectedVial && !(isBackdatedForVial && linkOnly) && numericDose > selectedVial.remainingMg
  );

  function handleMedicationChange(nextMed: MedicationId) {
    setMedication(nextMed);
    const nextMedDose =
      sortedShotsDesc.find((s) => s.medication === nextMed)?.dosageMg ??
      MEDICATIONS[nextMed].standardDoses[0];
    setDosageStr(String(nextMedDose));

    const nextVials = supplyItems.filter(
      (s) => s.medication === nextMed && s.status !== 'empty' && s.remainingMg > 0
    );
    setSelectedVialId(pickDefaultVialId(nextMed, nextVials, shots));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (numericDose <= 0) return;
    setSaving(true);
    try {
      const combinedIso = new Date(`${dateStr}T${timeStr || '12:00'}:00`).toISOString();
      await onSave({
        id: editingShot?.id,
        loggedAt: combinedIso,
        medication,
        dosageMg: numericDose,
        site,
        painLevel,
        notes,
        supplyId: useAssistant && selectedVial ? selectedVial.id : null,
        linkOnly: useAssistant && isBackdatedForVial ? linkOnly : false
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="dc-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full dc-card-elevated flex items-center justify-center hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-bold">{editingShot ? 'Edit shot' : 'Log shot'}</h2>
          <button
            type="submit"
            disabled={saving || numericDose <= 0}
            style={{ backgroundColor: accent }}
            className="w-9 h-9 rounded-full text-white flex items-center justify-center disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4">
          {/* Shot Assistant vs Manual Entry Mode Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl dc-card-elevated">
            <button
              type="button"
              onClick={() => setUseAssistant(true)}
              className="py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              style={
                useAssistant
                  ? { backgroundColor: accent, color: '#fff' }
                  : { color: 'var(--dc-muted)' }
              }
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Shot Assistant
            </button>
            <button
              type="button"
              onClick={() => setUseAssistant(false)}
              className="py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              style={
                !useAssistant
                  ? { backgroundColor: accent, color: '#fff' }
                  : { color: 'var(--dc-muted)' }
              }
            >
              <Syringe className="w-3.5 h-3.5" />
              Manual entry
            </button>
          </div>

          <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)]">
            <div className="flex items-center justify-between px-4 py-3 gap-2">
              <label className="text-sm font-medium">Date</label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1.5 text-sm"
                  required
                />
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1.5 text-sm"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <label className="text-sm font-medium">Medication</label>
              <select
                value={medication}
                onChange={(e) => handleMedicationChange(e.target.value as MedicationId)}
                className="bg-transparent text-sm font-medium text-right focus:outline-none"
              >
                {Object.keys(MEDICATIONS).map((m) => (
                  <option key={m} value={m} className="bg-zinc-900 text-white">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {useAssistant && (
              <div className="px-4 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium">Vial / Pen</label>
                  {availableVials.length > 0 ? (
                    <select
                      value={selectedVial?.id ?? ''}
                      onChange={(e) => setSelectedVialId(e.target.value)}
                      className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1.5 text-xs font-medium max-w-[240px] focus:outline-none"
                    >
                      {availableVials.map((v, idx) => (
                        <option key={v.id} value={v.id} className="bg-zinc-900 text-white">
                          #{idx + 1} {v.status.toUpperCase()} · {v.concentrationValue}{' '}
                          {v.concentrationFormat} ({v.remainingMg} mg left
                          {v.expiryDate ? ` · BUD ${v.expiryDate}` : ''})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-amber-400">No {medication} vials in stock</span>
                  )}
                </div>
                {availableVials.length === 0 && (
                  <div className="flex items-center justify-between text-xs text-[var(--dc-muted)] pt-1">
                    <span>Add a vial in Supply or switch to manual entry.</span>
                    <button
                      type="button"
                      onClick={() => setUseAssistant(false)}
                      className="underline font-medium"
                      style={{ color: profile.appearance.accentLightColor }}
                    >
                      Use manual entry
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">
                  {useAssistant ? 'Desired dosage, mg' : 'Dosage, mg'}
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    step="0.05"
                    min="0.05"
                    value={dosageStr}
                    onChange={(e) => setDosageStr(e.target.value)}
                    className="w-20 text-right bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-sm tabular-nums"
                    required
                  />
                  <DoseBadge
                    medication={medication}
                    dosageMg={numericDose}
                    doseColors={profile.doseColors}
                    size="md"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 justify-end">
                {dosagePresets.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDosageStr(String(d))}
                    className="px-2.5 py-1 rounded-full text-xs border transition tabular-nums"
                    style={
                      numericDose === d
                        ? {
                            borderColor: accent,
                            backgroundColor: 'var(--dc-accent-soft)'
                          }
                        : { borderColor: 'var(--dc-border)' }
                    }
                  >
                    {d} mg
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-3">
              <label className="text-sm font-medium">Shot Site</label>
              <select
                value={site}
                onChange={(e) => setSite(e.target.value)}
                className="bg-transparent text-sm text-right focus:outline-none max-w-[220px]"
              >
                {siteChoices.map((s) => (
                  <option key={s} value={s} className="bg-zinc-900 text-white">
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Pain Level</label>
                <span className="text-sm text-[var(--dc-muted)]">
                  {PAIN_LEVEL_LABELS[painLevel] ?? 'No Pain'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={painLevel}
                onChange={(e) => setPainLevel(Number(e.target.value))}
                className="w-full accent-[var(--dc-accent)]"
              />
            </div>
          </div>

          {/* Shot Assistant U-100 Syringe Draw Card */}
          {useAssistant && selectedVial && (
            <div
              className="dc-card-elevated rounded-2xl p-4 space-y-3 border"
              style={{ borderColor: accent }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
                    Shot Assistant · U-100 Syringe
                  </div>
                  <div className="text-2xl font-bold tabular-nums mt-0.5" style={{ color: accent }}>
                    Draw {u100Units.toFixed(1).replace(/\.0$/, '')} units
                  </div>
                  <div className="text-xs text-[var(--dc-muted)] tabular-nums">
                    {formatMl(drawMl)} mL from a U-100 syringe ({vialMgPerMl} mg/mL)
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="text-[var(--dc-muted)]">Vial after shot</div>
                  <div className="font-semibold tabular-nums mt-0.5">
                    {selectedVial.remainingMg} → {remainingAfterShot} mg
                  </div>
                  {selectedVial.expiryDate && (
                    <div className="text-[11px] text-[var(--dc-muted)] mt-0.5">
                      BUD {selectedVial.expiryDate}
                    </div>
                  )}
                </div>
              </div>

              {/* Visual U-100 Syringe Bar */}
              <div className="space-y-1">
                <div className="h-4 rounded-full bg-black/30 border border-[var(--dc-border)] overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(0, u100Units))}%`,
                      backgroundColor: accent
                    }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[var(--dc-muted)] tabular-nums">
                  <span>0.00 mL</span>
                  <span>0.25 mL (25u)</span>
                  <span>0.50 mL (50u)</span>
                  <span>0.75 mL (75u)</span>
                  <span>1.00 mL (100u)</span>
                </div>
              </div>

              {exceedsVialStock && (
                <div className="flex items-center gap-2 text-xs text-amber-400 pt-1">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Desired dose ({numericDose} mg) exceeds remaining vial stock (
                    {selectedVial.remainingMg} mg).
                  </span>
                </div>
              )}
              {u100Units > 100 && (
                <div className="flex items-center gap-2 text-xs text-amber-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Draw exceeds 1.00 mL (100 U-100 units); split into two syringes.</span>
                </div>
              )}

              {isBackdatedForVial && (
                <div className="pt-2 border-t border-[var(--dc-border)] space-y-2">
                  <p className="text-xs text-[var(--dc-muted)]">
                    You added this vial after this shot. Its remaining amount may already include it.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setLinkOnly(false)}
                      className="px-3 py-2 rounded-2xl text-xs font-medium border text-center transition"
                      style={
                        !linkOnly
                          ? { borderColor: accent, backgroundColor: 'var(--dc-accent-soft)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      Deduct from remaining
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkOnly(true)}
                      className="px-3 py-2 rounded-2xl text-xs font-medium border text-center transition"
                      style={
                        linkOnly
                          ? { borderColor: accent, backgroundColor: 'var(--dc-accent-soft)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      Already accounted for — link only
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-semibold">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Any additional notes"
              className="w-full dc-card-elevated rounded-2xl p-3.5 text-sm placeholder:text-[var(--dc-muted)] focus:outline-none focus:border-[var(--dc-accent)]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--dc-border)] flex items-center gap-2">
          {editingShot && onDelete && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(editingShot.id);
                onClose();
              }}
              className="px-4 py-3 rounded-full bg-red-500/15 text-red-400 font-semibold text-sm flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving || numericDose <= 0}
            style={{ backgroundColor: accent }}
            className="flex-1 py-3 rounded-full text-white font-semibold text-sm hover:opacity-95 transition disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingShot ? 'Update Shot' : 'Save Shot'}
          </button>
        </div>
      </form>
    </div>
  );
}
