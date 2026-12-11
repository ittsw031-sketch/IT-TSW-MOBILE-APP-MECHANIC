import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { Card } from "../ui/Card";
import { StatusPill, type StatusTone } from "../ui/StatusPill";
import { colors, radius, spacing } from "@/theme";
import type { Machine, MachineStatus } from "@/types/report";

const STATUS_LABEL: Record<
  MachineStatus,
  { label: string; tone: StatusTone }
> = {
  normal: { label: "Normal", tone: "success" },
  rusak: { label: "Rusak", tone: "danger" },
  maintenance: { label: "Maintenance", tone: "warning" },
};

type MachineCardProps = {
  machine: Machine;
  onPress: () => void;
  onDelete: () => void;
  deleting?: boolean;
};

/** Ringkasan mesin pada layar admin. */
export function MachineCard({
  machine,
  onPress,
  onDelete,
  deleting = false,
}: MachineCardProps) {
  const status = STATUS_LABEL[machine.status];

  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit mesin ${machine.namaMesin}`}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <Ionicons name="construct-outline" size={20} color={colors.primary} />
        </View>

        <View style={styles.text}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" numberOfLines={1} style={styles.title}>
              {machine.namaMesin}
            </AppText>
            <StatusPill label={status.label} tone={status.tone} />
          </View>
          <AppText variant="caption" color={colors.textMuted}>
            {machine.kodeMesin}
            {machine.division ? ` • ${machine.division.namaDivisi}` : ""}
          </AppText>
          {machine.merkTipe ? (
            <AppText variant="caption" color={colors.textMuted}>
              {machine.merkTipe}
            </AppText>
          ) : null}
        </View>

        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>

      <View style={styles.divider} />

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit mesin ${machine.namaMesin}`}
          onPress={onPress}
          style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
        >
          <Ionicons name="create-outline" size={16} color={colors.primary} />
          <AppText variant="caption" color={colors.primary}>
            Edit
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hapus mesin ${machine.namaMesin}`}
          disabled={deleting}
          hitSlop={6}
          onPress={onDelete}
          style={({ pressed }) => [
            styles.delete,
            pressed && styles.pressed,
            deleting && styles.disabled,
          ]}
        >
          {deleting ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          )}
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
    overflow: "hidden",
    marginBottom: spacing.md,
  },
  body: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  pressed: {
    opacity: 0.75,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    flexShrink: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  edit: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  delete: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
});
