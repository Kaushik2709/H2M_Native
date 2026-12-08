import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Switch, Text, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { Button } from "./Button";

export const FormHeading = ({ children }: { children: ReactNode }) =>
  <Text accessibilityRole="header" className="text-lg font-black text-market-ink">{children}</Text>;

export const FormError = ({ children }: { children?: string }) => children ?
  <Text accessibilityRole="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{children}</Text> : null;

export function FormSelect({ label, value, onChange, options, enabled = true }: {
  label: string; value: string; onChange: (value: string) => void;
  options: readonly (string | { value: string; label: string })[]; enabled?: boolean;
}) {
  return (
    <View>
      <Text className="mb-1.5 text-sm font-semibold text-market-ink">{label}</Text>
      <View className="rounded-xl border border-market-line bg-white overflow-hidden">
        <Picker accessibilityLabel={label} enabled={enabled} selectedValue={value} onValueChange={onChange}
          style={{ minHeight: 48, width: "100%", color: "#172B23", backgroundColor: "#FFFFFF" }}>
          {options.map((option) => typeof option === "string" ?
            <Picker.Item key={option} value={option} label={option.replaceAll("_", " ")} /> :
            <Picker.Item key={option.value} value={option.value} label={option.label} />)}
        </Picker>
      </View>
    </View>
  );
}

export function FormToggle({ label, value, onChange, disabled }: {
  label: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  return <View className="flex-row justify-between items-center gap-3 py-1">
    <Text className="flex-1 text-sm font-semibold text-market-ink">{label}</Text>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: "#235943" }} />
  </View>;
}

export function WorkflowDialog({ title, busy, onClose, children, closeLabel = "Cancel" }: {
  title: string; busy?: boolean; onClose: () => void; children: ReactNode; closeLabel?: string;
}) {
  return <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-slate-950/60 justify-center items-center p-4">
      <ScrollView keyboardShouldPersistTaps="handled" className="grow-0 w-full max-w-xl rounded-2xl bg-white"
        contentContainerStyle={{ padding: 20, gap: 12 }}>
        <FormHeading>{title}</FormHeading>
        {children}
        <Button title={closeLabel} variant="ghost" disabled={busy} onPress={onClose} />
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}
