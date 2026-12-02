import React, { useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { authService } from "@/services/auth.service";
import { kycService } from "@/services/kyc.service";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastBanner";
import type { User, UserKycStatus } from "@/types";

/* ─── Edit Profile Modal ────────────────────────────────────────────────── */
export const EditProfileModal: React.FC<{
  visible: boolean;
  user: User;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}> = ({ visible, user, onClose, onUpdated }) => {
  const { showToast } = useToast();
  const [firstName, setFirstName] = useState(user.firstName || "");
  const [lastName, setLastName] = useState(user.lastName || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const handlePickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showToast("Permission needed", "Allow photo access to update your avatar.", "warning");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    try {
      setUploadingAvatar(true);
      const up = await authService.uploadAvatar(res.assets[0].uri);
      if (up.success) {
        await onUpdated();
        showToast("Avatar updated", undefined, "success");
      } else {
        showToast("Upload failed", up.error || "Could not upload avatar.", "error");
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await authService.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
      });
      if (res.success) {
        await onUpdated();
        showToast("Profile updated", "Your changes have been saved.", "success");
        onClose();
      } else {
        showToast("Update failed", res.error || "Could not update profile.", "error");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-950/60 justify-end">
        <Pressable onPress={(e) => e.stopPropagation()} className="bg-white rounded-t-3xl p-5">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-lg font-black text-slate-900">Edit Profile</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <View className="items-center mb-4">
            <Button
              title={uploadingAvatar ? "Uploading Photo…" : "Change Profile Photo"}
              variant="secondary"
              size="sm"
              leftIcon="camera-outline"
              loading={uploadingAvatar}
              onPress={handlePickAvatar}
            />
          </View>

          <View className="flex-row gap-3 mb-3">
            <View className="flex-1">
              <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                First Name
              </Text>
              <TextInput
                value={firstName}
                onChangeText={setFirstName}
                placeholder="First name"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
              />
            </View>
            <View className="flex-1">
              <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                Last Name
              </Text>
              <TextInput
                value={lastName}
                onChangeText={setLastName}
                placeholder="Last name"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
              />
            </View>
          </View>

          <View className="mb-5">
            <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
              Phone Number
            </Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
            />
          </View>

          <Button title="Save Profile" loading={saving} onPress={handleSave} />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

/* ─── KYC Verification Modal ────────────────────────────────────────────── */
export const KycModal: React.FC<{
  visible: boolean;
  kycStatus: UserKycStatus | null;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}> = ({ visible, kycStatus, onClose, onSubmitted }) => {
  const { showToast } = useToast();
  const [frontUri, setFrontUri] = useState<string | null>(null);
  const [backUri, setBackUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pickDoc = async (side: "front" | "back") => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showToast("Permission needed", "Allow photo access to upload Aadhaar.", "warning");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      if (side === "front") setFrontUri(res.assets[0].uri);
      else setBackUri(res.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    if (!frontUri || !backUri) {
      showToast("Both sides required", "Upload both Aadhaar front and back.", "warning");
      return;
    }
    try {
      setSubmitting(true);
      const res = await kycService.submitAadhaar(frontUri, backUri);
      if (res.success) {
        showToast("KYC submitted", "Documents are under review.", "success");
        await onSubmitted();
        onClose();
      } else {
        showToast("Submission failed", res.error || "Could not upload documents.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const status = kycStatus?.status || "not_submitted";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-950/60 justify-end">
        <Pressable onPress={(e) => e.stopPropagation()} className="bg-white rounded-t-3xl p-5">
          <View className="flex-row items-center justify-between mb-3">
            <View>
              <Text className="text-lg font-black text-slate-900">Identity KYC</Text>
              <Text className="text-xs text-slate-500">
                Verify Aadhaar for instant bidding & bookings
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <View className="flex-row items-center gap-2 mb-4">
            <Text className="text-xs font-bold text-slate-500">Current Status:</Text>
            <Badge
              label={status.replace(/_/g, " ")}
              tone={
                status === "verified"
                  ? "success"
                  : status === "pending"
                    ? "warning"
                    : status === "rejected"
                      ? "danger"
                      : "neutral"
              }
            />
          </View>

          {kycStatus?.rejectionReason ? (
            <View className="bg-red-50 border border-red-200 rounded-2xl p-3 mb-4">
              <Text className="text-xs font-bold text-red-700">
                Reason: {kycStatus.rejectionReason}
              </Text>
            </View>
          ) : null}

          {status !== "verified" ? (
            <>
              <View className="flex-row gap-3 mb-5">
                <Pressable
                  onPress={() => void pickDoc("front")}
                  className="flex-1 h-28 bg-slate-50 border border-dashed border-slate-300 rounded-2xl items-center justify-center overflow-hidden"
                >
                  {frontUri ? (
                    <Image source={{ uri: frontUri }} className="w-full h-full" resizeMode="cover" />
                  ) : (
                    <>
                      <Ionicons name="card-outline" size={24} color="#64748B" />
                      <Text className="text-xs font-bold text-slate-600 mt-1">Aadhaar Front</Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void pickDoc("back")}
                  className="flex-1 h-28 bg-slate-50 border border-dashed border-slate-300 rounded-2xl items-center justify-center overflow-hidden"
                >
                  {backUri ? (
                    <Image source={{ uri: backUri }} className="w-full h-full" resizeMode="cover" />
                  ) : (
                    <>
                      <Ionicons name="card-outline" size={24} color="#64748B" />
                      <Text className="text-xs font-bold text-slate-600 mt-1">Aadhaar Back</Text>
                    </>
                  )}
                </Pressable>
              </View>

              <Button
                title="Submit Aadhaar KYC"
                leftIcon="shield-checkmark-outline"
                loading={submitting}
                onPress={handleSubmit}
              />
            </>
          ) : (
            <View className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 items-center">
              <Ionicons name="checkmark-circle" size={32} color="#059669" />
              <Text className="text-sm font-extrabold text-emerald-800 mt-2">
                Your identity is verified
              </Text>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};
