import { StyleSheet, Switch, View } from "react-native";

import { AppText } from "./AppText";
import { colors, spacing } from "@/theme";

type SwitchFieldProps = {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

/** Baris pengaturan dengan Switch untuk izin dan status akun. */
export function SwitchField({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
}: SwitchFieldProps) {
  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      <View style={styles.text}>
        <AppText variant="bodyStrong">{label}</AppText>
        {description ? (
          <AppText variant="caption" color={colors.textMuted}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.borderStrong, true: colors.primary }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.borderStrong}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  disabled: {
    opacity: 0.55,
  },
});
