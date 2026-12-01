import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useShiftRequests } from "../hooks/useShiftRequests";
import { personName } from "../utils/labels";

/** On Home while a coworker is waiting for you to answer a swap. */
export function SwapRequestsPrompt({ orgId }: { orgId: string | null }) {
  const c = useColors();
  const { profile } = useAuth();
  const { data: requests = [] } = useShiftRequests(orgId);
  const waiting = requests.filter((r) => r.status === "awaiting_coworker" && r.targetUser?.id === profile?.id);
  if (waiting.length === 0) return null;
  return (
    <Pressable
      onPress={() => router.push("/requests")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.accBrd, backgroundColor: c.accBg, opacity: pressed ? 0.8 : 1 })}
    >
      <Feather name="repeat" size={18} color={c.acc} />
      <View style={{ flex: 1 }}>
        <Text weight="600">
          {waiting.length === 1 ? `${personName(waiting[0].requester)} wants to swap a shift with you` : `${waiting.length} coworkers want to swap shifts with you`}
        </Text>
        <Text variant="caption" color="tx2">Tap to agree or decline.</Text>
      </View>
      <Feather name="chevron-right" size={18} color={c.acc} />
    </Pressable>
  );
}
