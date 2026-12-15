import { useState } from "react";
import { View, Text, ScrollView, useWindowDimensions } from "react-native";
import Animated, { FadeOut, ReduceMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { FadeInSlide } from "@/components/motion/MotionPrimitives";
import { documentLabel, documentRequestSentence, type PendingDocumentRequest } from "@/lib/dealer-assistant";
import { Button } from "@/components/ui/Button";
import { AgentLabel } from "./MessageContent";
import type { ChatDocumentKind, ChatListingDocument, ChatThread } from "@/types";

export function DealerAssistantCard({
  thread,
  requests,
  disabled,
  share,
  upload,
  dismiss,
}: {
  thread: ChatThread;
  requests: PendingDocumentRequest[];
  disabled: boolean;
  share: (doc: ChatListingDocument, kind: ChatDocumentKind) => void;
  upload: (kind: ChatDocumentKind) => void;
  dismiss: () => void;
}) {
  const [menu, setMenu] = useState<ChatDocumentKind>();
  const { height } = useWindowDimensions();
  return (
    <Animated.View
      exiting={FadeOut.duration(200).reduceMotion(ReduceMotion.System)}
      style={{ maxHeight: height * 0.34, width: "100%", maxWidth: 760, alignSelf: "center" }}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        <FadeInSlide
          offsetY={12}
          style={{
            marginHorizontal: 8,
            padding: 12,
            borderRadius: 16,
            gap: 8,
            backgroundColor: "rgba(236,242,253,.6)",
            borderWidth: 1,
            borderColor: "rgba(36,99,235,.2)",
          }}
        >
          <AgentLabel assistant />
          <Text className="text-market-ink font-sans">
            {documentRequestSentence(
              thread.counterpartyName,
              requests.map((req) => req.kind),
            )}
          </Text>
          {requests.map(({ kind }) => {
            const docs = (thread.listingDocuments || []).filter(
              (doc) => kind === "papers" || (kind === "rc" ? doc.kind === "rc" : doc.kind === "supporting"),
            );
            const label = documentLabel(kind);
            return (
              <View key={kind} className="flex-row flex-wrap items-center rounded-2xl bg-white p-2 gap-2">
                <Text className="text-market-ink font-semibold">
                  <Ionicons name="document-outline" /> {label}
                </Text>
                {kind === "rc" && docs[0] ? (
                  <Button
                    size="sm"
                    disabled={disabled}
                    title="Share RC"
                    onPress={() => share(docs[0], kind)}
                  />
                ) : (
                  docs.length > 0 && (
                    <Button
                      size="sm"
                      disabled={disabled}
                      title="Share a document on file"
                      onPress={() => setMenu(menu === kind ? undefined : kind)}
                    />
                  )
                )}
                {menu === kind &&
                  docs.map((doc) => (
                    <Button
                      key={doc.id}
                      title={doc.label}
                      size="sm"
                      variant="soft"
                      disabled={disabled}
                      onPress={() => share(doc, kind)}
                    />
                  ))}
                <Button
                  title={"Upload " + label}
                  size="sm"
                  variant="outline"
                  leftIcon="cloud-upload-outline"
                  disabled={disabled}
                  onPress={() => upload(kind)}
                />
              </View>
            );
          })}
          <View className="self-end">
            <Button title="Not now" size="sm" variant="ghost" onPress={dismiss} />
          </View>
        </FadeInSlide>
      </ScrollView>
    </Animated.View>
  );
}
