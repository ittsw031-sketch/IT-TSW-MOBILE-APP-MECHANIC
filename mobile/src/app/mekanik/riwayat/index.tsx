import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { ApiError } from "@/api/client";
import { fetchReports } from "@/api/reports";
import { useAuth } from "@/auth/AuthContext";
import { ReportCard } from "@/components/report/ReportCard";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { colors, spacing } from "@/theme";
import type { WorkReport } from "@/types/report";

type LoadMode = "initial" | "refresh" | "silent";

export default function RiwayatLaporanScreen() {
  const { token } = useAuth();
  const [reports, setReports] = useState<WorkReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (!token) {
        setError("Sesi login tidak ditemukan. Silakan login kembali.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (mode === "initial") {
        setLoading(true);
      }

      if (mode === "refresh") {
        setRefreshing(true);
      }

      setError(null);

      try {
        const list = await fetchReports(token);
        setReports(list);
      } catch (caught) {
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Riwayat laporan gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      } finally {
        hasLoadedRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  // Muat ulang setiap layar kembali difokuskan (mis. setelah mengirim laporan).
  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? "silent" : "initial");
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/mekanik");
    }
  };

  const openReport = (report: WorkReport) => {
    router.push({
      pathname: "/mekanik/riwayat/[id]",
      params: { id: String(report.id) },
    });
  };

  return (
    <Screen scroll={false} padded={false}>
      <View style={styles.header}>
        <PageHeader
          title="Riwayat Laporan"
          subtitle={
            reports.length > 0
              ? `${reports.length} laporan tercatat`
              : "Laporan kerja milik Anda"
          }
          onBack={goBack}
        />
      </View>

      {error ? (
        <View style={styles.errorBlock}>
          <Banner tone="error" message={error} />
          <Button
            label="Coba lagi"
            icon="refresh-outline"
            variant="secondary"
            onPress={() => {
              void load("initial");
            }}
          />
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat riwayat laporan...
          </AppText>
        </View>
      ) : error && reports.length === 0 ? null : (
        <FlatList
          style={styles.listFlex}
          data={reports}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ReportCard report={item} onPress={() => openReport(item)} />
          )}
          contentContainerStyle={[
            styles.list,
            reports.length === 0 && styles.listEmpty,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void load("refresh");
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="document-text-outline"
              title="Belum ada laporan"
              description="Laporan yang Anda kirim akan muncul di sini beserta status dan durasinya."
              actionLabel="Buat Laporan"
              onAction={() => router.push("/mekanik/laporan/baru")}
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  errorBlock: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  listFlex: {
    flex: 1,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: "center",
  },
});
