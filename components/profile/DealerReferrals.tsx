import {WEB_ORIGIN} from "@/constants/links";
import { useState } from "react";
import { Linking, Platform, Share, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { requestRoute } from "@/services/route-request";
import { useToast } from "@/components/ui/ToastBanner";

type Referrals = {
  code: string;
  shareUrl?: string;
  freeSelloutsRemaining: number;
  freeSelloutsEarned: number;
  referrals: { id: string; dealershipName: string; status: string }[];
};

export function DealerReferrals() {
  const { showToast } = useToast();
  const [summary, setSummary] = useState<Referrals>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    const result = await requestRoute<Referrals>({ path: "/api/dealers/me/referrals" });
    if (result.success && result.data) setSummary(result.data);
    else setError(result.error || "Could not load referrals.");
    setLoading(false);
  };

  const share = async (data: Referrals, whatsapp=false) => {
    const url = WEB_ORIGIN+`/dealer/register?ref=${encodeURIComponent(data.code)}`;
    try {
      if(whatsapp) return await Linking.openURL("https://wa.me/?text="+encodeURIComponent("Join Hand2Mart "+url));
      if (Platform.OS !== "web") await Share.share({ message: `Join Hand2Mart with my referral code ${data.code}: ${url}` });
      else if (navigator.share) await navigator.share({ title: "Join Hand2Mart", url });
      else {
        await navigator.clipboard.writeText(url);
        showToast("Referral link copied", undefined, "success");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) showToast("Could not share referral link", undefined, "warning");
    }
  };

  return (
    <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <Text accessibilityRole="header" className="text-lg font-bold text-slate-950">Dealer referrals</Text>
      {summary ? <>
        <Text selectable className="text-slate-700">Referral code {summary.code}</Text>
        <Text className="text-slate-700">{summary.freeSelloutsRemaining} free sellouts left · {summary.freeSelloutsEarned} earned</Text>
        {summary.referrals.map((referral) => <Text key={referral.id} className="text-slate-700">{referral.dealershipName} · {referral.status}</Text>)}
        <Button title="Share on WhatsApp" variant="wa" onPress={()=>void share(summary,true)}/>
        <Button title="Share invite" variant="glow" onPress={() => void share(summary)} />
      </> : null}
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      <Button title={summary ? "Refresh referrals" : "View referral activity"} loading={loading} variant="secondary" onPress={() => void load()} />
    </View>
  );
}
