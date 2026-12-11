import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "./AppText";
import { colors, radius, spacing } from "@/theme";

export type SelectOption = {
  value: number;
  label: string;
  description?: string;
};

type SelectFieldProps = {
  label: string;
  placeholder: string;
  value: number | null;
  options: SelectOption[];
  onChange: (value: number) => void;
  error?: string;
  disabled?: boolean;
  loading?: boolean;
  emptyText?: string;
};

/**
 * Input pilihan sederhana dengan modal bottom sheet.
 * Dipakai untuk memilih mesin tanpa menambah dependensi picker eksternal.
 */
export function SelectField({
  label,
  placeholder,
  value,
  options,
  onChange,
  error,
  disabled = false,
  loading = false,
  emptyText = "Belum ada pilihan tersedia.",
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const selected = options.find((option) => option.value === value) ?? null;

  const close = () => setOpen(false);

  return (
    <View>
      <AppText variant="bodyStrong" style={styles.label}>
        {label}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        disabled={disabled || loading}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          open && styles.fieldActive,
          error ? styles.fieldError : null,
          (disabled || loading) && styles.fieldDisabled,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons
          name="construct-outline"
          size={18}
          color={open ? colors.primary : colors.textMuted}
        />
        <View style={styles.fieldText}>
          <AppText
            variant="body"
            color={selected ? colors.text : colors.textMuted}
            numberOfLines={1}
          >
            {selected?.label ?? placeholder}
          </AppText>
          {selected?.description ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {selected.description}
            </AppText>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        )}
      </Pressable>

      {error ? (
        <AppText variant="caption" color={colors.danger} style={styles.message}>
          {error}
        </AppText>
      ) : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Tutup pilihan"
            onPress={close}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.lg },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitle}>
                <AppText variant="subheading">{label}</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Pilih satu data di bawah ini.
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                hitSlop={8}
                onPress={close}
                style={styles.close}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.options}
              keyboardShouldPersistTaps="handled"
            >
              {options.length === 0 ? (
                <AppText
                  variant="caption"
                  color={colors.textMuted}
                  align="center"
                  style={styles.empty}
                >
                  {emptyText}
                </AppText>
              ) : (
                options.map((option) => {
                  const active = option.value === value;

                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        onChange(option.value);
                        close();
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        active && styles.optionActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.optionText}>
                        <AppText variant="bodyStrong">{option.label}</AppText>
                        {option.description ? (
                          <AppText
                            variant="caption"
                            color={colors.textMuted}
                            numberOfLines={2}
                          >
                            {option.description}
                          </AppText>
                        ) : null}
                      </View>
                      {active ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color={colors.primary}
                        />
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs + 2,
  },
  field: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  fieldActive: {
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  fieldDisabled: {
    opacity: 0.55,
  },
  fieldText: {
    flex: 1,
    gap: 1,
  },
  pressed: {
    opacity: 0.75,
  },
  message: {
    marginTop: spacing.xs + 2,
  },
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(9, 41, 70, 0.45)",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    maxHeight: "78%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  sheetTitle: {
    flex: 1,
    gap: 2,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  options: {
    flexGrow: 0,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionActive: {
    backgroundColor: colors.primarySoft,
    borderBottomColor: colors.primarySoft,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  empty: {
    paddingVertical: spacing.xxl,
  },
});
