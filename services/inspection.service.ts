import { requestRoute } from "./route-request";

type InspectionStatus = "requested" | "confirmed" | "completed" | "cancelled" | "no_show";
export type Inspection = {
  id: string;
  status: InspectionStatus;
  date: string;
  time: string;
  price: number;
  paymentStatus: "unpaid" | "paid" | "waived";
  reportUrl?: string | null;
  provider?: { name: string } | null;
  vehicle?: { id: string; title: string } | null;
  dealer?: { dealershipName: string } | null;
  buyer?: { name?: string; firstName?: string } | null;
};
export type InspectionProviderOption = {
  id: string;
  name: string;
  terms: string;
  price: number;
  areas?: string | null;
  slots: { date: string; times: string[] }[];
};
export type InspectionProvider = {
  id: string;
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  areas?: string | null;
  cities: string[];
  vehicleTypes: ("car" | "bike")[];
  priceCar?: number | null;
  priceBike?: number | null;
  workingHours: Record<string, string>;
  minNoticeHours: number;
  active: boolean;
  notes?: string | null;
};
type InspectionUpdate = {
  status?: InspectionStatus;
  reportUrl?: string;
  reason?: string;
  paymentStatus?: Inspection["paymentStatus"];
};
export const inspectionService = {
  options: (id: string) => requestRoute<{ providers: InspectionProviderOption[] }>({
    path: `/api/inspections/options?vehicleId=${encodeURIComponent(id)}`,
  }, false),
  mine: (vehicleId?: string) => requestRoute<Inspection[]>({
    path: vehicleId ? `/api/inspections/mine?vehicleId=${encodeURIComponent(vehicleId)}` : "/api/inspections/mine",
  }),
  book: (body: { vehicleId: string; providerId: string; date: string; time: string; acceptTerms: boolean; notes?: string }) =>
    requestRoute<Inspection>({ path: "/api/inspections", method: "POST", body }),
  cancel: (id: string) => requestRoute<Inspection>({
    path: `/api/inspections/${encodeURIComponent(id)}/cancel`, method: "POST", body: {},
  }),
  dealer: () => requestRoute<Inspection[]>({ path: "/api/inspections/dealer" }),
  admin: () => requestRoute<{ inspections: Inspection[] }>({ path: "/api/admin/inspections?limit=100" }),
  update: (id: string, body: InspectionUpdate) => requestRoute<Inspection>({
    path: `/api/admin/inspections/${encodeURIComponent(id)}`, method: "POST", body,
  }),
  providers: () => requestRoute<InspectionProvider[]>({ path: "/api/admin/inspection-providers" }),
  saveProvider: (body: Omit<InspectionProvider, "id">, id?: string) => requestRoute<InspectionProvider>({
    path: id ? `/api/admin/inspection-providers/${encodeURIComponent(id)}` : "/api/admin/inspection-providers",
    method: id ? "PUT" : "POST",
    body,
  }),
};
