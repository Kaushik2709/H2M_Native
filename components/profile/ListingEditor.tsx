import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button } from "@/components/ui/Button";
import { bookingService } from "@/services/booking.service";
import { useToast } from "@/components/ui/ToastBanner";
import { vehicleService, type SaleChoice, type SaleHolder } from "@/services/vehicle.service";
import type { Vehicle } from "@/types";

export function ListingEditor({ vehicle, recordSale, onClose, onSaved }: {
  vehicle: Vehicle;
  recordSale: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [holders, setHolders] = useState<SaleHolder[]>([]);
  const [price, setPrice] = useState(String(vehicle.price));
  const [description, setDescription] = useState(vehicle.description || "");
  const [document, setDocument] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [documentUrl, setDocumentUrl] = useState(vehicle.rcDocumentUrl || undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editableRegistration = !recordSale && (vehicle.listingStatus === "draft" || vehicle.listingStatus === "rejected");

  const save = async (choice?: SaleChoice, bookingId?: string) => {
    const value = Number(price.trim());
    if (!Number.isFinite(value) || value <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let uploaded = documentUrl;
      if (document && !uploaded) {
        const result = await vehicleService.uploadRegistrationDocument(document);
        if (!result.success || !result.data?.url) {
          setError(result.error || "Registration document could not be uploaded.");
          return;
        }
        uploaded = result.data.url;
        setDocumentUrl(uploaded);
      }
      if (bookingId) {
        const booking = await bookingService.convertBooking(bookingId, value);
        if (!booking.success) { setError(booking.error || "Could not record the booking sale."); return; }
        await onSaved();
        onClose();
        return;
      }
      const result = recordSale ? await vehicleService.markSold(vehicle.id, value, choice) : await vehicleService.updateVehicle(vehicle.id, {
        price: value,
        description,
        rcDocumentUrl: editableRegistration ? uploaded : undefined,
      });
      if (!result.success) {
        if (result.code === "choose_buyer" && "holders" in result && Array.isArray(result.holders)) setHolders(result.holders);
        else setError(result.error || "The listing could not be updated.");
        return;
      }
      if (recordSale && result.data && typeof result.data === "object") {
        const sale = result.data as { feeWaived?: boolean; feeAmount?: number; freeSelloutsRemaining?: number };
        if (sale.feeWaived) showToast("Sale recorded", `Fee waived${sale.freeSelloutsRemaining == null ? "" : ` · ${sale.freeSelloutsRemaining} free sellouts left`}`, "success");
        else if (sale.feeAmount) showToast("Sale recorded", `Platform fee recorded: ₹${sale.feeAmount.toLocaleString("en-IN")}`, "success");
      }
      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const pickRegistration = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (!result.canceled && result.assets[0]) {
        setDocument(result.assets[0]);
        setDocumentUrl(undefined);
      }
    } catch {
      setError("The registration photo could not be opened.");
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
      <View className="flex-1 bg-slate-950/60 justify-center items-center px-4">
        <ScrollView keyboardShouldPersistTaps="handled" className="grow-0 w-full max-w-md bg-white rounded-3xl" contentContainerStyle={{ padding: 20, gap: 12 }}>
          <Text accessibilityRole="header" className="text-xl font-black text-slate-950">{recordSale ? "Record sale" : "Edit listing"}</Text>
          <Text className="text-slate-600">{vehicle.title}</Text>
          <Text className="text-sm font-bold text-slate-800">{recordSale ? "Agreed sale price (₹)" : "Asking price (₹)"}</Text>
          <TextInput accessibilityLabel={recordSale ? "Agreed sale price" : "Asking price"} keyboardType="number-pad" value={price} onChangeText={setPrice} editable={!busy} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-900" />
          {!recordSale ? (
            <TextInput accessibilityLabel="Listing description" placeholder="Listing description" multiline value={description} onChangeText={setDescription} editable={!busy} className="min-h-20 rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-900" />
          ) : (
            <Text className="text-sm text-slate-600">Recording a sale closes the listing. For a sale tied to a particular buyer booking, use the booking’s record sale action.</Text>
          )}
          {editableRegistration ? <Button title={document || documentUrl ? "Replace RC photo" : "Add RC photo"} variant="secondary" disabled={busy} onPress={() => void pickRegistration()} /> : null}
          {error ? <Text accessibilityRole="alert" className="text-red-800 bg-red-50 rounded-xl p-3">{error}</Text> : null}
          {holders.length ? <>
            <Text className="font-bold text-slate-950">Who bought the vehicle?</Text>
            {holders.map((holder) => <Button key={holder.bookingId || holder.purchaseRequestId} title={holder.buyerName} variant="secondary" disabled={busy} onPress={() => {
              if (holder.bookingId && holder.kind !== "approved_request") void save(undefined, holder.bookingId);
              else if (holder.purchaseRequestId) void save({ purchaseRequestId: holder.purchaseRequestId });
            }} />)}
            <Button title="Sold to another buyer" variant="secondary" disabled={busy} onPress={() => void save({ soldTo: "other" })} />
          </> : <Button title={recordSale ? "Confirm sale" : "Save changes"} loading={busy} onPress={() => void save()} />}
          <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} className="self-center p-2"><Text className="text-slate-700 font-bold">Cancel</Text></Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
