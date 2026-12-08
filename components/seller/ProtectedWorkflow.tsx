import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import type { UserType } from "@/types";

export function ProtectedWorkflow({ next, roles, children }: { next: string; roles?: UserType[]; children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!user) return <Redirect href={{ pathname: "/auth", params: { next } }} />;
  if (roles && !roles.includes(user.userType)) return <Redirect href="/" />;
  return children;
}
