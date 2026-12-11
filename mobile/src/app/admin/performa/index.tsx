import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { fetchPerformance } from "@/api/recaps";
import { useAuth } from "@/auth/AuthContext";
import { MetricGrid } from "@/components/admin/MetricGrid";
import { RecapFilterFields } from "@/components/admin/RecapFilterFields";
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
  type PerformanceResponse,
  type RecapFilterState,
} from "@/types/recap";

export default function PerformaScreen() {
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

  const [performance, setPerformance] =
    useState<PerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const ready = isRecapQueryReady(filters);

  useEffect(() => {
    if (!token || !ready) {
      return;
    }

    let active = true;

    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);

      void fetchPerformance(token, toRecapQuery(filters))
        .then((data) => {
          if (!active) {
            return;
          }

          setPerformance(data);
          setError(null);
        })
        .catch((caught: unknown) => {
          if (!active) {
            return;
          }

          setPerformance(null);
          setError(
            caught instanceof ApiError
              ? caught.message
              : "Data performa gagal dimuat. Periksa koneksi lalu coba lagi.",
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
    setPerformance(null);
    setError(null);
    setLoading(true);
  };

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  const maxCompleted = performance
    ? Math.max(
        1,
        ...performance.employees.map((employee) => employee.completedReports),
      )
    : 1;

  return (
    <Screen>
      <PageHeader
        title="Grafik Performa"
        subtitle="Jumlah pekerjaan selesai & rata-rata durasi."
        onBack={goBack}
      />

      <RecapFilterFields
        value={filters}
        onChange={updateFilters}
        users={reference.users}
        divisions={reference.divisions}
        machines={reference.machines}
        loadingReferenceData={reference.loading}
        allowEmployee={false}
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

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Menghitung performa karyawan...
          </AppText>
        </View>
      ) : null}

      {performance && !loading ? (
        <>
          <Card style={styles.rangeCard}>
            <View style={styles.rangeTop}>
              <StatusPill
                label={RECAP_PERIOD_LABELS[performance.period]}
                tone="primary"
              />
              <AppText variant="caption" color={colors.textMuted}>
                {performance.timezone}
              </AppText>
            </View>
            <AppText variant="bodyStrong">
              {formatDateOnlyLong(performance.range.from)} —{" "}
              {formatDateOnlyLong(performance.range.to)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {recapFilterSummary({
                employeeName: performance.filters.userId
                  ? (() => {
                      const user = reference.users.find(
                        (item) => item.id === performance.filters.userId,
                      );
                      return user
                        ? `${user.nama} (${user.nomorKaryawan})`
                        : `Karyawan #${performance.filters.userId}`;
                    })()
                  : null,
                divisionName: performance.filters.divisionId
                  ? reference.divisions.find(
                      (division) =>
                        division.id === performance.filters.divisionId,
                    )?.namaDivisi ?? `Divisi #${performance.filters.divisionId}`
                  : null,
                machineName: performance.filters.machineId
                  ? (() => {
                      const machine = reference.machines.find(
                        (item) => item.id === performance.filters.machineId,
                      );
                      return machine
                        ? `${machine.kodeMesin} - ${machine.namaMesin}`
                        : `Mesin #${performance.filters.machineId}`;
                    })()
                  : null,
              })}
            </AppText>
          </Card>

          <MetricGrid
            items={[
              {
                label: "Total Laporan",
                value: String(performance.summary.totalReports),
                tone: "primary",
              },
              {
                label: "Selesai",
                value: String(performance.summary.completedReports),
                tone: "success",
              },
              {
                label: "Karyawan Tampil",
                value: String(performance.employees.length),
                hint: "Minimal 1 pekerjaan selesai",
              },
              {
                label: "Rata-rata Durasi",
                value: formatDurationClock(
                  performance.summary.averageDurationSeconds,
                ),
                hint: formatDurationText(
                  performance.summary.averageDurationSeconds,
                ),
              },
            ]}
          />

          <AppText variant="subheading" style={styles.sectionTitle}>
            Pekerjaan Selesai per Karyawan
          </AppText>

          {performance.employees.length === 0 ? (
            <EmptyState
              icon="bar-chart-outline"
              title="Belum ada pekerjaan selesai"
              description="Belum ada laporan berstatus selesai pada periode dan filter ini."
            />
          ) : (
            <Card style={styles.chartCard}>
              {performance.employees.map((employee, index) => {
                const width = Math.max(
                  5,
                  Math.round(
                    (employee.completedReports / maxCompleted) * 100,
                  ),
                );

                return (
                  <View
                    key={employee.id}
                    style={[
                      styles.barItem,
                      index === performance.employees.length - 1 &&
                        styles.barItemLast,
                    ]}
                  >
                    <View style={styles.barHeader}>
                      <View style={styles.barTitle}>
                        <AppText variant="bodyStrong" numberOfLines={1}>
                          {employee.nama}
                        </AppText>
                        <AppText variant="caption" color={colors.textMuted}>
                          {employee.nomorKaryawan}
                          {employee.division
                            ? ` • ${employee.division.namaDivisi}`
                            : ""}
                        </AppText>
                      </View>
                      <View style={styles.countBadge}>
                        <AppText variant="bodyStrong" color={colors.primary}>
                          {employee.completedReports}
                        </AppText>
                        <AppText variant="caption" color={colors.textMuted}>
                          selesai
                        </AppText>
                      </View>
                    </View>

                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${width}%` },
                        ]}
                      />
                    </View>

                    <View style={styles.barMeta}>
                      <AppText variant="caption" color={colors.textMuted}>
                        {employee.totalReports} laporan •{" "}
                        {employee.unfinishedReports} belum selesai
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        Rata-rata{" "}
                        {formatDurationText(
                          employee.averageDurationSeconds,
                        )}
                      </AppText>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: {
    marginTop: spacing.md,
    gap: spacing.sm,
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
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  chartCard: {
    gap: 0,
    padding: 0,
    overflow: "hidden",
  },
  barItem: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  barItemLast: {
    borderBottomWidth: 0,
  },
  barHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  barTitle: {
    flex: 1,
    gap: 1,
  },
  countBadge: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  barTrack: {
    height: 10,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  barMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
});
