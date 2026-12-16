import * as React from "react";
import { Pressable, View, type TextInputProps } from "react-native";
import { Feather } from "@expo/vector-icons";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";

/** A password input with a show / hide eye. */
export function PasswordField(props: Omit<TextInputProps, "secureTextEntry">) {
  const c = useColors();
  const [shown, setShown] = React.useState(false);
  return (
    <View>
      <TextField {...props} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} style={[{ paddingRight: 46 }, props.style]} />
      <Pressable
        onPress={() => setShown(!shown)}
        accessibilityLabel={shown ? "Hide password" : "Show password"}
        hitSlop={8}
        style={{ position: "absolute", right: 12, top: 0, bottom: 0, justifyContent: "center" }}
      >
        <Feather name={shown ? "eye-off" : "eye"} size={17} color={c.tx3} />
      </Pressable>
    </View>
  );
}
