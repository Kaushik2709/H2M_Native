import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/contexts/AuthContext";
import { notificationService, type Notification } from "@/services/notification.service";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { useToast } from "@/components/ui/ToastBanner";
import {
  AnimatedSegmentedControl,
  FadeInSlide,
  ScalePressable,
} from "@/components/motion/MotionPrimitives";
import { marketplaceDestination } from "@/utils/marketplace-links";
import { formatRelativeTime } from "@/utils/formatters";

const iconForType = (type: string): React.ComponentProps<typeof Ionicons>["name"] => {
  switch (type.toLowerCase()) {
    case "auction":
      return "hammer-outline";
    case "booking":
      return "calendar-outline";
    case "kyc":
    case "verification":
      return "shield-checkmark-outline";
    case "listing":
      return "car-sport-outline";
    case "refund":
    case "transaction":
      return "wallet-outline";
    case "review":
      return "star-outline";
    default:
      return "notifications-outline";
  }
};

const toneForType = (type: string) => {
  const t = type.toLowerCase();
  if (t === "refund" || t === "transaction" || t === "verification") return "success" as const;
  if (t === "kyc" || t === "auction") return "warning" as const;
  if (t === "delist") return "danger" as const;
  return "info" as const;
};

export default function NotificationsScreen() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const { showToast } = useToast();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [nextPage, setNextPage] = useState<number>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const request = useRef(0);
  const fetchNotifications = useCallback(async (page = 1) => {
    const generation = ++request.current;
    setLoadingMore(page > 1);
    setMoreError(false);
    if (!isAuthenticated) {
      setNotifications([]);
      setNextPage(undefined);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      setLoadError(false);
      const response = await notificationService.getNotifications(page, 30);
      if (generation !== request.current) return;
      if (response.success && Array.isArray(response.data)) {
        const items = response.data;
        setNotifications((previous) => page === 1 ? items
          : [...new Map([...previous, ...items].map((item) => [item.id, item])).values()]);
        setNextPage(page < (response.pagination?.totalPages ?? page) ? page + 1 : undefined);
      } else if (page > 1) {
        setMoreError(true);
      } else {
        setLoadError(true);
      }
    } finally {
      if (generation === request.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void fetchNotifications();
    return () => { request.current += 1; };
  }, [fetchNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleList = useMemo(
    () => (filter === "unread" ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, filter]
  );

  const updateNotifications = async (
    request: () => ReturnType<typeof notificationService.markAllAsRead>,
    apply: (items: Notification[]) => Notification[],
  ) => {
    if (updating) return;
    setUpdating(true);
    try {
      const result = await request();
      if (result.success) setNotifications(apply);
      else showToast("Couldn’t update notifications", result.error, "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleMarkRead = (id: string) => updateNotifications(
    () => notificationService.markAsRead(id),
    (items) => items.map((item) => item.id === id ? { ...item, isRead: true } : item),
  );

  const handleMarkAllRead = () => updateNotifications(
    notificationService.markAllAsRead,
    (items) => items.map((item) => ({ ...item, isRead: true })),
  );

  const handleDelete = (id: string) => updateNotifications(
    () => notificationService.deleteNotification(id),
    (items) => items.filter((item) => item.id !== id),
  );

  if (!authLoading && !isAuthenticated) {
    return (
      <AuthPromptCard
        eyebrow="NOTIFICATIONS"
        title="Sign in for live alerts"
        subtitle="Stay updated on outbid alerts, booking confirmations, KYC approvals, and offers."
      />
    );
  }

  if (loading) {
    return <LoadingScreen title="Loading notifications" subtitle="Fetching your latest alerts" />;
  }

  return (
    <SafeAreaView className="flex-1 bg-market-canvas" edges={["left", "right"]}>
      <View className="w-full max-w-[800px] self-center px-4 pt-4 pb-3">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text accessibilityRole="header" className="text-3xl font-extrabold text-market-ink tracking-tight">
              Notifications
            </Text>
          </View>
          {unreadCount > 0 ? (
            <ScalePressable
              onPress={handleMarkAllRead}
              disabled={updating}
              className="bg-slate-900 min-h-[44px] justify-center px-3.5 py-2 rounded-full"
            >
              <Text className="text-white text-xs font-bold">Mark all read</Text>
            </ScalePressable>
          ) : null}
        </View>

        <AnimatedSegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", badge: notifications.length },
            { value: "unread", label: "Unread", badge: unreadCount },
          ]}
        />
      </View>

      <FlatList
        data={visibleList}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ width: "100%", maxWidth: 800, alignSelf: "center", paddingHorizontal: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchNotifications();
            }}
          />
        }
        ListFooterComponent={nextPage ? <Button title={moreError ? "Retry loading notifications" : "Load more"}
          variant="secondary" loading={loadingMore} onPress={() => void fetchNotifications(nextPage)} /> : undefined}
        renderItem={({ item, index }) => {
          const destination = marketplaceDestination(item.actionUrl);
          return (
          <FadeInSlide index={index} className="mb-3">
            <View className={`bg-white rounded-2xl border ${item.isRead ? "border-market-line" : "border-market-green"}`}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={destination ? item.actionText || `Open ${item.title}` : item.isRead ? item.title : `Mark ${item.title} as read`}
                disabled={updating || (item.isRead && !destination)}
                onPress={() => {
                  if (!item.isRead) void handleMarkRead(item.id);
                  if (destination) router.push(destination);
                }}
                className="p-4"
              >
                <View className="flex-row items-start gap-3">
                  <View className={`w-11 h-11 rounded-xl items-center justify-center ${item.isRead ? "bg-slate-100" : "bg-market-light"}`}>
                    <Ionicons aria-hidden name={iconForType(item.type)} size={20} color={item.isRead ? "#64748B" : "#2463EB"} />
                  </View>
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center justify-between gap-2">
                      <Text className="text-sm flex-shrink font-bold text-market-ink">{item.title}</Text>
                      <Badge label={item.type.replace(/_/g, " ")} tone={toneForType(item.type)} />
                    </View>
                    <Text className="text-sm text-market-muted mt-1.5 leading-5">{item.message}</Text>
                    <Text className="text-xs text-market-muted mt-3 pr-12">{formatRelativeTime(item.createdAt)}</Text>
                  </View>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete notification ${item.title}`}
                disabled={updating}
                onPress={() => void handleDelete(item.id)}
                className="absolute bottom-1 right-1 w-11 h-11 rounded-xl items-center justify-center"
              >
                <Ionicons aria-hidden name="trash-outline" size={18} color="#5E6678" />
              </Pressable>
            </View>
          </FadeInSlide>
          );
        }}
        ListEmptyComponent={
          <View className="pt-8">
            {loadError ? (
              <EmptyState icon="cloud-offline-outline" title="Couldn’t load notifications" actionLabel="Retry" onAction={() => void fetchNotifications()} />
            ) : (
              <EmptyState
                icon="notifications-outline"
                title={filter === "unread" ? "No unread alerts" : "No notifications yet"}
                description="Auction updates, booking status changes, and KYC results appear here."
              />
            )}
          </View>
        }
      />
    </SafeAreaView>
  );
}
