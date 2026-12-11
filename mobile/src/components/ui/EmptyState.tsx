import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { Button } from "./Button";
import { colors, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types/icon";

type EmptyStateProps = {
  icon?: IoniconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Tampilan kosong untuk daftar atau kondisi tanpa data. */
export function EmptyState({
  icon = "file-tray-outline",
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>
      <AppText variant="bodyStrong" align="center">
        {title}
      </AppText>
      <AppText variant="caption" color={colors.textMuted} align="center">
        {description}
      </AppText>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          variant="secondary"
          onPress={onAction}
          fullWidth={false}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  action: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.xl,
  },
});
