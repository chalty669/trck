import { Associate, EquipmentCategory, EquipmentItem } from '../types';

export const STORAGE_KEY = 'wmt_eq_tracker_v1';
export const ASSOC_KEY = 'wmt_eq_assoc_v1';
export const ALERT_HOURS = 12;
export const OVERDUE_MS = ALERT_HOURS * 3_600_000;

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export function createEquipment(
  name: string,
  category: EquipmentCategory,
  qrCode: string
): EquipmentItem {
  return {
    id: uid(),
    name: name.trim(),
    category,
    qrCode: qrCode.trim(),
    status: 'Available',
    checkedOutTo: null,
    checkedOutAt: null,
    assignedTo: null,
    assignedAt: null,
    addedAt: Date.now(),
  };
}

export function getSeedEquipment(): EquipmentItem[] {
  return [
    createEquipment('Walkie Talkie #1', 'Walkie', 'EQ-WT-001'),
    createEquipment('Walkie Talkie #2', 'Walkie', 'EQ-WT-002'),
    createEquipment('Walkie Talkie #3', 'Walkie', 'EQ-WT-003'),
    createEquipment('Walkie Talkie #4', 'Walkie', 'EQ-WT-004'),
    createEquipment('Handheld #1', 'Handheld', 'EQ-HH-001'),
    createEquipment('Handheld #2', 'Handheld', 'EQ-HH-002'),
    createEquipment('Handheld #3', 'Handheld', 'EQ-HH-003'),
    createEquipment('Label Printer #1', 'Printer', 'EQ-PR-001'),
    createEquipment('Label Printer #2', 'Printer', 'EQ-PR-002'),
  ];
}

export function isOverdue(checkedOutAt: number | null | undefined, now = Date.now()): boolean {
  if (!checkedOutAt) return false;
  return now - checkedOutAt > OVERDUE_MS;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || ms < 0) return '—';
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function normalizeCode(code: string | null | undefined): string {
  return (code ?? '').trim().toLowerCase();
}

export function loadEquipment(): EquipmentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = getSeedEquipment();
      saveEquipment(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const seed = getSeedEquipment();
      saveEquipment(seed);
      return seed;
    }
    return parsed;
  } catch {
    const seed = getSeedEquipment();
    saveEquipment(seed);
    return seed;
  }
}

export function saveEquipment(items: EquipmentItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in restricted modes
  }
}

export function loadAssociates(): Associate[] {
  try {
    const raw = localStorage.getItem(ASSOC_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAssociates(items: Associate[]): void {
  try {
    localStorage.setItem(ASSOC_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveAssociateName(
  badgeCode: string | null | undefined,
  associates: Associate[]
): string {
  if (!badgeCode) return '—';
  const target = normalizeCode(badgeCode);
  const match = associates.find((a) => normalizeCode(a.badgeCode) === target);
  return match ? match.name : badgeCode;
}
