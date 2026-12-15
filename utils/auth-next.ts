import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Href } from "expo-router";

const key = "@auth_workflow_return";

export function workflowDestination(next: unknown): Href | undefined {
  if (typeof next !== "string" || !/^\/(?:chat|vehicles\/[a-zA-Z0-9-]+|Sell|dealer(?:\/kyc)?|admin(?:\/expert-review)?)(?:\?|$)/.test(next) || /[\\\x00-\x1f]/.test(next)) return undefined;
  return next as Href;
}

export async function rememberWorkflowDestination(next?: Href) {
  if (typeof next === "string") await AsyncStorage.setItem(key, JSON.stringify({ next, at: Date.now() }));
  else await AsyncStorage.removeItem(key);
}

export async function takeWorkflowDestination() {
  try {
    const saved = await AsyncStorage.getItem(key);
    await AsyncStorage.removeItem(key);
    if (!saved) return undefined;
    const { next, at } = JSON.parse(saved);
    if (typeof at === "number" && Date.now() - at < 600_000) return workflowDestination(next);
  } catch {}
  return undefined;
}
