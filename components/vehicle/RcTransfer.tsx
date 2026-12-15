import { useEffect, useRef, useState } from "react";
import { View, Text, Linking } from "react-native";
import { Button } from "@/components/ui/Button";
import { Sheet, CheckRow } from "@/components/ui/Sheet";
import { AnimatedProgressBar } from "@/components/motion/MotionPrimitives";
import { Market } from "@/constants/marketplace";
import { useToast } from "@/components/ui/ToastBanner";
import { agreedOnText, RC_TERMS_REQUIRED, RC_TERMS_SUMMARY, rcTermsError } from "@/lib/rc-transfer-terms";
import {
  progressPercent,
  progressText,
  statusLabel,
  canAskForRcTransfer,
  showRcTransfer,
} from "@/lib/rc-transfer";
import {
  acceptPolicies,
  fetchPolicies,
  readPolicies,
  policyUrl,
  type Policy,
} from "@/services/policy.service";
import { purchaseRequestService } from "@/services/purchase-request.service";
import type { ApiResponse, PurchaseRequest } from "@/types";

function RcTerms({ resolve }: { resolve: (accepted: boolean) => void }) {
  const [doc, setDoc] = useState<Policy>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void fetchPolicies().then((result) => {
      if (!active) return;
      const terms = readPolicies(result.data).find((item) => item.id === "rc_transfer");
      setDoc(terms);
      if (!terms) setError("Could not load the current terms.");
    });
    return () => {
      active = false;
    };
  }, [attempt]);
  async function agree() {
    if (!doc || busy) return;
    setBusy(true);
    const result = await acceptPolicies([doc], "rc_transfer");
    setBusy(false);
    if (result.success) return resolve(true);
    if (result.code === "policy_version_changed") {
      setDoc(undefined);
      setAttempt((v) => v + 1);
    }
    setError(rcTermsError(result));
  }
  return (
    <Sheet
      title="RC transfer by Hand2Mart"
      icon="document-text-outline"
      onClose={busy ? undefined : () => resolve(false)}
    >
      <Text className="text-market-muted leading-6 font-sans">{RC_TERMS_SUMMARY.intro}</Text>
      {RC_TERMS_SUMMARY.points.map((point) => (
        <Text key={point} className="text-market-muted leading-6 font-sans pl-2">
          • {point}
        </Text>
      ))}
      <Button
        title="Read the full terms"
        variant="ghost"
        onPress={() =>
          Linking.openURL(policyUrl("rc_transfer")).catch(() => setError("Could not open the terms."))
        }
      />
      {!!error && (
        <Text accessibilityRole="alert" className="text-red-800">
          {error}
        </Text>
      )}
      {!doc && error ? (
        <Button
          title="Retry"
          onPress={() => {
            setError("");
            setAttempt((v) => v + 1);
          }}
        />
      ) : (
        <Button title="I agree" loading={busy} disabled={!doc} onPress={agree} />
      )}
      <Button title="Decline" variant="outline" disabled={busy} onPress={() => resolve(false)} />
    </Sheet>
  );
}

export function useRcTransfer() {
  const [checked, setChecked] = useState(false);
  const [agreed, setAgreed] = useState<Date>();
  const [open, setOpen] = useState(false);
  // A stale version should retry the transfer only, never the completed booking.
  const pending = useRef<((answer: boolean) => void) | undefined>(undefined);
  useEffect(
    () => () => {
      pending.current?.(false);
    },
    [],
  );
  function ask() {
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setOpen(true);
    });
  }
  function complete(answer: boolean) {
    setOpen(false);
    setChecked(answer);
    setAgreed(answer ? new Date() : undefined);
    pending.current?.(answer);
    pending.current = undefined;
  }
  async function run(request: () => Promise<ApiResponse<PurchaseRequest>>) {
    const result = await request();
    if (result.code !== RC_TERMS_REQUIRED) return result;
    if (await ask()) return request();
    return { success: false, error: "RC transfer declined." };
  }
  const optIn = (
    <View className="border border-market-line rounded-2xl p-3">
      <CheckRow
        square
        checked={checked}
        onChange={(next) => {
          if (next && !agreed) void ask();
          else setChecked(next);
        }}
        label="Let Hand2Mart handle the RC transfer"
        detail={
          "We collect the documents, file Forms 29 and 30 with the RTO, and move the RC and insurance to your name. RTO fees are charged by the government." +
          (agreed ? " " + agreedOnText(agreed) : "")
        }
      />
    </View>
  );
  return { checked, ask, run, optIn, terms: open ? <RcTerms resolve={complete} /> : null };
}

export function RcTransferProgress({
  request,
  incoming,
  refresh,
}: {
  request: PurchaseRequest;
  incoming: boolean;
  refresh: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const rc = useRcTransfer();
  const { showToast } = useToast();
  async function start() {
    if (busy || !(await rc.ask())) return;
    setBusy(true);
    const result = await rc.run(() => purchaseRequestService.requestRcTransfer(request.id));
    if (result.success) await refresh();
    else showToast("RC transfer", result.error, "warning");
    setBusy(false);
  }
  if (!showRcTransfer(request))
    return !incoming && canAskForRcTransfer(request) ? (
      <View className="mt-3">
        <Button
          title="Let Hand2Mart handle it"
          accessibilityLabel="Let Hand2Mart handle the RC transfer"
          variant="outline"
          leftIcon="document-text-outline"
          loading={busy}
          onPress={start}
        />
        {rc.terms}
      </View>
    ) : null;
  const transfer = request.rcTransfer;
  return (
    <View className="bg-market-surface2 p-3 mt-3 rounded-2xl gap-2">
      <View className="flex-row justify-between">
        <Text className="font-bold">RC transfer</Text>
        <Text className="text-market-primary-strong">{statusLabel(transfer.status)}</Text>
      </View>
      <AnimatedProgressBar percentage={progressPercent(transfer)} fillColor={Market.primary} />
      <Text>{progressText(transfer)}</Text>
      {!!transfer.rtoApplicationNumber && (
        <Text selectable>RTO application {transfer.rtoApplicationNumber}</Text>
      )}
      <Button
        variant="ghost"
        size="sm"
        title="All steps"
        rightIcon={expanded ? "chevron-up" : "chevron-down"}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded &&
        transfer.steps.map((step) => (
          <Text key={step.key} className={step.state === "done" ? "text-green-800" : "text-market-muted"}>
            {step.state === "done" ? "✓" : step.state === "skipped" ? "–" : "○"} {step.label}
          </Text>
        ))}
    </View>
  );
}
