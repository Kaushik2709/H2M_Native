import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormError, FormToggle, WorkflowDialog } from "@/components/ui/WorkflowForm";
import { useToast } from "@/components/ui/ToastBanner";
import { ListingPhotoEditor, RegistrationAttachment } from "@/components/seller/ListingMedia";
import { authService } from "@/services/auth.service";
import { vehicleService } from "@/services/vehicle.service";
import { pickListingFiles, photoTypes, rcTypes, releaseListingFile, uploadRegistration } from "@/services/listing-media";
import { uploadChatFile } from "@/services/chat-attachments.service";
import type { UserKycStatus, Vehicle } from "@/types";
import { businessGateCodes, digitsOnly, wholeNumber } from "@/utils/listing";

function listingFields(vehicle: Vehicle) {
  return {
    price: String(vehicle.price), kilometersDriven: vehicle.kilometersDriven?.toString() ?? "", description: vehicle.description || "",
    negotiable: vehicle.negotiable ?? true, city: vehicle.city || "", registrationNumber: vehicle.registrationNumber || "",
    rcDocumentUrl: vehicle.rcDocumentUrl || undefined, images: vehicle.images || [],
  };
}

export function ListingEditor({ id, verification, onClose, onSaved, onVerify }: {
  id: string; verification?: UserKycStatus["status"]; onClose: () => void; onSaved: () => Promise<void>; onVerify: () => void;
}) {
  const { showToast } = useToast();
  const [vehicle, setVehicle] = useState<Vehicle>();
  const [form, setForm] = useState<ReturnType<typeof listingFields>>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [fileName, setFileName] = useState<string>();
  const [error, setError] = useState("");
  const [gate, setGate] = useState<{ code: string; status?: UserKycStatus["status"] }>();
  const locked = useRef(false);
  const serverGate = gate?.status === verification ? gate?.code : undefined;
  const status = vehicle?.listingStatus || (vehicle?.isActive ? "live" : "draft");
  const isPrivate = Boolean(vehicle && (status === "draft" || status === "rejected"));
  const sold = vehicle?.saleStatus === "sold";

  useEffect(() => {
    let current = true;
    void vehicleService.getVehicleById(id, true).then((result) => {
      if (!current) return;
      if (!result.success || !result.data) setError(result.error || "Could not load the listing.");
      else {
        setVehicle(result.data);
        setForm(listingFields(result.data));
      }
    });
    return () => { current = false; };
  }, [id, attempt]);

  function set<K extends keyof ReturnType<typeof listingFields>>(key: K, value: ReturnType<typeof listingFields>[K]) {
    setForm((previous) => previous && { ...previous, [key]: value });
  }

  const addPhotos = async () => {
    if (!form) return;
    const identity = authService.getIdentityVersion();
    setError("");
    setPicking(true);
    try {
      const { files, errors } = await pickListingFiles(photoTypes, true, 10 - form.images.length);
      try {
        for (const file of files) {
          if (identity !== authService.getIdentityVersion()) return;
          const result = await uploadChatFile(file, "image");
          if (identity !== authService.getIdentityVersion()) return;
          if (result.success && result.data?.url) {
            const url = result.data.url;
            setForm((current) => current && { ...current, images: [...current.images, url] });
          } else errors.push(`${file.name}: ${result.error || "Upload failed."}`);
        }
        setError(errors.join("\n"));
      } finally { files.forEach((file) => releaseListingFile(file.uri)); }
    } catch {
      setError("Could not open the photo picker.");
    } finally { setPicking(false); }
  };

  const pickRc = async () => {
    const identity = authService.getIdentityVersion();
    setError("");
    setUploading(true);
    try {
      const { files, errors } = await pickListingFiles(rcTypes, false);
      if (errors.length) setError(errors.join("\n"));
      const file = files[0];
      if (file) {
        try {
          if (identity !== authService.getIdentityVersion()) return;
          const url = await uploadRegistration(file);
          if (identity !== authService.getIdentityVersion()) return;
          set("rcDocumentUrl", url);
          setFileName(file.name);
        } finally { releaseListingFile(file.uri); }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not upload the RC.");
    } finally { setUploading(false); }
  };

  const save = async (submit: boolean) => {
    if (!form || !vehicle || sold || locked.current || uploading || picking) return;
    if (submit && verification === "pending") return;
    const original = listingFields(vehicle);
    const price = wholeNumber(form.price, 1, 99_999_999);
    const kilometersDriven = wholeNumber(form.kilometersDriven, 0, 2_000_000);
    if (price === undefined) return setError("Enter a whole price between ₹1 and ₹99,999,999.");
    if (form.kilometersDriven !== original.kilometersDriven && kilometersDriven === undefined) return setError("Enter whole kilometres between 0 and 2,000,000.");
    if (isPrivate && !form.city.trim()) return setError("Enter the city.");
    const updates: Parameters<typeof vehicleService.updateVehicle>[1] = {};
    if (price !== Number(original.price)) updates.price = price;
    if (form.kilometersDriven !== original.kilometersDriven && kilometersDriven !== Number(original.kilometersDriven || NaN)) updates.kilometersDriven = kilometersDriven;
    if (form.description.trim() !== original.description.trim()) updates.description = form.description.trim();
    if (form.negotiable !== original.negotiable) updates.negotiable = form.negotiable;
    if (isPrivate) {
      if (form.city.trim() !== original.city.trim()) updates.city = form.city.trim();
      if (form.registrationNumber.trim() !== original.registrationNumber.trim()) updates.registrationNumber = form.registrationNumber.trim() || null;
      if (form.rcDocumentUrl !== original.rcDocumentUrl) updates.rcDocumentUrl = form.rcDocumentUrl;
      if (form.images.length !== original.images.length || form.images.some((url, index) => url !== original.images[index])) updates.images = form.images;
    }
    const identity = authService.getIdentityVersion();
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      if (Object.keys(updates).length) {
        const result = await vehicleService.updateVehicle(id, updates);
        if (identity !== authService.getIdentityVersion()) return;
        if (!result.success || !result.data) {
          if (result.code === "listing_live_identity") {
            const latest = await vehicleService.getVehicleById(id, true);
            if (latest.success && latest.data) {
              setVehicle(latest.data);
              setForm({ ...listingFields(latest.data), price: form.price, kilometersDriven: form.kilometersDriven, description: form.description, negotiable: form.negotiable });
            }
          }
          setError(result.error || "Could not save the listing.");
          return;
        }
        setVehicle({ ...vehicle, ...result.data, registrationNumber: updates.registrationNumber === undefined ? vehicle.registrationNumber : updates.registrationNumber });
      }
      if (submit) {
        const result = await vehicleService.submitVehicle(id);
        if (identity !== authService.getIdentityVersion()) return;
        if (!result.success) {
          setError(result.error || "Could not submit this listing.");
          if (businessGateCodes.has(result.code || "")) {
            if (result.code) setGate({ code: result.code, status: verification });
            await onSaved();
          }
          return;
        }
      }
      showToast(submit ? "Submitted for approval" : "Listing updated", undefined, "success");
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  const disabled = busy || uploading || picking;
  const canVerify = serverGate === "trade_details_required" || serverGate === "trade_verification_rejected" || verification === "not_submitted" || verification === "rejected";
  return <WorkflowDialog title={isPrivate ? "Fix and submit" : "Edit listing"} busy={disabled} onClose={onClose}>
    {form && vehicle ? <>
      <Text className="font-semibold text-market-muted">{vehicle.title}</Text>
      {vehicle.rejectionReason ? <FormError>{vehicle.rejectionReason}</FormError> : null}
      {sold ? <FormError>This vehicle is sold and its listing is locked.</FormError> : <>
        <Input label="Asking price (₹)" keyboardType="number-pad" value={form.price} onChangeText={(text) => set("price", digitsOnly(text))} editable={!disabled} />
        <Input label="Kilometers driven" keyboardType="number-pad" value={form.kilometersDriven} onChangeText={(text) => set("kilometersDriven", digitsOnly(text))} editable={!disabled} />
        <Input label="Listing description" multiline value={form.description} onChangeText={(text) => set("description", text)} editable={!disabled} />
        <FormToggle label="Price is negotiable" value={form.negotiable} onChange={(value) => set("negotiable", value)} disabled={disabled} />
        {isPrivate ? <>
          <Input label="City" value={form.city} onChangeText={(text) => set("city", text)} editable={!disabled} />
          <Input label="Registration number" value={form.registrationNumber} autoCapitalize="characters"
            onChangeText={(text) => set("registrationNumber", text.toUpperCase())} editable={!disabled} />
          <ListingPhotoEditor photos={form.images} disabled={disabled} onAdd={() => void addPhotos()}
            onRemove={(index) => set("images", form.images.filter((_, position) => position !== index))} />
          <RegistrationAttachment url={form.rcDocumentUrl} filename={fileName} uploading={uploading}
            disabled={busy || picking} onPick={() => void pickRc()} />
        </> : null}
        <FormError>{error}</FormError>
        <Button title="Save changes" variant="secondary" loading={busy} disabled={disabled} onPress={() => void save(false)} />
        {isPrivate ? canVerify ? <Button title="Verify business to submit" disabled={disabled} onPress={onVerify} /> :
          <Button title={verification === "pending" || serverGate === "trade_verification_pending" ? "Waiting for business verification" : "Save and submit"}
            loading={busy} disabled={disabled || verification === "pending" || serverGate === "trade_verification_pending"} onPress={() => void save(true)} /> : null}
      </>}
    </> : error ? <><FormError>{error}</FormError><Button title="Retry" variant="secondary" onPress={() => { setError(""); setAttempt((n) => n + 1); }} /></> :
      <ActivityIndicator accessibilityLabel="Loading listing" />}
  </WorkflowDialog>;
}
