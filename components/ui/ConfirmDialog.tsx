import React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "./Button";

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  confirmDisabled?: boolean;
  dismissOnBackdrop?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  confirmDisabled,
  dismissOnBackdrop = true,
  children,
  onConfirm,
  onCancel,
}) => {
  const dismiss = () => { if (dismissOnBackdrop && !loading) onCancel(); };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <Pressable
        onPress={dismiss}
        className="flex-1 bg-slate-950/60 items-center justify-center px-6"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-md bg-white rounded-3xl p-6 border border-slate-100"
          style={{
            shadowColor: "#0F172A",
            shadowOffset: { width: 0, height: 16 },
            shadowOpacity: 0.2,
            shadowRadius: 24,
            elevation: 12,
          }}
        >
          <View
            className={`w-12 h-12 rounded-2xl items-center justify-center mb-4 ${
              destructive ? "bg-red-50" : "bg-blue-50"
            }`}
          >
            <Ionicons
              name={destructive ? "warning-outline" : "help-circle-outline"}
              size={24}
              color={destructive ? "#DC2626" : "#2563EB"}
            />
          </View>
          <Text className="text-xl font-extrabold text-slate-900">{title}</Text>
          <Text className="text-sm text-slate-500 mt-2 leading-5">{description}</Text>

          {children}
          <View className="flex-row gap-3 mt-6">
            <View className="flex-1">
              <Button
                title={cancelLabel}
                variant="secondary"
                onPress={onCancel}
                disabled={loading}
              />
            </View>
            <View className="flex-1">
              <Button
                title={confirmLabel}
                variant={destructive ? "danger" : "primary"}
                loading={loading}
                disabled={confirmDisabled}
                onPress={onConfirm}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export default ConfirmDialog;
