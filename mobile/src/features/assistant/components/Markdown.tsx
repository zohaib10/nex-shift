import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import type { Colors } from "@/theme/colors";
import { parseBlocks, parseSpans } from "../utils/markdown";

/** The assistant's reply as native text (no HTML or web views): paragraphs, lists, bold, italic, code. */
export function Markdown({ text, color = "tx" }: { text: string; color?: keyof Colors }) {
  const inline = (line: string) =>
    parseSpans(line).map((s, i) => (
      <Text
        key={i}
        variant="small"
        color={color}
        weight={s.kind === "bold" ? "600" : undefined}
        style={s.kind === "italic" ? { fontStyle: "italic" } : undefined}
      >
        {s.text}
      </Text>
    ));
  return (
    <View style={{ gap: 5 }}>
      {parseBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <Text key={i} variant="small" color={color}>
            {b.lines.map((l, j) => (
              <Text key={j} variant="small" color={color}>
                {j > 0 ? "\n" : ""}
                {inline(l)}
              </Text>
            ))}
          </Text>
        ) : (
          <View key={i} style={{ gap: 2 }}>
            {b.items.map((it, j) => (
              <View key={j} style={{ flexDirection: "row", gap: 6 }}>
                <Text variant="small" color={color}>{b.kind === "ul" ? "•" : `${j + 1}.`}</Text>
                <Text variant="small" color={color} style={{ flex: 1 }}>{inline(it)}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}
