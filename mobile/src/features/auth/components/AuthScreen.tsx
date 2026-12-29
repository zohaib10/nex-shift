import type * as React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { Text } from "@/components/ui/Text";
import { NexShiftLogo } from "@/components/NexShiftLogo";
import { useColors } from "@/theme/useColors";

/** The frame for signed-out screens other than login: logo, back, title, then the form. */
export function AuthScreen({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <NexShiftLogo />
            {router.canGoBack() && (
              <Pressable onPress={() => router.back()} accessibilityLabel="Back" hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Feather name="chevron-left" size={18} color={c.tx2} />
                <Text variant="small" color="tx2">Back</Text>
              </Pressable>
            )}
          </View>
          <View style={{ marginTop: 12 }}>
            <Text variant="display">{title}</Text>
            {subtitle ? <Text color="tx2" style={{ marginTop: 4 }}>{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
