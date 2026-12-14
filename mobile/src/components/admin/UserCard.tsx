import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { Card } from "../ui/Card";
import { StatusPill } from "../ui/StatusPill";
import { colors, radius, spacing } from "@/theme";
import type { AdminUser } from "@/types/admin";
import type { IoniconName } from "@/types/icon";

type UserCardProps = {
  user: AdminUser;
  onPress: () => void;
  onDelete: () => void;
  deleting?: boolean;
};

/** Ringkasan karyawan pada layar admin. */
export function UserCard({
  user,
  onPress,
  onDelete,
  deleting = false,
}: UserCardProps) {
  const initials = user.nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${user.nama}`}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          <AppText variant="bodyStrong" color={colors.white}>
            {initials || "?"}
          </AppText>
        </View>

        <View style={styles.text}>
          <View style={styles.nameRow}>
            <AppText variant="bodyStrong" numberOfLines={1} style={styles.name}>
              {user.nama}
            </AppText>
            <StatusPill
              label={user.role === "admin" ? "Admin" : "Mekanik"}
              tone={user.role === "admin" ? "primary" : "muted"}
            />
          </View>
          <AppText variant="caption" color={colors.textMuted}>
            {user.nomorKaryawan}
            {user.division ? ` • ${user.division.namaDivisi}` : " • Tanpa divisi"}
          </AppText>
        </View>

        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>

      <View style={styles.divider} />

      <View style={styles.footer}>
        <View style={styles.badges}>
          <StatusPill
            label={user.isActive ? "Aktif" : "Nonaktif"}
            tone={user.isActive ? "success" : "danger"}
          />
          <View style={styles.permissions}>
            <PermissionIcon
              icon="images-outline"
              label="Galeri"
              allowed={user.allowGalleryUpload}
            />
            <PermissionIcon
              icon="location-outline"
              label="Lokasi"
              allowed={user.allowLocationTracking}
            />
            <PermissionIcon
              icon="shield-checkmark-outline"
              label="Tanpa scan"
              allowed={user.allowDirectReport}
            />
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${user.nama}`}
            onPress={onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <AppText variant="caption" color={colors.primary}>
              Edit
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${user.nama}`}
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
      </View>
    </Card>
  );
}

function PermissionIcon({
  icon,
  label,
  allowed,
}: {
  icon: IoniconName;
  label: string;
  allowed: boolean;
}) {
  return (
    <View style={styles.permission}>
      <Ionicons
        name={allowed ? icon : "close-circle-outline"}
        size={14}
        color={allowed ? colors.success : colors.textMuted}
      />
      <AppText
        variant="caption"
        color={allowed ? colors.success : colors.textMuted}
      >
        {label}
      </AppText>
    </View>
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
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  name: {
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
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  badges: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  permissions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  permission: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  action: {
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
