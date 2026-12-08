import { Redirect, useLocalSearchParams } from "expo-router";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { useAuth } from "@/contexts/AuthContext";
import { workflowDestination } from "@/utils/auth-next";

export default function AuthEntry() {
  const { error, next } = useLocalSearchParams<{ error?: string; next?: string }>();
  const { user, isLoading } = useAuth();
  const destination = workflowDestination(next);
  if (error) return <Redirect href={{ pathname: "/auth/callback", params: { error } }} />;
  if (isLoading) return <LoadingScreen />;
  if (user) return <Redirect href={destination || (user.userType === "admin" ? "/admin" : user.userType === "dealer" ? "/dealer" : "/Profile")} />;
  return <AuthPromptCard title="Sign in to Hand2Mart" subtitle="Continue to your Hand2Mart account." next={destination}
    preferDealer={typeof destination === "string" && /^\/(admin|dealer)/.test(destination)} />;
}
