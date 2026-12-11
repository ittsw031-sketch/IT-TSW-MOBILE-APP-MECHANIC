import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { colors, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types/icon";
import type { ReportStatus } from "@/types/report";

const STATUS: Record<
  ReportStatus,
  { label: string; icon: IoniconName; background: string; foreground: string }
> = {
  draft: {
    label: "Draft",
    icon: "document-text-outline",
    background: colors.surfaceMuted,
    foreground: colors.textMuted,
  },
  in_progress: {
    label: "Berlangsung",
    icon: "time-outline",
    background: colors.warningSoft,
    foreground: colors.warning,
  },
  selesai: {
    label: "Selesai",
    icon: "checkmark-circle-outline",
    background: colors.successSoft,
    foreground: colors.success,
  },
};

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const tone = STATUS[status];

  return (
    <View style={[styles.badge, { backgroundColor: tone.background }]}>
      <Ionicons name={tone.icon} size={14} color={tone.foreground} />
      <AppText variant="label" color={tone.foreground}>
        {tone.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 1,
    alignSelf: "flex-start",
  },
});
