import { Text, View } from "react-native";
import type { Vehicle, VehicleSpec } from "@/types";
import { formatKilometers } from "@/utils/formatters";

type Detail = readonly [label: string, value: unknown, unit?: string];

const featureLabels: Record<string, string> = {
  safety: "Safety",
  comfort: "Comfort",
  convenience: "Convenience",
  entertainment: "Entertainment & communication",
  exterior: "Exterior",
  interior: "Interior",
};

export function vehicleDetailLabel(raw: string) {
  const label = raw.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function detailValue(value: unknown, unit?: string): string | undefined {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" && !Number.isFinite(value)) return;
  if (typeof value !== "string" && typeof value !== "number") return;
  const text = String(value).trim();
  if (!text) return;
  return unit && /^\d+(\.\d+)?$/.test(text) ? `${text} ${unit}` : text;
}

function DetailGrid({ rows }: { rows: readonly Detail[] }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {rows.map(([label, value, unit]) => {
        const display = detailValue(value, unit);
        return display === undefined ? null : (
          <View key={label} className="grow basis-[44%] rounded-xl bg-slate-50 border border-slate-100 p-3">
            <Text className="text-xs font-semibold text-slate-500">{label}</Text>
            <Text className="text-sm font-bold text-slate-900 mt-1">{display}</Text>
          </View>
        );
      })}
    </View>
  );
}

function featureGroups(features: Vehicle["features"]) {
  if (Array.isArray(features)) {
    const items = features.filter((item) => typeof item === "string" && Boolean(item.trim()));
    return items.length ? [["Highlights", items]] as const : [];
  }
  if (!features) return [];

  const included: string[] = [];
  const groups: [string, string[]][] = [];
  for (const [key, value] of Object.entries(features)) {
    if (key === "source") continue;
    if (Array.isArray(value)) {
      const items = value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
      if (items.length) groups.push([featureLabels[key] || vehicleDetailLabel(key), items]);
    } else if (value === true || value === "yes" || value === "true") {
      included.push(vehicleDetailLabel(key));
    }
  }
  return included.length ? [["Included features", included] as const, ...groups] : groups;
}

function transmissionName(spec: VehicleSpec | null) {
  return typeof spec?.transmission === "string" ? spec.transmission : spec?.transmission?.type;
}

export function VehicleFacts({ vehicle }: { vehicle: Vehicle }) {
  return <DetailGrid rows={[
    ["Year", vehicle.year],
    ["Driven", vehicle.kilometersDriven == null ? null : formatKilometers(vehicle.kilometersDriven)],
    ["Fuel", vehicle.fuelType && vehicleDetailLabel(vehicle.fuelType)],
    ["Transmission", vehicle.transmission && vehicleDetailLabel(vehicle.transmission)],
    ["Number of owners", vehicle.registration?.numberOfOwners ?? vehicle.numberOfOwners],
    ["Condition", vehicle.vehicleCondition && vehicleDetailLabel(vehicle.vehicleCondition)],
    ["Color", vehicle.color],
    ["Listed by", vehicle.dealershipName || vehicle.dealer?.dealershipName || vehicle.ownerName],
  ]} />;
}

export function VehicleOverviewSpecs({ vehicle, spec }: { vehicle: Vehicle; spec: VehicleSpec | null }) {
  const airbags = spec?.safety?.airbags;
  const hasAirbagFeature = featureGroups(spec?.features).some(([, items]) =>
    items.some((item) => /\bairbags?\b/i.test(item)));
  const rows: Detail[] = [
    ["Mileage", vehicle.mileageKmpl ?? spec?.fuel?.mileageCombined, "km/l"],
    ["Tank capacity", vehicle.fuelTankCapacity ?? spec?.fuel?.tankCapacity, "L"],
    ["Seating", vehicle.seatingCapacity ?? spec?.capacity?.seating],
    ["Airbags", airbags ?? (hasAirbagFeature ? true : undefined)],
  ];
  return rows.some(([, value]) => detailValue(value) !== undefined) ? <DetailGrid rows={rows} /> : null;
}

export function VehicleSpecifications({ vehicle, spec }: { vehicle: Vehicle; spec: VehicleSpec | null }) {
  const transmission = typeof spec?.transmission === "object" ? spec.transmission : undefined;
  const engine = spec?.engine;
  const dimensions = spec?.dimensions;
  const fuel = spec?.fuel;
  const brakes = spec?.brakesAndWheels;
  const sharedTyre = brakes?.tyreSizeFront === brakes?.tyreSizeRear;
  const sections: [string, Detail[]][] = [
    ["Engine & transmission", [
      ["Engine", vehicle.engineCc ?? engine?.cc ?? engine?.displacement, "cc"],
      ["Engine type", engine?.type],
      ["Max power", engine?.maxPower],
      ["Max torque", engine?.maxTorque],
      ["Fuel type", vehicle.fuelType || spec?.fuelType || fuel?.type],
      ["Transmission", vehicle.transmission || transmissionName(spec)],
      ["Gearbox", transmission?.gearBox],
      ["Drive type", transmission?.driveType],
    ]],
    ["Fuel & performance", [
      ["Fuel tank capacity", vehicle.fuelTankCapacity ?? fuel?.tankCapacity, "L"],
      ["Mileage", vehicle.mileageKmpl ?? fuel?.mileageCombined, "km/l"],
      ["City mileage", fuel?.mileageCity, "km/l"],
      ["Highway mileage", fuel?.mileageHighway, "km/l"],
      ["Emission standard", fuel?.emissionStandard],
      ["Top speed", engine?.topSpeed, "km/h"],
      ["Acceleration", engine?.acceleration],
    ]],
    ["Dimensions & weight", [
      ["Length", dimensions?.length, "mm"],
      ["Width", dimensions?.width, "mm"],
      ["Height", dimensions?.height, "mm"],
      ["Wheelbase", dimensions?.wheelbase, "mm"],
      ["Ground clearance", vehicle.groundClearanceMm ?? dimensions?.groundClearance, "mm"],
      ["Boot space", vehicle.bootSpaceLitres ?? dimensions?.bootSpace, "L"],
      ["Kerb weight", dimensions?.kerbWeight, "kg"],
      ["Gross weight", dimensions?.grossWeight, "kg"],
      ["Seating capacity", vehicle.seatingCapacity ?? spec?.capacity?.seating],
      ["Doors", spec?.capacity?.doors],
      ["Body type", vehicle.bodyType || spec?.body?.type || spec?.bodyType],
      ["Chassis", spec?.body?.chassisType],
    ]],
    ["Brakes & wheels", [
      ["Front brakes", brakes?.frontBrake],
      ["Rear brakes", brakes?.rearBrake],
      ["Tyre size", brakes?.tyreSize ?? (sharedTyre ? brakes?.tyreSizeFront : undefined)],
      ["Front tyre size", sharedTyre ? undefined : brakes?.tyreSizeFront],
      ["Rear tyre size", sharedTyre ? undefined : brakes?.tyreSizeRear],
      ["Wheel size", brakes?.wheelSize],
    ]],
    ["Suspension & steering", [
      ["Front suspension", spec?.suspension?.front],
      ["Rear suspension", spec?.suspension?.rear],
      ["Steering", spec?.suspension?.steeringType],
      ["Turning radius", spec?.suspension?.turningRadius, "m"],
    ]],
  ];
  const catalogueFeatures = featureGroups(spec?.features);
  const listingFeatures = featureGroups(vehicle.features);

  return (
    <View className="gap-5">
      {sections.filter(([, rows]) => rows.some(([, value]) => detailValue(value) !== undefined)).map(([name, rows]) => (
        <View key={name} className="gap-2">
          <Text accessibilityRole="header" className="text-base font-extrabold text-slate-900">{name}</Text>
          <DetailGrid rows={rows} />
        </View>
      ))}
      {[{ title: "Catalogue features", groups: catalogueFeatures }, { title: "Listing features", groups: listingFeatures }]
        .filter(({ groups }) => groups.length > 0).map(({ title, groups }) => (
          <View key={title} className="gap-3">
            <Text accessibilityRole="header" className="text-base font-extrabold text-slate-900">{title}</Text>
            {groups.map(([label, items]) => (
              <View key={label} className="gap-1">
                <Text className="text-sm font-bold text-slate-700">{label}</Text>
                {[...new Set(items)].map((item) => <Text key={item} className="text-sm text-slate-700">• {item}</Text>)}
              </View>
            ))}
          </View>
        ))}
      {!catalogueFeatures.length && !listingFeatures.length ? (
        <Text className="text-sm text-slate-500">No feature list is available for this vehicle.</Text>
      ) : null}
    </View>
  );
}
