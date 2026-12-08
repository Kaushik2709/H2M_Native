import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { AnimatedSegmentedControl } from "@/components/motion/MotionPrimitives";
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
    <View className="flex-1 bg-[#F6F7F3]">
      <View className="w-full max-w-[800px] self-center px-[18px] pt-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <AnimatedSegmentedControl options={options} value={active} onChange={(value) => { if (value === "admin") adminWorkspace(value); else { setVehicleId(undefined); setSection(value); } }} />
        </ScrollView>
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
