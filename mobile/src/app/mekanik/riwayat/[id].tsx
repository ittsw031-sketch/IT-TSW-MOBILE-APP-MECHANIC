import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { fetchReports } from "@/api/reports";
import { useAuth } from "@/auth/AuthContext";
import { AuthenticatedImage } from "@/components/report/AuthenticatedImage";
import { ReportStatusBadge } from "@/components/report/ReportStatusBadge";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import {
  formatDurationClock,
  formatDurationText,
  formatWibDateTime,
} from "@/lib/datetime";
import { colors, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types/icon";
import type { PhotoSource, WorkReport } from "@/types/report";

const PHOTO_SOURCE_LABEL: Record<PhotoSource, string> = {
  camera: "Kamera",
  gallery: "Galeri",
  mixed: "Kamera & galeri",
};

type PreviewPhoto = {
  uri: string;
  label: string;
};

export default function DetailLaporanScreen() {
  const { token } = useAuth();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const reportId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;

  const [report, setReport] = useState<WorkReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [preview, setPreview] = useState<PreviewPhoto | null>(null);

  useEffect(() => {
    if (!token || reportId === null) {
      return;
    }

    let active = true;

    void fetchReports(token)
      .then((list) => {
        if (!active) {
          return;
        }

        setReport(list.find((item) => item.id === reportId) ?? null);
        setError(null);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }

        setError(
          caught instanceof ApiError
            ? caught.message
            : "Detail laporan gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportId, reloadKey, token]);

  const retry = () => {
    setLoading(true);
    setError(null);
    setReport(null);
    setReloadKey((key) => key + 1);
  };

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/mekanik/riwayat");
    }
  };

  return (
    <>
      <Screen>
        <PageHeader
          title={reportId ? `Laporan #${reportId}` : "Detail Laporan"}
          subtitle={
            report?.machine?.namaMesin ?? "Detail pekerjaan mekanik"
          }
          onBack={goBack}
        />

        {!token ? (
          <View style={styles.errorBlock}>
            <Banner
              tone="error"
              message="Sesi login tidak ditemukan. Silakan login kembali."
            />
          </View>
        ) : reportId === null ? (
          <EmptyState
            icon="alert-circle-outline"
            title="ID laporan tidak valid"
            description="Tautan laporan tidak dikenali."
            actionLabel="Kembali ke Riwayat"
            onAction={goBack}
          />
        ) : loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted}>
              Memuat detail laporan...
            </AppText>
          </View>
        ) : error ? (
          <View style={styles.errorBlock}>
            <Banner tone="error" message={error} />
            <Button
              label="Coba lagi"
              icon="refresh-outline"
              variant="secondary"
              onPress={retry}
            />
          </View>
        ) : !report ? (
          <EmptyState
            icon="document-text-outline"
            title="Laporan tidak ditemukan"
            description="Laporan ini tidak tersedia atau bukan milik akun Anda."
            actionLabel="Kembali ke Riwayat"
            onAction={goBack}
          />
        ) : (
          <ReportDetail
            report={report}
            token={token}
            onPreview={(photo) => setPreview(photo)}
          />
        )}
      </Screen>

      <Modal
        visible={preview !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={styles.previewRoot}>
          <SafeAreaView
            style={styles.previewSafe}
            edges={["top", "bottom", "left", "right"]}
          >
            <View style={styles.previewHeader}>
              <AppText variant="bodyStrong" color={colors.white}>
                {preview?.label ?? "Foto Laporan"}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup foto"
                hitSlop={8}
                onPress={() => setPreview(null)}
                style={styles.previewClose}
              >
                <Ionicons name="close" size={22} color={colors.white} />
              </Pressable>
            </View>

            <AuthenticatedImage
              uri={preview?.uri ?? null}
              token={token}
              style={styles.previewImage}
              resizeMode="contain"
              accessibilityLabel={preview?.label ?? "Foto laporan"}
            />
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

function ReportDetail({
  report,
  token,
  onPreview,
}: {
  report: WorkReport;
  token: string | null;
  onPreview: (photo: PreviewPhoto) => void;
}) {
  const machineLabel = report.machine
    ? `${report.machine.kodeMesin ?? "-"} - ${report.machine.namaMesin ?? "-"}`
    : "-";

  return (
    <View style={styles.content}>
      <View style={styles.statusRow}>
        <ReportStatusBadge status={report.status} />
        <AppText variant="caption" color={colors.textMuted}>
          {formatWibDateTime(report.createdAt)}
        </AppText>
      </View>

      <Card style={styles.card}>
        <AppText variant="subheading">Informasi Laporan</AppText>
        <DetailRow
          icon="construct-outline"
          label="Mesin"
          value={machineLabel}
        />
        <DetailRow
          icon="business-outline"
          label="Divisi"
          value={report.division?.namaDivisi ?? "-"}
        />
        <DetailRow
          icon="person-outline"
          label="Mekanik"
          value={report.user.nama ?? report.nomorKaryawan}
        />
        <DetailRow
          icon="id-card-outline"
          label="Nomor Karyawan"
          value={report.nomorKaryawan}
        />
        <DetailRow
          icon="megaphone-outline"
          label="Nama Pelapor"
          value={report.namaPelapor}
        />
        <DetailRow
          icon="images-outline"
          label="Sumber Foto"
          value={PHOTO_SOURCE_LABEL[report.photoSource]}
        />
      </Card>

      <Card style={styles.card}>
        <AppText variant="subheading">Waktu Pengerjaan</AppText>
        <DetailRow
          icon="play-outline"
          label="Mulai"
          value={formatWibDateTime(report.startTime)}
        />
        <DetailRow
          icon="stop-outline"
          label="Selesai"
          value={formatWibDateTime(report.finishTime)}
        />

        <View style={styles.durationBox}>
          <View style={styles.durationIcon}>
            <Ionicons name="time-outline" size={18} color={colors.primary} />
          </View>
          <View style={styles.durationText}>
            <AppText variant="label" color={colors.textMuted}>
              Durasi
            </AppText>
            <AppText variant="heading">
              {report.durationSeconds === null
                ? "-"
                : formatDurationClock(report.durationSeconds)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {formatDurationText(report.durationSeconds)}
            </AppText>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <AppText variant="subheading">Kerusakan / Pekerjaan</AppText>
        <AppText variant="body">{report.kerusakan}</AppText>
      </Card>

      {report.keteranganTambahan ? (
        <Card style={styles.card}>
          <AppText variant="subheading">Keterangan Tambahan</AppText>
          <AppText variant="body">{report.keteranganTambahan}</AppText>
        </Card>
      ) : null}

      <AppText variant="subheading" style={styles.sectionTitle}>
        Dokumentasi Foto
      </AppText>

      <PhotoBlock
        label="Foto Before"
        uri={report.photoBeforeUrl}
        token={token}
        onPress={() =>
          report.photoBeforeUrl
            ? onPreview({
                uri: report.photoBeforeUrl,
                label: "Foto Before",
              })
            : null
        }
      />

      <PhotoBlock
        label="Foto After"
        uri={report.photoAfterUrl}
        token={token}
        onPress={() =>
          report.photoAfterUrl
            ? onPreview({
                uri: report.photoAfterUrl,
                label: "Foto After",
              })
            : null
        }
      />

      <AppText variant="subheading" style={styles.sectionTitle}>
        Lokasi
      </AppText>

      <Card style={styles.card}>
        {report.latitude && report.longitude ? (
          <>
            <View style={styles.coordinateRow}>
              <View style={styles.durationIcon}>
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={colors.primary}
                />
              </View>
              <View style={styles.durationText}>
                <AppText variant="bodyStrong">
                  {report.latitude}, {report.longitude}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Koordinat diambil saat laporan dikirim.
                </AppText>
              </View>
            </View>
          </>
        ) : (
          <AppText variant="caption" color={colors.textMuted}>
            Laporan ini tidak memiliki koordinat lokasi.
          </AppText>
        )}
      </Card>
    </View>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: IoniconName;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={17} color={colors.textMuted} />
      <AppText
        variant="caption"
        color={colors.textMuted}
        style={styles.detailLabel}
      >
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.detailValue} numberOfLines={3}>
        {value}
      </AppText>
    </View>
  );
}

function PhotoBlock({
  label,
  uri,
  token,
  onPress,
}: {
  label: string;
  uri: string | null;
  token: string | null;
  onPress: () => void;
}) {
  return (
    <Card style={styles.photoCard}>
      <View style={styles.photoHeader}>
        <AppText variant="bodyStrong">{label}</AppText>
        {uri ? (
          <Ionicons name="expand-outline" size={17} color={colors.textMuted} />
        ) : null}
      </View>

      <Pressable
        accessibilityRole={uri ? "button" : undefined}
        accessibilityLabel={uri ? `Perbesar ${label}` : undefined}
        disabled={!uri}
        onPress={onPress}
      >
        <AuthenticatedImage
          uri={uri}
          token={token}
          style={styles.photo}
          accessibilityLabel={label}
        />
      </Pressable>

      <AppText variant="caption" color={colors.textMuted}>
        {uri ? "Ketuk foto untuk memperbesar." : "Foto tidak tersedia."}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  card: {
    gap: spacing.sm,
  },
  sectionTitle: {
    marginTop: spacing.md,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingVertical: spacing.xs + 1,
  },
  detailLabel: {
    width: 104,
    paddingTop: 2,
  },
  detailValue: {
    flex: 1,
    textAlign: "right",
  },
  durationBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  durationIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  durationText: {
    flex: 1,
    gap: 1,
  },
  coordinateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  photoCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  photoHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  photo: {
    width: "100%",
    height: 210,
    borderRadius: radius.md,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
  },
  errorBlock: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  previewRoot: {
    flex: 1,
    backgroundColor: "rgba(5, 15, 28, 0.97)",
  },
  previewSafe: {
    flex: 1,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  previewClose: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  previewImage: {
    flex: 1,
    margin: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: "transparent",
  },
});
