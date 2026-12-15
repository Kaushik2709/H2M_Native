import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Market } from "@/constants/marketplace";
import { RouteTools } from "@/components/tools/RouteTools";
import { DealerKycForm } from "@/components/tools/DealerKycForm";
import { useLocalSearchParams, useRouter } from "expo-router";
import { InspectionProviders, InspectionQueue } from "@/components/tools/InspectionQueue";
import { DealerInsights } from "@/components/tools/DealerInsights";
import { accountTools, dealerTools, marketplaceTools, vehicleRecordTools } from "@/components/tools/operations";
import { useAuth } from "@/contexts/AuthContext";

type Section = "marketplace" | "account" | "dealer" | "admin" | "verification" | "review" | "support" | "inspections" | "providers" | "records" | "insights";

export default function ToolsScreen() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: Section; vehicleId?: string }>();
  const adminWorkspace = (section: Section) =>
    router.push({ pathname: "/admin", params: { tab: section === "support" ? "users" : undefined } });
  const [section, setSection] = useState<Section>("marketplace");
  const [vehicleId, setVehicleId] = useState(params.vehicleId);
  useEffect(() => {
    if (params.section && ["admin", "review", "support"].includes(params.section)) {
      router.replace({ pathname: "/admin", params: { tab: params.section === "support" ? "users" : undefined } });
    } else if (params.section) setSection(params.section);
  }, [params.section, router]);
  const isDealer = isAuthenticated && user?.userType === "dealer";
  const isAdmin = isAuthenticated && user?.userType === "admin";
  const options: { value: Section; label: string }[] = [{ value: "marketplace", label: "Market" }];
  if (isAuthenticated) options.push({ value: "account", label: "Account" });
  if (isDealer || isAdmin) options.push({ value: "dealer", label: "Dealer" });
  if (isDealer) options.push({ value: "verification", label: "KYC" });
  if (isDealer) options.push({ value: "insights", label: "Insights" });
  if (isDealer || isAdmin) options.push({ value: "inspections", label: "Inspections" });
  if (isAdmin) options.push({ value: "providers", label: "Inspectors" }, { value: "records", label: "Vehicle checks" });
  if (isAdmin) options.push({ value: "admin", label: "Admin workspace" });
  const active = options.some((option) => option.value === section) ? section : "marketplace";

  return (
    <View className="flex-1 bg-market-canvas">
      <View className="w-full max-w-[800px] self-center px-[18px] pt-3">
        <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, backgroundColor: Market.light, borderRadius: 16 }}>
          {options.map(({ value, label }) => {
            const selected = active === value;
            return (
              <Pressable
                key={value}
                accessibilityRole={value === "admin" ? "link" : "tab"}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (value === "admin") return adminWorkspace(value);
                  setVehicleId(undefined);
                  setSection(value);
                }}
                android_ripple={{ color: "#2463EB30" }}
                style={{
                  minHeight: 44, flexGrow: 1, flexBasis: 88, justifyContent: "center", padding: 5,
                  borderRadius: 12, backgroundColor: selected ? Market.ink : "transparent",
                }}
              >
                <Text style={{ color: selected ? Market.surface : Market.ink, textAlign: "center", fontSize: 13, fontWeight: "600" }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {active === "inspections" ? <InspectionQueue key={user?.id} admin={isAdmin} />
        : active === "providers" ? <InspectionProviders />
        : active === "records" ? <RouteTools key={active} tools={vehicleRecordTools} vehicleId={vehicleId} />
        : active === "insights" ? <DealerInsights key={user?.id} />
        : active === "verification" ? <DealerKycForm /> : (
        <RouteTools key={active} tools={active === "dealer" ? dealerTools : active === "account" ? accountTools : marketplaceTools} />
      )}
    </View>
  );
}
