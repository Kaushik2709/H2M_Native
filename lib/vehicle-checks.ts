// Vehicle record checks (API: /api/admin/vehicles/:id/checks, and the car
// page's registration.recordsCheck): RC details against the listing, loan,
// blacklist, RC status, insurance, PUC, fitness and pending challans.

export type Hypothecation = 'none' | 'active' | 'unknown';
export type Match = 'match' | 'mismatch' | 'unknown';

/** What a buyer sees: vehicle facts and when and how they were checked. */
export type RecordsCheck = {
  checkedAt: string | null;
  source: string;
  ownerCount: number | null;
  rcStatus: string | null;
  hypothecation: Hypothecation;
  blacklisted: boolean | null;
  pendingChallans: number | null;
  insuranceValidUntil: string | null;
  pucValidUntil: string | null;
  fitnessValidUntil: string | null;
};

export type RecordsSummary = Omit<RecordsCheck, 'checkedAt' | 'source'> & {
  found: boolean;
  challanAmount: number | null;
  matches: { make: Match; model: Match; fuel: Match; year: Match; ownerName: Match };
};

export type VehicleCheck = {
  id: string;
  provider: string;
  source: string;
  status: 'pending' | 'completed' | 'not_found' | 'failed';
  error: string | null;
  registrationNumber: string;
  consentBasis: string | null;
  billable: boolean;
  summary: RecordsSummary | null;
  warnings: string[];
  private: { ownerName: string | null; financer: string | null; chassisNumber: string | null; engineNumber: string | null } | null;
  createdAt: string;
  completedAt: string | null;
};

export type VehicleChecks = {
  registrationNumber: string | null;
  automated: { provider: string; label: string } | null;
  manualSources: Record<string, string>;
  checks: VehicleCheck[];
};

export const shortDate = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: iso.length === 10 ? 'UTC' : 'Asia/Kolkata' });
};

type Row = { label: string; value: string; tone?: 'good' | 'bad' };

/** The rows a buyer sees, only for facts the check found. */
export function recordsRows(check: RecordsCheck | null | undefined, now = new Date()): Row[] {
  if (!check) return [];
  const today = now.toISOString().slice(0, 10);
  const rows: (Row | null)[] = [
    !check.hypothecation || check.hypothecation === 'unknown' ? null : { label: 'Loan on the RC', value: check.hypothecation === 'active' ? 'Loan recorded' : 'None recorded', tone: check.hypothecation === 'active' ? 'bad' : 'good' },
    check.pendingChallans == null ? null : { label: 'Pending challans', value: check.pendingChallans ? String(check.pendingChallans) : 'None', tone: check.pendingChallans ? 'bad' : 'good' },
    check.blacklisted == null ? null : { label: 'Blacklist', value: check.blacklisted ? 'Blacklisted' : 'Not blacklisted', tone: check.blacklisted ? 'bad' : 'good' },
    check.rcStatus ? { label: 'RC status', value: check.rcStatus.charAt(0) + check.rcStatus.slice(1).toLowerCase(), tone: /^active$/i.test(check.rcStatus) ? 'good' : 'bad' } : null,
    check.insuranceValidUntil ? { label: 'Insurance on record', value: `until ${shortDate(check.insuranceValidUntil)}`, tone: check.insuranceValidUntil < today ? 'bad' : 'good' } : null,
    check.pucValidUntil ? { label: 'Pollution certificate', value: `until ${shortDate(check.pucValidUntil)}`, tone: check.pucValidUntil < today ? 'bad' : 'good' } : null,
    check.fitnessValidUntil ? { label: 'Fitness', value: `until ${shortDate(check.fitnessValidUntil)}`, tone: check.fitnessValidUntil < today ? 'bad' : 'good' } : null,
  ];
  return rows.filter((row): row is Row => row !== null);
}

export const MATCH_LABEL: Record<keyof RecordsSummary['matches'], string> = {
  make: 'Make', model: 'Model', fuel: 'Fuel', year: 'Year', ownerName: 'Owner name',
};
