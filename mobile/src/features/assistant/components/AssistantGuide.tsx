import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { AssistantTips } from "../types";

/** Nia's greeting, invitations, the next step, suggestions and the setup guide, in an empty conversation (web: AssistantGuide). */
export function AssistantGuide({
  tips,
  hidden,
  onAsk,
  onHide,
  isDismissed,
  onAcceptInvitation,
  onResumeWelcome,
}: {
  tips: AssistantTips | undefined;
  hidden: boolean;
  onAsk: (prompt: string) => void;
  onHide: (hide: boolean) => void;
  isDismissed: (key: string) => boolean;
  onAcceptInvitation: (token: string) => void;
  onResumeWelcome?: () => void;
}) {
  const c = useColors();
  const steps = tips?.guide?.steps ?? [];
  const left = steps.filter((s) => !s.done).length;
  const suggestions = (tips?.suggestions ?? []).filter((s) => !s.key.startsWith("invitation:") && !isDismissed(s.key));
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text variant="heading">Hi! I’m Nia, your NexShift assistant.</Text>
        <Text variant="small" color="tx2">
          Ask about schedules, open shifts, availability or requests. I can also make changes after you confirm them.
        </Text>
      </View>
      {tips?.invitations.map((i) => (
        <View key={i.id} style={{ borderRadius: 12, borderWidth: 1, borderColor: c.accBrd, backgroundColor: c.accBg, padding: 12, gap: 6 }}>
          <Text variant="small">You’re invited to {i.organization} as {i.role}.</Text>
          <Pressable onPress={() => onAcceptInvitation(i.token)} accessibilityRole="button" hitSlop={8}>
            <Text variant="small" color="acc" weight="600">Review and accept</Text>
          </Pressable>
        </View>
      ))}
      {!hidden && tips?.next && (
        <Pressable
          onPress={() => onAsk(tips.next!.prompt)}
          accessibilityRole="button"
          accessibilityLabel={`Next step: ${tips.next.title}`}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, backgroundColor: c.accBg, padding: 12 }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="acc" weight="600">Next step</Text>
            <Text variant="small">{tips.next.title}</Text>
          </View>
          <Feather name="arrow-right" size={16} color={c.acc} />
        </Pressable>
      )}
      {!hidden &&
        suggestions.slice(0, 3).map((s) => (
          <Pressable
            key={s.key}
            onPress={() => onAsk(s.prompt)}
            accessibilityRole="button"
            style={{ flexDirection: "row", gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.brd2, backgroundColor: c.surf, padding: 12 }}
          >
            <Feather name="zap" size={14} color={c.acc} style={{ marginTop: 2 }} />
            <Text variant="small" color="tx2" style={{ flex: 1 }}>{s.message}</Text>
          </Pressable>
        ))}
      {!hidden && steps.length > 0 && left > 0 && (
        <View style={{ borderRadius: 12, borderWidth: 1, borderColor: c.brd2, padding: 12, gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text variant="small" weight="600">Get set up · {steps.length - left}/{steps.length}</Text>
            <Pressable onPress={() => onHide(true)} accessibilityRole="button" hitSlop={10}>
              <Text variant="caption" color="tx3">Hide guide</Text>
            </Pressable>
          </View>
          {steps.map((s) => (
            <Pressable
              key={s.key}
              disabled={s.done}
              onPress={() => onAsk(s.prompt)}
              accessibilityRole="button"
              accessibilityState={{ checked: s.done, disabled: s.done }}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}
            >
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: s.done ? c.acc : c.brd2,
                  backgroundColor: s.done ? c.acc : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {s.done && <Feather name="check" size={12} color={c.onAcc} />}
              </View>
              <Text variant="small" color={s.done ? "tx3" : "tx2"} style={s.done ? { textDecorationLine: "line-through" } : undefined}>
                {s.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {hidden && (
        <Pressable onPress={() => onHide(false)} accessibilityRole="button" hitSlop={8}>
          <Text variant="caption" color="tx3">Show the setup guide and suggestions</Text>
        </Pressable>
      )}
      {!hidden && !tips?.guide && onResumeWelcome && (
        <Pressable onPress={onResumeWelcome} accessibilityRole="button" hitSlop={8}>
          <Text variant="caption" color="tx3">Get help setting up</Text>
        </Pressable>
      )}
    </View>
  );
}
