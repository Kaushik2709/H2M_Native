import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { wishlistService, type WishlistItem } from "../services/wishlist.service";
import { useAuth } from "./AuthContext";

interface WishlistContextType {
  items: WishlistItem[];
  loading: boolean;
  isWishlisted: (vehicleId: string) => boolean;
  toggleWishlist: (vehicleId: string) => Promise<{ ok: boolean; saved?: boolean; error?: string }>;
  refreshWishlist: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used within WishlistProvider");
  }
  return ctx;
};

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      return;
    }
    try {
      setLoading(true);
      const res = await wishlistService.getWishlist(1, 100);
      if (res.success && Array.isArray(res.data)) {
        setItems(res.data);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  const isWishlisted = useCallback(
    (vehicleId: string) => items.some((it) => it.vehicleId === vehicleId || it.vehicle?.id === vehicleId),
    [items]
  );

  const toggleWishlist = useCallback(
    async (vehicleId: string) => {
      if (!isAuthenticated) {
        return { ok: false, error: "Please sign in to save vehicles to your wishlist." };
      }

      const currentlySaved = isWishlisted(vehicleId);
      if (currentlySaved) {
        setItems((prev) => prev.filter((it) => it.vehicleId !== vehicleId && it.vehicle?.id !== vehicleId));
        const res = await wishlistService.removeFromWishlist(vehicleId);
        if (!res.success) {
          await refreshWishlist();
          return { ok: false, error: res.error || "Could not remove from wishlist" };
        }
        return { ok: true, saved: false };
      } else {
        const res = await wishlistService.addToWishlist(vehicleId);
        if (res.success && res.data) {
          setItems((prev) => [res.data!, ...prev]);
          return { ok: true, saved: true };
        }
        return { ok: false, error: res.error || "Could not add to wishlist" };
      }
    },
    [isAuthenticated, isWishlisted, refreshWishlist]
  );

  return (
    <WishlistContext.Provider
      value={{ items, loading, isWishlisted, toggleWishlist, refreshWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
};
