import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormError, FormHeading, FormSelect, FormToggle } from "@/components/ui/WorkflowForm";
import { useToast } from "@/components/ui/ToastBanner";
import { FactorySpecs, specName, specTransmission } from "./FactorySpecs";
import { ListingPhotoEditor, RegistrationAttachment } from "./ListingMedia";
import { vehicleService, type CreateVehicleData } from "@/services/vehicle.service";
import { vehicleSpecsService } from "@/services/vehicle-specs.service";
import { pickListingFiles, photoTypes, rcTypes, releaseListingFile, uploadRegistration } from "@/services/listing-media";
import { authService } from "@/services/auth.service";
import type { ChatFile } from "@/services/chat-attachments.service";
import type { VehicleSpec } from "@/types";
import { businessGateCodes, digitsOnly, wholeNumber } from "@/utils/listing";

const fuels = ["petrol", "diesel", "electric", "hybrid", "cng"] as const;
const transmissions = ["manual", "automatic", "cvt"] as const;
const currentYear = new Date().getFullYear();
const years = Array.from({ length: currentYear - 1989 }, (_, index) => String(currentYear + 1 - index));
const none = (label: string) => ({ value: "", label });

const initialIdentity = { vehicleType: "car", brand: "", model: "", variant: "", year: String(currentYear), fuelType: "", transmission: "" };

const initialDetails = {
  variant: "", color: "", kilometersDriven: "", numberOfOwners: "1", vehicleCondition: "good",
  registrationNumber: "", registrationState: "", insuranceValidUntil: "", insuranceType: "comprehensive",
  accidentHistory: false, floodDamage: false, tyreCondition: "good", exteriorScore: "7", interiorScore: "7", engineScore: "8",
  city: "", state: "", location: "", price: "", negotiable: true, saleType: "direct",
  testDriveAvailable: true, financingAvailable: false, description: "",
};

function ListingSection({ title, children }: { title: string; children: ReactNode }) {
  return <View className="gap-3 border-t border-market-line pt-5"><FormHeading>{title}</FormHeading>{children}</View>;
}

export function SmartListingForm({ onBack, dealer }: { onBack: () => void; dealer: boolean }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [results, setResults] = useState<VehicleSpec[]>([]);
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [manual, setManual] = useState(false);
  const [manualReady, setManualReady] = useState(false);
  const [identity, setIdentity] = useState(initialIdentity);
  const [brands, setBrands] = useState<string[]>([]);
  const [spec, setSpec] = useState<VehicleSpec>();
  const [details, setDetails] = useState(initialDetails);
  const [photos, setPhotos] = useState<ChatFile[]>([]);
  const photoUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = photoUrls.current;
    return () => { urls.forEach(releaseListingFile); urls.clear(); };
  }, []);
  const [rc, setRc] = useState<{ url: string; name: string }>();
  const [uploading, setUploading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [mediaError, setMediaError] = useState("");
  const [rcError, setRcError] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<string>();
  const ready = Boolean(spec || manualReady);

  useEffect(() => {
    const text = query.trim();
    if (manual || spec || !searchOpen || text.length < 2) {
      setSearching(false);
      setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    setResults([]);
    setLookupError("");
    const timer = setTimeout(async () => {
      const response = await vehicleSpecsService.searchSpecs(text, 10);
      if (!active) return;
      setResults(response.data || []);
      setLookupError(response.success ? "" : response.error || "Could not search the catalogue.");
      setSearching(false);
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [query, searchOpen, manual, spec]);

  useEffect(() => {
    if (!manual) return;
    let active = true;
    setBrands([]);
    void vehicleSpecsService.getBrands(identity.vehicleType).then((res) => { if (active) setBrands(res.data || []); });
    return () => { active = false; };
  }, [manual, identity.vehicleType]);

  const acceptSpec = (selection: VehicleSpec, fromSearch = false) => {
    setSpec(selection);
    setQuery(specName(selection));
    setManualReady(false);
    setSearchOpen(false);
    Keyboard.dismiss();
    setDetails((previous) => ({
      ...previous,
      variant: fromSearch && selection.variants?.length === 1 ? selection.variants[0].name : selection.variant || "",
      color: selection.colors?.some((item) => item.name === previous.color) ? previous.color : "",
    }));
  };

  const chooseSpec = async (id: string) => {
    setLookingUp(true);
    setLookupError("");
    const res = await vehicleSpecsService.getSpecificationById(id);
    if (res.success && res.data) acceptSpec(res.data, true);
    else setLookupError(res.error || "Could not load this specification.");
    setLookingUp(false);
  };

  const recognize = async () => {
    if (!(identity.brand.trim() && identity.model.trim() && identity.year)) {
      setLookupError("Enter a brand, model and year.");
      return;
    }
    setLookingUp(true);
    setLookupError("");
    const res = await vehicleSpecsService.recognizeVehicle({
      ...identity, brand: identity.brand.trim(), model: identity.model.trim(), variant: identity.variant.trim() || undefined,
      year: Number(identity.year), fuelType: identity.fuelType || undefined, transmission: identity.transmission || undefined,
    });
    if (res.success && res.data?.specification?.id) acceptSpec(res.data.specification);
    else if (identity.fuelType && identity.transmission) {
      setManualReady(true);
      setLookupError("");
      setDetails((previous) => ({ ...previous, variant: identity.variant.trim(), color: "" }));
    } else setLookupError("No specification was found. Choose the fuel and transmission to continue manually.");
    setLookingUp(false);
  };

  const clear = () => {
    setSpec(undefined);
    setQuery("");
    setManual(false);
    setManualReady(false);
    setLookupError("");
  };

  const addPhotos = async () => {
    const identityVersion = authService.getIdentityVersion();
    setPicking(true);
    setMediaError("");
    try {
      const { files, errors } = await pickListingFiles(photoTypes, true, 10 - photos.length);
      if (identityVersion !== authService.getIdentityVersion()) {
        files.forEach((file) => releaseListingFile(file.uri));
        return;
      }
      files.forEach((file) => photoUrls.current.add(file.uri));
      setPhotos((previous) => [...previous, ...files]);
      setMediaError(errors.join("\n"));
    } catch {
      setMediaError("Could not open the photo picker.");
    } finally {
      setPicking(false);
    }
  };

  const addRegistration = async () => {
    const identityVersion = authService.getIdentityVersion();
    setUploading(true);
    setRcError("");
    try {
      const { files, errors } = await pickListingFiles(rcTypes, false);
      if (errors.length) setRcError(errors.join("\n"));
      const file = files[0];
      if (file) {
        try {
          if (identityVersion !== authService.getIdentityVersion()) return;
          const url = await uploadRegistration(file);
          if (identityVersion === authService.getIdentityVersion()) setRc({ url, name: file.name });
        } finally { releaseListingFile(file.uri); }
      }
    } catch (failure) {
      setRcError(failure instanceof Error ? failure.message : "Could not upload the RC.");
    } finally {
      setUploading(false);
    }
  };

  const fail = (message: string, field?: string) => {
    setError(message);
    setErrorField(field);
    showToast("Check your listing", message, "error");
  };

  const submit = async () => {
    if (submitLock.current || uploading || picking || !ready) return;
    setError("");
    setErrorField(undefined);
    const price = wholeNumber(details.price, 1, 99_999_999);
    const kilometersDriven = wholeNumber(details.kilometersDriven, 0, 2_000_000);
    if (price === undefined) return fail("Enter a whole price between ₹1 and ₹99,999,999.", "price");
    if (kilometersDriven === undefined) return fail("Enter whole kilometres between 0 and 2,000,000.", "kilometersDriven");
    if (!details.city.trim()) return fail("Enter the city.", "city");
    if (!details.state.trim()) return fail("Enter the state.", "state");
    if (!photos.length) return fail("Add at least one vehicle photo.");
    const exteriorScore = wholeNumber(details.exteriorScore, 1, 10);
    const interiorScore = wholeNumber(details.interiorScore, 1, 10);
    const engineScore = wholeNumber(details.engineScore, 1, 10);
    if ([details.exteriorScore && exteriorScore, details.interiorScore && interiorScore, details.engineScore && engineScore].includes(undefined)) {
      return fail("Condition scores must be whole numbers from 1 to 10.");
    }
    const manualTitle = [identity.year, identity.brand.trim(), identity.model.trim(), identity.variant.trim()].filter(Boolean).join(" ");
    const payload: CreateVehicleData = {
      ...details, title: spec ? specName(spec) : manualTitle,
      brand: spec?.brand || identity.brand, model: spec?.model || identity.model, year: spec?.year || Number(identity.year),
      variant: details.variant || spec?.variant, vehicleType: (spec?.vehicleType || identity.vehicleType) as CreateVehicleData["vehicleType"],
      fuelType: (spec ? spec.fuelType || spec.fuel?.type : identity.fuelType) as CreateVehicleData["fuelType"],
      transmission: (spec ? specTransmission(spec) : identity.transmission) as CreateVehicleData["transmission"],
      ...(spec ? { specId: spec.id } : { specNotFound: true }),
      price, kilometersDriven, numberOfOwners: Number(details.numberOfOwners),
      vehicleCondition: details.vehicleCondition as CreateVehicleData["vehicleCondition"],
      saleType: details.saleType as CreateVehicleData["saleType"], exteriorScore, interiorScore, engineScore, rcDocumentUrl: rc?.url,
    };

    const identityVersion = authService.getIdentityVersion();
    submitLock.current = true;
    setBusy(true);
    try {
      const created = await vehicleService.createVehicle(payload, photos);
      if (identityVersion !== authService.getIdentityVersion()) return;
      if(created.code==="dealer_only") return router.replace({pathname:"/Sell",params:{waitlist:"1"}});
      if (!created.success || !created.data?.id) return fail(created.error || "Could not create the listing.", created.field);
      const saved = created.data;
      const result = saved.listingStatus === "pending_approval" ? created : await vehicleService.submitVehicle(saved.id);
      if (identityVersion !== authService.getIdentityVersion()) return;
      if(result.code==="dealer_only") return router.replace({pathname:"/Sell",params:{waitlist:"1"}});
      const businessGate = businessGateCodes.has(result.code || "");
      const alreadyMoved = result.code === "listing_not_editable";
      if (result.success) showToast("Submitted for approval", "Your listing is private while it is under review.", "success");
      else if (businessGate) showToast("Business verification", `${result.error || "Complete business verification."} Your listing was saved privately.`, "warning");
      else showToast("Listing saved", result.error || "Your listing was saved privately.", alreadyMoved ? "info" : "warning");

      onBack();
      if (dealer) router.replace({ pathname: "/dealer", params: result.success || businessGate || alreadyMoved ? {} : { fix: saved.id } });
      else router.replace({ pathname: "/vehicles/[id]", params: { id: saved.id } });
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  const disabled = busy || uploading || picking;
  const field = (name: keyof typeof details, label: string, options: { numeric?: boolean; multiline?: boolean; placeholder?: string; hint?: string } = {}) => (
    <Input label={label} value={String(details[name])} editable={!busy} placeholder={options.placeholder}
      hint={options.hint} multiline={options.multiline} keyboardType={options.numeric ? "number-pad" : "default"}
      autoCapitalize={name === "registrationNumber" ? "characters" : undefined} error={errorField === name ? error : undefined}
      onChangeText={(text) => {
        setDetails((previous) => ({ ...previous, [name]: options.numeric ? digitsOnly(text) : name === "registrationNumber" ? text.toUpperCase() : text }));
        if (errorField === name) setErrorField(undefined);
      }} />
  );
  const select = (name: keyof typeof details, label: string, options: Parameters<typeof FormSelect>[0]["options"]) =>
    <FormSelect label={label} value={String(details[name])} options={options} enabled={!busy}
      onChange={(value) => setDetails((previous) => ({ ...previous, [name]: value }))} />;
  const toggle = (name: "accidentHistory" | "floodDamage" | "negotiable" | "testDriveAvailable" | "financingAvailable", label: string) =>
    <FormToggle label={label} value={details[name]} disabled={busy} onChange={(value) => setDetails((previous) => ({ ...previous, [name]: value }))} />;
  const manualField = (key: keyof typeof identity, label: string) =>
    <Input label={label} editable={!lookingUp} value={identity[key]} onChangeText={(text) => setIdentity((previous) => ({ ...previous, [key]: text }))} />;
  const manualSelect = (key: keyof typeof identity, label: string, options: Parameters<typeof FormSelect>[0]["options"]) =>
    <FormSelect label={label} value={identity[key]} options={options} enabled={!lookingUp}
      onChange={(value) => setIdentity((previous) => ({ ...previous, [key]: value }))} />;
  const suggestedBrands = brands.filter((brand) => brand.toLowerCase().includes(identity.brand.toLowerCase()) && brand !== identity.brand).slice(0, 6);
  const parsedPrice = wholeNumber(details.price, 1, 99_999_999);

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 bg-market-canvas">
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 780, alignSelf: "center", padding: 18, paddingBottom: 44, gap: 22 }}
      onScrollBeginDrag={() => setSearchOpen(false)}>
      <Pressable accessible={false} className="gap-2" onPress={() => { setSearchOpen(false); Keyboard.dismiss(); }}>
        <View className="self-start"><Button title="Back" variant="ghost" size="sm" disabled={busy} onPress={onBack} /></View>
        <Text accessibilityRole="header" className="text-3xl font-black text-market-ink">List a vehicle</Text>
        <Text className="text-market-muted">Buyers reach you through Hand2Mart. Your listing stays private until it is approved.</Text>
      </Pressable>
      <ListingSection title="1. Find your vehicle">
        {spec ? <FactorySpecs key={spec.id} spec={spec} onClear={() => { if (!busy) clear(); }} /> : manualReady ? <>
          <FormHeading>{[identity.year, identity.brand, identity.model, identity.variant].filter(Boolean).join(" ")}</FormHeading>
          <Text className="text-market-muted">No factory specification was found. You can list the vehicle using the details you entered. Hand2Mart can continue looking after you save.</Text>
          <Button title="Clear selection" variant="secondary" disabled={busy} onPress={clear} />
        </> : manual ? <>
          {manualSelect("vehicleType", "Vehicle type", [{ value: "car", label: "Car" }, { value: "bike", label: "Bike" }])}
          {manualField("brand", "Brand *")}
          <View className="flex-row flex-wrap gap-2">{suggestedBrands.map((brand) => <Button key={brand} title={brand} variant="secondary" size="sm"
            disabled={lookingUp} onPress={() => setIdentity((previous) => ({ ...previous, brand }))} />)}</View>
          {manualField("model", "Model *")}
          {manualField("variant", "Variant")}
          {manualSelect("year", "Year *", years)}
          {manualSelect("fuelType", "Fuel", [none("Choose fuel"), ...fuels])}
          {manualSelect("transmission", "Transmission", [none("Choose transmission"), ...transmissions])}
          <Button title="Find specs or continue manually" loading={lookingUp} onPress={() => void recognize()} />
          <Button title="Back to search" variant="ghost" disabled={lookingUp} onPress={clear} />
        </> : <>
          <Input label="Search by vehicle name, year, model or variant" value={query} editable={!lookingUp}
            onFocus={() => setSearchOpen(true)} onChangeText={(text) => { setQuery(text); setSearchOpen(true); }} />
          {searchOpen && query.trim().length >= 2 ? <View className="gap-2 rounded-xl border border-market-line bg-white p-3">
            {searching || lookingUp ? <ActivityIndicator accessibilityLabel="Searching specifications" /> : results.map((item) => <View key={item.id}
              className="flex-row items-center justify-between gap-3 border-b border-market-line pb-2">
              <View className="flex-1"><Text className="font-bold text-market-ink">{specName(item)}</Text>
                <Text className="text-market-muted capitalize">{item.vehicleType} · {item.variants?.length ?? item.variantCount ?? 0} variants</Text></View>
              <Button title="Select" accessibilityLabel={`Select ${specName(item)}`} size="sm" variant="secondary" onPress={() => void chooseSpec(item.id)} />
            </View>)}
            {!searching && !lookingUp && !results.length && !lookupError ? <Text className="text-market-muted">No matching specifications.</Text> : null}
            <Button title="Add it manually" size="sm" variant="ghost" disabled={lookingUp}
              onPress={() => { setManual(true); setSearchOpen(false); setLookupError(""); }} />
          </View> : <Button title="Add it manually" variant="secondary" disabled={lookingUp} onPress={() => setManual(true)} />}
        </>}
        <FormError>{lookupError}</FormError>
      </ListingSection>
      {ready ? <>
        <ListingSection title="2. Vehicle details">
          {spec?.variants?.length ? select("variant", "Variant", [none("Choose variant"), ...spec.variants.map((item) => ({
            value: item.name, label: item.price != null && Number.isFinite(Number(item.price)) ? `${item.name} · ₹${(Number(item.price) / 100_000).toFixed(2)} lakh` : item.name,
          }))]) : null}
          {spec?.colors?.length ? <>
            {select("color", "Color", [none("Choose color"), ...spec.colors.map((item) => ({ value: item.name, label: item.name }))])}
            {spec.colors.find((item) => item.name === details.color)?.hexCode ? <View accessibilityLabel={`${details.color} swatch`}
              style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, backgroundColor: spec.colors.find((item) => item.name === details.color)?.hexCode || undefined }} /> : null}
          </> : null}
          {field("kilometersDriven", "Kilometers driven *", { numeric: true })}
          {select("numberOfOwners", "Number of owners", ["1", "2", "3", "4", "5"])}
          {select("vehicleCondition", "Vehicle condition", [
            { value: "excellent", label: "Excellent · like new" }, { value: "good", label: "Good · well maintained" },
            { value: "fair", label: "Fair · normal wear" }, { value: "needs_work", label: "Needs work" },
          ])}
          {field("registrationNumber", "Registration number")}
          {field("registrationState", "Registration state")}
          {field("insuranceValidUntil", "Insurance valid until", { placeholder: "YYYY-MM-DD" })}
          {select("insuranceType", "Insurance type", ["comprehensive", "third_party", "expired"])}
          {toggle("accidentHistory", "Accident history")}
          {toggle("floodDamage", "Flood damage")}
          {select("tyreCondition", "Tyre condition", [
            { value: "new", label: "New · 0–10% wear" }, { value: "good", label: "Good · 10–40% wear" },
            { value: "average", label: "Average · 40–70% wear" }, { value: "worn", label: "Worn · 70%+ wear" },
          ])}
          {field("exteriorScore", "Exterior score (1–10)", { numeric: true })}
          {field("interiorScore", "Interior score (1–10)", { numeric: true })}
          {field("engineScore", "Engine score (1–10)", { numeric: true })}
        </ListingSection>
        <ListingSection title="3. Location and price">
          {field("city", "City *")}{field("state", "State *")}{field("location", "Area or locality")}
          {field("price", "Asking price in rupees *", { numeric: true, hint: parsedPrice ? `₹${(parsedPrice / 100_000).toFixed(2)} lakh` : undefined })}
          {toggle("negotiable", "Price is negotiable")}
          {select("saleType", "Sale type", [{ value: "direct", label: "Direct Sale" }, { value: "auction", label: "Auction" }])}
          {toggle("testDriveAvailable", "Test drive available")}{toggle("financingAvailable", "Financing available")}
        </ListingSection>
        <ListingSection title="4. Description">
          {field("description", "Description", { multiline: true, placeholder: "Describe the condition, modifications, service history and why you’re selling." })}
        </ListingSection>
        <ListingSection title="5. Vehicle images">
          <Text className="text-market-muted">Add 1–10 photos in JPEG, PNG or WebP, up to 5 MiB each.</Text>
          <ListingPhotoEditor photos={photos.map((item) => item.uri)} disabled={disabled} onAdd={() => void addPhotos()}
            onRemove={(index) => {
              releaseListingFile(photos[index].uri);
              photoUrls.current.delete(photos[index].uri);
              setPhotos((previous) => previous.filter((_, position) => position !== index));
            }} />
          <FormError>{mediaError}</FormError>
        </ListingSection>
        <ListingSection title="6. Registration certificate (RC)">
          <RegistrationAttachment url={rc?.url} filename={rc?.name} uploading={uploading} disabled={busy || picking} onPick={() => void addRegistration()} />
          <FormError>{rcError}</FormError>
          {!rc ? <Text className="text-market-muted">Without an RC, your listing will be saved privately. Dealers can add it later with Fix and submit.</Text> : null}
        </ListingSection>
        <FormError>{error}</FormError>
        <Button title="List Vehicle" loading={busy} disabled={disabled || !details.price || !details.city.trim() || !photos.length} onPress={() => void submit()} />
      </> : null}
      <Button title="Cancel" variant="ghost" disabled={disabled} onPress={() => { onBack(); router.replace("/"); }} />
    </ScrollView>
  </KeyboardAvoidingView>;
}
