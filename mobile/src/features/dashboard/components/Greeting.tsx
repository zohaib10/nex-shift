import { View } from "react-native";
import { Text } from "@/components/ui/Text";

function partOfDay(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function Greeting({ firstName, details }: { firstName?: string; details: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="display">{partOfDay(new Date())}{firstName ? `, ${firstName}` : ""}</Text>
      <Text color="tx2">{details}</Text>
    </View>
  );
}
