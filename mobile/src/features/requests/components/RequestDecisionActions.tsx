import * as React from "react";
import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { TextField } from "@/components/ui/TextField";
import { useDecideShiftRequest } from "../hooks/useShiftRequests";

/** Approve / Deny for a manager, with an optional note the requester sees. */
export function RequestDecisionActions({ orgId, requestId }: { orgId: string; requestId: string }) {
  const decide = useDecideShiftRequest(orgId);
  const [note, setNote] = React.useState("");
  const send = (approve: boolean) => decide.mutate({ requestId, approve, ...(note.trim() ? { note: note.trim() } : {}) });
  return (
    <View style={{ gap: 8 }}>
      <TextField value={note} onChangeText={setNote} maxLength={500} placeholder="Note to them (optional)" style={{ paddingVertical: 9, fontSize: 14 }} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button size="sm" label="Approve" icon="check" onPress={() => send(true)} loading={decide.isPending && decide.variables?.approve} disabled={decide.isPending} />
        <Button size="sm" variant="secondary" label="Deny" icon="x" onPress={() => send(false)} loading={decide.isPending && decide.variables?.approve === false} disabled={decide.isPending} />
      </View>
      <ErrorText message={decide.error ? apiErrorMessage(decide.error, "Couldn't save your decision.") : null} />
    </View>
  );
}
