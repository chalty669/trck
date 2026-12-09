export type EquipmentCategory = 'Walkie' | 'Handheld' | 'Printer';

export type EquipmentStatus = 'Available' | 'CheckedOut' | 'Assigned' | 'Missing';

export interface EquipmentItem {
  id: string;
  name: string;
  category: EquipmentCategory;
  qrCode: string;
  status: EquipmentStatus;
  checkedOutTo: string | null;
  checkedOutAt: number | null;
  assignedTo?: string | null;
  assignedAt?: number | null;
  addedAt: number;
}

export interface Associate {
  id: string;
  name: string;
  badgeCode: string;
  addedAt: number;
}

export type AppView = 'scan' | 'dashboard' | 'admin';

export type ToastTone = 'success' | 'warn' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  text: string;
  tone: ToastTone;
}

export interface ScanFlashState {
  visible: boolean;
  title: string;
  subtitle: string;
  tone: 'blue' | 'green' | 'neutral';
}
