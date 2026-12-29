import { View } from "react-native";
import { Text } from "@/components/ui/Text";

function partOfDay(now: Date) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** The date, "Good afternoon, Sam", and the organization under it. */
export function Greeting({ firstName, date, organization }: { firstName?: string; date: string; organization?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="small" color="tx2">{date}</Text>
      <Text variant="display" numberOfLines={2}>{partOfDay(new Date())}{firstName ? `, ${firstName}` : ""}</Text>
      {organization && <Text variant="small" color="tx2" numberOfLines={1}>{organization}</Text>}
    </View>
  );
}
