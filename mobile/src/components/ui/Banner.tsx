import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { colors, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types/icon";

type BannerTone = "error" | "info" | "success" | "warning";

type BannerProps = {
  message: string;
  tone?: BannerTone;
  title?: string;
};

const TONES: Record<
  BannerTone,
  { background: string; border: string; text: string; icon: IoniconName }
> = {
  error: {
    background: colors.dangerSoft,
    border: colors.danger,
    text: colors.danger,
    icon: "alert-circle",
  },
  info: {
    background: colors.primarySoft,
    border: colors.primary,
    text: colors.primary,
    icon: "information-circle",
  },
  success: {
    background: colors.successSoft,
    border: colors.success,
    text: colors.success,
    icon: "checkmark-circle",
  },
  warning: {
    background: colors.warningSoft,
    border: colors.warning,
    text: colors.warning,
    icon: "warning",
  },
};

/** Kotak pesan untuk error, info, atau sukses. */
export function Banner({ message, tone = "error", title }: BannerProps) {
  const palette = TONES[tone];

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.container,
        { backgroundColor: palette.background, borderColor: palette.border },
      ]}
    >
      <Ionicons name={palette.icon} size={20} color={palette.text} />
      <View style={styles.body}>
        {title ? (
          <AppText variant="bodyStrong" color={palette.text}>
            {title}
          </AppText>
        ) : null}
        <AppText variant="caption" color={palette.text}>
          {message}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  body: {
    flex: 1,
    gap: 2,
  },
});
