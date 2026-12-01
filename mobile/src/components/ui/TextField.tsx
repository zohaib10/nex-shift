import { TextInput, type TextInputProps } from "react-native";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";
import { useTheme } from "@/theme/ThemeContext";

export function TextField({ style, multiline, ...rest }: TextInputProps) {
  const c = useColors();
  const { scheme } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.tx3}
      keyboardAppearance={scheme}
      {...rest}
      multiline={multiline}
      style={[
        { backgroundColor: c.surf, borderColor: c.brd2, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 11, fontSize: 15, color: c.tx, fontFamily: fontFor("400") },
        multiline && { minHeight: 84, textAlignVertical: "top" },
        style,
      ]}
    />
  );
}
