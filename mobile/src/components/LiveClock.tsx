import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { AppText } from "./ui/AppText";
import { Card } from "./ui/Card";
import { useNow } from "@/hooks/useNow";
import { formatWibDateLong, formatWibTime } from "@/lib/datetime";
import { colors, radius, spacing } from "@/theme";

type LiveClockProps = {
  compact?: boolean;
};

/** Tanggal & jam real-time zona Asia/Jakarta yang diperbarui tiap detik. */
export function LiveClock({ compact = false }: LiveClockProps) {
  const now = useNow(1000);

  return (
    <Card style={[styles.card, compact && styles.cardCompact]}>
      <View style={styles.icon}>
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <AppText variant="caption" color={colors.textMuted}>
          {formatWibDateLong(now)}
        </AppText>
        <View style={styles.timeRow}>
          <AppText variant={compact ? "heading" : "title"} style={styles.time}>
            {formatWibTime(now)}
          </AppText>
          <AppText variant="label" color={colors.textMuted}>
            WIB
          </AppText>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  cardCompact: {
    padding: spacing.md,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    gap: 2,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  time: {
    fontVariant: ["tabular-nums"],
  },
});
