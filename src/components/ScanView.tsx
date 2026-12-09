import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  ListChecks,
  LogIn,
  LogOut,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import { Associate, EquipmentItem, ScanFlashState, ToastTone } from '../types';
import { formatDuration, isOverdue, normalizeCode, resolveAssociateName } from '../lib/storage';
import { ScannerBox } from './ScannerBox';
import { CategoryIcon } from './CategoryIcon';

type ScanPhase = 'idle' | 'co_device' | 'co_badge' | 'co_confirm' | 'ci_device' | 'manual';

interface StatusNotice {
  text: string;
  tone: 'info' | 'success' | 'warn' | 'error';
}

interface ScanViewProps {
  equipment: EquipmentItem[];
  associates: Associate[];
  now: number;
  onCheckout: (equipmentId: string, badgeCode: string) => void;
  onCheckin: (equipmentId: string) => void;
  onCheckinBatch: (equipmentIds: string[]) => void;
  onRegisterAssociate: (name: string, badgeCode: string) => void;
  onNotify: (text: string, tone?: ToastTone) => void;
  onJumpToDashboard: () => void;
}

export const ScanView: React.FC<ScanViewProps> = ({
  equipment,
  associates,
  now,
  onCheckout,
  onCheckin,
  onCheckinBatch,
  onRegisterAssociate,
  onNotify,
  onJumpToDashboard,
}) => {
  const [phase, setPhase] = useState<ScanPhase>('idle');
  const [status, setStatus] = useState<StatusNotice>({
    text: 'Ready to scan',
    tone: 'info',
  });
  const [pendingDevice, setPendingDevice] = useState<EquipmentItem | null>(null);
  const [pendingBadge, setPendingBadge] = useState<string | null>(null);
  const [tally, setTally] = useState<EquipmentItem[]>([]);
  const [showUnknownBadgeModal, setShowUnknownBadgeModal] = useState(false);
  const [newAssocName, setNewAssocName] = useState('');
  const [flash, setFlash] = useState<ScanFlashState>({
    visible: false,
    title: '',
    subtitle: '',
    tone: 'green',
  });

  const scanLockRef = useRef(false);
  const lockTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const modalInputRef = useRef<HTMLInputElement | null>(null);

  const overdueDevices = useMemo(
    () => equipment.filter((e) => e.status === 'CheckedOut' && isOverdue(e.checkedOutAt, now)),
    [equipment, now]
  );

  const triggerLock = useCallback((ms = 1400) => {
    scanLockRef.current = true;
    if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    lockTimerRef.current = window.setTimeout(() => {
      scanLockRef.current = false;
    }, ms);
  }, []);

  const triggerFlash = useCallback(
    (title: string, subtitle: string, tone: ScanFlashState['tone']) => {
      setFlash({ visible: true, title, subtitle, tone });
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => {
        setFlash((prev) => ({ ...prev, visible: false }));
      }, 850);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (showUnknownBadgeModal) {
      window.setTimeout(() => modalInputRef.current?.focus(), 60);
    }
  }, [showUnknownBadgeModal]);

  const resetFlow = useCallback(() => {
    scanLockRef.current = false;
    if (lockTimerRef.current) window.clearTimeout(lockTimerRef.current);
    setPhase('idle');
    setPendingDevice(null);
    setPendingBadge(null);
    setTally([]);
    setShowUnknownBadgeModal(false);
    setNewAssocName('');
  }, []);

  const startCheckout = () => {
    scanLockRef.current = false;
    setPendingDevice(null);
    setPendingBadge(null);
    setTally([]);
    setPhase('co_device');
    setStatus({
      text: 'Point camera at the device QR code',
      tone: 'info',
    });
  };

  const startCheckin = () => {
    scanLockRef.current = false;
    setPendingDevice(null);
    setPendingBadge(null);
    setTally([]);
    setPhase('ci_device');
    setStatus({
      text: 'Scan returning devices one by one — camera stays active',
      tone: 'info',
    });
  };

  const startManualCheckin = () => {
    setPendingDevice(null);
    setPendingBadge(null);
    setTally([]);
    setPhase('manual');
    setStatus({
      text: 'Tap checked-out devices below to add them to the check-in list',
      tone: 'warn',
    });
  };

  const handleScanCode = useCallback(
    (code: string) => {
      if (scanLockRef.current) return;
      const cleaned = code.trim();
      if (!cleaned) return;
      const norm = normalizeCode(cleaned);

      if (phase === 'co_device') {
        const eq = equipment.find((e) => normalizeCode(e.qrCode) === norm);
        if (!eq) {
          setStatus({ text: `Device QR not found: "${cleaned}"`, tone: 'error' });
          triggerLock(1000);
          return;
        }
        if (eq.status === 'CheckedOut') {
          const holder = resolveAssociateName(eq.checkedOutTo, associates);
          setStatus({
            text: `${eq.name} is already checked out to ${holder}`,
            tone: 'warn',
          });
          triggerLock(1200);
          return;
        }
        if (eq.status === 'Assigned') {
          setStatus({
            text: `${eq.name} is permanently reserved to ${eq.assignedTo || 'a holder'} — release in Admin first`,
            tone: 'warn',
          });
          triggerLock(1400);
          return;
        }
        if (eq.status === 'Missing') {
          setStatus({
            text: `${eq.name} is marked Missing — restore it in Admin before checking out`,
            tone: 'warn',
          });
          triggerLock(1400);
          return;
        }

        triggerLock(1500);
        setPendingDevice(eq);
        setPhase('co_badge');
        setStatus({
          text: `${eq.name} scanned. Now scan the associate badge barcode`,
          tone: 'success',
        });
        triggerFlash(eq.name, 'Now scan associate badge', 'blue');
        return;
      }

      if (phase === 'co_badge') {
        // Guard against re-reading the device's own QR code as the badge
        if (pendingDevice && normalizeCode(pendingDevice.qrCode) === norm) {
          setStatus({
            text: `That is ${pendingDevice.name}'s QR code — scan the associate badge barcode instead`,
            tone: 'warn',
          });
          triggerLock(1000);
          return;
        }
        // Also guard against scanning another device's QR code by mistake
        const accidentalDevice = equipment.find((e) => normalizeCode(e.qrCode) === norm);
        if (accidentalDevice) {
          setStatus({
            text: `"${accidentalDevice.name}" is a device QR — please scan the associate's badge barcode`,
            tone: 'warn',
          });
          triggerLock(1200);
          return;
        }

        scanLockRef.current = true;
        setPendingBadge(cleaned);

        const known = associates.find((a) => normalizeCode(a.badgeCode) === norm);
        triggerFlash(
          known ? known.name : 'Badge Scanned',
          known ? 'Registered associate' : 'Unregistered badge',
          'neutral'
        );

        if (known) {
          setPhase('co_confirm');
          setStatus({
            text: 'Verify details and confirm check-out',
            tone: 'success',
          });
        } else {
          setNewAssocName('');
          setShowUnknownBadgeModal(true);
          setPhase('co_confirm');
        }
        return;
      }

      if (phase === 'ci_device') {
        const eq = equipment.find((e) => normalizeCode(e.qrCode) === norm);
        if (!eq) {
          setStatus({ text: `Device QR not found: "${cleaned}"`, tone: 'error' });
          triggerLock(1000);
          return;
        }
        if (eq.status === 'Available') {
          setStatus({ text: `${eq.name} is already available`, tone: 'warn' });
          triggerLock(1100);
          return;
        }
        if (eq.status === 'Assigned') {
          setStatus({
            text: `${eq.name} is permanently reserved — release it in Admin first`,
            tone: 'warn',
          });
          triggerLock(1400);
          return;
        }
        if (tally.some((t) => t.id === eq.id)) {
          setStatus({ text: `${eq.name} already checked in`, tone: 'warn' });
          triggerLock(1000);
          return;
        }

        triggerLock(1400);
        onCheckin(eq.id);
        setTally((prev) => [eq, ...prev]);
        triggerFlash(eq.name, 'Checked in', 'green');
        setStatus({
          text: `${eq.name} checked in — ready for next device`,
          tone: 'success',
        });
      }
    },
    [phase, equipment, associates, pendingDevice, tally, onCheckin, triggerFlash, triggerLock]
  );

  const handleConfirmUnknownBadge = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAssocName.trim();
    if (!trimmed || !pendingBadge) {
      modalInputRef.current?.focus();
      return;
    }
    onRegisterAssociate(trimmed, pendingBadge);
    setShowUnknownBadgeModal(false);
    setStatus({
      text: `${trimmed} registered. Confirm check-out below`,
      tone: 'success',
    });
  };

  const handleSkipUnknownBadge = () => {
    setShowUnknownBadgeModal(false);
    setStatus({
      text: 'Verify details and confirm check-out',
      tone: 'info',
    });
  };

  const handleFinalizeCheckout = () => {
    if (!pendingDevice || !pendingBadge) return;
    onCheckout(pendingDevice.id, pendingBadge);
    const name = resolveAssociateName(pendingBadge, associates);
    onNotify(`${pendingDevice.name} checked out to ${name}`, 'success');
    resetFlow();
  };

  const addToManualTally = (item: EquipmentItem) => {
    if (tally.some((t) => t.id === item.id)) return;
    setTally((prev) => [item, ...prev]);
    setStatus({
      text: `Added ${item.name} — tap Check In All when ready`,
      tone: 'success',
    });
  };

  const removeFromManualTally = (id: string) => {
    setTally((prev) => prev.filter((t) => t.id !== id));
  };

  const handleConfirmManualCheckin = () => {
    if (tally.length === 0) {
      onNotify('Select at least one device first.', 'warn');
      return;
    }
    onCheckinBatch(tally.map((t) => t.id));
    onNotify(
      `${tally.length} device${tally.length !== 1 ? 's' : ''} checked in and available.`,
      'success'
    );
    resetFlow();
  };

  const manualCandidates = useMemo(() => {
    const talliedIds = new Set(tally.map((t) => t.id));
    return equipment.filter((e) => e.status === 'CheckedOut' && !talliedIds.has(e.id));
  }, [equipment, tally]);

  const statusToneClasses: Record<StatusNotice['tone'], string> = {
    info: 'bg-blue-50 border-blue-200 text-brand',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    warn: 'bg-amber-50 border-amber-200 text-amber-800',
    error: 'bg-red-50 border-red-200 text-red-700',
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10">
      {/* IDLE STATE: Clean 2-Button Main Page */}
      {phase === 'idle' && (
        <div className="space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Equipment Check-In &amp; Out
            </h2>
            <p className="text-sm text-slate-500">
              Choose an action to scan a device QR code and link an associate badge.
            </p>
          </div>

          {/* Primary Two Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={startCheckout}
              className="group relative flex flex-col items-center justify-center rounded-2xl bg-brand text-white p-7 sm:p-8 shadow-sm hover:bg-brand-dark active:scale-[0.98] transition-all cursor-pointer min-h-[180px]"
            >
              <div className="mb-4 w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center group-hover:bg-white/20 transition-colors">
                <LogOut className="w-7 h-7" />
              </div>
              <span className="text-xl font-bold tracking-tight">Check Out</span>
              <span className="text-blue-100 text-sm mt-1">
                Scan device QR, then badge
              </span>
            </button>

            <button
              type="button"
              onClick={startCheckin}
              className="group relative flex flex-col items-center justify-center rounded-2xl bg-emerald-600 text-white p-7 sm:p-8 shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer min-h-[180px]"
            >
              <div className="mb-4 w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center group-hover:bg-white/20 transition-colors">
                <LogIn className="w-7 h-7" />
              </div>
              <span className="text-xl font-bold tracking-tight">Check In</span>
              <span className="text-emerald-100 text-sm mt-1">
                Scan returning devices
              </span>
            </button>
          </div>

          {/* Discreet Manual Check-In Option */}
          <button
            type="button"
            onClick={startManualCheckin}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-600 hover:border-brand hover:text-brand transition-colors min-h-[46px] cursor-pointer"
          >
            <ListChecks className="w-4 h-4" />
            Manual Check-In (without camera)
          </button>

          {/* Overdue >12h Alert Summary if any */}
          {overdueDevices.length > 0 && (
            <button
              type="button"
              onClick={onJumpToDashboard}
              className="w-full text-left rounded-2xl border border-red-200 bg-red-50/90 p-4 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-red-800">
                      {overdueDevices.length} Overdue Device{overdueDevices.length !== 1 ? 's' : ''} (&gt;12 hrs)
                    </span>
                    <span className="text-xs font-semibold text-red-700 underline shrink-0">
                      View Dashboard
                    </span>
                  </div>
                  <p className="text-xs text-red-700/90 mt-1 truncate">
                    {overdueDevices
                      .slice(0, 3)
                      .map(
                        (d) =>
                          `${d.name} (${resolveAssociateName(d.checkedOutTo, associates)}, ${formatDuration(
                            now - (d.checkedOutAt || now)
                          )})`
                      )
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      {/* ACTIVE SCAN FLOW */}
      {phase !== 'idle' && (
        <div className="space-y-4">
          {/* Step Indicator for Check-Out */}
          {(phase === 'co_device' || phase === 'co_badge' || phase === 'co_confirm') && (
            <div className="flex items-center justify-center gap-3 pb-1">
              {[
                { num: 1, label: 'Scan Device' },
                { num: 2, label: 'Scan Badge' },
                { num: 3, label: 'Confirm' },
              ].map((step, idx) => {
                const activeStep =
                  phase === 'co_device' ? 1 : phase === 'co_badge' ? 2 : 3;
                const done = step.num < activeStep;
                const current = step.num === activeStep;
                return (
                  <React.Fragment key={step.num}>
                    <div className="flex items-center gap-1.5">
                      <div
                        className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center tabular-nums ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : current
                              ? 'bg-brand text-white'
                              : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {done ? <Check className="w-3.5 h-3.5" /> : step.num}
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          current ? 'text-slate-900' : 'text-slate-500'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    {idx < 2 && (
                      <div
                        className={`h-px w-6 ${
                          done ? 'bg-emerald-500' : 'bg-slate-200'
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Status Banner */}
          <div
            className={`rounded-xl border px-4 py-3 text-center text-sm font-semibold ${statusToneClasses[status.tone]}`}
          >
            {status.text}
          </div>

          {/* Camera Scanner */}
          {(phase === 'co_device' || phase === 'co_badge' || phase === 'ci_device') && (
            <ScannerBox
              mode={phase === 'co_badge' ? 'barcode' : 'qr'}
              active={true}
              onScan={handleScanCode}
              manualPlaceholder={
                phase === 'co_badge' ? 'Enter associate badge ID...' : 'Enter device QR code...'
              }
              hint={
                phase === 'co_badge'
                  ? 'Hold associate badge horizontally inside the wide scan frame.'
                  : 'Center the device QR sticker inside the camera window.'
              }
            />
          )}

          {/* Selected Device Preview during Step 2 (co_badge) */}
          {phase === 'co_badge' && pendingDevice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-brand flex items-center justify-center shrink-0">
                  <CategoryIcon category={pendingDevice.category} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {pendingDevice.name}
                  </div>
                  <div className="text-xs text-slate-500 font-mono truncate">
                    {pendingDevice.qrCode} · Ready for badge
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={startCheckout}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer whitespace-nowrap"
              >
                Change
              </button>
            </div>
          )}

          {/* Confirm Check-Out Panel */}
          {phase === 'co_confirm' && pendingDevice && pendingBadge && !showUnknownBadgeModal && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <LogOut className="w-4 h-4 text-brand" />
                Confirm Check-Out
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-brand flex items-center justify-center shrink-0">
                    <CategoryIcon category={pendingDevice.category} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {pendingDevice.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {pendingDevice.qrCode} · {pendingDevice.category}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <BadgeCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {resolveAssociateName(pendingBadge, associates)}
                    </div>
                    <div className="text-xs text-slate-600">
                      {resolveAssociateName(pendingBadge, associates) !== pendingBadge
                        ? 'Registered associate'
                        : `Unregistered badge (${pendingBadge})`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleFinalizeCheckout}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-white py-3 px-4 text-sm font-bold hover:bg-brand-dark active:scale-[0.98] transition-all cursor-pointer min-h-[46px]"
                >
                  <Check className="w-4 h-4" />
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={resetFlow}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 text-slate-700 py-3 px-4 text-sm font-bold hover:bg-slate-200 transition-colors cursor-pointer min-h-[46px]"
                >
                  <X className="w-4 h-4" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Check-In Tally Panel (Shared by Camera Check-In + Manual Check-In) */}
          {(phase === 'ci_device' || phase === 'manual') && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ClipboardList className="w-4 h-4 text-brand" />
                  Check-In List
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {tally.length} device{tally.length !== 1 ? 's' : ''}
                </span>
              </div>

              {tally.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-3">
                  {phase === 'ci_device'
                    ? 'Scan a device QR code to check it in immediately.'
                    : 'No devices selected yet.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {tally.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2"
                    >
                      <CategoryIcon category={item.category} className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="flex-1 text-sm font-semibold text-slate-900 truncate">
                        {item.name}
                      </span>
                      {phase === 'ci_device' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <>
                          <span className="text-xs text-slate-500 truncate max-w-[110px]">
                            {resolveAssociateName(item.checkedOutTo, associates)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromManualTally(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {phase === 'ci_device' ? (
                <button
                  type="button"
                  onClick={resetFlow}
                  className="w-full rounded-xl bg-slate-900 text-white py-3 text-sm font-bold hover:bg-slate-800 active:scale-[0.98] transition-all cursor-pointer min-h-[46px]"
                >
                  {tally.length > 0 ? `Done (${tally.length} checked in)` : 'Done'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmManualCheckin}
                  disabled={tally.length === 0}
                  className="w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-bold hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer min-h-[46px]"
                >
                  Check In All ({tally.length})
                </button>
              )}
            </div>
          )}

          {/* Manual Check-In Device Picker */}
          {phase === 'manual' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Currently Checked-Out Devices</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tap any device to add it to the check-in list above.
                </p>
              </div>
              {manualCandidates.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  {tally.length > 0
                    ? 'All checked-out devices are queued above.'
                    : 'No devices are currently checked out.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {manualCandidates.map((item) => {
                    const over = isOverdue(item.checkedOutAt, now);
                    const elapsed = item.checkedOutAt ? now - item.checkedOutAt : null;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addToManualTally(item)}
                        className={`w-full text-left flex items-center gap-3 rounded-xl border p-3 transition-colors cursor-pointer ${
                          over
                            ? 'border-red-200 bg-red-50/50 hover:bg-red-50'
                            : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/50'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <CategoryIcon category={item.category} className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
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
                          <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="font-mono">{item.qrCode}</span>
                            <span>·</span>
                            <span>{resolveAssociateName(item.checkedOutTo, associates)}</span>
                            {elapsed !== null && (
                              <>
                                <span>·</span>
                                <span className={`tabular-nums inline-flex items-center gap-1 ${over ? 'text-red-700 font-semibold' : ''}`}>
                                  <Clock className="w-3 h-3" />
                                  {formatDuration(elapsed)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <Plus className="w-4 h-4 text-emerald-600 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Back Button */}
          <button
            type="button"
            onClick={resetFlow}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Main Screen
          </button>
        </div>
      )}

      {/* Full-Screen Scan Flash Feedback Overlay */}
      <div
        aria-hidden={!flash.visible}
        className={`fixed inset-0 z-40 pointer-events-none flex flex-col items-center justify-center gap-3 px-6 transition-opacity duration-200 ${
          flash.visible ? 'opacity-100' : 'opacity-0'
        } ${
          flash.tone === 'blue'
            ? 'bg-brand/95 text-white'
            : flash.tone === 'green'
              ? 'bg-emerald-600/95 text-white'
              : 'bg-white/95 text-slate-900'
        }`}
      >
        <div
          className={`w-20 h-20 rounded-full flex items-center justify-center ${
            flash.tone === 'neutral' ? 'bg-slate-900/10' : 'bg-white/20'
          }`}
        >
          <CheckCircle2 className="w-12 h-12" />
        </div>
        <div className="text-2xl font-bold text-center tracking-tight">{flash.title}</div>
        <div className="text-sm font-medium opacity-85 text-center">{flash.subtitle}</div>
      </div>

      {/* Unknown Badge Registration Modal */}
      {showUnknownBadgeModal && pendingBadge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmUnknownBadge}
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-spark text-slate-900 flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Unregistered Badge</h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Badge <span className="font-mono font-semibold text-slate-700">{pendingBadge}</span> is not in the directory yet. Enter the associate&apos;s name to register them now, or skip.
                </p>
              </div>
            </div>

            <input
              ref={modalInputRef}
              type="text"
              value={newAssocName}
              onChange={(e) => setNewAssocName(e.target.value)}
              placeholder="Associate full name"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand focus:ring-2 focus:ring-blue-100"
            />

            <div className="flex gap-2.5">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-brand text-white py-2.5 px-4 text-sm font-bold hover:bg-brand-dark transition-colors cursor-pointer min-h-[44px]"
              >
                Add &amp; Continue
              </button>
              <button
                type="button"
                onClick={handleSkipUnknownBadge}
                className="rounded-xl bg-slate-100 border border-slate-200 text-slate-700 py-2.5 px-4 text-sm font-semibold hover:bg-slate-200 transition-colors cursor-pointer min-h-[44px]"
              >
                Skip
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
