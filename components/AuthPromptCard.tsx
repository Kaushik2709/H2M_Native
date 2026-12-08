import React, { useEffect, useState } from "react";
import { Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { rememberWorkflowDestination } from "@/utils/auth-next";
import { requestRoute } from "@/services/route-request";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { NativePressable } from "@/components/ui/NativePressable";
import { AnimatedSegmentedControl, FadeInSlide, ScalePressable } from "@/components/motion/MotionPrimitives";
import { useToast } from "@/components/ui/ToastBanner";
import { Market } from "@/constants/marketplace";
import { PolicyAgreement } from "@/components/PolicyAgreement";
import { authService } from "@/services/auth.service";
import { fetchPolicies, policyVersions, readPolicies, type Policy } from "@/services/policy.service";
import { Shadows } from "@/constants/theme";

export const AuthPromptCard: React.FC<{
  eyebrow?: string;
  title: string;
  subtitle: string;
  next?: Href;
  preferDealer?: boolean;
}> = ({ eyebrow = "HAND2MART ACCOUNT", title, subtitle, next, preferDealer }) => {
  const router = useRouter();
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { signInWithGoogle, dealerLogin, dealerRegister } = useAuth();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;

  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [accountType, setAccountType] = useState<"buyer" | "dealer">(ref || preferDealer ? "dealer" : "buyer");
  const [register, setRegister] = useState(Boolean(ref));
  const [address, setAddress] = useState({ street: "", pincode: "", languages: "" });
  const [position, setPosition] = useState<{ latitude: number; longitude: number }>();
  const [locating, setLocating] = useState(false);
  const [referralStatus, setReferralStatus] = useState("");
  const [firstName, setFirstName] = useState("");
  const [dealershipName, setDealershipName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [referralCode, setReferralCode] = useState(typeof ref === "string" ? ref : "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [dealerLoading, setDealerLoading] = useState(false);
  const [dealerDetails, setDealerDetails] = useState({ lastName: "", phone: "", gstNumber: "", licenseNumber: "", description: "" });
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loadingPolicies, setLoadingPolicies] = useState(true);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPolicies().then((result) => {
      if (!active) return;
      if (result.success) setPolicies(readPolicies(result.data));
      setLoadingPolicies(false);
    });
    return () => { active = false; };
  }, []);

  const buyerMode = accountType === "buyer";
  const visiblePolicies = policies.filter(({ id }) => !buyerMode || id !== "dealer_terms");
  const policyRequired = visiblePolicies.length > 0;

  useEffect(() => { setAgreed(false); }, [accountType, register, policies]);

  const handleGoogle = async () => {
    if (loadingPolicies || (policyRequired && !agreed)) return;
    try {
      setGoogleError("");
      setGoogleLoading(true);
      await authService.rememberGooglePolicyAgreement(policyVersions(visiblePolicies));
      await rememberWorkflowDestination(next);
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

  const locateShowroom = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error("You can still enter the showroom address manually.");
      const { coords: { latitude, longitude } } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setPosition({ latitude, longitude });
    } catch (error) {
      showToast("Could not locate the showroom", error instanceof Error ? error.message : undefined, "warning");
    } finally {
      setLocating(false);
    }
  };

  const checkReferral = async () => {
    const code = referralCode.trim().replace(/[\s-]+/g, "").toUpperCase();
    if (!code) return;
    setReferralStatus("Checking referral…");
    const result = await requestRoute<{ dealershipName?: string }>({ path: `/api/referrals/${encodeURIComponent(code)}` }, false);
    setReferralStatus(result.success ? "Referral code recognized." : result.error || "Could not verify this referral code.");
  };

  const handleDealerLogin = async () => {
    if (register && (loadingPolicies || (policyRequired && !agreed))) return;
    if (!email.trim() || !password) {
      showToast("Missing details", "Enter dealer email and password.", "warning");
      return;
    }
    if (register && (!firstName.trim() || !dealershipName.trim() || !city.trim() || !state.trim() || password.length < 8)) {
      showToast("Check your details", "Enter your name, dealership, city, state and a password of at least 8 characters.", "warning");
      return;
    }
    if (register && address.pincode.trim() && !/^[1-9]\d{5}$/.test(address.pincode.trim())) {
      showToast("Check your PIN code", "Enter a six-digit Indian PIN code.", "warning");
      return;
    }
    try {
      setDealerLoading(true);
      const res = register
        ? await dealerRegister({
            ...Object.fromEntries(Object.entries(dealerDetails).map(([key, value]) => [key, value.trim() || undefined])),
            acceptedPolicies: policyRequired ? policyVersions(visiblePolicies) : undefined,
            firstName: firstName.trim(), dealershipName: dealershipName.trim(), businessAddress: { city: city.trim(), state: state.trim(), street: address.street.trim() || undefined, pincode: address.pincode.trim() || undefined, ...position }, languages: address.languages.trim() ? address.languages.split(",").map((language) => language.trim()).filter(Boolean) : undefined, email: email.trim(), password, referralCode: referralCode.trim() || undefined })
        : await dealerLogin(email, password);
      if (res.success) {
        if (!next && res.data?.user?.userType === "admin") router.replace("/admin");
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
            <AnimatedSegmentedControl value={accountType} onChange={(type) => {
              setPasswordVisible(false);
              setAccountType(type);
            }} options={[
              { value: "buyer", label: "Buyer" },
              { value: "dealer", label: "Dealer" },
            ]} />
          </View>
          {accountType === "buyer" ? (
            <>
              <Text className="text-sm text-slate-600 mt-4">Sign in with Google to browse, book and message sellers.</Text>
              <PolicyAgreement documents={visiblePolicies} checked={agreed} onChange={setAgreed} />
              <ScalePressable
                accessibilityLabel="Continue with Google"
                onPress={handleGoogle}
                disabled={googleLoading || loadingPolicies || (policyRequired && !agreed)}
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
                  {(["street", "pincode", "languages"] as const).map((key) => {
                    const label = key === "street" ? "Showroom street address" : key === "pincode" ? "Showroom PIN code" : "Languages (comma-separated)";
                    return <TextInput key={key} accessibilityLabel={label} placeholder={label} value={address[key]} onChangeText={(value) => setAddress((current) => ({ ...current, [key]: value }))} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />;
                  })}
                  <Button title={position ? "Update showroom location" : "Use current showroom location"} size="sm" variant="secondary" loading={locating} onPress={() => void locateShowroom()} />
                  {position ? <Text className="text-slate-600">Showroom coordinates added.</Text> : null}
                  <TextInput accessibilityLabel="Referral code (optional)" placeholder="Referral code (optional)" value={referralCode} onChangeText={(value) => { setReferralCode(value); setReferralStatus(""); }} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900" />
                  {referralCode.trim() ? <Button title="Verify referral code" variant="ghost" size="sm" onPress={() => void checkReferral()} /> : null}
                  {(["lastName", "phone", "gstNumber", "licenseNumber", "description"] as const).map((key) => {
                    const label = { lastName: "Last name", phone: "Phone", gstNumber: "GSTIN", licenseNumber: "Trade licence number", description: "About your dealership" }[key];
                    return <TextInput key={key} accessibilityLabel={label} placeholder={label} value={dealerDetails[key]}
                      onChangeText={(value) => setDealerDetails((current) => ({ ...current, [key]: value }))}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3" />;
                  })}
                  <PolicyAgreement documents={visiblePolicies} checked={agreed} onChange={setAgreed} />
                  {referralStatus ? <Text accessibilityLiveRegion="polite" className="text-slate-600">{referralStatus}</Text> : null}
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
              <View className="flex-row items-center rounded-2xl border border-slate-200 bg-slate-50">
                <TextInput
                  accessibilityLabel="Password"
                  placeholder="Password"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={register ? "new-password" : "current-password"}
                  secureTextEntry={!passwordVisible}
                  value={password}
                  onChangeText={setPassword}
                  className="min-w-0 flex-1 py-3.5 pl-4 pr-1 text-sm text-slate-900"
                />
                <NativePressable
                  accessibilityRole="button"
                  accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
                  onPress={() => setPasswordVisible((visible) => !visible)}
                  style={({ pressed }) => ({
                    width: 48,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: pressed ? Market.light : "transparent",
                  })}
                >
                  <Ionicons name={passwordVisible ? "eye-off-outline" : "eye-outline"} size={20} color={Market.muted} aria-hidden />
                </NativePressable>
              </View>
              <Button
                title={register ? "Create dealer account" : "Sign in as dealer"}
                variant="primary"
                loading={dealerLoading}
                disabled={register && (loadingPolicies || (policyRequired && !agreed))}
                onPress={handleDealerLogin}
              />
              <Button title={register ? "I already have an account" : "Register a dealership"} variant="ghost" size="sm" onPress={() => {
                setPasswordVisible(false);
                setRegister((current) => !current);
              }} />

            </View>
          )}
        </View>
      </FadeInSlide>
    </ScrollView>
  );
};
