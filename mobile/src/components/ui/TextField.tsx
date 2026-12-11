import { Ionicons } from "@expo/vector-icons";
import { useState, type RefObject } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

import { AppText } from "./AppText";
import { colors, radius, spacing, typography } from "@/theme";
import type { IoniconName } from "@/types/icon";

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  icon?: IoniconName;
  placeholder?: string;
  error?: string;
  hint?: string;
  secureTextEntry?: boolean;
  editable?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoCorrect?: TextInputProps["autoCorrect"];
  keyboardType?: TextInputProps["keyboardType"];
  returnKeyType?: TextInputProps["returnKeyType"];
  onSubmitEditing?: TextInputProps["onSubmitEditing"];
  maxLength?: number;
  multiline?: boolean;
  numberOfLines?: number;
  inputRef?: RefObject<TextInputInstance | null>;
  style?: StyleProp<ViewStyle>;
};

/** Input teks dengan label, ikon, pesan error, dan toggle password. */
export function TextField({
  label,
  value,
  onChangeText,
  icon,
  placeholder,
  error,
  hint,
  secureTextEntry = false,
  editable = true,
  autoCapitalize = "none",
  autoCorrect = false,
  keyboardType,
  returnKeyType,
  onSubmitEditing,
  maxLength,
  multiline = false,
  numberOfLines,
  inputRef,
  style,
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);

  const borderColor = error
    ? colors.danger
    : focused
      ? colors.primary
      : colors.border;

  return (
    <View style={style}>
      <AppText variant="bodyStrong" style={styles.label}>
        {label}
      </AppText>

      <View
        style={[
          styles.field,
          { borderColor },
          multiline && styles.fieldMultiline,
          focused && styles.fieldFocused,
          !editable && styles.fieldDisabled,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? colors.primary : colors.textMuted}
          />
        ) : null}

        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secureTextEntry && hidden}
          editable={editable}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          keyboardType={keyboardType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          multiline={multiline}
          numberOfLines={numberOfLines}
          textAlignVertical={multiline ? "top" : "center"}
          style={[styles.input, multiline && styles.inputMultiline]}
        />

        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hidden ? "Tampilkan password" : "Sembunyikan password"
            }
            hitSlop={10}
            onPress={() => setHidden((current) => !current)}
          >
            <Ionicons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <AppText variant="caption" color={colors.danger} style={styles.message}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color={colors.textMuted} style={styles.message}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs + 2,
  },
  field: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  fieldFocused: {
    backgroundColor: colors.white,
  },
  fieldDisabled: {
    backgroundColor: colors.surfaceMuted,
  },
  fieldMultiline: {
    alignItems: "flex-start",
    paddingTop: spacing.md,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.md,
    ...typography.body,
    color: colors.text,
  },
  inputMultiline: {
    minHeight: 92,
    paddingTop: 0,
  },
  message: {
    marginTop: spacing.xs + 2,
  },
});
