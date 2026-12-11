import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "./AppText";
import { colors, radius, spacing } from "@/theme";

export type ChoiceOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

type ChoiceFieldProps<T extends string> = {
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  error?: string;
  disabled?: boolean;
};

/** Pilihan pendek berbentuk chip, mis. role atau status mesin. */
export function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
  error,
  disabled = false,
}: ChoiceFieldProps<T>) {
  return (
    <View>
      <AppText variant="bodyStrong" style={styles.label}>
        {label}
      </AppText>

      <View style={styles.options}>
        {options.map((option) => {
          const active = option.value === value;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled }}
              disabled={disabled}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.option,
                active && styles.optionActive,
                disabled && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <AppText
                variant="bodyStrong"
                color={active ? colors.white : colors.text}
              >
                {option.label}
              </AppText>
              {option.description ? (
                <AppText
                  variant="caption"
                  color={active ? colors.primarySoft : colors.textMuted}
                >
                  {option.description}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <AppText variant="caption" color={colors.danger} style={styles.message}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs + 2,
  },
  options: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  option: {
    minWidth: 96,
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.8,
  },
  message: {
    marginTop: spacing.xs + 2,
  },
});
