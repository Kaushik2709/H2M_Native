// Independent pre-delivery inspections a buyer books from the car page
// (API: /api/inspections). Staff confirm each booking with the inspector.

export type InspectionStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export type InspectionSlotDay = { date: string; times: string[] };

export type InspectionProviderOption = {
  id: string;
  name: string;
  areas: string | null;
  price: number;
  terms: string;
  slots: InspectionSlotDay[];
};

export type InspectionOptions = {
  vehicleId: string;
  vehicleType: 'car' | 'bike';
  payment: { mode: string };
  providers: InspectionProviderOption[];
};

export type Inspection = {
  id: string;
  status: InspectionStatus;
  date: string;
  time: string;
  startsAt: string;
  price: number;
  vehicleType: string;
  paymentMode: string;
  paymentStatus: 'unpaid' | 'paid' | 'waived';
  reportUrl: string | null;
  provider: { id: string; name: string; areas: string | null; phone?: string | null; email?: string | null; contactName?: string | null } | null;
  vehicle: { id: string; title: string; city: string } | null;
  dealer: { id: string; dealershipName: string; phone?: string | null; address?: string | null } | null;
  buyer?: { id?: string; name?: string | null; firstName?: string; email?: string; phone?: string | null } | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  buyerNotes?: string | null;
  adminNotes?: string | null;
  createdAt: string;
};

export type InspectionProvider = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  areas: string | null;
  cities: string[];
  vehicleTypes: ('car' | 'bike')[];
  priceCar: number | null;
  priceBike: number | null;
  workingHours: Record<string, string>;
  minNoticeHours: number;
  active: boolean;
  notes: string | null;
};

export const OPEN_INSPECTION: InspectionStatus[] = ['requested', 'confirmed'];

export const INSPECTION_STATUS_LABEL: Record<InspectionStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'Did not happen',
};

export const INSPECTION_STATUS_TONE: Record<InspectionStatus, 'soft-warning' | 'soft-success' | 'outline' | 'soft-danger'> = {
  requested: 'soft-warning',
  confirmed: 'soft-success',
  completed: 'outline',
  cancelled: 'outline',
  no_show: 'soft-danger',
};

export const rupees = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

/** "Wed 10 Dec" for a "2026-12-10" date. */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "11:00" as "11 am"; "13:30" as "1:30 pm". */
export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export const slotLabel = (b: { date: string; time: string }) => `${dayLabel(b.date)}, ${timeLabel(b.time)}`;

/** The buyer's open inspection of a car, if any. */
export function openInspectionOf(list: Inspection[] | undefined, vehicleId: string): Inspection | null {
  return (list || []).find((b) => b.vehicle?.id === vehicleId && OPEN_INSPECTION.includes(b.status)) || null;
}

/** Hours like { weekdays: "10:00-18:00", sunday: "closed" } as one editable line, and back. */
export function hoursToText(hours: Record<string, string> | null | undefined): string {
  return Object.entries(hours || {}).map(([day, value]) => `${day}: ${value}`).join('; ');
}

export function textToHours(text: string): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const part of text.split(/[;\n]/).map((p) => p.trim()).filter(Boolean)) {
    const match = /^([a-z-]+)\s*:\s*(.+)$/i.exec(part);
    if (!match) return null;
    out[match[1]!.toLowerCase()] = match[2]!.trim();
  }
  return out;
}
