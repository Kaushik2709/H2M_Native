import { useState } from "react";
import { View } from "react-native";
import { AnimatedSegmentedControl } from "@/components/motion/MotionPrimitives";
import { RouteTools } from "@/components/tools/RouteTools";
import { AdminSupportSession } from "@/components/tools/AdminSupportSession";
import { AdminDocumentReview } from "@/components/tools/AdminDocumentReview";
import { DealerKycForm } from "@/components/tools/DealerKycForm";
import { accountTools, adminTools, dealerTools, marketplaceTools } from "@/components/tools/operations";
import { useAuth } from "@/contexts/AuthContext";

type Section = "marketplace" | "account" | "dealer" | "admin" | "verification" | "review" | "support";

export default function ToolsScreen() {
  const { user, isAuthenticated } = useAuth();
  const [section, setSection] = useState<Section>("marketplace");
  const isDealer = isAuthenticated && user?.userType === "dealer";
  const isAdmin = isAuthenticated && user?.userType === "admin";
  const options: { value: Section; label: string }[] = [{ value: "marketplace", label: "Market" }];
  if (isAuthenticated) options.push({ value: "account", label: "Account" });
  if (isDealer || isAdmin) options.push({ value: "dealer", label: "Dealer" });
  if (isDealer) options.push({ value: "verification", label: "KYC" });
  if (isAdmin) options.push({ value: "review", label: "Review" }, { value: "admin", label: "Admin" }, { value: "support", label: "Support" });
  const active = options.some((option) => option.value === section) ? section : "marketplace";

  return (
    <View className="flex-1 bg-[#F6F7F3]">
      <View className="w-full max-w-[800px] self-center px-[18px] pt-3">
        <AnimatedSegmentedControl options={options} value={active} onChange={setSection} />
      </View>
      {active === "support" ? <AdminSupportSession /> : active === "review" ? <AdminDocumentReview /> : active === "verification" ? <DealerKycForm /> : (
        <RouteTools key={active} tools={active === "admin" ? adminTools : active === "dealer" ? dealerTools : active === "account" ? accountTools : marketplaceTools} />
      )}
    </View>
  );
}
