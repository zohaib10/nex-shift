import * as React from "react";
import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useRespondToShift } from "../hooks/useShifts";

/** Accept / Decline for a shift outside their availability. Declining asks twice: the shift goes back to open. */
export function ShiftResponseActions({ orgId, shiftId }: { orgId: string; shiftId: string }) {
  const respond = useRespondToShift(orgId);
  const [confirm, setConfirm] = React.useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text variant="small" color="tx2">This is outside your availability. Can you work it?</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          size="sm"
          label="Accept"
          icon="check"
          loading={respond.isPending && respond.variables?.accept}
          disabled={respond.isPending}
          onPress={() => respond.mutate({ shiftId, accept: true })}
        />
        <Button
          size="sm"
          variant={confirm ? "danger" : "secondary"}
          label={confirm ? "Tap again to decline" : "Decline"}
          icon="x"
          loading={respond.isPending && respond.variables?.accept === false}
          disabled={respond.isPending}
          onPress={() => (confirm ? respond.mutate({ shiftId, accept: false }) : setConfirm(true))}
        />
      </View>
      <ErrorText message={respond.error ? apiErrorMessage(respond.error, "Couldn't send your answer.") : null} />
    </View>
  );
}
