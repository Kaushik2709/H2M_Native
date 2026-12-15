import {Ionicons} from "@expo/vector-icons";
import {Market} from "@/constants/marketplace";
import {recordsRows,shortDate} from "@/lib/vehicle-checks";
import {historyCtaFor} from "@/lib/car-history";
import {useAuth} from "@/contexts/AuthContext";
import {CarHistory} from "./CarHistory";
import { Linking, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { useToast } from "@/components/ui/ToastBanner";
import type { Vehicle, VehicleSpec } from "@/types";
import { formatINR } from "@/utils/formatters";
import { vehicleDetailLabel } from "./VehicleSpecifications";

export function VehicleRegistrationDetails({ vehicle, signIn }: { vehicle: Vehicle; signIn: () => void }) {
  const { user } = useAuth();
  const history = historyCtaFor(user, vehicle);
  const r = vehicle.registration;
  const check = r?.recordsCheck;
  const owners = r?.numberOfOwners ?? vehicle.numberOfOwners;
  const incident = (value?: boolean | null) => (value == null ? null : value ? "Reported" : "None reported");
  const rows = [
    ["Registration no.", r?.registrationNumberMasked],
    [
      "State & RTO",
      [r?.registrationState ?? vehicle.registrationState, r?.rtoCode ?? vehicle.rtoCode]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Registration year", r?.registrationYear ?? vehicle.registrationYear],
    ["Ownership", owners ? String(owners) + (["", "st", "nd", "rd"][owners] || "th") + " owner" : null],
    [
      "Insurance",
      [
        r?.insuranceType ?? vehicle.insuranceType,
        shortDate(r?.insuranceValidUntil ?? vehicle.insuranceValidUntil),
        r?.insuranceActive == null ? null : r.insuranceActive ? "Active" : "Inactive",
      ]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Accident history", incident(r?.accidentHistory ?? vehicle.accidentHistory)],
    ["Flood damage", incident(r?.floodDamage ?? vehicle.floodDamage)],
    [
      "Service history",
      r?.serviceHistoryAvailable == null ? null : r.serviceHistoryAvailable ? "Available" : "Not available",
    ],
  ];
  return (
    <View className="bg-white mx-4 mt-4 rounded-3xl p-5 gap-3 border border-market-line">
      <View className="flex-row items-center gap-2">
        <Ionicons name="document-text-outline" color={Market.primaryStrong} size={21} />
        <Text accessibilityRole="header" className="font-display text-lg text-market-ink flex-shrink">
          Registration &amp; documents
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {r?.rcStatus === "verified" && (
          <Text className="text-green-800 bg-green-50 text-xs font-bold rounded-full py-1 px-2">
            RC VERIFIED
          </Text>
        )}
        {r?.rcStatus === "mismatch" && (
          <Text className="text-amber-900 bg-amber-50 text-xs font-bold rounded-full py-1 px-2">
            RC MISMATCH
          </Text>
        )}
        {r?.rcStatus === "pending" && (
          <Text className="text-market-muted bg-market-surface2 text-xs font-bold rounded-full py-1 px-2">
            RC CHECK PENDING
          </Text>
        )}
        {r?.rcOnFile === true && (
          <Text className="text-market-accent-ink bg-market-light text-xs font-bold rounded-full py-1 px-2">
            <Ionicons name="shield-checkmark-outline" /> RC ON FILE
          </Text>
        )}
      </View>
      <View>
        {rows.map(([label, value]) =>
          value != null && value !== "" ? (
            <DetailRow
              key={label}
              label={String(label)}
              value={String(value)}
              tone={value === "None reported" ? "good" : undefined}
            />
          ) : null,
        )}
      </View>
      {check && (
        <View>
          <Text className="font-semibold text-market-ink">Vehicle records</Text>
          {recordsRows(check).map((row) => (
            <DetailRow key={row.label} {...row} />
          ))}
          <Text className="text-market-muted text-xs mt-2">
            {[check.checkedAt && "Checked on " + shortDate(check.checkedAt), check.source]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
      )}
      {history !== "hidden" && (
        <CarHistory
          id={vehicle.id}
          name={vehicle.title}
          source="car_page"
          signIn={history === "sign_in" ? signIn : undefined}
        />
      )}
      {r?.rcStatus === "verified" && (
        <Text className="text-xs text-market-muted leading-5">
          Hand2Mart checked the RC before this listing went live. Ask the dealer for copies once you are
          connected.
        </Text>
      )}
    </View>
  );
}
function DetailRow({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <View className="flex-row gap-2 py-3 border-b border-market-line">
      <Text className="flex-1 text-market-muted font-sans">{label}</Text>
      <Text
        style={{
          flex: 1.2,
          textAlign: "right",
          fontFamily: "Inter_500Medium",
          color: tone === "good" ? "#116B36" : tone === "bad" ? Market.danger : Market.ink,
        }}
      >
        {value}
      </Text>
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
