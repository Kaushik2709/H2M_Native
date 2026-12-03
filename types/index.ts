/**
 * Shared API & Domain Types aligned with H2M-MVP-1-backend
 */

export type UserType = "buyer" | "dealer" | "admin" | "p2p_seller";
export type VehicleType = "car" | "bike";
export type FuelType = "petrol" | "diesel" | "electric" | "hybrid" | "cng";
export type Transmission = "manual" | "automatic" | "cvt";
export type SaleType = "direct" | "auction";
export type ListingStatus = "draft" | "pending_approval" | "live" | "rejected";
export type VehicleSaleStatus = "available" | "reserved" | "sold" | "withdrawn";
export type VehicleCondition = "excellent" | "good" | "fair" | "needs_work";
export type AuctionStatus = "upcoming" | "live" | "ended" | "cancelled";
export type BookingType = "book" | "place_order" | "order" | "lock-in";
export type BookingStatus = "active" | "expired" | "converted" | "cancelled";
export type TestDriveStatus = "pending" | "confirmed" | "completed" | "cancelled" | "rejected";
export type PurchaseRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "payment_pending"
  | "completed"
  | "cancelled"
  | "expired";
export type KycStatus = "not_submitted" | "pending" | "verified" | "rejected";

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  code?: string;
  field?: string;
  pagination?: PaginationMeta;
}

export interface User {
  id: string;
  email: string;
  userType: UserType;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isKycVerified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DealerSummary {
  id: string;
  dealershipName: string;
  rating: number;
  phone?: string | null;
  address?: string | null;
  workingHours?: Record<string, any> | string | null;
  location?: Record<string, any> | string | null;
}

export interface VehicleRegistrationBlock {
  rcStatus?: string | null;
  rcOnFile?: boolean;
  registrationNumberMasked?: string | null;
  registrationState?: string | null;
  rtoCode?: string | null;
  registrationYear?: number | null;
  numberOfOwners?: number | null;
  insuranceType?: string | null;
  insuranceValidUntil?: string | null;
  insuranceActive?: boolean;
  accidentHistory?: boolean | null;
  floodDamage?: boolean | null;
  serviceHistoryAvailable?: boolean;
}

export interface Vehicle {
  id: string;
  match?: "exact" | "partial";
  missing?: string[];
  missingKeys?: string[];
  offerCount?: number;
  distanceKm?: number;
  ownerId?: string;
  dealerId?: string | null;
  specId?: string | null;
  title: string;
  brand: string;
  model: string;
  variant?: string | null;
  year: number;
  vehicleType: VehicleType | string;
  fuelType: FuelType | string;
  transmission: Transmission | string;
  kilometersDriven?: number | null;
  price: number;
  negotiable?: boolean;
  location?: string;
  city: string;
  state?: string;
  description?: string | null;
  images: string[];
  features?: Record<string, any> | string[];
  saleType?: SaleType | string;
  listingStatus?: ListingStatus | string;
  saleStatus?: VehicleSaleStatus | string;
  rejectionReason?: string | null;
  rcDocumentUrl?: string | null;
  isFeatured?: boolean;
  isActive?: boolean;
  serviceHistory?: Record<string, any>;
  insuranceDetails?: Record<string, any>;
  financingAvailable?: boolean;
  testDriveAvailable?: boolean;
  viewsCount?: number;
  ownerName?: string | null;
  dealershipName?: string | null;
  dealerRating?: number | null;
  dealer?: DealerSummary | null;
  bookedUntil?: string | null;
  registration?: VehicleRegistrationBlock;
  // Extended details
  registrationState?: string | null;
  rtoCode?: string | null;
  registrationYear?: number | null;
  insuranceValidUntil?: string | null;
  insuranceType?: string | null;
  engineCc?: number | null;
  mileageKmpl?: number | null;
  numberOfOwners?: number | null;
  color?: string | null;
  bodyType?: string | null;
  seatingCapacity?: number | null;
  bootSpaceLitres?: number | null;
  groundClearanceMm?: number | null;
  fuelTankCapacity?: number | null;
  vehicleCondition?: VehicleCondition | string | null;
  accidentHistory?: boolean | null;
  floodDamage?: boolean | null;
  tyreCondition?: string | null;
  batteryCondition?: string | null;
  exteriorScore?: number | null;
  interiorScore?: number | null;
  engineScore?: number | null;
  inspectionReportUrl?: string | null;
  expertRating?: number | null;
  emiAvailable?: boolean;
  minDownPaymentPct?: number | null;
  maxLoanTenure?: number | null;
  videoUrl?: string | null;
  virtualTourUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface VehicleListFilters {
  search?: string;
  q?: string;
  vehicleType?: VehicleType;
  fuelType?: string;
  transmission?: string;
  brand?: string;
  model?: string;
  bodyType?: string;
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxYear?: number;
  maxKm?: number;
  maxOwners?: number;
  minSeats?: number;
  negotiable?: boolean;
  saleType?: SaleType;
  sortBy?:
    | "relevance"
    | "newest"
    | "price_asc"
    | "price_desc"
    | "year_desc"
    | "year_asc"
    | "km_asc";
  page?: number;
  limit?: number;
}

export interface VehicleListResult {
  items: Vehicle[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  needsVehicleDetails?: boolean;
  interpretedFilters?: VehicleSearchFilters;
  appliedFilters?: VehicleSearchFilters;
  search?: {
    understood?: VehicleSearchFilters;
    unmatchedText?: string;
    exactTotal: number;
    partialTotal: number;
    relaxed: string[];
  };
}

export type VehicleSearchFilters = Partial<Record<string, string | number | boolean | string[]>> & {
  city?: string;
  brand?: string;
};

export interface VehicleSpec {
  id: string;
  specKey: string;
  brand: string;
  model: string;
  variant?: string;
  year: number;
  vehicleType: string;
  displayName?: string;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  engine?: Record<string, any>;
  fuel?: Record<string, any>;
  dimensions?: Record<string, any>;
  safety?: Record<string, any>;
  features?: Record<string, string[]>;
  colors?: Array<{ name: string; hexCode?: string }>;
  variants?: Array<{
    name: string;
    fuelType?: string;
    transmission?: string;
    price?: number;
  }>;
}

export interface Auction {
  id: string;
  vehicleId: string;
  vehicle?: Vehicle;
  startingPrice: number;
  reservePrice?: number | null;
  buyNowPrice?: number | null;
  currentBid: number;
  bidIncrement?: number;
  startTime: string;
  endTime: string;
  status: AuctionStatus;
  auctionType: string;
  totalBids: number;
  watchersCount?: number;
  winnerId?: string | null;
  winner?: any;
  isDepositRequired?: boolean;
  depositAmount?: number | null;
  inspectionReport?: {
    overallScore?: number;
    summary?: string;
    reportUrl?: string;
    engineScore?: number;
    exteriorScore?: number;
    interiorScore?: number;
    tyreScore?: number;
    [key: string]: any;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface Bid {
  id: string;
  auctionId: string;
  bidderId: string;
  bidder?: {
    id: string;
    email?: string;
    firstName?: string | null;
    lastName?: string | null;
    userType?: string;
  };
  amount: number;
  isWinning: boolean;
  createdAt: string;
}

export interface Booking {
  id: string;
  userId: string;
  vehicleId: string;
  vehicle?: Vehicle | null;
  user?: User | null;
  bookingType: BookingType | string;
  requestType?: "order" | "book";
  feeAmount: number;
  depositAmount?: number;
  paymentStatus: string;
  status: BookingStatus | string;
  walletState?: string | null;
  expiresAt?: string | null;
  dealerLockUntil?: string | null;
  refundUntil?: string | null;
  isRefundable?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TestDrive {
  id: string;
  userId: string;
  vehicleId: string;
  dealerId?: string;
  vehicle?: Vehicle | null;
  vehicleTitle?: string;
  dealerName?: string;
  dealer?: DealerSummary | null;
  scheduledDate: string;
  scheduledTime: string;
  slotAt?: string;
  durationMinutes?: number;
  status: TestDriveStatus | string;
  userNotes?: string | null;
  dealerNotes?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PurchaseRequest {
  id: string;
  vehicleId: string;
  buyerId: string;
  offeredPrice: number;
  message?: string | null;
  status: PurchaseRequestStatus | string;
  dealerNotes?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  respondedAt?: string | null;
  paymentDeadline?: string | null;
  createdAt: string;
  updatedAt: string;
  vehicle?: Partial<Vehicle> | null;
  buyer?: Partial<User> | null;
}

export interface WishlistItem {
  id: string;
  vehicleId: string;
  createdAt: string;
  vehicle: Vehicle | null;
}

export interface VehicleReview {
  id: string;
  vehicleId: string;
  userId: string;
  user?: {
    firstName: string;
    lastName: string;
    avatarUrl?: string;
  } | null;
  overallRating: number;
  performanceRating?: number | null;
  comfortRating?: number | null;
  fuelEfficiencyRating?: number | null;
  valueForMoneyRating?: number | null;
  maintenanceRating?: number | null;
  title?: string | null;
  reviewText: string;
  pros?: string[];
  cons?: string[];
  isVerifiedPurchase?: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface ExpertReview {
  id: string;
  vehicleId: string;
  overallRating: number;
  designRating?: number | null;
  performanceRating?: number | null;
  comfortRating?: number | null;
  featuresRating?: number | null;
  safetyRating?: number | null;
  valueRating?: number | null;
  title: string;
  summary: string;
  fullReview: string;
  pros?: string[];
  cons?: string[];
  verdict?: string | null;
  idealBuyer?: string | null;
  reviewer?: {
    firstName?: string | null;
    lastName?: string | null;
  } | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  priority?: string;
  actionUrl?: string | null;
  actionText?: string | null;
  isRead: boolean;
  data?: any;
  createdAt: string;
}

export interface UserKycStatus {
  isKycVerified: boolean;
  status: KycStatus;
  hasAadhaar: boolean;
  aadhaarFrontUrl?: string | null;
  aadhaarBackUrl?: string | null;
  submittedAt?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
}

export interface ChatMessage {
  id: string;
  direction: "inbound" | "outbound" | "system";
  sender: string;
  type: string;
  text?: string;
  media_url?: string;
  timestamp: string;
}

export interface ChatThread {
  id: string;
  title?: string | null;
  status: string;
  listingId?: string | null;
  counterpartyName?: string | null;
  counterpartyRole?: string | null;
  handoffKey?: string;
  agentActive?: boolean;
  unreadCount?: number;
  lastMessage?: { text: string; sender: ChatMessage["sender"]; at: string } | null;
  lastActivityAt?: string;
  engineState?: string | null;
  pendingReply?: boolean;
  retryMessage?: {
    messageId: string;
    text: string;
    extra?: { type?: string; media_url?: string };
  };
  messages?: ChatMessage[];
}
