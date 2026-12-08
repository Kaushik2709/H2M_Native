import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { Button } from "@/components/ui/Button";
import { VehicleLookup } from "@/components/tools/VehicleLookup";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { requestRoute, type RouteRequest } from "@/services/route-request";

type Values = Record<string, string>;
export type RouteField = {
  key: string;
  title: string;
  optional?: boolean;
  type?: "number" | "multiline" | "password" | "vehicle";
  choices?: readonly string[];
};
export type RouteTool = {
  title: string;
  fields?: readonly RouteField[];
  description?: string;
  makeRequest: (values: Values) => RouteRequest;
  public?: boolean;
};

const blockedFields = /password|secret|token|api.?key|signature|aadhaar|bank|^pan$|pan.number|document|attachment|credential|certificate.*url|address.*proof/i;
const label = (key: string) => key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");

type Row = { name: string; value: string };
function makeRows(value: unknown, parent = "", level = 0): Row[] {
  if (value == null || level > 4) return [];
  if (typeof value !== "object") {
    const text = String(value);
    return [{ name: label(parent), value: text }];
  }
  return Object.entries(value).flatMap(([key, entry]) => {
    if (blockedFields.test(key)) return [];
    const name = parent ? `${parent} · ${Array.isArray(value) ? Number(key) + 1 : key}` : key;
    return makeRows(entry, name, level + 1);
  });
}

export function RouteTools({ tools, vehicleId }: { tools: readonly RouteTool[]; vehicleId?: string }) {
  const [chosen, setChosen] = useState(0);
  const [values, setValues] = useState<Values>({});
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<RouteRequest | null>(null);

  useEffect(() => {
    setChosen(0);
    setValues(vehicleId ? { id: vehicleId } : {});
    setStatus("");
    setRows([]);
    setError("");
    setPending(null);
  }, [tools, vehicleId]);

  const item = tools[chosen];
  if (!item) return null;

  const execute = async (request: RouteRequest) => {
    setBusy(true);
    setError("");
    setStatus("");
    setRows([]);
    try {
      const result = await requestRoute<unknown>(request, !item.public);
      if (result.success) {
        setStatus(result.message || "Request completed.");
        setRows(makeRows(result.data).slice(0, 200));
      } else setError(result.error || "Request failed.");
    } finally {
      setBusy(false);
      setPending(null);
      if (item.fields?.some((field) => field.type === "password")) {
        setValues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => item.fields?.find((field) => field.key === key)?.type !== "password")));
      }
    }
  };

  const submit = () => {
    setError("");
    for (const field of item.fields ?? []) {
      const value = values[field.key]?.trim();
      if (!value && !field.optional) {
        setError(`${field.title} is required.`);
        return;
      }
      if (value && field.type === "number" && !Number.isFinite(Number(value))) {
        setError(`Enter a number for ${field.title.toLowerCase()}.`);
        return;
      }
    }
    const request = item.makeRequest(values);
    if (!request.method || request.method === "GET") void execute(request);
    else setPending(request);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 800, alignSelf: "center", padding: 18, gap: 12 }}>
      <Text className="font-bold text-slate-800">Choose an action</Text>
      <View className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <Picker accessibilityLabel="Choose an action" enabled={!busy} selectedValue={chosen} onValueChange={(next) => {
          setChosen(Number(next));
          setValues(vehicleId ? { id: vehicleId } : {});
          setError("");
          setStatus("");
          setRows([]);
        }}>
          {tools.map((tool, index) => <Picker.Item key={tool.title} label={tool.title} value={index} />)}
        </Picker>
      </View>
      {item.description ? <Text className="text-sm text-slate-600">{item.description}</Text> : null}
      {item.fields?.map((field) => (
        <View key={field.key} className="gap-1">
          <Text className="text-sm font-bold text-slate-800">{field.title}{field.optional ? " (optional)" : ""}</Text>
          {field.type === "vehicle" ? (
            <VehicleLookup key={chosen} disabled={busy} onSelect={(id) => setValues((current) => ({ ...current, [field.key]: id }))} />
          ) : field.choices ? (
            <View className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <Picker accessibilityLabel={field.title} enabled={!busy} selectedValue={values[field.key] ?? ""} onValueChange={(value) => setValues({ ...values, [field.key]: value })}>
                <Picker.Item label="Select…" value="" />
                {field.choices.map((value) => <Picker.Item key={value} label={value} value={value} />)}
              </Picker>
            </View>
          ) : (
            <TextInput accessibilityLabel={field.title} value={values[field.key] || ""} editable={!busy && !(vehicleId && field.key === "id")}
              secureTextEntry={field.type === "password"} multiline={field.type === "multiline"}
              keyboardType={field.type === "number" ? "decimal-pad" : "default"} autoCapitalize="none"
              onChangeText={(value) => setValues({ ...values, [field.key]: value })}
              className="rounded-xl bg-white border border-slate-200 p-3 text-slate-900" />
          )}
        </View>
      ))}
      {error ? <Text accessibilityRole="alert" className="p-3 bg-red-50 rounded-xl text-red-800">{error}</Text> : null}
      <Button title={item.title} loading={busy} onPress={submit} />
      {status ? <Text accessibilityLiveRegion="polite" className="text-emerald-800">{status}</Text> : null}
      {rows.length > 0 ? (
        <View className="bg-white border border-slate-200 rounded-2xl px-4">
          {rows.map((row, i) => (
            <View key={i} className="py-2 border-b border-slate-100">
              <Text className="text-xs font-semibold text-slate-600">{row.name}</Text>
              <Text selectable className="text-sm text-slate-900">{row.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {pending ? (
        <ConfirmDialog visible title={item.title} description="Review the details and confirm this change."
          onCancel={() => setPending(null)} loading={busy} confirmLabel="Confirm" onConfirm={() => void execute(pending)} />
      ) : null}
    </ScrollView>
  );
}
