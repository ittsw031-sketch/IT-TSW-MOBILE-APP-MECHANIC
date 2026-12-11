import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { Card } from "../ui/Card";
import { ReportStatusBadge } from "./ReportStatusBadge";
import {
  formatDurationText,
  formatWibDateTime,
} from "@/lib/datetime";
import { colors, radius, spacing } from "@/theme";
import type { WorkReport } from "@/types/report";

type ReportCardProps = {
  report: WorkReport;
  onPress: () => void;
};

/** Ringkasan satu laporan pada halaman riwayat. */
export function ReportCard({ report, onPress }: ReportCardProps) {
  const machineLabel = report.machine
    ? `${report.machine.kodeMesin ?? "-"} - ${report.machine.namaMesin ?? "-"}`
    : "Mesin tidak tersedia";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Laporan ${report.id}, ${machineLabel}`}
      onPress={onPress}
      style={({ pressed }) => [styles.wrapper, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.topRow}>
          <ReportStatusBadge status={report.status} />
          <AppText variant="caption" color={colors.textMuted}>
            {formatWibDateTime(report.createdAt)}
          </AppText>
        </View>

        <View style={styles.titleRow}>
          <View style={styles.machineIcon}>
            <Ionicons name="construct-outline" size={18} color={colors.primary} />
          </View>
          <View style={styles.titleText}>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {machineLabel}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Laporan #{report.id}
            </AppText>
          </View>
        </View>

        <AppText variant="caption" color={colors.text} numberOfLines={2}>
          {report.kerusakan}
        </AppText>

        <View style={styles.footer}>
          <View style={styles.duration}>
            <Ionicons name="time-outline" size={15} color={colors.textMuted} />
            <AppText variant="caption" color={colors.textMuted}>
              {report.durationSeconds === null
                ? "Durasi belum tersedia"
                : formatDurationText(report.durationSeconds)}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.md,
  },
  pressed: {
    opacity: 0.8,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  machineIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  titleText: {
    flex: 1,
    gap: 1,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  duration: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
  },
});
