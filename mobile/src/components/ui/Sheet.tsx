import type * as React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/**
 * A full-height sheet for a form or a pick list: a card over the screen on
 * iOS, full screen on Android. `footer` stays pinned under the scrolling body.
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.brd }}>
            <Text variant="heading">{title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={10} style={{ width: 30, height: 30, borderRadius: 8, borderWidth: 1, borderColor: c.brd2, alignItems: "center", justifyContent: "center" }}>
              <Feather name="x" size={15} color={c.tx2} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer && <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: c.brd }}>{footer}</View>}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
