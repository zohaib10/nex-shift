import type * as React from "react";
import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { Shift } from "../hooks/useShifts";
import { SHIFT_STATE_INFO, shiftState } from "../utils/state";
import { addDays, dateKeyIn, dayLabel, formatHours, hoursBetween, timeRange } from "../utils/time";
import { ShiftStateBadge } from "./ShiftStateBadge";

/**
 * One of the signed-in person's shifts. Mirrors web's ShiftTile.
 * - standard: a neutral card with a slim accent in the role's colour; the
 *   time is the strongest thing on it. `showDate={false}` when the list is
 *   already grouped by day.
 * - featured: today's shift on Home, on an emerald surface (a tinted dark
 *   card in the dark theme); its actions sit in a plain footer.
 */
export function ShiftCard({
  shift,
  tz,
  locationName,
  now,
  actions,
  showDate = true,
  variant = "standard",
}: {
  shift: Shift;
  tz: string;
  locationName?: string;
  now: Date;
  /** Under the details: Accept / Decline, Request a change. */
  actions?: React.ReactNode;
  showDate?: boolean;
  variant?: "standard" | "featured";
}) {
  const c = useColors();
  const state = shiftState(shift, now);
  const featured = variant === "featured";
  const faded = !featured && (state === "cancelled" || state === "completed");
  const roleColor = shift.position?.color ?? c.acc;
  const fg = featured ? c.onAccStrong : undefined;
  const meta = [locationName, formatHours(hoursBetween(shift.startsAt, shift.endsAt))].filter(Boolean).join(" · ");
  const when = featured ? "Today's shift" : showDate ? whenLabel(shift.startsAt, now, tz) : null;

  return (
    <View
      accessible
      accessibilityLabel={`${when ?? ""} ${timeRange(shift.startsAt, shift.endsAt, tz)}, ${shift.position?.name ?? "shift"}${locationName ? ` at ${locationName}` : ""}, ${SHIFT_STATE_INFO[state].label}`}
      style={{
        backgroundColor: c.surf,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: state === "needs_response" ? c.amber : c.brd,
        overflow: "hidden",
        opacity: faded ? 0.65 : 1,
      }}
    >
      <View
        style={{
          backgroundColor: featured ? c.accStrong : c.surf,
          borderLeftWidth: featured ? 0 : 4,
          borderLeftColor: roleColor,
          paddingVertical: featured ? 16 : 12,
          paddingHorizontal: 14,
          gap: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 20 }}>
          {when ? (
            <Text variant="caption" weight="600" style={{ color: fg ?? (state === "in_progress" ? c.acc : c.tx2), flexShrink: 1 }} numberOfLines={1}>
              {when}
            </Text>
          ) : (
            <View />
          )}
          {featured ? <FeaturedStatus label={SHIFT_STATE_INFO[state].label} /> : <ShiftStateBadge state={state} />}
        </View>
        <Text
          variant="title"
          style={{ fontSize: featured ? 22 : 18, color: fg, textDecorationLine: state === "cancelled" ? "line-through" : "none" }}
        >
          {timeRange(shift.startsAt, shift.endsAt, tz)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {!featured && shift.position && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: roleColor }} />}
          <Text variant="small" weight="500" style={{ color: fg ?? c.tx2, flexShrink: 1 }} numberOfLines={1}>
            {shift.position?.name ?? "No position"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {locationName && <Feather name="map-pin" size={12} color={fg ?? c.tx3} />}
          <Text variant="caption" style={{ color: fg ?? c.tx3, opacity: featured ? 0.85 : 1, flexShrink: 1 }} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        {shift.notes && (
          <View style={{ backgroundColor: featured ? "transparent" : c.surf2, borderRadius: 8, paddingHorizontal: featured ? 0 : 10, paddingVertical: 6, marginTop: 4 }}>
            <Text variant="small" style={{ color: fg ?? c.tx2 }}>{shift.notes}</Text>
          </View>
        )}
      </View>
      {actions && (
        <View style={{ borderTopWidth: 1, borderTopColor: c.divider, paddingHorizontal: 14, paddingVertical: 4 }}>
          {actions}
        </View>
      )}
    </View>
  );
}

/** The status on the emerald card: a translucent pill in the card's text colour. */
function FeaturedStatus({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, overflow: "hidden" }}>
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.onAccStrong, opacity: 0.16 }} />
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.onAccStrong }} />
      <Text variant="caption" weight="600" style={{ color: c.onAccStrong, fontSize: 11.5 }}>{label}</Text>
    </View>
  );
}

/** "Today", "Tomorrow, Dec 17", else "Fri, Nov 21", in the location's timezone. */
function whenLabel(startsAt: string, now: Date, tz: string): string {
  const today = dateKeyIn(now, tz);
  const day = dateKeyIn(startsAt, tz);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return `Tomorrow, ${dayLabel(day).split(", ").slice(1).join(", ")}`;
  return dayLabel(day);
}
