import React, {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { authService, User, AuthResponse } from "../services/auth.service";

import type { ApiResponse } from "@/types";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<AuthResponse>;
  dealerLogin: (email: string, password: string) => Promise<AuthResponse>;
  dealerRegister: (data: Parameters<typeof authService.dealerRegister>[0]) => Promise<AuthResponse>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isImpersonating: boolean;
  supportNavigation: "target" | "admin" | "expired" | null;
  clearSupportNavigation: () => void;
  startSupportSession: (id: string, target?: User) => Promise<ApiResponse<User>>;
  endSupportSession: () => Promise<ApiResponse<User>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [supportNavigation, setSupportNavigation] = useState<AuthContextType["supportNavigation"]>(null);
  const clearSupportNavigation = useCallback(() => setSupportNavigation(null), []);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateInvalidated((event) => {
      setUser(authService.getUser());
      if (event === "support_expired") setSupportNavigation("expired");
    });

    const initializeAuth = async () => {
      try {
        await authService.initialize();
        const currentUser = authService.getUser();

        if (currentUser) {
          setUser(currentUser);
        } else if (authService.isAuthenticated()) {
          const profileResponse = await authService.getProfile();
          if (profileResponse.success && profileResponse.data) {
            setUser(profileResponse.data);
          }
        }
      } catch (error) {
        console.error("Error initializing auth:", error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
    return unsubscribe;
  }, []);

  const signInWithGoogle = async (): Promise<AuthResponse> => {
    try {
      const response = await authService.signInWithGoogleWebBrowser();
      if (response.success && response.data) {
        setUser(response.data.user);
      }
      return response;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to sign in",
      };
    }
  };

  const dealerLogin = async (email: string, password: string): Promise<AuthResponse> => {
    const response = await authService.dealerLogin(email, password);
    if (response.success && response.data) setUser(response.data.user);
    return response;
  };

  const dealerRegister = async (data: Parameters<typeof authService.dealerRegister>[0]): Promise<AuthResponse> => {
    const response = await authService.dealerRegister(data);
    if (response.success && response.data) setUser(response.data.user);
    return response;
  };

  const signOut = async (): Promise<void> => {
    try {
      setIsLoading(true);
      setUser(null);
      await authService.signOut();
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      const profileResponse = await authService.getProfile();
      if (profileResponse.success && profileResponse.data && authService.getUser() === profileResponse.data) {
        setUser(profileResponse.data);
      }
    } catch (error) {
      console.error("Error refreshing user:", error);
    }
  }, []);

  const startSupportSession = async (id: string, target?: User) => {
    const result = await authService.startSupportSession(id, target);
    if (result.success && result.data) {
      setUser(result.data);
      setSupportNavigation("target");
    }
    return result;
  };
  const endSupportSession = async () => {
    const result = await authService.endSupportSession();
    if (result.success && result.data) {
      setUser(result.data);
      setSupportNavigation("admin");
    }
    return result;
  };

  const isAuthenticated = !!user && authService.isAuthenticated();

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated,
        signInWithGoogle,
        dealerLogin,
        dealerRegister,
        signOut,
        refreshUser,
        isImpersonating: authService.isImpersonating(),
        supportNavigation,
        clearSupportNavigation,
        startSupportSession,
        endSupportSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
