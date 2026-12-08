import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { InspectionSummary } from "@/components/vehicle/InspectionBooking";
import { inspectionService, type Inspection, type InspectionProvider } from "@/services/inspection.service";

const transitions = [
  { label: "Confirm appointment", status: "confirmed", from: ["requested"] },
  { label: "Complete inspection", status: "completed", from: ["confirmed"] },
  { label: "Mark no-show", status: "no_show", from: ["confirmed"] },
  { label: "Cancel inspection", status: "cancelled", from: ["requested", "confirmed"] },
] as const;

type Action = { item: Inspection; status?: Inspection["status"]; paymentStatus?: "paid" | "waived"; label: string };

export function InspectionQueue({ admin }: { admin: boolean }) {
  const [items, setItems] = useState<Inspection[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState<Action>();
  const [detail, setDetail] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    if (admin) {
      const result = await inspectionService.admin();
      if (result.success) setItems(result.data?.inspections || []);
      else setError(result.error || "Could not load inspections.");
    } else {
      const result = await inspectionService.dealer();
      if (result.success) setItems(result.data || []);
      else setError(result.error || "Could not load inspections.");
    }
    setLoading(false);
  }, [admin]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!action || busy) return;
    const input = detail.trim();
    if (action.status === "completed" && input && !/^https:\/\/[^\s]+$/i.test(input)) {
      setError("Enter a valid HTTPS report link.");
      return;
    }
    if (action.status === "cancelled" && !input) {
      setError("Enter the cancellation reason.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await inspectionService.update(action.item.id, {
      status: action.status, paymentStatus: action.paymentStatus,
      reportUrl: action.status === "completed" ? input || undefined : undefined,
      reason: action.status === "cancelled" ? input : undefined,
    });
    if (result.success) {
      setAction(undefined);
      await load();
    } else {
      setError(result.error || "Could not update the inspection.");
    }
    setBusy(false);
  };

  const select = (next: Action) => { setDetail(""); setError(""); setAction(next); };
  const term = query.trim().toLowerCase();
  const visible = items.filter((item) => [item.vehicle?.title, item.provider?.name, item.dealer?.dealershipName,
    item.buyer?.name, item.status].filter(Boolean).join(" ").toLowerCase().includes(term));

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, width: "100%", maxWidth: 800, alignSelf: "center" }}>
      <Text accessibilityRole="header" className="text-xl font-bold">Inspection bookings</Text>
      <Input label="Find an inspection" value={query} onChangeText={setQuery} />
      <Button title="Refresh inspections" variant="secondary" loading={loading} onPress={() => void load()} />
      {error && !action ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {!loading && !error && !visible.length ? <Text>No matching inspections.</Text> : null}
      {visible.map((item) => (
        <View key={item.id} className="bg-white rounded-2xl border border-slate-200 p-4 gap-2">
          <InspectionSummary item={item} />
          {item.buyer?.name || item.buyer?.firstName ? <Text>Buyer · {item.buyer.name || item.buyer.firstName}</Text> : null}
          {item.dealer?.dealershipName ? <Text>Dealership · {item.dealer.dealershipName}</Text> : null}
          {admin ? <View className="flex-row flex-wrap gap-2">
            {transitions.filter(({ from }) => from.some((status) => status === item.status)).map(({ label, status }) => (
              <Button key={status} title={label} size="sm" variant="secondary" onPress={() => select({ label, status, item })} />
            ))}
            {item.paymentStatus === "unpaid" && (item.status === "confirmed" || item.status === "completed") ? <>
              <Button title="Record payment" size="sm" variant="secondary" onPress={() => select({ item, label: "Record payment", paymentStatus: "paid" })} />
              <Button title="Waive fee" size="sm" variant="secondary" onPress={() => select({ item, label: "Waive fee", paymentStatus: "waived" })} />
            </> : null}
          </View> : null}
        </View>
      ))}
      {action ? <ConfirmDialog visible title={action.label} description={action.item.vehicle?.title || "Independent inspection"}
        confirmLabel={action.label} cancelLabel="Go back" destructive={action.status === "cancelled"} loading={busy}
        onConfirm={() => void submit()} onCancel={() => { if (!busy) { setError(""); setAction(undefined); } }}>
        {action.status === "completed" || action.status === "cancelled" ? <Input
          label={action.status === "completed" ? "Report link (optional)" : "Cancellation reason"}
          value={detail} onChangeText={setDetail} /> : null}
        {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      </ConfirmDialog> : null}
    </ScrollView>
  );
}

const emptyProvider = {
  name: "", contactName: "", phone: "", email: "", areas: "", cities: "", vehicleTypes: "car",
  priceCar: "", priceBike: "", workingHours: "weekdays: 10:00-18:00", minNoticeHours: "24", active: true, notes: "",
};

const providerFields = [
  ["name", "Provider name"], ["contactName", "Contact name"], ["phone", "Phone"], ["email", "Email"],
  ["areas", "Service areas"], ["cities", "Cities (comma-separated)"], ["vehicleTypes", "Vehicle types (car, bike)"],
  ["priceCar", "Car inspection price"], ["priceBike", "Bike inspection price"], ["workingHours", "Hours (one day or group per line)"],
  ["minNoticeHours", "Minimum notice (hours)"], ["notes", "Internal notes"],
] as const;

export function InspectionProviders() {
  const [items, setItems] = useState<InspectionProvider[]>([]);
  const [editing, setEditing] = useState(false);
  const [id, setId] = useState<string>();
  const [form, setForm] = useState(emptyProvider);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    const result = await inspectionService.providers();
    if (result.success) setItems(result.data || []);
    else setError(result.error || "Could not load inspection providers.");
  };
  useEffect(() => { void load(); }, []);

  const edit = (item?: InspectionProvider) => {
    setId(item?.id);
    setError("");
    setEditing(true);
    setForm(item ? {
      name: item.name, contactName: item.contactName || "", phone: item.phone || "", email: item.email || "",
      areas: item.areas || "", cities: item.cities.join(", "), vehicleTypes: item.vehicleTypes.join(", "),
      priceCar: item.priceCar == null ? "" : String(item.priceCar), priceBike: item.priceBike == null ? "" : String(item.priceBike),
      workingHours: Object.entries(item.workingHours).map(([day, hours]) => `${day}: ${hours}`).join("\n"),
      minNoticeHours: String(item.minNoticeHours), active: item.active, notes: item.notes || "",
    } : emptyProvider);
  };

  const submit = async () => {
    if (busy) return;
    const cities = form.cities.split(",").map((value) => value.trim()).filter(Boolean);
    const parts = form.vehicleTypes.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    const vehicleTypes = parts.filter((value): value is "car" | "bike" => value === "car" || value === "bike");
    const workingHours: Record<string, string> = {};
    for (const line of form.workingHours.split(/[;\n]/).map((value) => value.trim()).filter(Boolean)) {
      const match = /^([a-z-]+)\s*:\s*(.+)$/i.exec(line);
      if (!match) { setError("Use one hours entry per line, for example weekdays: 10:00-18:00."); return; }
      workingHours[match[1].toLowerCase()] = match[2].trim();
    }
    const minNoticeHours = Number(form.minNoticeHours);
    const priceCar = form.priceCar.trim() ? Number(form.priceCar) : null;
    const priceBike = form.priceBike.trim() ? Number(form.priceBike) : null;
    if (!form.name.trim() || !vehicleTypes.length || parts.length !== vehicleTypes.length
      || !Number.isSafeInteger(minNoticeHours) || minNoticeHours < 0
      || [priceCar, priceBike].some((price) => price != null && (!Number.isFinite(price) || price < 0))) {
      setError("Check the provider name, vehicle types, prices, and minimum notice.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await inspectionService.saveProvider({
      name: form.name.trim(), contactName: form.contactName.trim() || null, phone: form.phone.trim() || null,
      email: form.email.trim() || null, areas: form.areas.trim() || null, cities, vehicleTypes, priceCar, priceBike,
      workingHours, minNoticeHours, active: form.active, notes: form.notes.trim() || null,
    }, id);
    if (result.success) {
      setEditing(false);
      await load();
    } else {
      setError(result.error || "Could not save the inspection provider.");
    }
    setBusy(false);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, width: "100%", maxWidth: 800, alignSelf: "center" }}>
      <Text accessibilityRole="header" className="text-xl font-bold">Inspection providers</Text>
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {editing ? <>
        {providerFields.map(([key, label]) => <Input key={key} label={label} value={form[key]}
          onChangeText={(value) => setForm((previous) => ({ ...previous, [key]: value }))} multiline={key === "workingHours" || key === "notes"} />)}
        <Button title={form.active ? "Active · tap to deactivate" : "Inactive · tap to activate"} variant="secondary"
          onPress={() => setForm((previous) => ({ ...previous, active: !previous.active }))} />
        <Button title="Save provider" loading={busy} onPress={() => void submit()} />
        <Button title="Back to providers" variant="ghost" disabled={busy} onPress={() => setEditing(false)} />
      </> : <>
        <Button title="Add provider" onPress={() => edit()} />
        <Button title="Refresh providers" variant="secondary" onPress={() => { setError(""); void load(); }} />
        {items.map((item) => <Button key={item.id} title={`${item.name} · ${item.active ? "Active" : "Inactive"}`}
          variant="secondary" onPress={() => edit(item)} />)}
      </>}
    </ScrollView>
  );
}
