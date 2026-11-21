import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Minus, Plus, Trash2, X } from 'lucide-react';
import { MEDICATIONS } from '../lib/clinical-data.js';
import type { MedicationId, SupplyItem, UserProfile } from '../lib/types.js';

interface AddSupplyModalProps {
  profile: UserProfile;
  editingItem?: SupplyItem | null;
  onClose: () => void;
  onSave: (payload: Partial<SupplyItem>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function AddSupplyModal({
  profile,
  editingItem,
  onClose,
  onSave,
  onDelete
}: AddSupplyModalProps) {
  const [type, setType] = useState<'vial' | 'pen'>(editingItem?.type ?? 'vial');
  const [medication, setMedication] = useState<MedicationId>(
    editingItem?.medication ?? profile.medication
  );
  const [concentrationFormat, setConcentrationFormat] = useState<'mg/mL' | 'mg/0.5mL'>(
    editingItem?.concentrationFormat ?? 'mg/mL'
  );
  const [concentrationStr, setConcentrationStr] = useState(
    String(editingItem?.concentrationValue ?? 17)
  );
  const [amountFormat, setAmountFormat] = useState<'mL' | 'mg'>(
    editingItem?.amountFormat ?? 'mL'
  );
  const [amountStr, setAmountStr] = useState(
    String(
      editingItem
        ? editingItem.amountFormat === 'mg'
          ? editingItem.totalMg
          : editingItem.totalVolumeMl
        : 3
    )
  );
  const [remainingMgStr, setRemainingMgStr] = useState(
    editingItem ? String(editingItem.remainingMg) : ''
  );
  const [quantity, setQuantity] = useState(editingItem?.quantity ?? 1);
  const [expiryDate, setExpiryDate] = useState(
    editingItem?.expiryDate ||
      new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState<'sealed' | 'open' | 'empty'>(
    editingItem?.status ?? 'sealed'
  );
  const [showMore, setShowMore] = useState(Boolean(editingItem?.blend || editingItem?.pharmacy));
  const [blend, setBlend] = useState(editingItem?.blend ?? '');
  const [receivedDate, setReceivedDate] = useState(
    editingItem?.receivedDate || new Date().toISOString().slice(0, 10)
  );
  const [provider, setProvider] = useState(editingItem?.provider ?? '');
  const [pharmacy, setPharmacy] = useState(editingItem?.pharmacy ?? '');
  const [lotNumber, setLotNumber] = useState(editingItem?.lotNumber ?? '');
  const [costStr, setCostStr] = useState(editingItem?.cost ? String(editingItem.cost) : '');
  const [currency, setCurrency] = useState(editingItem?.currency ?? 'USD');
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const accent = profile.appearance.accentColor;

  const concValue = Math.max(0.1, Number(concentrationStr) || 0);
  const mgPerMl = concentrationFormat === 'mg/0.5mL' ? concValue * 2 : concValue;
  const rawAmount = Math.max(0, Number(amountStr) || 0);
  const totalMg =
    amountFormat === 'mg'
      ? Math.round(rawAmount * 100) / 100
      : Math.round(rawAmount * mgPerMl * 100) / 100;
  const totalVolumeMl =
    amountFormat === 'mL'
      ? Math.round(rawAmount * 100) / 100
      : mgPerMl > 0
      ? Math.round((rawAmount / mgPerMl) * 100) / 100
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (totalMg <= 0) return;
    setSaving(true);
    try {
      const parsedRemaining =
        status === 'empty'
          ? 0
          : remainingMgStr.trim() && Number.isFinite(Number(remainingMgStr))
          ? Number(remainingMgStr)
          : totalMg;

      await onSave({
        id: editingItem?.id,
        type,
        medication,
        concentrationFormat,
        concentrationValue: concValue,
        amountFormat,
        totalVolumeMl,
        totalMg,
        remainingMg: parsedRemaining,
        quantity,
        expiryDate,
        status,
        blend,
        receivedDate,
        provider,
        pharmacy,
        lotNumber,
        cost: costStr.trim() ? Number(costStr) : null,
        currency,
        notes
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
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full dc-card-elevated flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-bold">{editingItem ? 'Edit Supply' : 'Add to Supply'}</h2>
          <button
            type="submit"
            disabled={saving || totalMg <= 0}
            style={{ backgroundColor: accent }}
            className="w-9 h-9 rounded-full text-white flex items-center justify-center"
          >
            <Check className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Vial vs Pen Segmented Control */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl dc-card-elevated">
            {(['vial', 'pen'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className="py-2 rounded-xl text-sm font-semibold capitalize transition"
                style={type === t ? { backgroundColor: accent, color: '#fff' } : { color: 'var(--dc-muted)' }}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Core Specs */}
          <div className="dc-card-elevated rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Medication</span>
              <select
                value={medication}
                onChange={(e) => setMedication(e.target.value as MedicationId)}
                className="bg-transparent text-sm font-semibold text-right focus:outline-none"
              >
                {Object.keys(MEDICATIONS).map((m) => (
                  <option key={m} value={m} className="bg-zinc-900">
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-[var(--dc-muted)]">Concentration format</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl dc-card">
                {(['mg/mL', 'mg/0.5mL'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setConcentrationFormat(fmt)}
                    className="py-1.5 rounded-xl text-xs font-semibold transition"
                    style={
                      concentrationFormat === fmt
                        ? { backgroundColor: accent, color: '#fff' }
                        : { color: 'var(--dc-muted)' }
                    }
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm">Concentration *</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={concentrationStr}
                    onChange={(e) => setConcentrationStr(e.target.value)}
                    className="w-20 text-right bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-sm tabular-nums"
                  />
                  <span className="text-xs text-[var(--dc-muted)]">{concentrationFormat}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--dc-border)] pt-3">
              <div className="text-xs text-[var(--dc-muted)]">Enter {type} amount as</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl dc-card">
                {(['mL', 'mg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setAmountFormat(fmt)}
                    className="py-1.5 rounded-xl text-xs font-semibold transition"
                    style={
                      amountFormat === fmt
                        ? { backgroundColor: accent, color: '#fff' }
                        : { color: 'var(--dc-muted)' }
                    }
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm">
                  {amountFormat === 'mL' ? 'Vial volume *' : 'Total medication *'}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    className="w-20 text-right bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-sm tabular-nums"
                  />
                  <span className="text-xs text-[var(--dc-muted)]">{amountFormat}</span>
                </div>
              </div>
              <div className="text-xs text-[var(--dc-muted)]">
                Calculated total: <strong className="text-[var(--dc-text)]">{totalMg} mg</strong> ({totalVolumeMl} mL)
              </div>
            </div>

            {editingItem && (
              <div className="flex items-center justify-between border-t border-[var(--dc-border)] pt-3">
                <span className="text-sm">Remaining (mg)</span>
                <input
                  type="number"
                  step="0.1"
                  value={remainingMgStr}
                  onChange={(e) => setRemainingMgStr(e.target.value)}
                  className="w-24 text-right bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-sm tabular-nums"
                />
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[var(--dc-border)] pt-3">
              <span className="text-sm">Quantity</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-full dc-card flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-bold tabular-nums w-4 text-center">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="w-8 h-8 rounded-full dc-card flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--dc-border)] pt-3">
              <span className="text-sm">BUD / Expiry *</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-1 text-sm"
                required
              />
            </div>
          </div>

          {/* Status Segmented */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl dc-card-elevated">
            {(['sealed', 'open', 'empty'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className="py-2 rounded-xl text-xs font-semibold capitalize transition"
                style={status === s ? { backgroundColor: accent, color: '#fff' } : { color: 'var(--dc-muted)' }}
              >
                {s}
              </button>
            ))}
          </div>

          {/* More details */}
          <div className="dc-card-elevated rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium"
            >
              <span>More details</span>
              {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showMore && (
              <div className="px-4 pb-4 space-y-3 border-t border-[var(--dc-border)] pt-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Blend</span>
                  <input value={blend} onChange={(e) => setBlend(e.target.value)} placeholder="e.g. Tirz + B12" className="bg-transparent text-right focus:outline-none" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Received</span>
                  <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2 py-1 text-xs" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Provider</span>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Optional" className="bg-transparent text-right focus:outline-none" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Pharmacy</span>
                  <input value={pharmacy} onChange={(e) => setPharmacy(e.target.value)} placeholder="Optional" className="bg-transparent text-right focus:outline-none" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Lot Number</span>
                  <input value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Optional" className="bg-transparent text-right focus:outline-none" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Cost</span>
                  <div className="flex items-center gap-1.5">
                    <input type="number" step="0.01" value={costStr} onChange={(e) => setCostStr(e.target.value)} placeholder="Optional" className="w-24 bg-transparent text-right focus:outline-none" />
                    <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="bg-transparent text-xs">
                      <option value="USD" className="bg-zinc-900">USD</option>
                      <option value="EUR" className="bg-zinc-900">EUR</option>
                      <option value="GBP" className="bg-zinc-900">GBP</option>
                      <option value="CAD" className="bg-zinc-900">CAD</option>
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl p-2.5 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-[var(--dc-border)] flex items-center gap-2">
          {editingItem && onDelete && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(editingItem.id);
                onClose();
              }}
              className="px-4 py-3 rounded-full bg-red-500/15 text-red-400 font-semibold text-sm flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving || totalMg <= 0}
            style={{ backgroundColor: accent }}
            className="flex-1 py-3 rounded-full text-white font-semibold text-sm hover:opacity-95 transition"
          >
            {saving ? 'Saving...' : editingItem ? 'Save Changes' : `Add ${type === 'pen' ? 'Pen' : 'Vial'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
