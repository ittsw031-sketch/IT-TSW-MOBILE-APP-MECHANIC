import { StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { colors, radius, spacing } from "@/theme";

export type StatusTone =
  | "success"
  | "danger"
  | "warning"
  | "muted"
  | "primary";

const TONES: Record<StatusTone, { background: string; foreground: string }> = {
  success: { background: colors.successSoft, foreground: colors.success },
  danger: { background: colors.dangerSoft, foreground: colors.danger },
  warning: { background: colors.warningSoft, foreground: colors.warning },
  muted: { background: colors.surfaceMuted, foreground: colors.textMuted },
  primary: { background: colors.primarySoft, foreground: colors.primary },
};

/** Label status kecil untuk akun, mesin, dan baris import. */
export function StatusPill({
  label,
  tone = "muted",
}: {
  label: string;
  tone?: StatusTone;
}) {
  const palette = TONES[tone];

  return (
    <View style={[styles.pill, { backgroundColor: palette.background }]}>
      <AppText variant="label" color={palette.foreground}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
  },
});
