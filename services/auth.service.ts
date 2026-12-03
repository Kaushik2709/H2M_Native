import { API_BASE } from "../config/api";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import Constants from "expo-constants";
import type { ApiResponse, User } from "../types";

export type { User, ApiResponse };

const TOKEN_KEY = "@auth_token";
const REFRESH_TOKEN_KEY = "@refresh_token";
const USER_KEY = "@user_data";
const NATIVE_GOOGLE_SESSION = "hand2mart-google-verifier";
const NATIVE_GOOGLE_CALLBACK = "h2mnative://auth/callback";
const GOOGLE_SESSION_TIMEOUT = 10 * 60 * 1000;

export function googleSignInErrorMessage(error: unknown): string {
  switch (error) {
    case "google_cancelled":
      return "Google sign-in was cancelled. You can try again when you’re ready.";
    case "google_session_expired":
      return "Your sign-in session expired or the browser blocked its cookie. Start again from Profile.";
    case "google_email_missing":
      return "Google did not share an email address. Choose a Google account with an email address.";
    case "google_account_unavailable":
      return "Google verified your account, but Hand2Mart couldn’t load or save your profile. Please try again.";
    default:
      return "Google sign-in could not be completed. Please try again.";
  }
}

export interface AuthResponse {
  success: boolean;
  data?: {
    token: string;
    refreshToken: string;
    user: User;
  };
  error?: string;
  message?: string;
}

class AuthService {
  private token: string | null = null;
  private refreshToken: string | null = null;
  private user: User | null = null;
  private nativeGoogleSession?: Promise<AuthResponse>;
  private googleExchange?: { code: string; promise: Promise<AuthResponse> };
  private refreshInFlight?: Promise<boolean>;
  private identityVersion = 0;
  private adminSession?: { token: string; refreshToken: string | null; user: User };
  private authListeners = new Set<() => void>();

  onAuthStateInvalidated(listener: () => void): () => void {
    this.authListeners.add(listener);
    return () => {
      this.authListeners.delete(listener);
    };
  }

  private notifyAuthInvalidated(): void {
    this.authListeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore listener errors
      }
    });
  }

  async initialize(): Promise<void> {
    if (this.adminSession) return;
    try {
      const [token, refreshToken, userData] = await Promise.all([
        AsyncStorage.getItem(TOKEN_KEY),
        AsyncStorage.getItem(REFRESH_TOKEN_KEY),
        AsyncStorage.getItem(USER_KEY),
      ]);

      if (this.adminSession) return;
      this.token = token;
      this.refreshToken = refreshToken;
      if (userData) {
        this.user = JSON.parse(userData);
      }
    } catch (error) {
      console.error("Error initializing auth:", error);
    }
  }

  isImpersonating(): boolean {
    return Boolean(this.adminSession);
  }

  async startSupportSession(id: string): Promise<ApiResponse<User>> {
    if (this.adminSession || !this.token || this.user?.userType !== "admin" || id === this.user.id) {
      return { success: false, error: "An administrator session is required." };
    }
    const adminId = this.user.id;
    try {
      const response = await this.makeAuthenticatedRequest(`/api/admin/impersonate/${encodeURIComponent(id)}`, { method: "POST" });
      const result: ApiResponse<{ token: string; user: User }> = await response.json();
      if (!result.success || !result.data?.token || !result.data.user) return { success: false, error: result.error || "Could not start support session." };
      if (!this.token || this.user?.id !== adminId || this.user.userType !== "admin" || this.adminSession) return { success: false, error: "Your session changed. Try again." };
      this.adminSession = { token: this.token, refreshToken: this.refreshToken, user: this.user };
      this.identityVersion += 1;
      this.token = result.data.token;
      this.refreshToken = null;
      this.user = result.data.user;
      return { success: true, data: this.user };
    } catch {
      return { success: false, error: "Could not start support session." };
    }
  }

  async endSupportSession(): Promise<ApiResponse<User>> {
    const admin = this.adminSession;
    if (!admin) return { success: false, error: "No support session is active." };
    try {
      const response = await this.makeAuthenticatedRequest("/api/admin/impersonate/end", {
        method: "POST", headers: { "X-Admin-Token": admin.token }, signal: AbortSignal.timeout(5000),
      });
      if (!response.ok && response.status !== 401 && response.status !== 403) return { success: false, error: "Could not end support session. Try again." };
    } catch {
      // The support token is memory-only and can be discarded while offline.
    }
    if (this.adminSession !== admin) return { success: false, error: "Your session changed." };
    this.adminSession = undefined;
    this.identityVersion += 1;
    this.token = admin.token;
    this.refreshToken = admin.refreshToken;
    this.user = admin.user;
    return { success: true, data: admin.user };
  }

  getToken(): string | null {
    return this.token;
  }

  getRefreshToken(): string | null {
    return this.refreshToken;
  }

  getUser(): User | null {
    return this.user;
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  /**
   * Exchange single-use Google OAuth code from /api/auth/google/callback
   */
  exchangeGoogleCode(code: string): Promise<AuthResponse> {
    if (this.googleExchange?.code === code) return this.googleExchange.promise;
    const promise = this.redeemGoogleCode(code).then((result) => {
      if (!result.success && this.googleExchange?.code === code) this.googleExchange = undefined;
      return result;
    });
    this.googleExchange = { code, promise };
    return promise;
  }

  private async redeemGoogleCode(code: string): Promise<AuthResponse> {
    try {
      let nativeVerifier: string | undefined;
      if (Platform.OS !== "web") {
        const saved = await SecureStore.getItemAsync(NATIVE_GOOGLE_SESSION);
        const pending = saved ? JSON.parse(saved) : null;
        if (pending?.origin !== API_BASE || typeof pending.expiresAt !== "number" || Date.now() >= pending.expiresAt || !/^[a-f0-9]{64}$/.test(pending.verifier)) {
          return { success: false, error: "This sign-in session expired. Tap Continue with Google to try again." };
        }
        nativeVerifier = pending.verifier;
      }

      const response = await fetch(`${API_BASE}/api/auth/google/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: Platform.OS === "web" ? "include" : "same-origin",
        body: JSON.stringify({ code, codeVerifier: nativeVerifier }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data?.token) {
        return {
          success: false,
          error: payload?.error || "Failed to exchange Google sign-in code",
        };
      }

      const { token, refreshToken, userId } = payload.data;
      await this.setTokens(token, refreshToken || "");
      const profileResponse = await this.getProfile();
      const user: User =
        profileResponse.success && profileResponse.data
          ? profileResponse.data
          : {
              id: userId || "",
              email: "",
              userType: "buyer",
              isKycVerified: false,
              isActive: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };

      await this.setUser(user);
      if (nativeVerifier) await SecureStore.deleteItemAsync(NATIVE_GOOGLE_SESSION).catch(() => {});
      return {
        success: true,
        data: { token, refreshToken: refreshToken || "", user },
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to complete Google sign-in",
      };
    }
  }

  /**
   * Dealer email + password sign in (POST /api/auth/dealer/login)
   */
  async dealerLogin(email: string, password: string): Promise<AuthResponse> {
    try {
      const response = await fetch(`${API_BASE}/api/auth/dealer/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data?.token) {
        return {
          success: false,
          error: payload?.error || "Invalid dealer credentials",
        };
      }

      const { token, refreshToken, user } = payload.data;
      await this.setTokens(token, refreshToken || "");
      if (user) {
        await this.setUser(user);
      } else {
        await this.getProfile();
      }
      return {
        success: true,
        data: {
          token,
          refreshToken: refreshToken || "",
          user: this.user || user,
        },
        message: payload.message,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Network error during dealer login",
      };
    }
  }

  /**
   * Dealer registration (POST /api/auth/dealer/register)
   */
  async dealerRegister(data: {
    email: string;
    password: string;
    firstName: string;
    lastName?: string;
    dealershipName: string;
    businessAddress: { city: string; state: string; street?: string; pincode?: string; latitude?: number; longitude?: number };
    languages?: string[];
    phone?: string;
    gstNumber?: string;
    licenseNumber?: string;
    referralCode?: string;
  }): Promise<AuthResponse> {
    try {
      const response = await fetch(`${API_BASE}/api/auth/dealer/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload?.data?.token) {
        return {
          success: false,
          error: payload?.error || "Failed to register dealer account",
        };
      }

      const { token, refreshToken, user } = payload.data;
      await this.setTokens(token, refreshToken || "");
      if (user) {
        await this.setUser(user);
      }
      return {
        success: true,
        data: {
          token,
          refreshToken: refreshToken || "",
          user: this.user || user,
        },
        message: payload.message,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Network error during registration",
      };
    }
  }

  async signInWithGoogleWebBrowser(): Promise<AuthResponse> {
    try {
      if (Platform.OS === "web") {
        const health = await fetch(`${API_BASE}/api/auth/health`);
        const authConfig = await health.json().catch(() => null);
        if (!health.ok || authConfig?.googleOAuthConfigured !== true) {
          return { success: false, error: "Google sign-in is unavailable on this API. Check the app’s backend connection." };
        }
        const authUrl = new URL(`${API_BASE}/api/auth/google`);
        authUrl.searchParams.set("frontend", window.location.origin);
        window.location.assign(authUrl.toString());
        return { success: false };
      }

      if (Constants.executionEnvironment === "storeClient") {
        return { success: false, error: "Open an installed Hand2Mart build to sign in with Google. Expo Go cannot receive the return link." };
      }

      this.nativeGoogleSession ??= this.openNativeGoogleSignIn().finally(() => {
        this.nativeGoogleSession = undefined;
      });
      return await this.nativeGoogleSession;
    } catch {
      return { success: false, error: "Couldn’t open Google sign-in. Check your connection and try again." };
    }
  }

  private async openNativeGoogleSignIn(): Promise<AuthResponse> {
    const health = await fetch(`${API_BASE}/api/auth/health`);
    const authConfig = await health.json().catch(() => null);
    if (!health.ok || authConfig?.nativeGoogleOAuthConfigured !== true) {
      return { success: false, error: "The connected server does not support returning to the app after Google sign-in." };
    }

    const callbackOrigin = new URL(authConfig.googleOAuthCallbackOrigin);
    const apiOrigin = new URL(API_BASE);
    const apiIsLoopback = /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(apiOrigin.hostname);
    const callbackIsLoopback = /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(callbackOrigin.hostname);
    if (callbackIsLoopback && !apiIsLoopback) {
      return { success: false, error: "The Google return address points to localhost. Use a phone-reachable HTTPS backend or USB forwarding." };
    }

    const verifier = Array.from(await Crypto.getRandomBytesAsync(32), (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("");
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    });
    const authUrl = new URL(`${API_BASE}/api/auth/google`);
    authUrl.searchParams.set("code_challenge", digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
    await SecureStore.setItemAsync(NATIVE_GOOGLE_SESSION, JSON.stringify({
      verifier, origin: API_BASE, expiresAt: Date.now() + GOOGLE_SESSION_TIMEOUT,
    }));

    const result = await WebBrowser.openAuthSessionAsync(authUrl.toString(), NATIVE_GOOGLE_CALLBACK);
    if (result.type !== "success") return { success: false };

    const callback = new URL(result.url);
    if (`${callback.protocol}//${callback.host}${callback.pathname}` !== NATIVE_GOOGLE_CALLBACK) {
      return { success: false, error: "Unexpected Google sign-in return address." };
    }
    const code = callback.searchParams.get("code");
    if (!code) return { success: false, error: googleSignInErrorMessage(callback.searchParams.get("error")) };
    return this.exchangeGoogleCode(code);
  }

  async signInWithGoogle(): Promise<AuthResponse> {
    return this.signInWithGoogleWebBrowser();
  }

  async setTokens(token: string, refreshToken: string): Promise<void> {
    this.token = token;
    this.refreshToken = refreshToken;
    await Promise.all([
      AsyncStorage.setItem(TOKEN_KEY, token),
      AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  }

  async setUser(user: User): Promise<void> {
    this.user = user;
    if (!this.adminSession) await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  async getProfile(): Promise<ApiResponse<User>> {
    try {
      const response = await this.makeAuthenticatedRequest("/api/auth/profile");
      const data = await response.json();
      if (data.success && data.data) {
        await this.setUser(data.data);
      }
      return data;
    } catch {
      return { success: false, error: "Failed to fetch user profile" };
    }
  }

  async updateProfile(updates: Partial<User>): Promise<ApiResponse<User>> {
    try {
      const response = await this.makeAuthenticatedRequest("/api/users/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName: updates.firstName,
          lastName: updates.lastName,
          phone: updates.phone,
          avatarUrl: updates.avatarUrl,
        }),
      });
      const data = await response.json();
      if (data.success && data.data) {
        await this.setUser(data.data as User);
      }
      return data;
    } catch {
      return { success: false, error: "Failed to update profile" };
    }
  }

  async uploadAvatar(imageUri: string): Promise<ApiResponse<User>> {
    try {
      const formData = new FormData();
      if (Platform.OS === "web") {
        const res = await fetch(imageUri);
        const blob = await res.blob();
        formData.append(
          "image",
          new File([blob], "avatar.jpg", { type: blob.type || "image/jpeg" })
        );
      } else {
        const filename = imageUri.split("/").pop() || "avatar.jpg";
        const match = /\.(\w+)$/.exec(filename);
        formData.append("image", {
          uri: Platform.OS === "android" ? imageUri : imageUri.replace("file://", ""),
          name: filename,
          type: match ? `image/${match[1]}` : "image/jpeg",
        } as any);
      }

      const response = await this.makeAuthenticatedRequest("/api/users/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (data.success && data.data) {
        await this.setUser(data.data as User);
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to upload avatar" };
    }
  }

  refreshAccessToken(): Promise<boolean> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = this.performRefresh().finally(() => {
        this.refreshInFlight = undefined;
      });
    }
    return this.refreshInFlight;
  }

  private async performRefresh(): Promise<boolean> {
    try {
      const refreshToken = this.refreshToken;
      if (!refreshToken) return false;
      const response = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (response.status === 401 && this.refreshToken === refreshToken) {
        await this.clearLocalAuthState();
        return false;
      }

      const data: ApiResponse<{ token: string }> = await response.json();
      if (data.success && data.data?.token && this.refreshToken === refreshToken) {
        this.token = data.data.token;
        await AsyncStorage.setItem(TOKEN_KEY, data.data.token);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private async clearLocalAuthState(): Promise<void> {
    this.identityVersion += 1;
    this.token = null;
    this.refreshToken = null;
    this.user = null;
    this.googleExchange = undefined;
    this.adminSession = undefined;
    try {
      await Promise.all([
        AsyncStorage.removeItem(TOKEN_KEY),
        AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
        AsyncStorage.removeItem(USER_KEY),
      ]);
    } catch {
      // Ignore storage cleanup errors
    }
    this.notifyAuthInvalidated();
  }

  async signOut(): Promise<void> {
    if (!this.token) {
      await this.initialize();
    }

    const signOutToken = this.adminSession?.token || this.token;
    if (signOutToken) {
      try {
        await fetch(`${API_BASE}/api/auth/signout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${signOutToken}`,
          },
        });
      } catch {
        // Non-critical if backend unreachable
      }
    }

    await this.clearLocalAuthState();
  }

  async makeAuthenticatedRequest(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<Response> {
    if (!this.token) {
      await this.initialize();
    }

    const fullUrl = `${API_BASE}${endpoint}`;
    const originalToken = this.token;
    const identityVersion = this.identityVersion;
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (typeof options.body === "string") {
      headers["Content-Type"] = "application/json";
    }

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    try {
      let response = await fetch(fullUrl, {
        ...options,
        headers,
      });

      if (identityVersion !== this.identityVersion) throw new Error("The signed-in account changed.");
      if (response.status === 401 && this.refreshToken) {
        const refreshed = (this.token && this.token !== originalToken) || await this.refreshAccessToken();
        if (identityVersion !== this.identityVersion) throw new Error("The signed-in account changed.");
        if (refreshed) {
          const retryHeaders: Record<string, string> = {
            ...(options.headers as Record<string, string>),
          };
          if (typeof options.body === "string") {
            retryHeaders["Content-Type"] = "application/json";
          }
          retryHeaders.Authorization = `Bearer ${this.token}`;
          response = await fetch(fullUrl, {
            ...options,
            headers: retryHeaders,
          });
        }
      }

      if (identityVersion !== this.identityVersion) throw new Error("The signed-in account changed.");
      if (response.status === 401 && this.token === originalToken && !this.refreshToken && !this.adminSession) {
        await this.clearLocalAuthState();
      }

      return response;
    } catch (error: any) {
      throw new Error(
        `Network request failed: ${error?.message || "Connection error"}. Check backend at ${API_BASE}`
      );
    }
  }
}

export const authService = new AuthService();
