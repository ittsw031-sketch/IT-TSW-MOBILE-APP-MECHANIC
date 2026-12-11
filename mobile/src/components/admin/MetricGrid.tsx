import { StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { colors, radius, spacing } from "@/theme";

export type MetricTone = "primary" | "success" | "warning" | "danger" | "muted";

export type MetricItem = {
  label: string;
  value: string;
  hint?: string;
  tone?: MetricTone;
};

const TONE_COLOR: Record<MetricTone, string> = {
  primary: colors.primary,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  muted: colors.text,
};

/** Grid kartu ringkasan angka untuk rekapan dan performa. */
export function MetricGrid({ items }: { items: MetricItem[] }) {
  return (
    <View style={styles.grid}>
      {items.map((item) => (
        <View key={item.label} style={styles.card}>
          <AppText variant="label" color={colors.textMuted}>
            {item.label}
          </AppText>
          <AppText
            variant="heading"
            color={TONE_COLOR[item.tone ?? "muted"]}
            style={styles.value}
          >
            {item.value}
          </AppText>
          {item.hint ? (
            <AppText variant="caption" color={colors.textMuted}>
              {item.hint}
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  card: {
    flexGrow: 1,
    flexBasis: "47%",
    minWidth: 140,
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  value: {
    fontVariant: ["tabular-nums"],
  },
});
