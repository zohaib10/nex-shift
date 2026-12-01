import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useRespondToSwap } from "../hooks/useShiftRequests";

/** The coworker's answer to a swap. Agreeing sends it to a manager; nothing changes yet. */
export function SwapAnswerActions({ orgId, requestId }: { orgId: string; requestId: string }) {
  const respond = useRespondToSwap(orgId);
  return (
    <View style={{ gap: 8 }}>
      <Text variant="small" color="tx2">If you agree, a manager still has to approve it.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button size="sm" label="Agree to swap" icon="check" onPress={() => respond.mutate({ requestId, accept: true })} loading={respond.isPending && respond.variables?.accept} disabled={respond.isPending} />
        <Button size="sm" variant="secondary" label="Decline" icon="x" onPress={() => respond.mutate({ requestId, accept: false })} loading={respond.isPending && respond.variables?.accept === false} disabled={respond.isPending} />
      </View>
      <ErrorText message={respond.error ? apiErrorMessage(respond.error, "Couldn't send your answer.") : null} />
    </View>
  );
}
