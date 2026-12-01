import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { useCancelShiftRequest } from "../hooks/useShiftRequests";

/** The requester takes back a request nobody has answered. */
export function WithdrawRequestButton({ orgId, requestId }: { orgId: string; requestId: string }) {
  const cancel = useCancelShiftRequest(orgId);
  return (
    <View style={{ gap: 6 }}>
      <Button size="sm" variant="secondary" label="Withdraw request" onPress={() => cancel.mutate({ requestId })} loading={cancel.isPending} style={{ alignSelf: "flex-start" }} />
      <ErrorText message={cancel.error ? apiErrorMessage(cancel.error, "Couldn't withdraw it.") : null} />
    </View>
  );
}
