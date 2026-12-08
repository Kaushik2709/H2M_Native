import { Stack } from "expo-router";
import { DealerKycForm } from "@/components/tools/DealerKycForm";
import { ProtectedWorkflow } from "@/components/seller/ProtectedWorkflow";

export default function DealerKyc() {
  return <ProtectedWorkflow next="/dealer/kyc" roles={["dealer"]}>
    <Stack.Screen options={{ title: "Dealer KYC" }} />
    <DealerKycForm />
  </ProtectedWorkflow>;
}
