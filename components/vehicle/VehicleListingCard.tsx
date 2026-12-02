import React from "react";
import { useRouter } from "expo-router";
import { Vehicle } from "@/types";
import { VehicleCard } from "@/components/ui/Card";
import { useWishlist } from "@/contexts/WishlistContext";
import { useToast } from "@/components/ui/ToastBanner";
import { triggerHaptic } from "@/utils/formatters";

const VehicleListingCard = ({ vehicle, showMatch = false }: { vehicle: Vehicle; showMatch?: boolean }) => {
  const router = useRouter();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();

  const title = vehicle.title || `${vehicle.year || ""} ${vehicle.brand} ${vehicle.model}`.trim();
  const location = vehicle.city || vehicle.location || "India";
  const saved = isWishlisted(vehicle.id);

  const handlePress = () => {
    router.push({
      pathname: "/components/VechicleDetails",
      params: { id: vehicle.id },
    });
  };

  const handleWishlist = async () => {
    triggerHaptic("medium");
    const res = await toggleWishlist(vehicle.id);
    if (!res.ok) {
      showToast("Wishlist", res.error || "Sign in to save vehicles", "warning");
    } else {
      showToast(
        res.saved ? "Saved to Favorites" : "Removed from Favorites",
        title,
        res.saved ? "success" : "info"
      );
    }
  };

  return (
    <VehicleCard
      id={vehicle.id}
      title={title}
      price={vehicle.price}
      year={vehicle.year}
      fuelType={vehicle.fuelType || ""}
      transmission={vehicle.transmission || ""}
      kilometers={vehicle.kilometersDriven}
      location={location}
      images={vehicle.images || []}
      isAuction={vehicle.saleType === "auction"}
      saleStatus={vehicle.saleStatus}
      featured={Boolean(vehicle.isFeatured)}
      matchNotes={showMatch && vehicle.match === "partial" ? vehicle.missing : undefined}
      isWishlisted={saved}
      onWishlistPress={handleWishlist}
      onPress={handlePress}
    />
  );
};

export default VehicleListingCard;
