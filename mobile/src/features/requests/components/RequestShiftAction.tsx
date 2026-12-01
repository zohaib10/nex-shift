import * as React from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { openRequestOf, type Shift } from "@/features/schedule/hooks/useShifts";
import { REQUEST_STATUS_INFO, REQUEST_TYPE_LABEL } from "../utils/labels";
import { ShiftRequestSheet } from "./ShiftRequestSheet";

/**
 * Under one of your upcoming shifts: "Request a change", or the request
 * already open on it. Show it only for published shifts that haven't started.
 */
export function RequestShiftAction({ orgId, shift, tz }: { orgId: string; shift: Shift; tz: string }) {
  const [open, setOpen] = React.useState(false);
  const [seq, setSeq] = React.useState(0);
  const existing = openRequestOf(shift);

  if (existing) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text variant="small" color="amber" weight="500" style={{ flexShrink: 1 }}>
          {REQUEST_TYPE_LABEL[existing.type]} requested · {REQUEST_STATUS_INFO[existing.status].label.toLowerCase()}
        </Text>
        <Pressable onPress={() => router.push("/requests")} hitSlop={8}>
          <Text variant="small" color="acc" weight="600">View →</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <>
      <Button size="sm" variant="secondary" icon="repeat" label="Request a change" onPress={() => { setSeq(seq + 1); setOpen(true); }} style={{ alignSelf: "flex-start" }} />
      {/* A fresh form each time it opens. */}
      <ShiftRequestSheet key={seq} visible={open} onClose={() => setOpen(false)} orgId={orgId} shift={shift} tz={tz} />
    </>
  );
}
