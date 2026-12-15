import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { requestRoute } from "@/services/route-request";
import { waitlistJoinError, type WaitlistStatus } from "@/lib/closed-launch";

export function useWaitlist() {
  const [status, setStatus] = useState<WaitlistStatus>();
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const revision = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const current = ++revision.current;
      void requestRoute<WaitlistStatus>({ path: "/api/waitlist/me", timeoutMs: 15000 }).then((result) => {
        if (current !== revision.current) return;
        if (result.success) setStatus(result.data);
        setError(result.success ? "" : waitlistJoinError(result));
      });
      return () => {
        revision.current += 1;
      };
    }, []),
  );
  async function join() {
    if (joining || status?.onList) return;
    revision.current += 1;
    setJoining(true);
    const result = await requestRoute<WaitlistStatus>({
      path: "/api/waitlist/me",
      method: "POST",
      timeoutMs: 15000,
    });
    revision.current += 1;
    if (result.success) setStatus(result.data);
    setError(result.success ? "" : waitlistJoinError(result));
    setJoining(false);
  }
  return { status, error, joining, join };
}
