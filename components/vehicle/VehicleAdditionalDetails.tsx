import { Linking, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { useToast } from "@/components/ui/ToastBanner";
import type { Vehicle, VehicleSpec } from "@/types";
import { formatINR } from "@/utils/formatters";
import { vehicleDetailLabel } from "./VehicleSpecifications";

const yesNo = (value?: boolean | null) => value == null ? null : value ? "Yes" : "No";

export function VehicleRegistrationDetails({ vehicle }: { vehicle: Vehicle }) {
  const r = vehicle.registration;
  const check = r?.recordsCheck;
  const registration = [
    ["Registration number", r?.registrationNumberMasked],
    ["RC status", r?.rcStatus],
    ["RC on file", yesNo(r?.rcOnFile)],
    ["Registration state and RTO", [r?.registrationState ?? vehicle.registrationState, r?.rtoCode ?? vehicle.rtoCode].filter(Boolean).join(" · ")],
    ["Registration year", r?.registrationYear ?? vehicle.registrationYear],
    ["Owners", r?.numberOfOwners ?? vehicle.numberOfOwners],
    ["Insurance", [r?.insuranceType ?? vehicle.insuranceType, (r?.insuranceValidUntil ?? vehicle.insuranceValidUntil)?.slice(0, 10)].filter(Boolean).join(" · ")],
    ["Previous accident reported", yesNo(r?.accidentHistory ?? vehicle.accidentHistory)],
    ["Flood damage reported", yesNo(r?.floodDamage ?? vehicle.floodDamage)],
    ["Service records available", yesNo(r?.serviceHistoryAvailable)],
  ].filter(([, value]) => value != null && value !== "");
  const records = [
    ["RC status", check?.rcStatus],
    ["Owners", check?.ownerCount],
    ["Loan status", check?.hypothecation === "unknown" ? null : check?.hypothecation],
    ["Pending challans", check?.pendingChallans],
    ["Blacklisted", yesNo(check?.blacklisted)],
    ["Insurance until", check?.insuranceValidUntil],
    ["PUC until", check?.pucValidUntil],
    ["Fitness until", check?.fitnessValidUntil],
  ].filter(([, value]) => value != null && value !== "");
  if (!registration.length && !records.length) return null;
  return (
    <View className="bg-white mx-4 mt-4 rounded-2xl p-4 gap-2 border border-slate-100">
      <Text accessibilityRole="header" className="text-lg font-bold">Registration and documents</Text>
      {registration.map(([label, value]) => <DetailRow key={label} label={String(label)} value={String(value)} />)}
      {r?.rcStatus === "verified" ? (
        <Text className="text-sm text-slate-600">Ask the dealer for copies of the verified registration documents.</Text>
      ) : null}
      {records.length ? (
        <>
          <Text className="font-bold mt-2">Vehicle record check</Text>
          {check?.source || check?.checkedAt ? (
            <Text>{[check.source, check.checkedAt?.slice(0, 10)].filter(Boolean).join(" · ")}</Text>
          ) : null}
          {records.map(([label, value]) => <DetailRow key={label} label={String(label)} value={String(value)} />)}
        </>
      ) : null}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-4">
      <Text className="flex-1 text-sm text-slate-600">{label}</Text>
      <Text className="flex-1 text-sm font-semibold text-slate-900 text-right">{value}</Text>
    </View>
  );
}

export function VehicleVariants({ vehicle, spec }: { vehicle: Vehicle; spec: VehicleSpec | null }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-base font-extrabold text-slate-900">{vehicle.brand} {vehicle.model} variants</Text>
      {spec?.variants?.length ? spec.variants.map((variant, index) => {
        const price = Number(variant.price);
        const details = [variant.fuelType, variant.transmission]
          .filter((value): value is string => Boolean(value)).map(vehicleDetailLabel);
        return (
          <View key={`${variant.name}-${index}`} className="border-b border-slate-100 pb-2 gap-1">
            <Text className="font-semibold text-slate-900">{variant.name}</Text>
            {details.length ? <Text className="text-sm text-slate-600">{details.join(" · ")}</Text> : null}
            <Text className="text-sm text-slate-600">{Number.isFinite(price) && price > 0 ? `Ex-showroom ${formatINR(price)}` : "Price on request"}</Text>
          </View>
        );
      }) : <Text className="text-sm text-slate-600">Model variant information is unavailable.</Text>}
    </View>
  );
}

export function VehicleColors({ vehicle, spec }: { vehicle: Vehicle; spec: VehicleSpec | null }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-base font-extrabold text-slate-900">Model colors</Text>
      {vehicle.color ? <Text className="text-sm text-slate-700">Listing color · {vehicle.color}</Text> : null}
      {spec?.colors?.length ? (
        <View className="flex-row flex-wrap gap-3">
          {spec.colors.map((color, index) => (
            <View key={`${color.name}-${index}`} className="flex-row items-center gap-1.5">
              {color.hexCode && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.hexCode) ? (
                <View className="w-5 h-5 rounded-full border border-slate-300" style={{ backgroundColor: color.hexCode }} />
              ) : null}
              <Text className="text-sm text-slate-700">{color.name}</Text>
            </View>
          ))}
        </View>
      ) : <Text className="text-sm text-slate-600">Catalogue color options are unavailable.</Text>}
    </View>
  );
}

export function VehicleImages({ vehicle }: { vehicle: Vehicle }) {
  const images = vehicle.images?.filter((image) => typeof image === "string" && image.trim()) ?? [];
  if (!images.length) return <Text className="text-sm text-slate-600">No photos have been uploaded for this listing.</Text>;
  return (
    <View className="flex-row flex-wrap gap-2">
      {images.map((image, index) => (
        <ListingPhoto key={`${image}-${index}`} uri={image.trim()} label={`${vehicle.title}, photo ${index + 1}`} contentFit="contain"
          style={{ flexBasis: "46%", flexGrow: 1, maxWidth: 460, aspectRatio: 1.45, borderRadius: 12 }} />
      ))}
    </View>
  );
}

export function VehicleVideos({ vehicle }: { vehicle: Vehicle }) {
  const { showToast } = useToast();
  const media = [["Watch vehicle video", vehicle.videoUrl], ["Open virtual tour", vehicle.virtualTourUrl]] as const;
  const available = media.filter(([, url]) => typeof url === "string" && /^https:\/\//i.test(url));
  return (
    <View className="gap-3">
      {available.length ? available.map(([title, url]) => (
        <Button key={title} title={title} variant="secondary" onPress={() => {
          if (url) void Linking.openURL(url).catch(() => showToast("Could not open the listing media", undefined, "warning"));
        }} />
      )) : <Text className="text-sm text-slate-600">No videos have been uploaded for this listing.</Text>}
    </View>
  );
}
