import * as React from "react";
import { RefreshControl, ScrollView, type ScrollViewProps } from "react-native";
import { useColors } from "@/theme/useColors";

/**
 * A tab's scrolling content, with pull to refresh. The tab bar and header
 * handle the safe areas.
 */
export function Screen({ children, onRefresh, contentContainerStyle, ...rest }: ScrollViewProps & { onRefresh?: () => Promise<unknown> }) {
  const c = useColors();
  const [refreshing, setRefreshing] = React.useState(false);
  const refresh = onRefresh
    ? () => {
        setRefreshing(true);
        void onRefresh().finally(() => setRefreshing(false));
      }
    : undefined;
  return (
    <ScrollView
      {...rest}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[{ padding: 16, paddingBottom: 32, gap: 12 }, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.acc} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}
