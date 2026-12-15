import { API_BASE, API_ORIGIN } from "../config/api";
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
const NATIVE_TOKEN_KEY = "hand2mart-session";
const USER_KEY = "@user_data";
const SIGN_IN_POLICIES_KEY = "@sign_in_policies";
const NATIVE_GOOGLE_SESSION = "hand2mart-google-verifier";
const NATIVE_GOOGLE_CALLBACK = "h2mnative://auth/callback";
const GOOGLE_SESSION_TIMEOUT = 10 * 60 * 1000;
const GOOGLE_CHAT_RETURN = "hand2mart-google-listing-chat";

export function takeGoogleListingChat(): { listing: string; text?: string } | undefined {
  if (Platform.OS !== "web") return;
  try {
    const saved = window.sessionStorage.getItem(GOOGLE_CHAT_RETURN);
    window.sessionStorage.removeItem(GOOGLE_CHAT_RETURN);
    if (!saved) return;
    const { listing, text, expiresAt } = JSON.parse(saved);
    if (typeof listing === "string" && listing && typeof expiresAt === "number" && expiresAt > Date.now()) {
      return { listing, text: typeof text === "string" ? text : undefined };
    }
  } catch {
    // Google sign-in can complete even when browser storage is unavailable.
  }
}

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
  code?:string;
  message?: string;
}

class AuthService {
  private token: string | null = null;
  private refreshToken: string | null = null;
  private user: User | null = null;
  private nativeGoogleSession?: Promise<AuthResponse>;
  private nativeAgreement?:string;
  async rememberGooglePolicyAgreement(versions: Record<string, string>): Promise<void> {
    const agreement = JSON.stringify({ versions, at: Date.now() });
    if (Platform.OS === "web") await AsyncStorage.setItem(SIGN_IN_POLICIES_KEY, agreement);
    else this.nativeAgreement = agreement;
  }

  private async acceptGooglePolicies(): Promise<void> {
    try {
      const saved = Platform.OS === "web" ? await AsyncStorage.getItem(SIGN_IN_POLICIES_KEY) : this.nativeAgreement;
      this.nativeAgreement = undefined;
      if (Platform.OS === "web") await AsyncStorage.removeItem(SIGN_IN_POLICIES_KEY);
      if (!saved) return;
      const { versions, at } = JSON.parse(saved);
      if (!versions || !Object.keys(versions).length || !Number.isFinite(at) || Date.now() - at > GOOGLE_SESSION_TIMEOUT) return;
      await this.makeAuthenticatedRequest("/api/policies/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptedPolicies: versions, source: "sign_in" }),
      });
    } catch {
      // The account's pending policies are checked after sign-in.
    }
  }

  private googleExchange?: { code: string; promise: Promise<AuthResponse> };
  private refreshInFlight?: Promise<boolean>;
  private identityVersion = 0;
  private adminSession?: { token: string; refreshToken: string | null; user: User };
  private authListeners = new Set<(event?: "support_expired") => void>();
  private initialSession?: Promise<void>;
  private tokenListeners = new Set<() => void>();

  subscribeToAccessToken = (listener: () => void) => {
    this.tokenListeners.add(listener);
    return () => { this.tokenListeners.delete(listener); };
  };

  private setAccessToken(token: string | null) {
    if (this.token === token) return;
    this.token = token;
    for (const listener of this.tokenListeners) listener();
  }

  onAuthStateInvalidated(listener: (event?: "support_expired") => void): () => void {
    this.authListeners.add(listener);
    return () => {
      this.authListeners.delete(listener);
    };
  }

  private notifyAuthInvalidated(event?: "support_expired"): void {
    this.authListeners.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // Ignore listener errors
      }
    });
  }

  initialize(): Promise<void> {
    if (this.token || this.adminSession) return Promise.resolve();
    if (!this.initialSession) this.initialSession = this.loadStoredSession().finally(() => { this.initialSession = undefined; });
    return this.initialSession;
  }

  private async loadStoredSession() {
    const identity = this.identityVersion;
    try {
      const userData = await AsyncStorage.getItem(USER_KEY);
      const secure = Platform.OS === "web" ? null : await SecureStore.getItemAsync(NATIVE_TOKEN_KEY);
      const session = secure ? JSON.parse(secure) : {
        token: await AsyncStorage.getItem(TOKEN_KEY),
        refreshToken: await AsyncStorage.getItem(REFRESH_TOKEN_KEY),
      };
      if (identity !== this.identityVersion || this.token || this.adminSession) return;
      this.setAccessToken(session.token);
      this.refreshToken = session.refreshToken;
      if (this.token && userData) this.user = JSON.parse(userData);
      if (this.token && !secure && Platform.OS !== "web") await this.persistTokens(this.token, this.refreshToken);
    } catch (error) {
      console.error("Error initializing auth:", error);
    }
  }

  private async persistTokens(token: string, refreshToken: string | null) {
    if (Platform.OS === "web") {
      await AsyncStorage.multiSet([[TOKEN_KEY, token], [REFRESH_TOKEN_KEY, refreshToken || ""]]);
    } else {
      await SecureStore.setItemAsync(NATIVE_TOKEN_KEY, JSON.stringify({ token, refreshToken }));
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY]);
    }
  }

  isImpersonating(): boolean {
    return Boolean(this.adminSession);
  }

  async startSupportSession(id: string, target?: User): Promise<ApiResponse<User>> {
    if (this.adminSession || !this.token || this.user?.userType !== "admin" || id === this.user.id) {
      return { success: false, error: "An administrator session is required." };
    }
    const adminId = this.user.id;
    try {
      const response = await this.makeAuthenticatedRequest(`/api/admin/impersonate/${encodeURIComponent(id)}`, { method: "POST" });
      const result: ApiResponse<{ token: string; user?: Partial<User> & { user_type?: User["userType"] } }> = await response.json();
      if (!result.success || !result.data?.token) return { success: false, error: result.error || "Could not start support session." };
      if (!this.token || this.user?.id !== adminId || this.user.userType !== "admin" || this.adminSession) return { success: false, error: "Your session changed. Try again." };
      const account = result.data.user;
      const role = account?.userType || account?.user_type || target?.userType;
      if (!role || (account?.id && account.id !== id)) return { success: false, error: "The server returned an invalid support account." };
      this.adminSession = { token: this.token, refreshToken: this.refreshToken, user: this.user };
      this.identityVersion += 1;
      this.setAccessToken(result.data.token);
      this.refreshToken = null;
      this.user = {
        email: "", isKycVerified: false, isActive: true, createdAt: "", updatedAt: "",
        ...target, ...account, id: account?.id || id, userType: role,
      };
      return { success: true, data: this.user };
    } catch {
      return { success: false, error: "Could not start support session." };
    }
  }

  async endSupportSession(): Promise<ApiResponse<User>> {
    const admin = this.restoreAdmin();
    return admin ? { success: true, data: admin } : { success: false, error: "No support session is active." };
  }

  private restoreAdmin() {
    const admin = this.adminSession;
    if (!admin) return undefined;
    this.adminSession = undefined;
    this.identityVersion += 1;
    this.setAccessToken(admin.token);
    this.refreshToken = admin.refreshToken;
    this.user = admin.user;
    return admin.user;
  }

  getToken(): string | null {
    return this.token;
  }

  getRefreshToken(): string | null {
    return this.refreshToken;
  }

  getIdentityVersion(): number {
    return this.identityVersion;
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
      await this.acceptGooglePolicies();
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
    description?: string;
    acceptedPolicies: Record<string, string>;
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
          code:payload?.code,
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
        const authUrl = new URL(`${API_ORIGIN}/api/auth/google`);
        authUrl.searchParams.set("frontend", window.location.origin);
        try {
          window.sessionStorage.removeItem(GOOGLE_CHAT_RETURN);
          const current = new URL(window.location.href);
          const listing = current.searchParams.get("listing");
          if (current.pathname === "/chat" && listing) {
            window.sessionStorage.setItem(GOOGLE_CHAT_RETURN, JSON.stringify({
              listing, text: current.searchParams.get("text"), expiresAt: Date.now() + GOOGLE_SESSION_TIMEOUT,
            }));
          }
        } catch {
          // The return to Profile still works without browser storage.
        }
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
    this.identityVersion += 1;
    this.adminSession = undefined;
    this.user = null;
    this.setAccessToken(token);
    this.refreshToken = refreshToken;
    await AsyncStorage.removeItem(USER_KEY);
    await this.persistTokens(token, refreshToken);
  }

  async setUser(user: User): Promise<void> {
    this.user = user;
    if (!this.adminSession) await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  async getProfile(): Promise<ApiResponse<User>> {
    const identity = this.identityVersion;
    try {
      const response = await this.makeAuthenticatedRequest("/api/auth/profile");
      const data = await response.json();
      if (this.identityVersion !== identity) return { success: false, error: "The signed-in account changed." };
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
      const identity = this.identityVersion;
      if (!refreshToken) return false;
      const response = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (response.status === 401 && this.refreshToken === refreshToken && this.identityVersion === identity) {
        await this.clearLocalAuthState();
        return false;
      }

      const data: ApiResponse<{ token: string; refreshToken?: string }> = await response.json();
      if (data.success && data.data?.token && this.refreshToken === refreshToken && this.identityVersion === identity) {
        this.setAccessToken(data.data.token);
        this.refreshToken = data.data.refreshToken || refreshToken;
        await this.persistTokens(data.data.token, this.refreshToken);
        if (identity !== this.identityVersion) return false;
        void this.syncRefreshedProfile(data.data.token, identity);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private async syncRefreshedProfile(token: string, identity: number) {
    try {
      const response = await fetch(`${API_BASE}/api/auth/profile`, {
        headers: { Authorization: `Bearer ${token}`, ...(this.user?.id ? { "x-user-id": this.user.id } : {}) },
      });
      if (!response.ok) return;
      const result: ApiResponse<User> = await response.json();
      if (this.identityVersion !== identity || this.token !== token || !result.success || !result.data) return;
      await this.setUser(result.data);
      if (this.identityVersion === identity) this.notifyAuthInvalidated();
    } catch {
      // A failed profile read does not undo a successful token refresh.
    }
  }

  private async clearLocalAuthState(): Promise<void> {
    this.identityVersion += 1;
    this.setAccessToken(null);
    this.refreshToken = null;
    this.user = null;
    this.googleExchange = undefined;
    this.adminSession = undefined;
    try {
      await Promise.all([
        AsyncStorage.removeItem(TOKEN_KEY),
        AsyncStorage.removeItem(REFRESH_TOKEN_KEY),
        AsyncStorage.removeItem(USER_KEY),
        Platform.OS !== "web" ? SecureStore.deleteItemAsync(NATIVE_TOKEN_KEY) : Promise.resolve(),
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

    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.user?.id) headers["x-user-id"] = this.user.id;

    try {
      let response = await fetch(fullUrl, {
        ...options,
        headers,
      });

      if (identityVersion !== this.identityVersion) throw new Error("The signed-in account changed.");
      if (response.status === 401 && this.adminSession) {
        this.restoreAdmin();
        this.notifyAuthInvalidated("support_expired");
        throw new Error("The support session ended.");
      }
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
          if (this.user?.id) retryHeaders["x-user-id"] = this.user.id;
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
