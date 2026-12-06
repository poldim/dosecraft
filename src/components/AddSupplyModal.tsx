import { useCallback, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Minus,
  Plus,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { MEDICATIONS } from '../lib/clinical-data.js';
import type { MedicationId, PrescriptionDoc, SupplyItem, UserProfile } from '../lib/types.js';
import type { ParsedVialLabel } from '../lib/vial-ocr-parser.js';
import { VialScannerSection } from './VialScannerSection.js';

export type SupplySavePayload = Partial<SupplyItem> & {
  splitShipment?: boolean;
  prescriptionUpload?: { dataUrl: string; filename: string; label?: string } | null;
  removePrescription?: boolean;
  labelImageUpload?: string | null;
  removeLabelImage?: boolean;
};

interface AddSupplyModalProps {
  profile: UserProfile;
  editingItem?: SupplyItem | null;
  prescriptions?: PrescriptionDoc[];
  existingSupply?: SupplyItem[];
  initialScanOpen?: boolean;
  onClose: () => void;
  onSave: (payload: SupplySavePayload) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$'
};

function formatCurrency(val: number, currency: string): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${sym}${val.toFixed(2)}`;
}

export function AddSupplyModal({
  profile,
  editingItem,
  prescriptions = [],
  existingSupply = [],
  initialScanOpen = false,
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
  const [shipmentVialCount, setShipmentVialCount] = useState(
    editingItem ? Math.max(1, editingItem.shipmentVialCount ?? editingItem.quantity ?? 1) : 1
  );
  const [splitShipment, setSplitShipment] = useState(true);
  const [expiryDate, setExpiryDate] = useState(
    editingItem?.expiryDate ||
      new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState<'sealed' | 'open' | 'empty'>(
    editingItem?.status ?? 'sealed'
  );
  const [showMore, setShowMore] = useState(
    Boolean(editingItem?.blend || editingItem?.pharmacy || editingItem?.lotNumber || editingItem?.notes)
  );
  const [blend, setBlend] = useState(editingItem?.blend ?? '');
  const [receivedDate, setReceivedDate] = useState(
    editingItem?.receivedDate || new Date().toISOString().slice(0, 10)
  );
  const [provider, setProvider] = useState(editingItem?.provider ?? '');
  const [pharmacy, setPharmacy] = useState(editingItem?.pharmacy ?? '');
  const [lotNumber, setLotNumber] = useState(editingItem?.lotNumber ?? '');
  const [shipmentCostStr, setShipmentCostStr] = useState(() => {
    const initialCost = editingItem?.shipmentCost ?? editingItem?.cost;
    return initialCost !== null && initialCost !== undefined ? String(initialCost) : '';
  });
  const [currency, setCurrency] = useState(editingItem?.currency ?? 'USD');
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState<string>(
    editingItem?.prescriptionId ?? ''
  );
  const [prescriptionLabel, setPrescriptionLabel] = useState('');
  const [prescriptionUpload, setPrescriptionUpload] = useState<{
    dataUrl: string;
    filename: string;
    isImage: boolean;
  } | null>(null);
  const [removePrescription, setRemovePrescription] = useState(false);
  const [combinedLabelDataUrl, setCombinedLabelDataUrl] = useState<string | null>(null);
  const [removeLabelImage, setRemoveLabelImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const savedProviders = useMemo(() => {
    const set = new Set<string>();
    for (const item of existingSupply) {
      if (item.provider.trim()) set.add(item.provider.trim());
    }
    for (const rx of prescriptions) {
      if (rx.provider.trim()) set.add(rx.provider.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingSupply, prescriptions]);

  const savedPharmacies = useMemo(() => {
    const set = new Set<string>();
    for (const item of existingSupply) {
      if (item.pharmacy.trim()) set.add(item.pharmacy.trim());
    }
    for (const rx of prescriptions) {
      if (rx.pharmacy.trim()) set.add(rx.pharmacy.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingSupply, prescriptions]);

  const handleOcrExtracted = useCallback((parsed: ParsedVialLabel) => {
    if (parsed.medication) setMedication(parsed.medication);
    if (parsed.concentrationFormat) setConcentrationFormat(parsed.concentrationFormat);
    if (parsed.concentrationValue && parsed.concentrationValue > 0) {
      setConcentrationStr(String(parsed.concentrationValue));
    }
    if (parsed.totalVolumeMl && parsed.totalVolumeMl > 0) {
      setAmountFormat('mL');
      setAmountStr(String(parsed.totalVolumeMl));
    }
    if (parsed.pharmacy) setPharmacy(parsed.pharmacy);
    if (parsed.blend) {
      setBlend(parsed.blend);
      setShowMore(true);
    }
    if (parsed.lotNumber) {
      setLotNumber(parsed.lotNumber);
      setShowMore(true);
    }
    if (parsed.expiryDate) setExpiryDate(parsed.expiryDate);
  }, []);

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

  const effectiveShipmentCount = editingItem ? Math.max(1, shipmentVialCount) : Math.max(1, quantity);
  const parsedShipmentCost =
    shipmentCostStr.trim() && Number.isFinite(Number(shipmentCostStr)) && Number(shipmentCostStr) >= 0
      ? Math.round(Number(shipmentCostStr) * 100) / 100
      : null;
  const perVialCost =
    parsedShipmentCost !== null
      ? Math.round((parsedShipmentCost / effectiveShipmentCount) * 100) / 100
      : null;
  const perMgCost =
    perVialCost !== null && totalMg > 0 ? Math.round((perVialCost / totalMg) * 100) / 100 : null;

  const existingRxActive = Boolean(editingItem?.prescriptionFile && !removePrescription && !prescriptionUpload);

  function handlePrescriptionFile(e: React.ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File is too large (max 10 MB).');
      return;
    }
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');
    if (!isPdf && !isImage) {
      setUploadError('Please choose a PDF or image file (PNG, JPG, WEBP, HEIC).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPrescriptionUpload({
          dataUrl: reader.result,
          filename: file.name,
          isImage
        });
        setRemovePrescription(false);
      }
    };
    reader.readAsDataURL(file);
  }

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
        quantity: editingItem ? quantity : effectiveShipmentCount,
        expiryDate,
        status,
        blend,
        receivedDate,
        provider: provider.trim(),
        pharmacy: pharmacy.trim(),
        lotNumber: lotNumber.trim(),
        cost: perVialCost,
        shipmentCost: parsedShipmentCost,
        shipmentVialCount: effectiveShipmentCount,
        currency,
        notes,
        splitShipment: !editingItem ? splitShipment : false,
        prescriptionId: prescriptionUpload ? null : selectedPrescriptionId || null,
        prescriptionUpload: prescriptionUpload
          ? {
              dataUrl: prescriptionUpload.dataUrl,
              filename: prescriptionUpload.filename,
              label: prescriptionLabel.trim() || undefined
            }
          : null,
        removePrescription,
        labelImageUpload: combinedLabelDataUrl,
        removeLabelImage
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
          {/* Vial Camera / Multi-Photo OCR Scanner */}
          <VialScannerSection
            accent={accent}
            initialExpanded={initialScanOpen}
            existingLabelUrl={
              editingItem?.labelImageFile && !removeLabelImage
                ? `/api/supply/${editingItem.id}/label`
                : null
            }
            onCombinedImageChange={setCombinedLabelDataUrl}
            onRemoveExistingLabel={() => setRemoveLabelImage(true)}
            onExtracted={handleOcrExtracted}
          />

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

          {/* Purchase & Shipment Details */}
          <div className="dc-card-elevated rounded-2xl p-4 space-y-3.5 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
              Purchase &amp; Shipment
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-[var(--dc-muted)] shrink-0">Purchased from</span>
              <input
                list="dc-provider-list"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="Vendor, clinic, or telehealth"
                className="flex-1 min-w-0 bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-1.5 text-right text-sm focus:outline-none"
              />
              <datalist id="dc-provider-list">
                {savedProviders.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--dc-border)] pt-3">
              <span className="text-[var(--dc-muted)] shrink-0">Pharmacy</span>
              <input
                list="dc-pharmacy-list"
                value={pharmacy}
                onChange={(e) => setPharmacy(e.target.value)}
                placeholder="Dispensing / compounding pharmacy"
                className="flex-1 min-w-0 bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-1.5 text-right text-sm focus:outline-none"
              />
              <datalist id="dc-pharmacy-list">
                {savedPharmacies.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--dc-border)] pt-3">
              <span className="text-[var(--dc-muted)] shrink-0">Shipment date</span>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-1 text-sm"
              />
            </div>

            <div className="flex items-center justify-between border-t border-[var(--dc-border)] pt-3">
              <div>
                <div className="text-sm">{type === 'pen' ? 'Pens' : 'Vials'} in shipment</div>
                <div className="text-[11px] text-[var(--dc-muted)]">
                  Used to calculate cost per {type}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (editingItem) {
                      setShipmentVialCount((q) => Math.max(1, q - 1));
                    } else {
                      setQuantity((q) => Math.max(1, q - 1));
                    }
                  }}
                  className="w-8 h-8 rounded-full dc-card flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-bold tabular-nums w-6 text-center">
                  {effectiveShipmentCount}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (editingItem) {
                      setShipmentVialCount((q) => q + 1);
                    } else {
                      setQuantity((q) => q + 1);
                    }
                  }}
                  className="w-8 h-8 rounded-full dc-card flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--dc-border)] pt-3">
              <span className="text-[var(--dc-muted)]">Shipment cost</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={shipmentCostStr}
                  onChange={(e) => setShipmentCostStr(e.target.value)}
                  placeholder="0.00"
                  className="w-24 bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1.5 text-right text-sm tabular-nums focus:outline-none"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2 py-1.5 text-xs"
                >
                  <option value="USD" className="bg-zinc-900">USD</option>
                  <option value="EUR" className="bg-zinc-900">EUR</option>
                  <option value="GBP" className="bg-zinc-900">GBP</option>
                  <option value="CAD" className="bg-zinc-900">CAD</option>
                </select>
              </div>
            </div>

            {perVialCost !== null && (
              <div className="rounded-xl bg-black/25 border border-[var(--dc-border)] px-3 py-2 text-xs text-[var(--dc-muted)] flex flex-wrap items-center justify-between gap-1.5">
                <span>
                  <strong className="text-[var(--dc-text)]">
                    {formatCurrency(perVialCost, currency)}
                  </strong>{' '}
                  / {type}
                  {perMgCost !== null ? ` · ${formatCurrency(perMgCost, currency)} / mg` : ''}
                </span>
                {effectiveShipmentCount > 1 && parsedShipmentCost !== null && (
                  <span>
                    {formatCurrency(parsedShipmentCost, currency)} total ({effectiveShipmentCount}{' '}
                    {type === 'pen' ? 'pens' : 'vials'})
                  </span>
                )}
              </div>
            )}

            {!editingItem && effectiveShipmentCount > 1 && (
              <label className="flex items-center gap-2.5 pt-1 text-xs text-[var(--dc-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={splitShipment}
                  onChange={(e) => setSplitShipment(e.target.checked)}
                  className="rounded accent-[var(--dc-accent)]"
                />
                <span>
                  Create {effectiveShipmentCount} individual {type === 'pen' ? 'pens' : 'vials'} so
                  each can be opened &amp; tracked separately
                </span>
              </label>
            )}
          </div>

          {/* Pharmacy Prescription Upload / Reuse */}
          <div className="dc-card-elevated rounded-2xl p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
                  Pharmacy Prescription
                </div>
                <div className="text-[11px] text-[var(--dc-muted)] mt-0.5">
                  Reuse one saved Rx across multiple vials &amp; shipments, or upload a new PDF/image
                </div>
              </div>
            </div>

            {prescriptions.length > 0 && !prescriptionUpload && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <select
                    value={removePrescription ? '' : selectedPrescriptionId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedPrescriptionId(val);
                      setRemovePrescription(!val && Boolean(editingItem?.prescriptionFile));
                    }}
                    className="flex-1 min-w-0 bg-black/25 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs focus:outline-none"
                  >
                    <option value="" className="bg-zinc-900">
                      — No linked saved Rx (or upload new below) —
                    </option>
                    {prescriptions.map((rx) => (
                      <option key={rx.id} value={rx.id} className="bg-zinc-900">
                        {rx.label} ({rx.originalName})
                      </option>
                    ))}
                  </select>
                  {selectedPrescriptionId && !removePrescription && (
                    <a
                      href={`/api/prescriptions/${selectedPrescriptionId}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-2 rounded-xl text-xs border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] inline-flex items-center gap-1 shrink-0"
                    >
                      View <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {uploadError && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
                {uploadError}
              </div>
            )}

            {prescriptionUpload ? (
              <div className="space-y-2">
                <div className="rounded-xl bg-black/25 border border-[var(--dc-border)] p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {prescriptionUpload.isImage ? (
                      <img
                        src={prescriptionUpload.dataUrl}
                        alt="Prescription preview"
                        className="w-11 h-11 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-amber-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{prescriptionUpload.filename}</div>
                      <div className="text-[11px] text-emerald-400">New reusable Rx ready to save</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrescriptionUpload(null)}
                    className="p-1.5 rounded-full hover:bg-white/10 text-[var(--dc-muted)]"
                    title="Clear selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <input
                  value={prescriptionLabel}
                  onChange={(e) => setPrescriptionLabel(e.target.value)}
                  placeholder="Optional Rx label (e.g. Wells Tirzepatide 2026 Rx)"
                  className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-1.5 text-xs focus:outline-none"
                />
              </div>
            ) : existingRxActive && editingItem && !selectedPrescriptionId ? (
              <div className="rounded-xl bg-black/25 border border-[var(--dc-border)] p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs font-medium truncate">
                    {editingItem.prescriptionName || 'Uploaded prescription'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`/api/supply/${editingItem.id}/prescription`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-full text-xs border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] inline-flex items-center gap-1"
                  >
                    View <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setRemovePrescription(true)}
                    className="p-1.5 rounded-full hover:bg-red-500/15 text-red-400"
                    title="Remove prescription"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : null}

            <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] text-xs font-medium text-[var(--dc-muted)] hover:text-[var(--dc-text)] transition cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>
                {prescriptionUpload || existingRxActive || selectedPrescriptionId
                  ? 'Upload new prescription (PDF or Image)'
                  : 'Upload prescription (PDF or Image)'}
              </span>
              <input
                type="file"
                accept="application/pdf,image/*"
                onChange={handlePrescriptionFile}
                className="hidden"
              />
            </label>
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
                  <input value={blend} onChange={(e) => setBlend(e.target.value)} placeholder="e.g. Tirzepatide + Niacinamide" className="bg-transparent text-right focus:outline-none" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--dc-muted)]">Lot Number</span>
                  <input value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Optional" className="bg-transparent text-right focus:outline-none" />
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
            {saving
              ? 'Saving...'
              : editingItem
              ? 'Save Changes'
              : effectiveShipmentCount > 1
              ? `Add ${effectiveShipmentCount} ${type === 'pen' ? 'Pens' : 'Vials'}`
              : `Add ${type === 'pen' ? 'Pen' : 'Vial'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
