import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Package,
  Pin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Associate, EquipmentCategory, EquipmentItem, EquipmentStatus } from '../types';
import { formatDuration, isOverdue, resolveAssociateName } from '../lib/storage';
import { CategoryIcon } from './CategoryIcon';

interface DashboardViewProps {
  equipment: EquipmentItem[];
  associates: Associate[];
  now: number;
  onRefresh: () => void;
  onQuickCheckin: (equipmentId: string) => void;
}

type StatusFilter = 'all' | EquipmentStatus;
type CategoryFilter = 'all' | EquipmentCategory;

export const DashboardView: React.FC<DashboardViewProps> = ({
  equipment,
  associates,
  now,
  onRefresh,
  onQuickCheckin,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const map = {
      Total: equipment.length,
      Available: 0,
      CheckedOut: 0,
      Assigned: 0,
      Missing: 0,
    };
    equipment.forEach((e) => {
      map[e.status] = (map[e.status] || 0) + 1;
    });
    return map;
  }, [equipment]);

  const overdueList = useMemo(
    () =>
      equipment.filter((e) => e.status === 'CheckedOut' && isOverdue(e.checkedOutAt, now)),
    [equipment, now]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (q) {
        const holder =
          item.status === 'Assigned'
            ? item.assignedTo || ''
            : resolveAssociateName(item.checkedOutTo, associates);
        const hay = `${item.name} ${item.qrCode} ${item.category} ${holder}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [equipment, associates, statusFilter, catFilter, search]);

  const lastUpdated = new Date(now).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const statCards: {
    label: string;
    value: number;
    tone: string;
    filter: StatusFilter;
    icon: React.ReactNode;
  }[] = [
    {
      label: 'Total',
      value: counts.Total,
      tone: 'text-slate-900',
      filter: 'all',
      icon: <Package className="w-4 h-4 text-slate-400" />,
    },
    {
      label: 'Available',
      value: counts.Available,
      tone: 'text-emerald-700',
      filter: 'Available',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
    },
    {
      label: 'Checked Out',
      value: counts.CheckedOut,
      tone: 'text-brand',
      filter: 'CheckedOut',
      icon: <LogOut className="w-4 h-4 text-brand" />,
    },
    {
      label: 'Reserved',
      value: counts.Assigned,
      tone: 'text-violet-700',
      filter: 'Assigned',
      icon: <Pin className="w-4 h-4 text-violet-600" />,
    },
    {
      label: 'Missing',
      value: counts.Missing,
      tone: 'text-red-700',
      filter: 'Missing',
      icon: <AlertTriangle className="w-4 h-4 text-red-600" />,
    },
  ];

  const filterButtons: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'Available', label: 'Available' },
    { id: 'CheckedOut', label: 'Checked Out' },
    { id: 'Assigned', label: 'Reserved' },
    { id: 'Missing', label: 'Missing' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statCards.map((card) => {
          const isActive = statusFilter === card.filter && card.filter !== 'all';
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setStatusFilter(card.filter)}
              className={`text-left rounded-2xl border bg-white p-4 transition-colors cursor-pointer ${
                isActive
                  ? 'border-brand ring-2 ring-blue-100'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                {card.icon}
              </div>
              <div className={`text-3xl font-bold tabular-nums font-mono ${card.tone}`}>
                {card.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* 12-Hour Overdue Alert Banner */}
      {overdueList.length > 0 && (
        <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-red-800">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="text-sm font-bold">
              Overdue Devices — Checked out longer than 12 hours ({overdueList.length})
            </h3>
          </div>
          <div className="divide-y divide-red-200/70">
            {overdueList.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-sm"
              >
                <div className="flex items-center gap-2 text-red-900 min-w-0">
                  <CategoryIcon category={item.category} className="w-4 h-4 text-red-700 shrink-0" />
                  <span className="font-semibold truncate">{item.name}</span>
                  <span className="text-red-400">·</span>
                  <span className="truncate">
                    {resolveAssociateName(item.checkedOutTo, associates)}
                  </span>
                  <span className="text-red-400">·</span>
                  <span className="font-mono font-bold tabular-nums text-red-700">
                    {formatDuration(now - (item.checkedOutAt || now))}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickCheckin(item.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 transition-colors cursor-pointer shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Check In
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 overflow-x-auto">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setStatusFilter(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === btn.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 min-w-[200px] items-center gap-2 ml-auto">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search device, QR, or associate…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-brand"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as CategoryFilter)}
            aria-label="Filter by equipment type"
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:border-brand cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="Walkie">Walkies</option>
            <option value="Handheld">Handhelds</option>
            <option value="Printer">Printers</option>
          </select>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Equipment Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-semibold text-slate-500">
                <th className="px-4 py-3">Device</th>
                <th className="px-4 py-3 hidden sm:table-cell">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 hidden md:table-cell">Assigned / Holder</th>
                <th className="px-4 py-3 hidden md:table-cell">Duration</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-400">
                    No devices match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const elapsed = item.checkedOutAt ? now - item.checkedOutAt : null;
                  const over = item.status === 'CheckedOut' && isOverdue(item.checkedOutAt, now);
                  const holder =
                    item.status === 'Assigned'
                      ? item.assignedTo || '—'
                      : resolveAssociateName(item.checkedOutTo, associates);

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        over ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <CategoryIcon
                            category={item.category}
                            className={`w-4 h-4 shrink-0 ${
                              over ? 'text-red-600' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-slate-400 font-mono">
                              {item.qrCode}
                            </div>
                            {/* Mobile inline metadata */}
                            {(item.status === 'CheckedOut' || item.status === 'Assigned') && (
                              <div className="md:hidden text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span>{holder}</span>
                                {elapsed !== null && (
                                  <>
                                    <span>·</span>
                                    <span
                                      className={`font-mono tabular-nums ${
                                        over ? 'text-red-700 font-bold' : ''
                                      }`}
                                    >
                                      {formatDuration(elapsed)}
                                    </span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-500 hidden sm:table-cell">
                        {item.category}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          {item.status === 'Available' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Available
                            </span>
                          )}
                          {item.status === 'CheckedOut' && (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                over ? 'text-red-700' : 'text-brand'
                              }`}
                            >
                              {over ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : (
                                <LogOut className="w-3.5 h-3.5" />
                              )}
                              {over ? 'Overdue (>12h)' : 'Checked Out'}
                            </span>
                          )}
                          {item.status === 'Assigned' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                              <Pin className="w-3.5 h-3.5" />
                              Reserved
                            </span>
                          )}
                          {item.status === 'Missing' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Missing
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-slate-600 hidden md:table-cell">
                        {holder}
                      </td>

                      <td className="px-4 py-3 text-xs font-mono tabular-nums hidden md:table-cell">
                        {elapsed !== null ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              over ? 'text-red-700 font-bold' : 'text-slate-600'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {formatDuration(elapsed)}
                          </span>
                        ) : item.status === 'Assigned' ? (
                          <span className="text-violet-700 font-sans font-medium">Permanent</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {item.status === 'CheckedOut' ? (
                          <button
                            type="button"
                            onClick={() => onQuickCheckin(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Check In
                          </button>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
          <span>Auto-refreshes every 30s · 12h overdue threshold</span>
          <span className="tabular-nums font-mono">Updated {lastUpdated}</span>
        </div>
      </div>
    </div>
  );
};
