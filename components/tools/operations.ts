import type { RouteRequest } from "@/services/route-request";
import type { RouteField, RouteTool } from "./RouteTools";

type Path = RouteRequest["path"];
const field = (key: string, title: string, optional = false): RouteField => ({ key, title, optional });
const amount = (key: string, title: string, optional = false): RouteField => ({ key, title, optional, type: "number" });
const choice = (key: string, title: string, choices: readonly string[], optional = false): RouteField => ({ key, title, choices, optional });
const long = (key: string, title: string, optional = false): RouteField => ({ key, title, optional, type: "multiline" });
const idField = (title: string) => field("id", `${title} ID`);
const reason = field("reason", "Reason");
const key = (value: string) => encodeURIComponent(value.trim());
const optional = (value?: string) => value?.trim() || undefined;
const query = (path: Path, params: Record<string, string | undefined>): Path => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v?.trim()) search.set(k, v.trim()); });
  const encoded = search.toString();
  return encoded ? `${path}?${encoded}` : path;
};
const plain = (title: string, path: Path, isPublic = false): RouteTool => ({
  title, public: isPublic, makeRequest: () => ({ path }),
});
const lookup = (title: string, target: string, route: (id: string) => Path, isPublic = false): RouteTool => ({
  title, public: isPublic, fields: [idField(target)], makeRequest: ({ id }) => ({ path: route(key(id)) }),
});
const change = (title: string, method: RouteRequest["method"], route: (id: string) => Path, target: string, reasonRequired = false): RouteTool => ({
  title, fields: reasonRequired ? [idField(target), reason] : [idField(target)],
  makeRequest: ({ id, reason }) => ({ method, path: route(key(id)), body: reason ? { reason: reason.trim() } : undefined }),
});

const vehicleType = choice("vehicleType", "Vehicle type", ["car", "bike"], true);
const dealerSearch = [field("city", "City", true), field("q", "Dealership name", true)];
const stockSearch = [field("search", "Search vehicles"), vehicleType];

export const marketplaceTools: readonly RouteTool[] = [
  plain("Check API availability", "/api/health", true),
  { title: "Find dealers", public: true, fields: dealerSearch, makeRequest: (values) => ({ path: query("/api/dealers", values) }) },
  lookup("View a dealership", "Dealer", (id) => `/api/dealers/${id}`, true),
  lookup("Show dealer inventory", "Dealer", (id) => `/api/dealers/${id}/vehicles`, true),
  lookup("Show dealer reviews", "Dealer", (id) => `/api/dealers/${id}/reviews`, true),
  lookup("Look up a public profile", "User", (id) => `/api/users/${id}`, true),
  { title: "Compare grouped listings", public: true, fields: stockSearch, makeRequest: (values) => ({ path: query("/api/vehicles/grouped", values) }) },
  { title: "Search listings", public: true, fields: stockSearch, makeRequest: (values) => ({ path: query("/api/vehicles/search", values) }) },
  { title: "Search vehicle specifications", public: true, fields: [field("q", "Model or variant")], makeRequest: (values) => ({ path: query("/api/vehicle-specs/search", values) }) },
  { title: "Show models by brand", public: true, fields: [field("brand", "Brand"), vehicleType], makeRequest: (values) => ({ path: query("/api/vehicle-specs/models", values) }) },
  lookup("View a vehicle specification", "Specification", (id) => `/api/vehicle-specs/${id}`, true),
  plain("Show model years", "/api/vehicle-specs/years", true),
  plain("Show fuel types", "/api/vehicle-specs/fuel-types", true),
  plain("Show transmissions", "/api/vehicle-specs/transmissions", true),
  plain("Show body types", "/api/vehicle-specs/body-types", true),
  plain("Show vehicle class tags", "/api/vehicle-specs/class-tags", true),
  plain("Show vehicle conditions", "/api/vehicle-specs/conditions", true),
  plain("Show live auctions", "/api/auctions/db/live", true),
  plain("Check spotlight availability", "/api/auctions/live/status", true),
  { title: "Register a WhatsApp seller lead", public: true,
    description: "Use your own phone number to register as a private seller.",
    fields: [field("name", "Name"), field("phone", "WhatsApp phone number"), field("city", "City", true)],
    makeRequest: ({name, phone, city}) => ({ path: "/api/leads/agents", method: "POST", body: {name: name.trim(), phone: phone.trim(), city: optional(city)} }),
  },
  { title: "Check a referral code", public: true, fields: [field("code", "Referral code")], makeRequest: ({ code }) => ({ path: `/api/referrals/${key(code)}` }) },
];

export const accountTools: readonly RouteTool[] = [
  plain("View my account profile", "/api/users/profile"),
  plain("Check my verification status", "/api/users/kyc-status"),
  { title: "Update contact details", fields: [field("firstName", "First name"), field("lastName", "Last name", true), field("phone", "Phone", true)], makeRequest: ({firstName, lastName, phone}) => ({
    path: "/api/users/me", method: "PATCH", body: {firstName: firstName.trim(), lastName: optional(lastName), phone: optional(phone)},
  }) },
  { title: "Set notification preferences", fields: [
    choice("channel", "Channel", ["Email", "Push", "SMS"]),
    choice("enabled", "Delivery preference", ["On", "Off"]),
  ], makeRequest: ({channel, enabled}) => ({
    path: "/api/notifications/preferences", method: "POST",
    body: { [channel === "Email" ? "emailNotifications" : channel === "Push" ? "pushNotifications" : "smsNotifications"]: enabled === "On" },
  }) },
  lookup("View a booking", "Booking", (id) => `/api/bookings/${id}`),
  lookup("View a test drive", "Test drive", (id) => `/api/test-drives/${id}`),
  lookup("View a purchase request", "Purchase request", (id) => `/api/purchase-requests/${id}`),
  lookup("Find my purchase request for a vehicle", "Vehicle", (id) => `/api/purchase-requests/vehicle/${id}`),
  lookup("Check whether a vehicle is saved", "Vehicle", (id) => `/api/wishlists/check/${id}`),
  plain("Show eligible vehicles for reviews", "/api/reviews/sold-vehicles"),
  { title: "Report a purchase completed outside Hand2Mart", fields: [idField("Booking")], makeRequest: ({id}) => ({
    path: `/api/bookings/${key(id)}/off-network`, method: "POST", body: { kind: "buyer_closed_outside" },
  }) },
  { title: "Start dealership onboarding", fields: [field("dealershipName", "Dealership name"), field("city", "City"), field("state", "State")],
    description: "Use this when your account does not already have a dealer profile.",
    makeRequest: ({dealershipName, city, state}) => ({ path: "/api/dealers/onboarding", method: "POST", body: {dealershipName: dealershipName.trim(), businessAddress: {city: city.trim(), state: state.trim()} } }),
  },
];

export const dealerTools: readonly RouteTool[] = [
  plain("View referral activity", "/api/dealers/me/referrals"),
  plain("View dealership identity verification", "/api/kyc/dealer/status"),
  lookup("View dealership analytics", "Dealer", (id) => `/api/dealers/${id}/analytics`),
  { title: "Update my dealership", fields: [idField("Dealer"), field("name", "Dealership name"), field("city", "City"), field("state", "State"), field("street", "Street", true)],
    makeRequest: ({id, name, city, state, street}) => ({ path: `/api/dealers/${key(id)}`, method: "PUT", body: { dealership_name: name.trim(), businessAddress: {city: city.trim(), state: state.trim(), street: optional(street)} } }),
  },
  { title: "Report a vehicle sold to another buyer", fields: [idField("Booking")], makeRequest: ({id}) => ({
    path: `/api/bookings/${key(id)}/off-network`, method: "POST", body: { kind: "dealer_sold_other" },
  }) },
  { title: "Release a reservation", fields: [idField("Booking"), reason], makeRequest: ({id, reason}) => ({
    path: `/api/bookings/${key(id)}/unbook`, method: "POST", body: { reason: reason.trim(), confirmed: true },
  }) },
  { title: "Update an upcoming auction", fields: [idField("Auction"), amount("bidIncrement", "Bid increment")], makeRequest: ({id, bidIncrement}) => ({
    path: `/api/auctions/${key(id)}`, method: "PUT", body: { bid_increment: Number(bidIncrement) },
  }) },
  change("Cancel an auction", "DELETE", (id) => `/api/auctions/${id}`, "Auction"),
];

const expertRatings = [
  ["designRating", "Design"], ["performanceRating", "Performance"], ["comfortRating", "Comfort"],
  ["featuresRating", "Features"], ["safetyRating", "Safety"], ["valueRating", "Value"],
] as const;
const reviewFields = [
  amount("overallRating", "Rating (1–10)"), field("title", "Title"), long("summary", "Summary"), long("fullReview", "Full review"),
  ...expertRatings.map(([key, label]) => ({ ...amount(key, `${label} (1–10)`), optional: true })),
  { ...long("verdict", "Verdict"), optional: true }, { ...long("comparisonNotes", "Comparison notes"), optional: true },
  field("idealBuyer", "Ideal buyer", true), field("videoUrl", "Video URL", true),
  { ...long("pros", "Pros (one per line)"), optional: true },
  { ...long("cons", "Cons (one per line)"), optional: true },
  { ...long("competitors", "Competitors (one per line)"), optional: true },
];
const reviewLines = (value?: string) => value?.trim() ? value.split("\n").map((line) => line.trim()).filter(Boolean) : undefined;
const reviewBody = (values: Record<string, string>) => ({
  overallRating: Number(values.overallRating), title: values.title.trim(), summary: values.summary.trim(), fullReview: values.fullReview.trim(),
  ...Object.fromEntries(expertRatings.filter(([key]) => values[key]?.trim()).map(([key]) => [key, Number(values[key])])),
  verdict: optional(values.verdict), idealBuyer: optional(values.idealBuyer), comparisonNotes: optional(values.comparisonNotes), videoUrl: optional(values.videoUrl),
  pros: reviewLines(values.pros), cons: reviewLines(values.cons), competitors: reviewLines(values.competitors),
});

const recordVehicle = idField("Vehicle");
const recordCheckPath = (id: string): Path => `/api/admin/vehicles/${key(id)}/checks`;
const optionalNumber = (value?: string) => value?.trim() ? Number(value) : undefined;
const yesNo = (value: string) => value === "Yes" ? true : value === "No" ? false : undefined;

export const vehicleRecordTools: readonly RouteTool[] = [
  { title: "View vehicle record checks", fields: [recordVehicle], makeRequest: ({ id }) => ({ path: recordCheckPath(id) }) },
  { title: "Run vehicle record check", fields: [recordVehicle],
    description: "The API reuses a recent result when one is available.",
    makeRequest: ({ id }) => ({ path: recordCheckPath(id), method: "POST", body: { force: false } }) },
  { title: "Record a manual vehicle check", fields: [recordVehicle,
    choice("source", "Record source", ["mparivahan", "digilocker", "echallan"]),
    choice("found", "Registration record found", ["Yes", "No"]),
    field("ownerName", "Registered owner", true), amount("ownerCount", "Owner count", true),
    choice("financed", "Loan on record", ["Yes", "No"], true), field("financer", "Financer", true),
    amount("pendingChallans", "Pending challans", true), field("rcStatus", "RC status", true),
    field("insuranceValidUntil", "Insurance valid until (YYYY-MM-DD)", true),
    field("pucValidUntil", "PUC valid until (YYYY-MM-DD)", true),
    field("fitnessValidUntil", "Fitness valid until (YYYY-MM-DD)", true),
    choice("blacklisted", "Blacklisted", ["Yes", "No"], true),
  ], makeRequest: ({ id, source, found, ownerName, ownerCount, financed, financer, pendingChallans, rcStatus, insuranceValidUntil,
    pucValidUntil, fitnessValidUntil, blacklisted }) => ({
      path: `/api/admin/vehicles/${key(id)}/checks/manual`, method: "POST", body: { sources: [source], facts: {
        found: yesNo(found), ownerName: optional(ownerName), ownerCount: optionalNumber(ownerCount),
        financed: yesNo(financed), financer: optional(financer), pendingChallans: optionalNumber(pendingChallans),
        rcStatus: optional(rcStatus), insuranceValidUntil: optional(insuranceValidUntil),
        pucValidUntil: optional(pucValidUntil), fitnessValidUntil: optional(fitnessValidUntil), blacklisted: yesNo(blacklisted),
      } },
    }) },
];

export const adminTools: readonly RouteTool[] = [
  { title: "Find accounts", fields: [field("search", "Name or email", true), choice("userType", "Account type", ["buyer", "dealer", "admin", "p2p_seller"], true)],
    makeRequest: (values) => ({ path: query("/api/admin/users", values) }),
  },
  { title: "Create an admin account", fields: [field("email", "Email"), { ...field("password", "Temporary password"), type: "password" }, field("firstName", "First name"), field("lastName", "Last name", true)],
    makeRequest: ({email, password, firstName, lastName}) => ({ path: "/api/admin/users", method: "POST", body: {email: email.trim(), password, firstName: firstName.trim(), lastName: optional(lastName)} }),
  },
  plain("View listings awaiting approval", "/api/admin/listings"),
  plain("View listing decision history", "/api/admin/listings/history"),
  { title: "Approve a listing", fields: [idField("Listing"), choice("rcMatch", "Registration certificate match", ["matched"])],
    description: "Use after reviewing and matching the registration certificate against the listing.",
    makeRequest: ({id, rcMatch}) => ({ path: `/api/admin/listings/${key(id)}/approve`, method: "POST", body: {rcMatch} }),
  },
  change("Reject a listing", "POST", (id) => `/api/admin/listings/${id}/reject`, "Listing", true),
  change("Verify dealership trade details", "POST", (id) => `/api/admin/dealers/${id}/verify-trade`, "Dealer"),
  change("Approve a dealer", "PATCH", (id) => `/api/dealers/${id}/verify`, "Dealer"),
  change("Reject a dealer", "PATCH", (id) => `/api/dealers/${id}/reject`, "Dealer", true),
  plain("View catalog search demand", "/api/admin/search-demand"),
  plain("View system metrics", "/api/system/metrics"),
  plain("View auction statistics", "/api/auctions/admin/stats"),
  change("End an auction early", "POST", (id) => `/api/auctions/${id}/end`, "Auction", true),
  plain("View pending identity checks", "/api/kyc/admin/pending"),
  change("Verify a buyer’s identity", "PUT", (id) => `/api/kyc/admin/user/${id}/verify`, "User"),
  change("Reject a buyer’s identity check", "PUT", (id) => `/api/kyc/admin/user/${id}/reject`, "User", true),
  change("Verify dealership identity", "PUT", (id) => `/api/kyc/admin/dealer/${id}/verify`, "Dealer"),
  change("Reject dealership identity check", "PUT", (id) => `/api/kyc/admin/dealer/${id}/reject`, "Dealer", true),
  plain("View customer reviews awaiting moderation", "/api/reviews/admin/pending"),
  change("Approve a customer review", "POST", (id) => `/api/reviews/admin/${id}/approve`, "Review"),
  change("Reject a customer review", "DELETE", (id) => `/api/reviews/admin/${id}`, "Review"),
  { title: "Create an expert review", fields: [{ ...idField("Vehicle"), type: "vehicle" }, ...reviewFields],
    makeRequest: (values) => ({ path: "/api/reviews/expert", method: "POST", body: {...reviewBody(values), vehicleId: values.id.trim()} }),
  },
  { title: "Update an expert review", fields: [idField("Review"), ...reviewFields],
    makeRequest: (values) => ({ path: `/api/reviews/expert/${key(values.id)}`, method: "PUT", body: reviewBody(values) }),
  },
  change("Publish an expert review", "POST", (id) => `/api/reviews/expert/${id}/publish`, "Review"),
  plain("View the email queue", "/api/notifications/admin/queue"),
  change("Retry an email", "POST", (id) => `/api/notifications/admin/retry/${id}`, "Email queue entry"),
  { title: "Broadcast an in-app notification", fields: [field("title", "Title"), long("message", "Message"), choice("audience", "Audience", ["buyer", "dealer", "admin", "p2p_seller"])],
    makeRequest: ({title, message, audience}) => ({ path: "/api/notifications/broadcast", method: "POST", body: {title: title.trim(), message: message.trim(), userTypes: [audience], sendEmail: false} }),
  },
];
