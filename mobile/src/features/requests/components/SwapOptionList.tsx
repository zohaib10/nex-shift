import { Pressable, View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useSwapOptions } from "../hooks/useShiftRequests";
import { personName } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";

/** Coworkers' shifts to trade for. Availability clashes are flagged, not hidden. */
export function SwapOptionList({
  orgId,
  shiftId,
  tz,
  selected,
  onSelect,
}: {
  orgId: string;
  shiftId: string;
  tz: string;
  selected: string | null;
  onSelect: (shiftId: string) => void;
}) {
  const c = useColors();
  const { data: options = [], isLoading, error } = useSwapOptions(orgId, shiftId);
  if (isLoading) return <Loading />;
  if (error) return <ErrorText message={apiErrorMessage(error, "Couldn't load shifts to swap with.")} />;
  if (options.length === 0) {
    return (
      <View style={{ backgroundColor: c.surf2, borderRadius: 10, padding: 12 }}>
        <Text variant="small" color="tx2">No one in the same position has a shift you could trade for in the next four weeks.</Text>
      </View>
    );
  }
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {options.map(({ shift, youUnavailable, theyUnavailable }) => {
        const active = selected === shift.id;
        return (
          <Pressable
            key={shift.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => onSelect(shift.id)}
            style={{ borderRadius: 12, borderWidth: 1, borderColor: active ? c.acc : c.brd2, backgroundColor: active ? c.accBg : c.surf, padding: 12, gap: 4 }}
          >
            <Text weight="600">{shift.user ? personName(shift.user) : "Coworker"}</Text>
            <RequestShiftLine shift={shift} tz={tz} />
            {(youUnavailable || theyUnavailable) && (
              <Text variant="caption" color="amber">
                {youUnavailable && theyUnavailable
                  ? "Outside both your availabilities"
                  : youUnavailable
                    ? "Outside your availability"
                    : `Outside ${shift.user?.firstName || "their"}'s availability`}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
