import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  Package,
  ScanLine,
  Settings2,
} from 'lucide-react';
import {
  AppView,
  Associate,
  EquipmentCategory,
  EquipmentItem,
  ToastMessage,
  ToastTone,
} from './types';
import {
  createEquipment,
  loadAssociates,
  loadEquipment,
  normalizeCode,
  saveAssociates,
  saveEquipment,
  uid,
} from './lib/storage';
import { buildStandaloneHtml } from './lib/standaloneHtml';
import { ScanView } from './components/ScanView';
import { DashboardView } from './components/DashboardView';
import { AdminView } from './components/AdminView';

export default function App() {
  const [view, setView] = useState<AppView>('scan');
  const [equipment, setEquipment] = useState<EquipmentItem[]>(() => loadEquipment());
  const [associates, setAssociates] = useState<Associate[]>(() => loadAssociates());
  const [now, setNow] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((text: string, tone: ToastTone = 'success') => {
    setToast({ id: uid(), text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Keep durations and overdue checks fresh every 30s
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const updateEquipment = useCallback(
    (updater: (prev: EquipmentItem[]) => EquipmentItem[]) => {
      setEquipment((prev) => {
        const next = updater(prev);
        saveEquipment(next);
        return next;
      });
    },
    []
  );

  const updateAssociates = useCallback(
    (updater: (prev: Associate[]) => Associate[]) => {
      setAssociates((prev) => {
        const next = updater(prev);
        saveAssociates(next);
        return next;
      });
    },
    []
  );

  // Core Equipment Actions
  const handleCheckout = useCallback(
    (equipmentId: string, badgeCode: string) => {
      const ts = Date.now();
      setNow(ts);
      updateEquipment((prev) =>
        prev.map((item) =>
          item.id === equipmentId
            ? {
                ...item,
                status: 'CheckedOut',
                checkedOutTo: badgeCode.trim(),
                checkedOutAt: ts,
              }
            : item
        )
      );
    },
    [updateEquipment]
  );

  const handleCheckin = useCallback(
    (equipmentId: string) => {
      setNow(Date.now());
      updateEquipment((prev) =>
        prev.map((item) =>
          item.id === equipmentId
            ? {
                ...item,
                status: 'Available',
                checkedOutTo: null,
                checkedOutAt: null,
              }
            : item
        )
      );
    },
    [updateEquipment]
  );

  const handleQuickCheckin = useCallback(
    (equipmentId: string) => {
      const target = equipment.find((e) => e.id === equipmentId);
      handleCheckin(equipmentId);
      if (target) {
        notify(`${target.name} checked in and available.`, 'success');
      }
    },
    [equipment, handleCheckin, notify]
  );

  const handleCheckinBatch = useCallback(
    (equipmentIds: string[]) => {
      const idSet = new Set(equipmentIds);
      setNow(Date.now());
      updateEquipment((prev) =>
        prev.map((item) =>
          idSet.has(item.id)
            ? {
                ...item,
                status: 'Available',
                checkedOutTo: null,
                checkedOutAt: null,
              }
            : item
        )
      );
    },
    [updateEquipment]
  );

  const handleAddEquipment = useCallback(
    (name: string, category: EquipmentCategory, qrCode: string): boolean => {
      const cleanName = name.trim();
      const cleanQr = qrCode.trim();
      if (!cleanName || !cleanQr) {
        notify('Device name and QR code are required.', 'error');
        return false;
      }
      if (equipment.some((e) => normalizeCode(e.qrCode) === normalizeCode(cleanQr))) {
        notify(`QR code "${cleanQr}" already exists in inventory.`, 'error');
        return false;
      }
      updateEquipment((prev) => [...prev, createEquipment(cleanName, category, cleanQr)]);
      notify(`${cleanName} added to inventory.`, 'success');
      return true;
    },
    [equipment, updateEquipment, notify]
  );

  const handleRemoveEquipment = useCallback(
    (id: string) => {
      const target = equipment.find((e) => e.id === id);
      updateEquipment((prev) => prev.filter((e) => e.id !== id));
      if (target) notify(`${target.name} removed.`, 'info');
    },
    [equipment, updateEquipment, notify]
  );

  const handleToggleMissing = useCallback(
    (id: string) => {
      const target = equipment.find((e) => e.id === id);
      if (!target) return;
      if (target.status === 'Assigned') {
        notify('Release permanent reservation before marking missing.', 'warn');
        return;
      }
      const nextStatus = target.status === 'Missing' ? 'Available' : 'Missing';
      updateEquipment((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: nextStatus,
                ...(nextStatus === 'Available'
                  ? { checkedOutTo: null, checkedOutAt: null }
                  : {}),
              }
            : item
        )
      );
      notify(
        nextStatus === 'Missing'
          ? `${target.name} marked Missing.`
          : `${target.name} restored to Available.`,
        nextStatus === 'Missing' ? 'warn' : 'success'
      );
    },
    [equipment, updateEquipment, notify]
  );

  const handleReservePermanent = useCallback(
    (id: string, holderName: string) => {
      const target = equipment.find((e) => e.id === id);
      updateEquipment((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'Assigned',
                assignedTo: holderName.trim(),
                assignedAt: Date.now(),
                checkedOutTo: null,
                checkedOutAt: null,
              }
            : item
        )
      );
      notify(
        `${target ? target.name : 'Device'} permanently reserved to ${holderName.trim()}.`,
        'success'
      );
    },
    [equipment, updateEquipment, notify]
  );

  const handleUnassignPermanent = useCallback(
    (id: string) => {
      const target = equipment.find((e) => e.id === id);
      updateEquipment((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'Available',
                assignedTo: null,
                assignedAt: null,
              }
            : item
        )
      );
      notify(
        `${target ? target.name : 'Device'} released back to available pool.`,
        'success'
      );
    },
    [equipment, updateEquipment, notify]
  );

  // Associate Actions
  const handleAddAssociate = useCallback(
    (name: string, badgeCode: string): boolean => {
      const cleanName = name.trim();
      const cleanBadge = badgeCode.trim();
      if (!cleanName || !cleanBadge) {
        notify('Associate name and badge barcode are required.', 'error');
        return false;
      }
      const dup = associates.find(
        (a) => normalizeCode(a.badgeCode) === normalizeCode(cleanBadge)
      );
      if (dup) {
        notify(`Badge is already registered to ${dup.name}.`, 'error');
        return false;
      }
      updateAssociates((prev) => [
        ...prev,
        { id: uid(), name: cleanName, badgeCode: cleanBadge, addedAt: Date.now() },
      ]);
      notify(`${cleanName} registered.`, 'success');
      return true;
    },
    [associates, updateAssociates, notify]
  );

  const handleRegisterAssociateQuick = useCallback(
    (name: string, badgeCode: string) => {
      const cleanName = name.trim();
      const cleanBadge = badgeCode.trim();
      if (!cleanName || !cleanBadge) return;
      updateAssociates((prev) => {
        if (prev.some((a) => normalizeCode(a.badgeCode) === normalizeCode(cleanBadge))) {
          return prev;
        }
        return [
          ...prev,
          { id: uid(), name: cleanName, badgeCode: cleanBadge, addedAt: Date.now() },
        ];
      });
      notify(`${cleanName} added to Associate Registry.`, 'success');
    },
    [updateAssociates, notify]
  );

  const handleRemoveAssociate = useCallback(
    (id: string) => {
      const target = associates.find((a) => a.id === id);
      updateAssociates((prev) => prev.filter((a) => a.id !== id));
      if (target) notify(`${target.name} removed.`, 'info');
    },
    [associates, updateAssociates, notify]
  );

  const handleImportBackup = useCallback(
    (nextEq: EquipmentItem[], nextAssoc: Associate[]) => {
      saveEquipment(nextEq);
      saveAssociates(nextAssoc);
      setEquipment(nextEq);
      setAssociates(nextAssoc);
      setNow(Date.now());
      notify(
        `Imported ${nextEq.length} devices and ${nextAssoc.length} associates.`,
        'success'
      );
    },
    [notify]
  );

  const handleDownloadStandaloneHtml = useCallback(
    (includeCurrentData: boolean) => {
      const html = buildStandaloneHtml(
        includeCurrentData ? { equipment, associates } : undefined
      );
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'equipment-tracker.html';
      anchor.click();
      URL.revokeObjectURL(url);
      notify(
        includeCurrentData
          ? 'Saved equipment-tracker.html with your current inventory & associates.'
          : 'Saved clean equipment-tracker.html file.',
        'success'
      );
    },
    [equipment, associates, notify]
  );

  const navItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'scan', label: 'Scan', icon: <ScanLine className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Dashboard', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'admin', label: 'Admin', icon: <Settings2 className="w-4 h-4" /> },
  ];

  const toastToneClass: Record<ToastTone, string> = {
    success: 'bg-emerald-600 text-white',
    warn: 'bg-amber-600 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-slate-900 text-white',
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Compact Top Navigation Bar (Single-Row 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand */}
          <button
            type="button"
            onClick={() => setView('scan')}
            className="flex items-center gap-2.5 text-slate-900 font-bold text-base tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-8 h-8 rounded-lg bg-brand text-white flex items-center justify-center">
              <Package className="w-4 h-4" />
            </span>
            <span>Equipment Tracker</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Tabs */}
          <nav className="flex items-center gap-1 sm:gap-5 h-full">
            {navItems.map((tab) => {
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`h-full px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-brand text-brand'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Utility Action (Save Standalone HTML) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadStandaloneHtml(true)}
              title="Download standalone local HTML file"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 text-white px-3 py-2 text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Save HTML</span>
              <span className="sm:hidden">HTML</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'scan' && (
          <ScanView
            equipment={equipment}
            associates={associates}
            now={now}
            onCheckout={handleCheckout}
            onCheckin={handleCheckin}
            onCheckinBatch={handleCheckinBatch}
            onRegisterAssociate={handleRegisterAssociateQuick}
            onNotify={notify}
            onJumpToDashboard={() => setView('dashboard')}
          />
        )}

        {view === 'dashboard' && (
          <DashboardView
            equipment={equipment}
            associates={associates}
            now={now}
            onRefresh={() => {
              setNow(Date.now());
              notify('Dashboard refreshed.', 'info');
            }}
            onQuickCheckin={handleQuickCheckin}
          />
        )}

        {view === 'admin' && (
          <AdminView
            equipment={equipment}
            associates={associates}
            now={now}
            onAddEquipment={handleAddEquipment}
            onRemoveEquipment={handleRemoveEquipment}
            onToggleMissing={handleToggleMissing}
            onReservePermanent={handleReservePermanent}
            onUnassignPermanent={handleUnassignPermanent}
            onAddAssociate={handleAddAssociate}
            onRemoveAssociate={handleRemoveAssociate}
            onImportBackup={handleImportBackup}
            onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
            onNotify={notify}
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-lg font-semibold text-sm max-w-sm text-center pointer-events-none ${toastToneClass[toast.tone]}`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
