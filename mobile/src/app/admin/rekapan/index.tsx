import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import {
  downloadRecapExport,
  fetchRecap,
  type ExportFormat,
} from "@/api/recaps";
import { useAuth } from "@/auth/AuthContext";
import { MetricGrid } from "@/components/admin/MetricGrid";
import { RecapFilterFields } from "@/components/admin/RecapFilterFields";
import { ReportStatusBadge } from "@/components/report/ReportStatusBadge";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { StatusPill } from "@/components/ui/StatusPill";
import { useAdminReferenceData } from "@/hooks/useAdminReferenceData";
import {
  addDaysToDateString,
  formatDateOnlyLong,
  formatDurationClock,
  formatDurationText,
  formatWibDateTime,
  todayWibDateString,
} from "@/lib/datetime";
import {
  isRecapQueryReady,
  recapFilterSummary,
  toRecapQuery,
} from "@/lib/recap-params";
import { colors, radius, spacing } from "@/theme";
import {
  RECAP_PERIOD_LABELS,
  type RecapFilterState,
  type RecapResponse,
} from "@/types/recap";

export default function RekapanScreen() {
  const { token } = useAuth();
  const reference = useAdminReferenceData(token);

  const [filters, setFilters] = useState<RecapFilterState>(() => {
    const today = todayWibDateString();
    return {
      period: "monthly",
      date: today,
      from: addDaysToDateString(today, -30),
      to: today,
      userId: null,
      divisionId: null,
      machineId: null,
    };
  });

  const [recap, setRecap] = useState<RecapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const employeeMissing =
    filters.period === "employee" && filters.userId === null;
  const rangeInvalid =
    filters.period === "employee" && filters.from > filters.to;
  const ready = isRecapQueryReady(filters);
  const canQuery = Boolean(token) && ready;

  useEffect(() => {
    if (!token || !ready) {
      return;
    }

    let active = true;

    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);

      void fetchRecap(token, toRecapQuery(filters))
        .then((data) => {
          if (!active) {
            return;
          }

          setRecap(data);
          setError(null);
        })
        .catch((caught: unknown) => {
          if (!active) {
            return;
          }

          setRecap(null);
          setError(
            caught instanceof ApiError
              ? caught.message
              : "Rekapan gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        })
        .finally(() => {
          if (active) {
            setLoading(false);
          }
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, ready, filters, reloadKey]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin");
    }
  };

  const updateFilters = (patch: Partial<RecapFilterState>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setRecap(null);
    setError(null);
    setExportError(null);
    setLoading(true);
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const handleExport = async (format: ExportFormat) => {
    if (!token || !ready || exporting !== null) {
      return;
    }

    setExporting(format);
    setExportError(null);

    try {
      const file = await downloadRecapExport(
        token,
        toRecapQuery(filters),
        format,
      );

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(
          "File tersimpan",
          `File berhasil diunduh tetapi fitur bagikan tidak tersedia.\n\n${file.uri}`,
        );
        return;
      }

      await Sharing.shareAsync(file.uri, {
        ...(Platform.OS === "android" ? { mimeType: file.mimeType } : {}),
        dialogTitle:
          format === "excel"
            ? "Bagikan Rekapan Excel"
            : "Bagikan Rekapan PDF",
      });
    } catch (caught) {
      setExportError(
        caught instanceof ApiError
          ? caught.message
          : "File gagal diunduh. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Rekapan & Export"
        subtitle="Mingguan, bulanan, tahunan, dan per karyawan."
        onBack={goBack}
      />

      <RecapFilterFields
        value={filters}
        onChange={updateFilters}
        users={reference.users}
        divisions={reference.divisions}
        machines={reference.machines}
        loadingReferenceData={reference.loading}
      />

      {reference.error ? (
        <View style={styles.notice}>
          <Banner tone="error" message={reference.error} />
          <Button
            label="Muat ulang data filter"
            icon="refresh-outline"
            variant="secondary"
            onPress={reference.reload}
          />
        </View>
      ) : null}

      {employeeMissing ? (
        <Card style={styles.hintCard}>
          <Ionicons name="person-outline" size={24} color={colors.primary} />
          <View style={styles.hintText}>
            <AppText variant="bodyStrong">Pilih karyawan</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              Rekapan per karyawan memerlukan karyawan dan rentang tanggal WIB.
            </AppText>
          </View>
        </Card>
      ) : null}

      {rangeInvalid ? (
        <View style={styles.notice}>
          <Banner
            tone="error"
            message="Tanggal akhir tidak boleh lebih awal daripada tanggal mulai."
          />
        </View>
      ) : null}

      {error ? (
        <View style={styles.notice}>
          <Banner tone="error" message={error} />
          <Button
            label="Coba lagi"
            icon="refresh-outline"
            variant="secondary"
            onPress={retry}
          />
        </View>
      ) : null}

      {canQuery && loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Menghitung rekapan...
          </AppText>
        </View>
      ) : null}

      {recap ? (
        <>
          <Card style={styles.rangeCard}>
            <View style={styles.rangeTop}>
              <StatusPill
                label={RECAP_PERIOD_LABELS[recap.period]}
                tone="primary"
              />
              <AppText variant="caption" color={colors.textMuted}>
                {recap.timezone}
              </AppText>
            </View>
            <AppText variant="bodyStrong">
              {formatDateOnlyLong(recap.range.from)} —{" "}
              {formatDateOnlyLong(recap.range.to)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {recapFilterSummary({
                employeeName: recap.employee?.nama ?? null,
                divisionName: recap.division?.namaDivisi ?? null,
                machineName: recap.machine
                  ? `${recap.machine.kodeMesin} - ${recap.machine.namaMesin}`
                  : null,
              })}
            </AppText>
          </Card>

          <MetricGrid
            items={[
              {
                label: "Total Laporan",
                value: String(recap.summary.totalReports),
                tone: "primary",
              },
              {
                label: "Selesai",
                value: String(recap.summary.completedReports),
                tone: "success",
              },
              {
                label: "Belum Selesai",
                value: String(recap.summary.unfinishedReports),
                tone: "warning",
              },
              {
                label: "Total Durasi",
                value: formatDurationClock(recap.summary.totalDurationSeconds),
                hint: formatDurationText(
                  recap.summary.totalDurationSeconds,
                ),
              },
              {
                label: "Rata-rata Durasi",
                value: formatDurationClock(
                  recap.summary.averageDurationSeconds,
                ),
                hint: formatDurationText(
                  recap.summary.averageDurationSeconds,
                ),
              },
            ]}
          />

          <View style={styles.exportSection}>
            <AppText variant="bodyStrong">Export & Bagikan</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              File dibuat dari filter yang sedang aktif dan memerlukan token
              login.
            </AppText>

            {exportError ? (
              <Banner tone="error" message={exportError} />
            ) : null}

            <View style={styles.exportRow}>
              <Button
                label="Excel (.xlsx)"
                icon="grid-outline"
                fullWidth={false}
                loading={exporting === "excel"}
                disabled={!ready || exporting !== null}
                onPress={() => {
                  void handleExport("excel");
                }}
                style={styles.flex}
              />
              <Button
                label="PDF (.pdf)"
                icon="document-text-outline"
                variant="secondary"
                fullWidth={false}
                loading={exporting === "pdf"}
                disabled={!ready || exporting !== null}
                onPress={() => {
                  void handleExport("pdf");
                }}
                style={styles.flex}
              />
            </View>
          </View>

          <AppText variant="subheading" style={styles.sectionTitle}>
            Rekap per Karyawan
          </AppText>

          {recap.employees.length === 0 ? (
            <EmptyState
              icon="bar-chart-outline"
              title="Belum ada data"
              description="Tidak ada laporan pada periode dan filter yang dipilih."
            />
          ) : (
            recap.employees.map((employee) => {
              const initials = employee.nama
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() ?? "")
                .join("");

              return (
                <Card key={employee.id} style={styles.employeeCard}>
                  <View style={styles.employeeHeader}>
                    <View style={styles.avatar}>
                      <AppText variant="bodyStrong" color={colors.white}>
                        {initials || "?"}
                      </AppText>
                    </View>
                    <View style={styles.employeeText}>
                      <AppText variant="bodyStrong">{employee.nama}</AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        {employee.nomorKaryawan}
                        {employee.division
                          ? ` • ${employee.division.namaDivisi}`
                          : ""}
                      </AppText>
                    </View>
                    <StatusPill
                      label={`${employee.completedReports}/${employee.totalReports}`}
                      tone="success"
                    />
                  </View>

                  <View style={styles.employeeStats}>
                    <EmployeeStat
                      label="Selesai"
                      value={String(employee.completedReports)}
                    />
                    <EmployeeStat
                      label="Belum"
                      value={String(employee.unfinishedReports)}
                    />
                    <EmployeeStat
                      label="Total Durasi"
                      value={formatDurationClock(
                        employee.totalDurationSeconds,
                      )}
                    />
                    <EmployeeStat
                      label="Rata-rata"
                      value={formatDurationClock(
                        employee.averageDurationSeconds,
                      )}
                    />
                  </View>
                </Card>
              );
            })
          )}

          {recap.period === "employee" ? (
            <>
              <AppText variant="subheading" style={styles.sectionTitle}>
                Detail Laporan
              </AppText>

              {(recap.reports ?? []).length === 0 ? (
                <EmptyState
                  icon="document-text-outline"
                  title="Belum ada laporan"
                  description="Karyawan ini belum memiliki laporan pada rentang tanggal tersebut."
                />
              ) : (
                (recap.reports ?? []).map((report) => (
                  <Card key={report.id} style={styles.reportCard}>
                    <View style={styles.reportTop}>
                      <ReportStatusBadge status={report.status} />
                      <AppText variant="caption" color={colors.textMuted}>
                        {formatWibDateTime(report.createdAt)}
                      </AppText>
                    </View>
                    <AppText variant="bodyStrong">
                      {report.machine.kodeMesin} - {report.machine.namaMesin}
                    </AppText>
                    <AppText
                      variant="caption"
                      color={colors.textMuted}
                      numberOfLines={2}
                    >
                      {report.kerusakan}
                    </AppText>
                    <View style={styles.reportFooter}>
                      <Ionicons
                        name="time-outline"
                        size={15}
                        color={colors.textMuted}
                      />
                      <AppText variant="caption" color={colors.textMuted}>
                        {formatDurationText(report.durationSeconds)}
                      </AppText>
                    </View>
                  </Card>
                ))
              )}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function EmployeeStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.employeeStat}>
      <AppText variant="caption" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.employeeStatValue}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  hintCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
  },
  hintText: {
    flex: 1,
    gap: 2,
  },
  loading: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  rangeCard: {
    gap: 3,
    marginTop: spacing.md,
  },
  rangeTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  exportSection: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  exportRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  employeeCard: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  employeeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  employeeText: {
    flex: 1,
    gap: 1,
  },
  employeeStats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  employeeStat: {
    flexGrow: 1,
    flexBasis: "22%",
    minWidth: 68,
    gap: 1,
  },
  employeeStatValue: {
    fontVariant: ["tabular-nums"],
  },
  reportCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  reportTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  reportFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
});
