import { useMemo, useState } from 'react';
import {
  Calculator,
  Camera,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Edit3,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  Plus,
  Store,
  Syringe
} from 'lucide-react';
import { computeSupplySummary } from '../lib/pk-engine.js';
import type { ShotLog, SupplyItem, UserProfile } from '../lib/types.js';
import type { CalculatorToolId } from './CalculatorsModal.js';

interface SupplyTabProps {
  profile: UserProfile;
  shots: ShotLog[];
  supplyItems: SupplyItem[];
  onOpenAddSupply: () => void;
  onOpenScanSupply: () => void;
  onEditSupply: (item: SupplyItem) => void;
  onUpdateSupplyStatus: (item: SupplyItem, status: 'sealed' | 'open' | 'empty') => Promise<void>;
  onOpenCalculators: (toolId?: CalculatorToolId) => void;
}

export function SupplyTab({
  profile,
  shots,
  supplyItems,
  onOpenAddSupply,
  onOpenScanSupply,
  onEditSupply,
  onUpdateSupplyStatus,
  onOpenCalculators
}: SupplyTabProps) {
  const [sortBy, setSortBy] = useState<'expiry' | 'remaining' | 'newest'>('expiry');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const summary = useMemo(
    () => computeSupplySummary(supplyItems, shots, profile),
    [supplyItems, shots, profile]
  );

  const sortedItems = useMemo(() => {
    const copy = [...supplyItems];
    if (sortBy === 'expiry') {
      copy.sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));
    } else if (sortBy === 'remaining') {
      copy.sort((a, b) => b.remainingMg - a.remainingMg);
    } else {
      copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return copy;
  }, [supplyItems, sortBy]);

  const accent = profile.appearance.accentColor;

  function daysUntil(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
    return diff >= 0 ? `(${diff}d)` : `(Expired ${Math.abs(diff)}d ago)`;
  }

  function formatMoney(amount: number, currency: string): string {
    const symbols: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', CAD: 'CA$' };
    const sym = symbols[currency] ?? `${currency} `;
    return `${sym}${amount.toFixed(2)}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-xs text-[var(--dc-muted)]">
          {profile.medication} Inventory
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenScanSupply}
            className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] inline-flex items-center gap-1.5 transition"
          >
            <Camera className="w-3.5 h-3.5" /> Scan vial
          </button>
          <button
            type="button"
            onClick={onOpenAddSupply}
            style={{ backgroundColor: accent }}
            className="px-4 py-2 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 shadow"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      {supplyItems.length === 0 ? (
        <section className="dc-card rounded-3xl p-8 text-center space-y-4">
          <h3 className="text-xl font-bold">No pens or vials yet</h3>
          <p className="text-sm text-[var(--dc-muted)]">
            Track pens, vials, and expiration dates.
          </p>
          <button
            type="button"
            onClick={onOpenAddSupply}
            style={{ backgroundColor: accent }}
            className="px-6 py-3 rounded-full text-sm font-semibold text-white inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add first vial or pen
          </button>
        </section>
      ) : (
        <>
          {/* Top 2x2 Supply Summary Grid */}
          <section className="grid grid-cols-2 gap-3">
            <div className="dc-card rounded-2xl p-4">
              <div className="text-xs text-[var(--dc-muted)]">In stock</div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {summary.inStockCount}{' '}
                <span className="text-sm font-normal text-[var(--dc-muted)]">
                  {summary.inStockCount === 1 ? 'vial/pen' : 'vials/pens'}
                </span>
              </div>
            </div>
            <div className="dc-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
                <span>Remaining</span>
                <span>~{summary.estimatedShotsRemaining} shots</span>
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {summary.totalRemainingMg}{' '}
                <span className="text-sm font-normal text-[var(--dc-muted)]">mg</span>
              </div>
            </div>
            <div className="dc-card rounded-2xl p-4">
              <div className="text-xs text-[var(--dc-muted)]">Next expiry</div>
              <div className="text-lg font-bold mt-1">
                {summary.nextExpiryDate
                  ? new Date(`${summary.nextExpiryDate}T12:00:00`).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })
                  : '—'}
              </div>
            </div>
            <div className="dc-card rounded-2xl p-4">
              <div className="text-xs text-[var(--dc-muted)]">Supply runs out</div>
              <div className="text-lg font-bold mt-1">
                {summary.supplyRunsOutDate
                  ? new Date(`${summary.supplyRunsOutDate}T12:00:00`).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })
                  : '—'}
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="bg-transparent text-sm font-medium focus:outline-none"
            >
              <option value="expiry" className="bg-zinc-900">Expiring soonest</option>
              <option value="remaining" className="bg-zinc-900">Most remaining</option>
              <option value="newest" className="bg-zinc-900">Newest added</option>
            </select>
          </div>

          {/* Status Groups */}
          {(['open', 'sealed', 'empty'] as const).map((groupStatus) => {
            const items = sortedItems.filter((i) => i.status === groupStatus);
            if (items.length === 0) return null;
            const collapsed = collapsedGroups[groupStatus];
            return (
              <section key={groupStatus} className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [groupStatus]: !prev[groupStatus] }))
                  }
                  className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--dc-muted)]"
                >
                  {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  <span>
                    {groupStatus} {items.length}
                  </span>
                </button>

                {!collapsed && (
                  <div className="space-y-2.5">
                    {items.map((item, idx) => {
                      const pct =
                        item.totalMg > 0
                          ? Math.min(100, Math.round((item.remainingMg / item.totalMg) * 100))
                          : 0;
                      return (
                        <div
                          key={item.id}
                          className="dc-card rounded-3xl p-4 space-y-3 border-b-2"
                          style={{ borderBottomColor: groupStatus === 'empty' ? '#52525b' : accent }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-base font-bold">
                                #{idx + 1} {item.medication}{' '}
                                <span className="text-xs font-normal text-[var(--dc-muted)] capitalize">
                                  ({item.type}{item.quantity > 1 ? ` × ${item.quantity}` : ''})
                                </span>
                              </div>
                              <div className="text-xs text-[var(--dc-muted)] mt-0.5">
                                {pct === 100 ? 'Full' : `${pct}% left`} · {item.remainingMg} / {item.totalMg} mg
                                {item.blend ? ` · ${item.blend}` : ''}
                              </div>
                              {(item.expiryDate || item.receivedDate || item.lotNumber) && (
                                <div className="text-xs text-[var(--dc-muted)] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  {item.expiryDate && (
                                    <span>BUD {item.expiryDate} {daysUntil(item.expiryDate)}</span>
                                  )}
                                  {item.lotNumber && <span>· LOT {item.lotNumber}</span>}
                                  {item.receivedDate && <span>· Shipped {item.receivedDate}</span>}
                                </div>
                              )}
                              {(item.provider || item.pharmacy || item.cost !== null || item.shipmentCost !== null || item.prescriptionFile || item.labelImageFile) && (
                                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                                  {(item.provider || item.pharmacy) && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[var(--dc-text)]">
                                      <Store className="w-3 h-3 text-[var(--dc-muted)]" />
                                      {[item.provider, item.pharmacy].filter(Boolean).join(' · ')}
                                    </span>
                                  )}
                                  {(item.cost !== null || item.shipmentCost !== null) && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] text-[var(--dc-text)] tabular-nums">
                                      <DollarSign className="w-3 h-3 text-emerald-400" />
                                      {item.shipmentVialCount > 1 && item.shipmentCost !== null
                                        ? `${formatMoney(
                                            item.cost ?? item.shipmentCost / item.shipmentVialCount,
                                            item.currency
                                          )}/${item.type} · ${formatMoney(item.shipmentCost, item.currency)} (${item.shipmentVialCount} ${item.type === 'pen' ? 'pens' : 'vials'})`
                                        : formatMoney(item.cost ?? item.shipmentCost ?? 0, item.currency)}
                                    </span>
                                  )}
                                  {item.prescriptionFile && (
                                    <a
                                      href={`/api/supply/${item.id}/prescription`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] text-[var(--dc-text)] transition"
                                      title={item.prescriptionName || 'View prescription'}
                                    >
                                      <FileText className="w-3 h-3 text-amber-400" />
                                      View Rx
                                    </a>
                                  )}
                                  {item.labelImageFile && (
                                    <a
                                      href={`/api/supply/${item.id}/label`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] text-[var(--dc-text)] transition"
                                      title="View combined vial label photo"
                                    >
                                      <ImageIcon className="w-3 h-3 text-sky-400" />
                                      View label
                                    </a>
                                  )}
                                </div>
                              )}
                              {item.labelImageFile && (
                                <a
                                  href={`/api/supply/${item.id}/label`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block mt-2.5 max-w-md"
                                  title="Open full combined vial label"
                                >
                                  <img
                                    src={`/api/supply/${item.id}/label`}
                                    alt={`${item.medication} combined vial label`}
                                    loading="lazy"
                                    className="w-full max-h-28 object-contain rounded-xl bg-black/35 border border-white/10 hover:border-white/25 transition"
                                  />
                                </a>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {item.status === 'sealed' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateSupplyStatus(item, 'open')}
                                  className="px-2.5 py-1 rounded-full text-xs border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)]"
                                >
                                  Open
                                </button>
                              )}
                              {item.status === 'open' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateSupplyStatus(item, 'empty')}
                                  className="px-2.5 py-1 rounded-full text-xs border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)]"
                                >
                                  Mark empty
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditSupply(item)}
                                className="p-1.5 rounded-full hover:bg-white/10 text-[var(--dc-muted)]"
                                title="Edit supply item"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="h-1.5 rounded-full bg-black/25 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: accent }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}

      {/* Quick Calculators Section */}
      <section className="space-y-2.5 pt-2">
        <h3 className="text-xs font-semibold tracking-wider text-[var(--dc-muted)] uppercase">
          Calculators for {profile.medication}
        </h3>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() =>
              onOpenCalculators(
                profile.medication === 'Semaglutide'
                  ? 'sema-dose'
                  : profile.medication === 'Retatrutide'
                  ? 'reta-dose'
                  : 'tirz-dose'
              )
            }
            className="w-full dc-card rounded-2xl p-4 flex items-center gap-3.5 text-left hover:border-[var(--dc-accent)] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl dc-card-elevated flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5 text-[var(--dc-muted)]" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-sm">{profile.medication} Dose Calculator</div>
              <div className="text-xs text-[var(--dc-muted)]">
                Convert prescribed dose and vial concentration into U-100 syringe units.
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => onOpenCalculators('reverse-dose')}
            className="w-full dc-card rounded-2xl p-4 flex items-center gap-3.5 text-left hover:border-[var(--dc-accent)] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl dc-card-elevated flex items-center justify-center shrink-0">
              <Syringe className="w-5 h-5 text-[var(--dc-muted)]" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-sm">Reverse Dose Calculator</div>
              <div className="text-xs text-[var(--dc-muted)]">
                Convert syringe units back to milligrams.
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => onOpenCalculators('vial-transition')}
            className="w-full dc-card rounded-2xl p-4 flex items-center gap-3.5 text-left hover:border-[var(--dc-accent)] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl dc-card-elevated flex items-center justify-center shrink-0">
              <FlaskConical className="w-5 h-5 text-[var(--dc-muted)]" />
            </div>
            <div className="flex-1">
              <div className="font-semibold text-sm">Vial Transition Calculator</div>
              <div className="text-xs text-[var(--dc-muted)]">
                Transition between GLP-1 vials with different concentrations.
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
          </button>
        </div>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={() => onOpenCalculators()}
            className="text-sm font-medium text-[var(--dc-muted)] hover:text-[var(--dc-text)] transition"
          >
            See all 19 calculators &amp; tools
          </button>
        </div>
      </section>
    </div>
  );
}
