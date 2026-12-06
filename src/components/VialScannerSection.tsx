import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  Info,
  Loader2,
  RotateCw,
  ScanLine,
  Trash2,
  X
} from 'lucide-react';
import { api } from '../lib/api.js';
import type { MedicationId } from '../lib/types.js';
import {
  combineVialPhotos,
  parseVialLabelText,
  runBrowserVialOcr,
  type CapturedVialPhoto,
  type ParsedVialLabel
} from '../lib/vial-ocr-parser.js';

interface VialScannerSectionProps {
  accent: string;
  initialExpanded?: boolean;
  existingLabelUrl?: string | null;
  onCombinedImageChange: (dataUrl: string | null) => void;
  onRemoveExistingLabel?: () => void;
  onExtracted: (parsed: ParsedVialLabel) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read photo'));
    };
    reader.onerror = () => reject(new Error('Could not read photo'));
    reader.readAsDataURL(file);
  });
}

const VALID_MEDS = new Set<MedicationId>([
  'Tirzepatide',
  'Semaglutide',
  'Retatrutide',
  'Liraglutide'
]);

export function VialScannerSection({
  accent,
  initialExpanded = false,
  existingLabelUrl,
  onCombinedImageChange,
  onRemoveExistingLabel,
  onExtracted
}: VialScannerSectionProps) {
  const [expanded, setExpanded] = useState(initialExpanded || Boolean(existingLabelUrl));
  const [showTips, setShowTips] = useState(true);
  const [photos, setPhotos] = useState<CapturedVialPhoto[]>([]);
  const [combinedUrl, setCombinedUrl] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string>('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    engine: string;
    parsed: ParsedVialLabel;
    matchedFields: string[];
  } | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (photos.length === 0) {
      setCombinedUrl('');
      onCombinedImageChange(null);
      return;
    }
    void combineVialPhotos(photos)
      .then((url) => {
        if (!cancelled) {
          setCombinedUrl(url);
          onCombinedImageChange(url);
        }
      })
      .catch(() => {
        if (!cancelled) setScanError('Could not combine photos. Try smaller image files.');
      });
    return () => {
      cancelled = true;
    };
  }, [photos, onCombinedImageChange]);

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setScanError(null);
    const added: CapturedVialPhoto[] = [];
    for (const file of Array.from(list).slice(0, 6)) {
      if (!file.type.startsWith('image/')) continue;
      const dataUrl = await readFileAsDataUrl(file);
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        dataUrl,
        rotation: 0
      });
    }
    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added].slice(0, 6));
      setExpanded(true);
    }
    e.target.value = '';
  }

  function rotatePhoto(id: string) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  }

  function removePhoto(id: string) {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleRunOcr() {
    if (!combinedUrl || photos.length === 0) return;
    setScanning(true);
    setScanError(null);
    setScanStatus('Analyzing vial label...');
    try {
      const serverRes = await api.ocrVialLabel(combinedUrl);
      let parsed: ParsedVialLabel;
      let engineLabel = 'Browser OCR';

      if (serverRes.mode === 'ai_vision' && serverRes.parsed) {
        const p = serverRes.parsed;
        const med =
          typeof p.medication === 'string' && VALID_MEDS.has(p.medication as MedicationId)
            ? (p.medication as MedicationId)
            : undefined;
        parsed = {
          medication: med,
          blend: typeof p.blend === 'string' && p.blend.trim() ? p.blend.trim() : undefined,
          concentrationValue:
            typeof p.concentrationValue === 'number' && p.concentrationValue > 0
              ? p.concentrationValue
              : undefined,
          concentrationFormat:
            p.concentrationFormat === 'mg/0.5mL' || p.concentrationFormat === 'mg/mL'
              ? p.concentrationFormat
              : undefined,
          totalVolumeMl:
            typeof p.totalVolumeMl === 'number' && p.totalVolumeMl > 0
              ? p.totalVolumeMl
              : undefined,
          pharmacy: typeof p.pharmacy === 'string' && p.pharmacy.trim() ? p.pharmacy.trim() : undefined,
          lotNumber: typeof p.lotNumber === 'string' && p.lotNumber.trim() ? p.lotNumber.trim() : undefined,
          expiryDate:
            typeof p.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.expiryDate.trim())
              ? p.expiryDate.trim()
              : undefined,
          rawText: typeof p.rawText === 'string' ? p.rawText : ''
        };
        // Fill any gaps from rawText via deterministic parser
        if (parsed.rawText) {
          const fallback = parseVialLabelText(parsed.rawText);
          parsed = { ...fallback, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined)) } as ParsedVialLabel;
        }
        engineLabel = `AI Vision (${serverRes.provider || 'configured'})`;
      } else {
        const rawText = await runBrowserVialOcr(photos, (msg) => setScanStatus(msg));
        parsed = parseVialLabelText(rawText);
      }

      const matched: string[] = [];
      if (parsed.medication) matched.push(parsed.medication);
      if (parsed.blend) matched.push(parsed.blend);
      if (parsed.concentrationValue) {
        matched.push(`${parsed.concentrationValue} ${parsed.concentrationFormat || 'mg/mL'}`);
      }
      if (parsed.totalVolumeMl) matched.push(`${parsed.totalVolumeMl} mL`);
      if (parsed.pharmacy) matched.push(parsed.pharmacy);
      if (parsed.lotNumber) matched.push(`LOT ${parsed.lotNumber}`);
      if (parsed.expiryDate) matched.push(`BUD ${parsed.expiryDate}`);

      setLastResult({ engine: engineLabel, parsed, matchedFields: matched });
      onExtracted(parsed);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'OCR failed. You can still save the combined label image and enter details manually.');
    } finally {
      setScanning(false);
      setScanStatus('');
    }
  }

  return (
    <div className="dc-card-elevated rounded-2xl overflow-hidden border border-[var(--dc-border)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--dc-accent-soft)', color: accent }}
          >
            <ScanLine className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold">Scan Vial Label (Camera / OCR)</div>
            <div className="text-[11px] text-[var(--dc-muted)]">
              Capture 2–3 angles to auto-fill &amp; save combined label photo
            </div>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-[var(--dc-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--dc-muted)]" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-[var(--dc-border)] space-y-3">
          {/* Existing saved label preview (when editing) */}
          {existingLabelUrl && photos.length === 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
                <span>Saved combined vial label</span>
                <div className="flex items-center gap-2">
                  <a
                    href={existingLabelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[var(--dc-text)]"
                  >
                    Open full <ExternalLink className="w-3 h-3" />
                  </a>
                  {onRemoveExistingLabel && (
                    <button
                      type="button"
                      onClick={onRemoveExistingLabel}
                      className="text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  )}
                </div>
              </div>
              <a href={existingLabelUrl} target="_blank" rel="noopener noreferrer" className="block">
                <img
                  src={existingLabelUrl}
                  alt="Combined vial label"
                  className="w-full max-h-44 object-contain rounded-xl bg-black/40 border border-white/10"
                />
              </a>
            </div>
          )}

          {/* Photo guidance tips */}
          <div className="rounded-xl bg-black/25 border border-[var(--dc-border)] p-3 space-y-1.5">
            <button
              type="button"
              onClick={() => setShowTips((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[var(--dc-text)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" style={{ color: accent }} />
                Tips for best multi-photo vial OCR
              </span>
              {showTips ? <ChevronUp className="w-3.5 h-3.5 text-[var(--dc-muted)]" /> : <ChevronDown className="w-3.5 h-3.5 text-[var(--dc-muted)]" />}
            </button>
            {showTips && (
              <ul className="text-[11px] text-[var(--dc-muted)] space-y-1 pl-4 list-disc leading-relaxed">
                <li>
                  <strong className="text-[var(--dc-text)]">Take 2–3 overlapping photos</strong>, rotating the vial ~90–120° each time (front-left, front-right, and back) so curved text isn&apos;t cut off.
                </li>
                <li>
                  <strong className="text-[var(--dc-text)]">Sideways / horizontal text:</strong> Lay the vial flat so printed <strong>LOT</strong> and <strong>BUD</strong> blocks read upright—or tap <strong>Rotate 90°</strong> on any thumbnail below.
                </li>
                <li>
                  <strong className="text-[var(--dc-text)]">Bright, indirect light:</strong> Avoid camera flash glare on glass and tap your phone screen to focus closely on the small print.
                </li>
              </ul>
            )}
          </div>

          {/* Camera & Photo Library Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <label
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold text-white cursor-pointer transition hover:opacity-95"
              style={{ backgroundColor: accent }}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Take Photo</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFilesSelected}
                className="hidden"
              />
            </label>
            <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] cursor-pointer transition">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Add Photos</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </label>
          </div>

          {/* Captured Angles Strip */}
          {photos.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
                <span>
                  {photos.length} {photos.length === 1 ? 'angle' : 'angles'} captured (tap Rotate if text is sideways)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPhotos([]);
                    setLastResult(null);
                  }}
                  className="text-red-400 hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-black/30 border border-[var(--dc-border)] p-1.5 space-y-1.5"
                  >
                    <div className="relative h-24 rounded-lg overflow-hidden bg-black/50 flex items-center justify-center">
                      <img
                        src={p.dataUrl}
                        alt={`Angle ${idx + 1}`}
                        className="max-h-full max-w-full object-contain transition-transform"
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                      />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-semibold">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhoto(p.id)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 hover:bg-red-500/80 text-white"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => rotatePhoto(p.id)}
                      className="w-full py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <RotateCw className="w-3 h-3" /> Rotate 90°
                    </button>
                  </div>
                ))}
              </div>

              {/* Combined Composite Label Preview */}
              {combinedUrl && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[var(--dc-muted)]">
                    Combined label image (will be saved with this vial)
                  </div>
                  <img
                    src={combinedUrl}
                    alt="Combined vial label preview"
                    className="w-full max-h-40 object-contain rounded-xl bg-black/40 border border-white/10"
                  />
                </div>
              )}

              {/* OCR Trigger Button */}
              <button
                type="button"
                onClick={handleRunOcr}
                disabled={scanning || !combinedUrl}
                className="w-full py-2.5 rounded-xl text-xs font-semibold border border-[var(--dc-accent)] hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2 transition"
                style={{ backgroundColor: 'var(--dc-accent-soft)', color: 'var(--dc-text)' }}
              >
                {scanning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{scanStatus || 'Scanning label...'}</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="w-3.5 h-3.5" />
                    <span>Extract Vial Info (OCR)</span>
                  </>
                )}
              </button>
            </div>
          )}

          {scanError && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
              {scanError}
            </div>
          )}

          {lastResult && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lastResult.matchedFields.length > 0
                    ? `Auto-filled ${lastResult.matchedFields.length} fields via ${lastResult.engine}`
                    : `Scanned via ${lastResult.engine} (review fields below)`}
                </span>
                {lastResult.parsed.rawText && (
                  <button
                    type="button"
                    onClick={() => setShowRawText((v) => !v)}
                    className="text-[11px] underline text-[var(--dc-muted)]"
                  >
                    {showRawText ? 'Hide text' : 'Raw text'}
                  </button>
                )}
              </div>
              {lastResult.matchedFields.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lastResult.matchedFields.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 text-[11px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {showRawText && lastResult.parsed.rawText && (
                <pre className="text-[10px] bg-black/40 rounded-lg p-2 max-h-28 overflow-auto whitespace-pre-wrap text-[var(--dc-muted)] font-mono">
                  {lastResult.parsed.rawText}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
