import React, { useState } from "react";
import { Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { AnimatedSegmentedControl, FadeInSlide, ScalePressable } from "@/components/motion/MotionPrimitives";
import { useToast } from "@/components/ui/ToastBanner";
import { Market } from "@/constants/marketplace";
import { Shadows } from "@/constants/theme";

export const AuthPromptCard: React.FC<{
  eyebrow?: string;
  title: string;
  subtitle: string;
}> = ({ eyebrow = "HAND2MART ACCOUNT", title, subtitle }) => {
  const { signInWithGoogle, dealerLogin, dealerRegister } = useAuth();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;

  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [accountType, setAccountType] = useState<"buyer" | "dealer">("buyer");
  const [register, setRegister] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [dealershipName, setDealershipName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dealerLoading, setDealerLoading] = useState(false);

  const handleGoogle = async () => {
    try {
      setGoogleError("");
      setGoogleLoading(true);
      const res = await signInWithGoogle();
      if (!res.success && res.error && !res.error.includes("Redirecting")) {
        setGoogleError(res.error);
      }
    } catch {
      setGoogleError("Couldn’t open Google sign-in. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDealerLogin = async () => {
    if (!email.trim() || !password) {
      showToast("Missing details", "Enter dealer email and password.", "warning");
      return;
    }
    if (register && (!firstName.trim() || !dealershipName.trim() || !city.trim() || !state.trim() || password.length < 8)) {
      showToast("Check your details", "Enter your name, dealership, city, state and a password of at least 8 characters.", "warning");
      return;
    }
    try {
      setDealerLoading(true);
      const res = register
        ? await dealerRegister({ firstName: firstName.trim(), dealershipName: dealershipName.trim(), businessAddress: { city: city.trim(), state: state.trim() }, email: email.trim(), password, referralCode: referralCode.trim() || undefined })
        : await dealerLogin(email, password);
      if (res.success) {
        showToast(register ? "Dealer account created" : "Welcome back", undefined, "success");
      } else {
        showToast(register ? "Could not create account" : "Login failed", res.error || "Check your details and try again.", "error");
      }
    } finally {
      setDealerLoading(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-[#F6F7F3]"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerClassName={mobile ? "w-full max-w-[550px] self-center px-4 py-4" : "grow justify-center w-full max-w-[550px] self-center px-5 py-6"}
    >
      <FadeInSlide index={0}>
        <View
          className={mobile ? "bg-white rounded-2xl p-4 border border-market-line" : "bg-white rounded-2xl p-6 border border-market-line"}
          style={mobile ? undefined : Shadows.lg}
        >
          <LinearGradient
            colors={["#112B21", "#235943"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: mobile ? 42 : 56,
              height: mobile ? 42 : 56,
              borderRadius: mobile ? 12 : 18,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: mobile ? 10 : 18,
            }}
          >
            <Ionicons name="shield-checkmark" allowFontScaling={false} size={mobile ? 22 : 28} color="#FFFFFF" />
          </LinearGradient>

          <Text className="text-xs font-bold text-market-green">
            {eyebrow}
          </Text>
          <Text accessibilityRole="header" className={mobile ? "text-2xl font-extrabold text-market-ink tracking-tight mt-1.5" : "text-3xl font-extrabold text-market-ink tracking-tight mt-1.5"}>{title}</Text>
          <Text className="text-sm text-market-muted mt-2 leading-5">{subtitle}</Text>

          <View className="mt-5">
            <AnimatedSegmentedControl value={accountType} onChange={setAccountType} options={[
              { value: "buyer", label: "Buyer" },
              { value: "dealer", label: "Dealer" },
            ]} />
          </View>
          {accountType === "buyer" ? (
            <>
              <Text className="text-sm text-slate-600 mt-4">Sign in with Google to browse, book and message sellers.</Text>
              <ScalePressable
                accessibilityLabel="Continue with Google"
                onPress={handleGoogle}
                disabled={googleLoading}
                className="mt-4 bg-market-forest rounded-2xl py-4 px-5 flex-row items-center justify-center gap-3"
                style={Shadows.md}
              >
                <Ionicons name="logo-google" size={18} color="#FFFFFF" />
                <Text className="text-white font-bold text-sm tracking-wide">{googleLoading ? "Connecting…" : "Continue with Google"}</Text>
              </ScalePressable>
              {googleError ? <Text accessibilityLiveRegion="polite" className="mt-3 text-sm text-red-700">{googleError}</Text> : null}
            </>
          ) : (
            <View className="mt-4 gap-3">
              <Text className="text-sm text-slate-600">Use your dealership email and password.</Text>
              {register ? (
                <>
                  <TextInput accessibilityLabel="First name" placeholder="First name" value={firstName} onChangeText={setFirstName} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                  <TextInput accessibilityLabel="Dealership name" placeholder="Dealership name" value={dealershipName} onChangeText={setDealershipName} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                  <TextInput accessibilityLabel="Dealership city" placeholder="Dealership city" autoCapitalize="words" value={city} onChangeText={setCity} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                  <TextInput accessibilityLabel="Dealership state" placeholder="Dealership state" autoCapitalize="words" value={state} onChangeText={setState} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                  <TextInput accessibilityLabel="Referral code (optional)" placeholder="Referral code (optional)" value={referralCode} onChangeText={setReferralCode} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                </>
              ) : null}
              <TextInput
                accessibilityLabel="Dealer email"
                placeholder="Dealer email"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 text-sm text-slate-900"
              />
              <TextInput
                accessibilityLabel="Password"
                placeholder="Password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 text-sm text-slate-900"
              />
              <Button
                title={register ? "Create dealer account" : "Sign in as dealer"}
                variant="primary"
                loading={dealerLoading}
                onPress={handleDealerLogin}
              />
              <Button title={register ? "I already have an account" : "Register a dealership"} variant="ghost" size="sm" onPress={() => setRegister(!register)} />

            </View>
          )}
        </View>
      </FadeInSlide>
    </ScrollView>
  );
};
