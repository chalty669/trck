import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCode2,
  Pin,
  PinOff,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Associate, EquipmentCategory, EquipmentItem, ToastTone } from '../types';
import { formatDuration, isOverdue, normalizeCode, resolveAssociateName } from '../lib/storage';
import { ScannerBox } from './ScannerBox';
import { CategoryIcon } from './CategoryIcon';

interface AdminViewProps {
  equipment: EquipmentItem[];
  associates: Associate[];
  now: number;
  onAddEquipment: (name: string, category: EquipmentCategory, qrCode: string) => boolean;
  onRemoveEquipment: (id: string) => void;
  onToggleMissing: (id: string) => void;
  onReservePermanent: (id: string, holderName: string) => void;
  onUnassignPermanent: (id: string) => void;
  onAddAssociate: (name: string, badgeCode: string) => boolean;
  onRemoveAssociate: (id: string) => void;
  onImportBackup: (equipment: EquipmentItem[], associates: Associate[]) => void;
  onDownloadStandaloneHtml: (includeCurrentData: boolean) => void;
  onNotify: (text: string, tone?: ToastTone) => void;
}

interface ConfirmPrompt {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  equipment,
  associates,
  now,
  onAddEquipment,
  onRemoveEquipment,
  onToggleMissing,
  onReservePermanent,
  onUnassignPermanent,
  onAddAssociate,
  onRemoveAssociate,
  onImportBackup,
  onDownloadStandaloneHtml,
  onNotify,
}) => {
  // Add Equipment state
  const [eqName, setEqName] = useState('');
  const [eqCategory, setEqCategory] = useState<EquipmentCategory>('Walkie');
  const [eqQr, setEqQr] = useState('');
  const [showEqScanner, setShowEqScanner] = useState(false);

  // Inventory list state
  const [catFilter, setCatFilter] = useState<'all' | EquipmentCategory>('all');
  const [reservingId, setReservingId] = useState<string | null>(null);
  const [reserveName, setReserveName] = useState('');

  // Add Associate state
  const [assocName, setAssocName] = useState('');
  const [assocBadge, setAssocBadge] = useState('');
  const [showAssocScanner, setShowAssocScanner] = useState(false);

  // In-app confirmation modal state (avoids window.confirm)
  const [confirmPrompt, setConfirmPrompt] = useState<ConfirmPrompt | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredEquipment = useMemo(() => {
    if (catFilter === 'all') return equipment;
    return equipment.filter((e) => e.category === catFilter);
  }, [equipment, catFilter]);

  const handleCreateEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddEquipment(eqName, eqCategory, eqQr);
    if (ok) {
      setEqName('');
      setEqQr('');
      setShowEqScanner(false);
    }
  };

  const handleCreateAssociate = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onAddAssociate(assocName, assocBadge);
    if (ok) {
      setAssocName('');
      setAssocBadge('');
      setShowAssocScanner(false);
    }
  };

  const handleConfirmReserve = (id: string) => {
    const trimmed = reserveName.trim();
    if (!trimmed) {
      onNotify('Enter a name for the permanent reservation.', 'error');
      return;
    }
    onReservePermanent(id, trimmed);
    setReservingId(null);
    setReserveName('');
  };

  const requestRemoveEquipment = (item: EquipmentItem) => {
    if (item.status === 'CheckedOut' || item.status === 'Assigned') {
      setConfirmPrompt({
        title: `Remove ${item.name}?`,
        message:
          item.status === 'Assigned'
            ? `This device is permanently reserved to ${item.assignedTo}. Remove it from inventory anyway?`
            : `This device is currently checked out to ${resolveAssociateName(item.checkedOutTo, associates)}. Remove it anyway?`,
        confirmLabel: 'Remove Device',
        danger: true,
        onConfirm: () => {
          onRemoveEquipment(item.id);
          setConfirmPrompt(null);
        },
      });
      return;
    }
    onRemoveEquipment(item.id);
  };

  const requestUnassign = (item: EquipmentItem) => {
    setConfirmPrompt({
      title: `Release ${item.name}?`,
      message: `Remove the permanent reservation for ${item.assignedTo || 'this holder'} and return the device to the available pool?`,
      confirmLabel: 'Release to Pool',
      onConfirm: () => {
        onUnassignPermanent(item.id);
        setConfirmPrompt(null);
      },
    });
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      equipment,
      associates,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equipment-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('JSON backup downloaded.', 'success');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.equipment) || !Array.isArray(parsed.associates)) {
          onNotify('Invalid backup file format.', 'error');
          return;
        }
        onImportBackup(parsed.equipment, parsed.associates);
      } catch {
        onNotify('Could not parse backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* Row 1: Add Equipment + Inventory */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Add Equipment Form */}
        <form
          onSubmit={handleCreateEquipment}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-brand flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-slate-900">Add Equipment</h2>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Device Name
              </label>
              <input
                type="text"
                value={eqName}
                onChange={(e) => setEqName(e.target.value)}
                placeholder="e.g. Walkie Talkie #5"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Category
              </label>
              <select
                value={eqCategory}
                onChange={(e) => setEqCategory(e.target.value as EquipmentCategory)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand"
              >
                <option value="Walkie">Walkie Talkie</option>
                <option value="Handheld">Handheld</option>
                <option value="Printer">Printer</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                QR Code Value
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={eqQr}
                  onChange={(e) => setEqQr(e.target.value)}
                  placeholder="e.g. EQ-WT-005"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowAssocScanner(false);
                    setShowEqScanner((v) => !v);
                  }}
                  title="Scan QR with camera"
                  aria-label="Scan equipment QR with camera"
                  className={`inline-flex items-center justify-center rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
                    showEqScanner
                      ? 'bg-brand text-white border-brand'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-blue-50 hover:border-blue-300'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Must match the QR code sticker on the device.
              </p>
            </div>

            {showEqScanner && (
              <ScannerBox
                mode="qr"
                active={showEqScanner}
                onScan={(code) => {
                  setEqQr(code);
                  setShowEqScanner(false);
                  onNotify(`QR captured: ${code}`, 'success');
                }}
                manualPlaceholder="Paste QR code value..."
              />
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-brand text-white py-3 text-sm font-bold hover:bg-brand-dark active:scale-[0.98] transition-all cursor-pointer min-h-[44px]"
            >
              Add to Inventory
            </button>
          </div>
        </form>

        {/* Equipment Inventory List */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-brand flex items-center justify-center">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Inventory &amp; Reservations</h2>
                <p className="text-xs text-slate-500">
                  Reserve any item permanently with the Reserve button.
                </p>
              </div>
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | EquipmentCategory)}
              aria-label="Filter inventory by category"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value="all">All Types</option>
              <option value="Walkie">Walkies</option>
              <option value="Handheld">Handhelds</option>
              <option value="Printer">Printers</option>
            </select>
          </div>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {filteredEquipment.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">
                No equipment found in this category.
              </p>
            ) : (
              filteredEquipment.map((item) => {
                const isAssigned = item.status === 'Assigned';
                const isMissing = item.status === 'Missing';
                const isOut = item.status === 'CheckedOut';
                const over = isOut && isOverdue(item.checkedOutAt, now);
                const isReserving = reservingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isAssigned
                        ? 'bg-violet-50/70 border-violet-200'
                        : over || isMissing
                          ? 'bg-red-50/60 border-red-200'
                          : isOut
                            ? 'bg-blue-50/50 border-blue-200'
                            : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
                          <CategoryIcon category={item.category} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {item.name}
                            </span>
                            {over && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                &gt;12h
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono">{item.qrCode}</span>
                            <span>·</span>
                            <span>{isAssigned ? 'Permanently Reserved' : item.status === 'CheckedOut' ? 'Checked Out' : item.status}</span>
                            {isAssigned && item.assignedTo && (
                              <>
                                <span>·</span>
                                <span className="text-violet-700 font-semibold">
                                  {item.assignedTo}
                                </span>
                              </>
                            )}
                            {isOut && item.checkedOutTo && (
                              <>
                                <span>·</span>
                                <span className={over ? 'text-red-700 font-semibold' : 'text-brand font-medium'}>
                                  {resolveAssociateName(item.checkedOutTo, associates)} (
                                  {formatDuration(now - (item.checkedOutAt || now))})
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {isReserving ? (
                        <div className="flex items-center gap-1.5 w-full sm:w-auto">
                          <input
                            type="text"
                            autoFocus
                            value={reserveName}
                            onChange={(e) => setReserveName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleConfirmReserve(item.id);
                              } else if (e.key === 'Escape') {
                                setReservingId(null);
                              }
                            }}
                            placeholder="Coach or associate name"
                            className="flex-1 sm:w-44 rounded-lg border border-violet-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-violet-600"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmReserve(item.id)}
                            aria-label="Confirm permanent reservation"
                            className="rounded-lg bg-violet-600 text-white p-1.5 hover:bg-violet-700 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReservingId(null)}
                            aria-label="Cancel reservation"
                            className="rounded-lg bg-slate-100 border border-slate-200 text-slate-600 p-1.5 hover:bg-slate-200 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isAssigned ? (
                            <button
                              type="button"
                              onClick={() => requestUnassign(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition-colors cursor-pointer"
                            >
                              <PinOff className="w-3.5 h-3.5" />
                              Release
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setReservingId(item.id);
                                  setReserveName('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition-colors cursor-pointer"
                              >
                                <Pin className="w-3.5 h-3.5" />
                                Reserve
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleMissing(item.id)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  isMissing
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                {isMissing ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Restore
                                  </>
                                ) : (
                                  <>
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    Missing
                                  </>
                                )}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => requestRemoveEquipment(item)}
                            aria-label={`Delete ${item.name}`}
                            className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <p className="text-xs text-slate-400 tabular-nums">
            Showing {filteredEquipment.length} of {equipment.length} total devices
          </p>
        </div>
      </div>

      {/* Row 2: Associate Registry */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-spark text-slate-900 flex items-center justify-center">
            <BadgeCheck className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Associate Registry</h2>
            <p className="text-xs text-slate-500">
              Link associate names to their badge barcodes so check-outs display names automatically.
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Add Associate Form */}
          <form onSubmit={handleCreateAssociate} className="lg:col-span-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={assocName}
                onChange={(e) => setAssocName(e.target.value)}
                placeholder="e.g. Jane Smith"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Badge Barcode
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={assocBadge}
                  onChange={(e) => setAssocBadge(e.target.value)}
                  placeholder="Scan or type badge barcode"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowEqScanner(false);
                    setShowAssocScanner((v) => !v);
                  }}
                  title="Scan badge barcode with camera"
                  aria-label="Scan associate badge with camera"
                  className={`inline-flex items-center justify-center rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
                    showAssocScanner
                      ? 'bg-spark text-slate-900 border-amber-400'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-amber-50 hover:border-amber-300'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Supports UPC-A, Code 128, Code 39, EAN-13, and QR badge formats.
              </p>
            </div>

            {showAssocScanner && (
              <ScannerBox
                mode="barcode"
                active={showAssocScanner}
                onScan={(code) => {
                  setAssocBadge(code);
                  setShowAssocScanner(false);
                  const existing = associates.find(
                    (a) => normalizeCode(a.badgeCode) === normalizeCode(code)
                  );
                  if (existing) {
                    onNotify(`Badge already registered to ${existing.name}`, 'warn');
                  } else {
                    onNotify(`Badge captured: ${code}`, 'success');
                  }
                }}
                manualPlaceholder="Paste badge barcode..."
                hint="Hold the badge horizontally inside the wide window."
              />
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-spark text-slate-900 py-3 text-sm font-bold hover:bg-spark-dark active:scale-[0.98] transition-all cursor-pointer min-h-[44px]"
            >
              Add Associate
            </button>
          </form>

          {/* Registered Associates List */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500">Registered Associates</h3>
              <span className="text-xs text-slate-400 tabular-nums">
                {associates.length} registered
              </span>
            </div>

            {associates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">
                No associates registered yet. Add one on the left or register on the fly during check-out.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {associates.map((assoc) => (
                  <div
                    key={assoc.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-50 text-brand flex items-center justify-center shrink-0">
                      <BadgeCheck className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {assoc.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono truncate">
                        Badge: {assoc.badgeCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveAssociate(assoc.id)}
                      aria-label={`Remove ${assoc.name}`}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Standalone Local HTML Export & JSON Backup */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Local Standalone HTML &amp; Data Backup
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 max-w-xl leading-relaxed">
                Download this complete tracker as a single <span className="font-mono text-slate-700">equipment-tracker.html</span> file to run locally on any store device, or back up your inventory and associate records to JSON.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownloadStandaloneHtml(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand text-white px-4 py-2.5 text-xs font-bold hover:bg-brand-dark transition-colors cursor-pointer min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              Save HTML (with current data)
            </button>
            <button
              type="button"
              onClick={() => onDownloadStandaloneHtml(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              Blank HTML
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 px-3 py-2.5 text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer min-h-[40px]"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 px-3 py-2.5 text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">{confirmPrompt.title}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                {confirmPrompt.message}
              </p>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPrompt(null)}
                className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmPrompt.onConfirm}
                className={`rounded-xl px-4 py-2 text-sm font-bold text-white transition-colors cursor-pointer min-h-[40px] ${
                  confirmPrompt.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-brand hover:bg-brand-dark'
                }`}
              >
                {confirmPrompt.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
