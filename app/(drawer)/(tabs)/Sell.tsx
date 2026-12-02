import React, { useEffect, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { vehicleService, type CreateVehicleData } from "@/services/vehicle.service";
import { vehicleSpecsService } from "@/services/vehicle-specs.service";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastBanner";
import {
  AnimatedProgressBar,
  AnimatedSegmentedControl,
  FadeInSlide,
  ScalePressable,
} from "@/components/motion/MotionPrimitives";
import type { VehicleSpec } from "@/types";
import { formatINR } from "@/utils/formatters";
import { Shadows } from "@/constants/theme";

const DRAFT_STORAGE_KEY = "@sell_vehicle_draft_v1";
const TOTAL_STEPS = 4;

const FUEL_OPTIONS = ["petrol", "diesel", "electric", "hybrid", "cng"] as const;
const TRANSMISSION_OPTIONS = ["manual", "automatic", "cvt"] as const;
const CONDITION_OPTIONS = ["excellent", "good", "fair", "needs_work"] as const;

interface SellForm {
  vehicleType: "car" | "bike";
  title: string;
  brand: string;
  model: string;
  variant: string;
  year: string;
  fuelType: (typeof FUEL_OPTIONS)[number];
  transmission: (typeof TRANSMISSION_OPTIONS)[number];
  kilometersDriven: string;
  color: string;
  vehicleCondition: (typeof CONDITION_OPTIONS)[number];
  city: string;
  state: string;
  location: string;
  price: string;
  description: string;
  registrationNumber: string;
  negotiable: boolean;
  financingAvailable: boolean;
  testDriveAvailable: boolean;
  submitForApproval: boolean;
}

const INITIAL_FORM: SellForm = {
  vehicleType: "car",
  title: "",
  brand: "",
  model: "",
  variant: "",
  year: String(new Date().getFullYear()),
  fuelType: "petrol",
  transmission: "manual",
  kilometersDriven: "",
  color: "",
  vehicleCondition: "good",
  city: "",
  state: "",
  location: "",
  price: "",
  description: "",
  registrationNumber: "",
  negotiable: true,
  financingAvailable: false,
  testDriveAvailable: true,
  submitForApproval: true,
};

export default function SellScreen() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<SellForm>(INITIAL_FORM);
  const [images, setImages] = useState<{ id: string; uri: string }[]>([]);
  const [registrationPhoto, setRegistrationPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [registrationDocumentUrl, setRegistrationDocumentUrl] = useState<string | undefined>();
  const [aiSpec, setAiSpec] = useState<VehicleSpec | null>(null);
  const [fetchingAI, setFetchingAI] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.form) setForm((prev) => ({ ...prev, ...parsed.form }));
        }
      } catch {
        // Ignore corrupt draft
      }
    })();
  }, []);

  const updateField = <K extends keyof SellForm>(key: K, value: SellForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveDraft = async () => {
    await AsyncStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ form }));
    showToast("Draft saved", "You can resume this listing anytime.", "success");
  };

  const handleFetchAISpecs = async () => {
    if (!form.brand.trim() || !form.model.trim() || !form.year.trim()) {
      showToast("Missing details", "Enter Brand, Model, and Year first.", "warning");
      return;
    }

    try {
      setFetchingAI(true);
      const res = await vehicleSpecsService.recognizeVehicle({
        brand: form.brand.trim(),
        model: form.model.trim(),
        variant: form.variant.trim() || undefined,
        year: parseInt(form.year, 10) || new Date().getFullYear(),
        vehicleType: form.vehicleType,
        fuelType: form.fuelType,
        transmission: form.transmission,
      });

      if (res.success && res.data?.specification) {
        const spec = res.data.specification;
        setAiSpec(spec);
        setForm((prev) => ({
          ...prev,
          title:
            prev.title ||
            spec.displayName ||
            `${prev.year} ${prev.brand} ${prev.model} ${prev.variant}`.trim(),
          fuelType: (FUEL_OPTIONS.includes(spec.fuelType as any)
            ? spec.fuelType
            : prev.fuelType) as SellForm["fuelType"],
          transmission: (TRANSMISSION_OPTIONS.includes(spec.transmission as any)
            ? spec.transmission
            : prev.transmission) as SellForm["transmission"],
        }));
        showToast("AI Specs Applied", spec.displayName || "Specifications loaded.", "success");
      } else {
        showToast("AI Auto-Fill", res.error || "Could not fetch specifications.", "warning");
      }
    } finally {
      setFetchingAI(false);
    }
  };

  const pickImages = async (replaceCover = false) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      showToast("Permission needed", "Allow photo library access to upload images.", "warning");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
      allowsMultipleSelection: !replaceCover,
    });
    if (res.canceled || !res.assets?.length) return;

    if (replaceCover) {
      const uri = res.assets[0].uri;
      setImages((prev) =>
        prev.length === 0
          ? [{ id: String(Date.now()), uri }]
          : [{ id: String(Date.now()), uri }, ...prev.slice(1)]
      );
    } else {
      const additions = res.assets
        .slice(0, 10 - images.length)
        .map((a, idx) => ({ id: `${Date.now()}_${idx}`, uri: a.uri }));
      setImages((prev) => [...prev, ...additions].slice(0, 10));
    }
  };

  const validateStep = (): boolean => {
    if (step === 1) {
      if (!form.brand.trim() || !form.model.trim() || !form.year.trim()) {
        showToast("Missing details", "Brand, Model, and Year are required.", "warning");
        return false;
      }
      const yr = parseInt(form.year, 10);
      if (Number.isNaN(yr) || yr < 1980 || yr > new Date().getFullYear() + 1) {
        showToast("Invalid year", "Enter a valid manufacturing year (1980+).", "warning");
        return false;
      }
    } else if (step === 2) {
      if (!form.city.trim()) {
        showToast("Missing city", "Enter the city where the vehicle is located.", "warning");
        return false;
      }
      const p = Number(form.price.replace(/[^0-9.]/g, ""));
      if (!p || p <= 0) {
        showToast("Invalid price", "Enter a valid expected price in INR.", "warning");
        return false;
      }
    } else if (step === 3) {
      if (images.length === 0) {
        showToast("Add photos", "Please add at least 1 vehicle photo.", "warning");
        return false;
      }
    }
    return true;
  };

  const handlePublish = async () => {
    if (submitting) return;
    if (form.submitForApproval && !registrationPhoto) {
      setStep(3);
      showToast("Registration certificate required", "Add an RC photo or save the listing as a draft.", "warning");
      return;
    }
    try {
      setSubmitting(true);
      let rcUrl = registrationDocumentUrl;
      if (registrationPhoto && !rcUrl) {
        const upload = await vehicleService.uploadRegistrationDocument(registrationPhoto);
        if (!upload.success || !upload.data?.url) {
          showToast("Registration upload failed", upload.error, "error");
          return;
        }
        rcUrl = upload.data.url;
        setRegistrationDocumentUrl(rcUrl);
      }
      const yr = parseInt(form.year, 10) || new Date().getFullYear();
      const priceNum = Number(form.price.replace(/[^0-9.]/g, ""));
      const kmNum = form.kilometersDriven
        ? parseInt(form.kilometersDriven.replace(/[^0-9]/g, ""), 10)
        : undefined;

      const payload: CreateVehicleData = {
        title:
          form.title.trim() ||
          `${yr} ${form.brand.trim()} ${form.model.trim()} ${form.variant.trim()}`.trim(),
        brand: form.brand.trim(),
        model: form.model.trim(),
        variant: form.variant.trim() || undefined,
        year: yr,
        vehicleType: form.vehicleType,
        fuelType: form.fuelType,
        transmission: form.transmission,
        kilometersDriven: Number.isFinite(kmNum) ? kmNum : undefined,
        price: priceNum,
        negotiable: form.negotiable,
        location: form.location.trim() || form.city.trim(),
        city: form.city.trim(),
        state: form.state.trim() || "India",
        description: form.description.trim() || undefined,
        color: form.color.trim() || undefined,
        vehicleCondition: form.vehicleCondition,
        financingAvailable: form.financingAvailable,
        testDriveAvailable: form.testDriveAvailable,
        saleType: "direct",
        specId: aiSpec?.id,
        registrationNumber: form.registrationNumber.trim().toUpperCase() || undefined,
        rcDocumentUrl: rcUrl,
      };

      const createRes = await vehicleService.createVehicle(
        payload,
        images.map((i) => i.uri)
      );

      if (!createRes.success || !createRes.data) {
        showToast("Failed to save", createRes.error || "Could not create listing.", "error");
        return;
      }

      if (form.submitForApproval && createRes.data.id) {
        const subRes = await vehicleService.submitVehicle(createRes.data.id);
        if (!subRes.success) {
          showToast(
            "Saved as Draft",
            subRes.error || "Created listing. Complete verification from Profile to submit.",
            "info"
          );
        } else {
          showToast("Submitted for Approval", "Your listing is under review.", "success");
        }
      } else {
        showToast("Draft Listing Created", "Manage it anytime in your Profile.", "success");
      }

      await AsyncStorage.removeItem(DRAFT_STORAGE_KEY);
      setForm(INITIAL_FORM);
      setImages([]);
      setRegistrationPhoto(null);
      setRegistrationDocumentUrl(undefined);
      setAiSpec(null);
      setStep(1);
      router.push("/(drawer)/(tabs)/Profile");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <View className="flex-1 bg-[#F6F7F3] items-center justify-center">
        <Text className="text-slate-500 font-semibold">Checking session…</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthPromptCard
        eyebrow="SELL ON HAND2MART"
        title="List your vehicle in minutes"
        subtitle="Sign in to use AI spec auto-fill, upload photos, and publish directly to buyers."
      />
    );
  }

  const stepTitles = [
    { title: "Vehicle Identity", subtitle: "Enter the make, model and registration details." },
    { title: "Location & Pricing", subtitle: "Set the location, asking price and listing options." },
    { title: "Vehicle photos", subtitle: "Add clear photos of the vehicle from several angles." },
    { title: "Review your listing", subtitle: "Check your details before sending the listing for review." },
  ][step - 1];

  return (
    <View className="flex-1 bg-[#F6F7F3]">
      <ScrollView
        contentContainerStyle={{ width: "100%", maxWidth: 860, alignSelf: "center", padding: 16, paddingBottom: 112 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <FadeInSlide index={0} className="mb-5">
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-xs font-bold text-market-green">
              Step {step} of {TOTAL_STEPS}
            </Text>
            <Text className="text-xs font-bold text-slate-400">
              {Math.round((step / TOTAL_STEPS) * 100)}%
            </Text>
          </View>
          <Text accessibilityRole="header" className="text-3xl font-extrabold text-market-ink tracking-tight">{stepTitles.title}</Text>
          <Text className="text-sm text-slate-500 mt-1 mb-3">{stepTitles.subtitle}</Text>
          <AnimatedProgressBar
            percentage={(step / TOTAL_STEPS) * 100}
            height={6}
            trackColor="#E2E8F0"
            fillColor="#235943"
          />
        </FadeInSlide>

        {step === 1 ? (
          <FadeInSlide index={1} className="gap-4">
            {/* AI Banner */}
            <LinearGradient
              colors={["#112B21", "#235943"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[Shadows.lg, { borderRadius: 24, padding: 20 }]}
            >
              <View className="flex-row items-center gap-2 mb-1.5">
                <Ionicons name="sparkles" size={16} color="#FBBF24" />
                <Text className="text-[10px] font-extrabold text-amber-300 tracking-widest uppercase">
                  Vehicle specifications
                </Text>
              </View>
              <Text className="text-white text-lg font-black">
                Auto-fill factory specs
              </Text>
              <Text className="text-slate-300 text-xs mt-1 leading-5 mb-4">
                Enter the make, model and year to look up factory specifications and suggest a title.
              </Text>
              <Button
                title={fetchingAI ? "Recognizing Vehicle…" : "Look up specifications"}
                variant="secondary"
                size="sm"
                leftIcon="flash"
                loading={fetchingAI}
                onPress={handleFetchAISpecs}
              />
            </LinearGradient>

            <AnimatedSegmentedControl
              value={form.vehicleType}
              onChange={(vt) => updateField("vehicleType", vt)}
              options={[
                { value: "car", label: "Car" },
                { value: "bike", label: "Bike" },
              ]}
            />

            <View className="bg-white rounded-3xl p-4 border border-slate-100 gap-3.5" style={Shadows.sm}>
              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                  Brand *
                </Text>
                <TextInput
                  placeholder="e.g. Honda, BMW, Royal Enfield"
                  placeholderTextColor="#94A3B8"
                  value={form.brand}
                  onChangeText={(t) => updateField("brand", t)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                />
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                    Model *
                  </Text>
                  <TextInput
                    placeholder="e.g. City, Classic 350"
                    placeholderTextColor="#94A3B8"
                    value={form.model}
                    onChangeText={(t) => updateField("model", t)}
                    className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                  />
                </View>
                <View className="w-28">
                  <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                    Year *
                  </Text>
                  <TextInput
                    placeholder="2023"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    value={form.year}
                    onChangeText={(t) => updateField("year", t)}
                    className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                  />
                </View>
              </View>

              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                  Variant & Listing Title
                </Text>
                <TextInput
                  placeholder="e.g. ZX CVT (optional)"
                  placeholderTextColor="#94A3B8"
                  value={form.variant}
                  onChangeText={(t) => updateField("variant", t)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900 mb-2.5"
                />
                <TextInput
                  placeholder="Custom title (auto-generated if blank)"
                  placeholderTextColor="#94A3B8"
                  value={form.title}
                  onChangeText={(t) => updateField("title", t)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                />
              </View>

              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                    Odometer (km)
                  </Text>
                  <TextInput
                    placeholder="e.g. 24000"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    value={form.kilometersDriven}
                    onChangeText={(t) => updateField("kilometersDriven", t)}
                    className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                    Color
                  </Text>
                  <TextInput
                    placeholder="e.g. Pearl White"
                    placeholderTextColor="#94A3B8"
                    value={form.color}
                    onChangeText={(t) => updateField("color", t)}
                    className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                  />
                </View>
              </View>

              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-2">
                  Fuel Type
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {FUEL_OPTIONS.map((f) => {
                    const active = form.fuelType === f;
                    return (
                      <Pressable
                        key={f}
                        onPress={() => updateField("fuelType", f)}
                        className={`px-3.5 py-2 rounded-full border ${
                          active ? "bg-slate-900 border-slate-900" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold capitalize ${
                            active ? "text-white" : "text-slate-700"
                          }`}
                        >
                          {f}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-2">
                  Transmission
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {TRANSMISSION_OPTIONS.map((t) => {
                    const active = form.transmission === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => updateField("transmission", t)}
                        className={`px-3.5 py-2 rounded-full border ${
                          active ? "bg-slate-900 border-slate-900" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold uppercase ${
                            active ? "text-white" : "text-slate-700"
                          }`}
                        >
                          {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View>
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-2">
                  Condition
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {CONDITION_OPTIONS.map((c) => {
                    const active = form.vehicleCondition === c;
                    return (
                      <Pressable
                        key={c}
                        onPress={() => updateField("vehicleCondition", c)}
                        className={`px-3.5 py-2 rounded-full border ${
                          active ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Text
                          className={`text-xs font-bold capitalize ${
                            active ? "text-white" : "text-slate-700"
                          }`}
                        >
                          {c.replace("_", " ")}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </FadeInSlide>
        ) : null}

        {step === 2 ? (
          <FadeInSlide index={0} className="bg-white rounded-3xl p-5 border border-slate-100 gap-4" style={Shadows.sm}>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                  City *
                </Text>
                <TextInput
                  placeholder="e.g. Bengaluru"
                  placeholderTextColor="#94A3B8"
                  value={form.city}
                  onChangeText={(t) => updateField("city", t)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                />
              </View>
              <View className="flex-1">
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                  State
                </Text>
                <TextInput
                  placeholder="e.g. Karnataka"
                  placeholderTextColor="#94A3B8"
                  value={form.state}
                  onChangeText={(t) => updateField("state", t)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
                />
              </View>
            </View>

            <View>
              <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                Area / Showroom Address
              </Text>
              <TextInput
                placeholder="e.g. Indiranagar, Bengaluru"
                placeholderTextColor="#94A3B8"
                value={form.location}
                onChangeText={(t) => updateField("location", t)}
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
              />
            </View>

            <View>
              <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                Expected Price (INR) *
              </Text>
              <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-2xl px-4">
                <Text className="text-base font-black text-slate-900 mr-1.5">₹</Text>
                <TextInput
                  placeholder="850000"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  value={form.price}
                  onChangeText={(t) => updateField("price", t)}
                  className="flex-1 py-3.5 text-base font-black text-slate-900"
                />
              </View>
            </View>

            <View>
              <Text className="text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                Seller Description
              </Text>
              <TextInput
                placeholder="Service history, upgrades, reason for selling…"
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={form.description}
                onChangeText={(t) => updateField("description", t)}
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 min-h-[100px]"
              />
            </View>

            <View className="gap-3 pt-2 border-t border-slate-100">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-slate-800">Price Negotiable</Text>
                <Switch
                  value={form.negotiable}
                  onValueChange={(v) => updateField("negotiable", v)}
                />
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-slate-800">Test Drive Available</Text>
                <Switch
                  value={form.testDriveAvailable}
                  onValueChange={(v) => updateField("testDriveAvailable", v)}
                />
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-slate-800">Financing Support</Text>
                <Switch
                  value={form.financingAvailable}
                  onValueChange={(v) => updateField("financingAvailable", v)}
                />
              </View>
            </View>
          </FadeInSlide>
        ) : null}

        {step === 3 ? (
          <FadeInSlide index={0} className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.sm}>
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-extrabold text-slate-900">Vehicle Gallery</Text>
              <View className="bg-blue-50 px-3 py-1 rounded-full">
                <Text className="text-xs font-extrabold text-blue-700">{images.length}/10</Text>
              </View>
            </View>

            <View className="relative mb-3">
              <ScalePressable
                accessibilityLabel={images[0] ? "Replace cover photo" : "Add cover photo"}
                onPress={() => void pickImages(true)}
                className="h-48 bg-slate-50 border-2 border-dashed border-market-line rounded-2xl overflow-hidden items-center justify-center"
              >
                {images[0] ? (
                  <Image source={{ uri: images[0].uri }} className="w-full h-full" resizeMode="cover" />
                ) : (
                  <View className="items-center">
                    <Ionicons aria-hidden name="camera-outline" size={30} color="#235943" />
                    <Text className="text-sm font-bold text-market-muted mt-2">Add cover photo</Text>
                  </View>
                )}
              </ScalePressable>
              {images[0] ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove cover photo"
                  onPress={() => setImages((previous) => previous.slice(1))}
                  className="absolute top-2 right-2 w-11 h-11 rounded-full bg-market-forest items-center justify-center"
                >
                  <Ionicons aria-hidden name="close" size={18} color="#FFFFFF" />
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row flex-wrap gap-2.5">
              {images.slice(1).map((img) => (
                <View key={img.id} className="w-[48%] aspect-[1.4] rounded-2xl overflow-hidden">
                  <Image source={{ uri: img.uri }} className="w-full h-full" resizeMode="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove listing photo"
                    onPress={() => setImages((p) => p.filter((x) => x.id !== img.id))}
                    className="absolute top-2 right-2 w-11 h-11 rounded-full bg-market-forest items-center justify-center"
                  >
                    <Ionicons name="close" size={12} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
              {images.length < 10 ? (
                <ScalePressable
                  accessibilityLabel="Add more photos"
                  onPress={() => void pickImages(false)}
                  className="w-[48%] aspect-[1.4] rounded-2xl border border-dashed border-slate-300 bg-slate-50 items-center justify-center"
                >
                  <Ionicons name="add" size={28} color="#64748B" />
                  <Text className="text-[11px] font-bold text-slate-500 mt-1">Add Photos</Text>
                </ScalePressable>
              ) : null}
            </View>
            <View className="mt-5 pt-4 border-t border-slate-200 gap-3">
              <Text className="text-base font-extrabold text-slate-900">Registration certificate</Text>
              <Text className="text-sm text-slate-600">A clear photo of the RC is required for listing approval and is kept private.</Text>
              <TextInput accessibilityLabel="Registration number" autoCapitalize="characters" value={form.registrationNumber} onChangeText={(value) => updateField("registrationNumber", value)} placeholder="Registration number (optional)" className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
              <Button title={registrationPhoto ? "Replace RC photo" : "Add RC photo"} variant="secondary" leftIcon="document-attach-outline" onPress={async () => {
                try {
                  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
                  if (!result.canceled && result.assets[0]) {
                    setRegistrationPhoto(result.assets[0]);
                    setRegistrationDocumentUrl(undefined);
                  }
                } catch {
                  showToast("Could not choose a photo", undefined, "error");
                }
              }} />
              {registrationPhoto ? <Text className="text-sm text-emerald-800">RC photo attached</Text> : null}
            </View>
          </FadeInSlide>
        ) : null}

        {step === 4 ? (
          <FadeInSlide index={0} className="bg-white rounded-3xl p-5 border border-slate-100 gap-3" style={Shadows.sm}>
            <Text className="text-lg font-black text-slate-900 mb-1">Review Listing</Text>
            {[
              {
                label: "Vehicle",
                value:
                  form.title.trim() ||
                  `${form.year} ${form.brand} ${form.model} ${form.variant}`.trim(),
              },
              { label: "Category", value: form.vehicleType.toUpperCase() },
              {
                label: "Powertrain",
                value: `${form.fuelType.toUpperCase()} • ${form.transmission.toUpperCase()}`,
              },
              {
                label: "Odometer",
                value: form.kilometersDriven ? `${form.kilometersDriven} km` : "Not specified",
              },
              { label: "Location", value: `${form.city}${form.state ? `, ${form.state}` : ""}` },
              {
                label: "Expected Price",
                value: formatINR(Number(form.price.replace(/[^0-9.]/g, ""))),
              },
              { label: "Photos", value: `${images.length} attached` },
              { label: "Registration certificate", value: registrationPhoto ? "Attached" : "Needed for approval" },
            ].map((row) => (
              <View
                key={row.label}
                className="flex-row justify-between py-2.5 border-b border-slate-100"
              >
                <Text className="text-xs font-bold text-slate-400 uppercase">{row.label}</Text>
                <Text className="text-xs font-extrabold text-slate-900 max-w-[65%] text-right">
                  {row.value}
                </Text>
              </View>
            ))}

            <View className="flex-row items-center justify-between pt-2">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-bold text-slate-900">
                  Submit for Approval Now
                </Text>
                <Text className="text-xs text-slate-500">
                  Turn off to save privately as a draft first.
                </Text>
              </View>
              <Switch
                value={form.submitForApproval}
                onValueChange={(v) => updateField("submitForApproval", v)}
              />
            </View>
          </FadeInSlide>
        ) : null}
      </ScrollView>

      {/* Bottom Wizard Bar */}
      <View
        className="absolute bottom-0 left-0 right-0 bg-white border-t border-market-line px-4 py-3"
        style={Shadows.lg}
      >
        <View className="w-full max-w-[828px] self-center flex-row gap-3">
          <View className="flex-1">
            <Button
              title={step === 1 ? "Save Draft" : "Back"}
              variant="secondary"
              onPress={() => {
                if (step === 1) void handleSaveDraft();
                else setStep((s) => Math.max(1, s - 1));
              }}
            />
          </View>
          <View className="flex-[1.6]">
            <Button
              title={step < TOTAL_STEPS ? "Continue" : form.submitForApproval ? "Submit for review" : "Create draft"}
              variant="dark"
              loading={submitting}
              onPress={() => {
                if (!validateStep()) return;
                if (step < TOTAL_STEPS) setStep((s) => s + 1);
                else void handlePublish();
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
