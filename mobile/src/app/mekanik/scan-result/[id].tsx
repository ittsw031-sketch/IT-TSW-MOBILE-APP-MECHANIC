import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  View,
} from "react-native";

import { ApiError, buildApiUrl } from "@/api/client";
import { cancelScanSession, fetchScanSession } from "@/api/machines";
import { useAuth } from "@/auth/AuthContext";
import { AuthenticatedImage } from "@/components/report/AuthenticatedImage";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import {
  formatDurationText,
  formatWibDateTime,
  formatWibTime,
} from "@/lib/datetime";
import { colors, radius, spacing } from "@/theme";
import type { MachineScanResult } from "@/types/machine";

export default function ScanResultScreen() {
  const { token } = useAuth();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const scanId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;

  const [result, setResult] = useState<MachineScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!token || scanId === null) {
      return;
    }

    let active = true;

    void fetchScanSession(token, scanId)
      .then((session) => {
        if (!active) {
          return;
        }

        setResult(session);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }

        setError(
          caught instanceof ApiError
            ? caught.message
            : "Hasil scan gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [scanId, token]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/mekanik/scan");
    }
  };

  const handleCancel = async () => {
    if (!token || scanId === null || cancelling) {
      return;
    }

    setCancelling(true);

    try {
      await cancelScanSession(token, scanId);
      router.dismissTo("/mekanik");
    } catch (caught) {
      Alert.alert(
        "Gagal membatalkan",
        caught instanceof ApiError
          ? caught.message
          : "Sesi scan gagal dibatalkan. Coba lagi.",
      );
    } finally {
      setCancelling(false);
    }
  };

  const machine = result?.machine ?? null;
  const scan = result?.scan ?? null;
  const usable = scan?.isUsable ?? false;

  return (
    <Screen>
      <PageHeader
        title="Hasil Scan"
        subtitle={machine ? machine.namaMesin : "Identitas mesin"}
        onBack={goBack}
      />

      {!token ? (
        <View style={styles.block}>
          <Banner
            tone="error"
            message="Sesi login tidak ditemukan. Silakan login kembali."
          />
        </View>
      ) : scanId === null ? (
        <EmptyState
          icon="alert-circle-outline"
          title="Sesi scan tidak valid"
          description="Tautan hasil scan tidak dikenali."
          actionLabel="Pindai Ulang"
          onAction={() => router.replace("/mekanik/scan")}
        />
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat identitas mesin...
          </AppText>
        </View>
      ) : error || !result || !machine ? (
        <View style={styles.block}>
          <Banner
            tone="error"
            message={error ?? "Mesin pada sesi scan tidak ditemukan."}
          />
          <Button
            label="Pindai Ulang"
            icon="scan-outline"
            onPress={() => router.replace("/mekanik/scan")}
          />
        </View>
      ) : (
        <>
          <View style={styles.machineCard}>
            {machine.photoUrl ? (
              <Image
                source={{
                  uri: machine.photoUrl,
                  ...(token
                    ? { headers: { Authorization: `Bearer ${token}` } }
                    : {}),
                }}
                style={styles.machinePhoto}
                contentFit="cover"
                transition={180}
              />
            ) : (
              <View style={styles.machinePhotoPlaceholder}>
                <Ionicons
                  name="construct-outline"
                  size={34}
                  color={colors.textMuted}
                />
                <AppText variant="caption" color={colors.textMuted}>
                  Foto mesin belum diunggah
                </AppText>
              </View>
            )}

            <View style={styles.machineBadges}>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: usable
                      ? colors.successSoft
                      : colors.dangerSoft,
                  },
                ]}
              >
                <Ionicons
                  name={usable ? "checkmark-circle" : "alert-circle"}
                  size={14}
                  color={usable ? colors.success : colors.danger}
                />
                <AppText
                  variant="label"
                  color={usable ? colors.success : colors.danger}
                >
                  {usable ? "Sesi aktif" : "Sesi tidak aktif"}
                </AppText>
              </View>
              {scan ? (
                <View style={styles.badgeMuted}>
                  <Ionicons
                    name="time-outline"
                    size={14}
                    color={colors.textMuted}
                  />
                  <AppText variant="caption" color={colors.textMuted}>
                    Berlaku s.d. {formatWibTime(scan.expiresAt)} WIB
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>

          <Card style={styles.identityCard}>
            <AppText variant="label" color={colors.textMuted}>
              MACHINE TYPE
            </AppText>
            <AppText variant="heading">
              {machine.machineType?.namaType ?? machine.namaMesin}
            </AppText>

            <View style={styles.identityGrid}>
              <IdentityItem
                label="POSITION"
                value={machine.position?.namaPosition ?? "-"}
              />
              <IdentityItem
                label="UNIT"
                value={machine.noMesin !== null ? String(machine.noMesin) : "-"}
              />
              <IdentityItem
                label="KODE QR"
                value={machine.barcodeCode ?? machine.kodeMesin}
              />
            </View>

            <View style={styles.qrRow}>
              <Image
                source={{
                  uri: buildApiUrl(`/api/machines/${machine.id}/qrcode.svg`),
                  ...(token
                    ? { headers: { Authorization: `Bearer ${token}` } }
                    : {}),
                }}
                style={styles.qrImage}
                contentFit="contain"
                transition={150}
              />
              <View style={styles.qrText}>
                <AppText variant="bodyStrong">Label QR Mesin</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Kode ini juga tercetak pada label fisik yang ditempel di
                  mesin. Tunjukkan ke Admin bila label perlu dicetak ulang.
                </AppText>
              </View>
            </View>
          </Card>

          <AppText variant="subheading" style={styles.sectionTitle}>
            Riwayat Perbaikan Terakhir
          </AppText>

          {result.history.length === 0 ? (
            <Card style={styles.emptyHistory}>
              <Ionicons
                name="document-text-outline"
                size={26}
                color={colors.textMuted}
              />
              <AppText variant="bodyStrong">Belum ada riwayat</AppText>
              <AppText variant="caption" color={colors.textMuted} align="center">
                Mesin ini belum pernah memiliki laporan perbaikan.
              </AppText>
            </Card>
          ) : (
            result.history.map((item) => (
              <Card key={item.id} style={styles.historyCard}>
                <View style={styles.historyHeader}>
                  <View style={styles.historyAvatar}>
                    <Ionicons
                      name="person-outline"
                      size={16}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.historyWho}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {item.namaMekanik ?? "Mekanik"}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {item.nomorKaryawan ?? "-"}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.textMuted}>
                    {formatWibDateTime(item.finishTime ?? item.createdAt)}
                  </AppText>
                </View>

                <AppText variant="body" numberOfLines={4}>
                  {item.kerusakan}
                </AppText>

                <View style={styles.historyMeta}>
                  <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                  <AppText variant="caption" color={colors.textMuted}>
                    {item.startTime
                      ? `${formatWibDateTime(item.startTime)} • `
                      : ""}
                    {formatDurationText(item.durationSeconds)}
                  </AppText>
                </View>

                <View style={styles.historyPhotos}>
                  <View style={styles.historyPhotoWrap}>
                    <AppText variant="label" color={colors.textMuted}>
                      Before
                    </AppText>
                    <AuthenticatedImage
                      uri={item.photoBeforeUrl}
                      token={token}
                      style={styles.historyPhoto}
                      accessibilityLabel="Foto before riwayat"
                    />
                  </View>
                  <View style={styles.historyPhotoWrap}>
                    <AppText variant="label" color={colors.textMuted}>
                      After
                    </AppText>
                    <AuthenticatedImage
                      uri={item.photoAfterUrl}
                      token={token}
                      style={styles.historyPhoto}
                      accessibilityLabel="Foto after riwayat"
                    />
                  </View>
                </View>
              </Card>
            ))
          )}

          <View style={styles.actions}>
            <Button
              label="Batal"
              icon="close-outline"
              variant="secondary"
              loading={cancelling}
              onPress={() => {
                void handleCancel();
              }}
              style={styles.flex}
            />
            <Button
              label="Perbaiki"
              icon="build-outline"
              disabled={!usable}
              onPress={() => {
                if (!scan) {
                  return;
                }

                router.navigate({
                  pathname: "/mekanik/laporan/baru",
                  params: { scanId: String(scan.id) },
                });
              }}
              style={styles.flex}
            />
          </View>

          {!usable ? (
            <View style={styles.block}>
              <Banner
                tone="warning"
                message="Sesi scan ini sudah dipakai, dibatalkan, atau kedaluwarsa. Pindai ulang QR mesin untuk membuat laporan."
              />
              <Button
                label="Pindai Ulang"
                icon="scan-outline"
                variant="secondary"
                onPress={() => router.replace("/mekanik/scan")}
              />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function IdentityItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.identityItem}>
      <AppText variant="label" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  block: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
  },
  machineCard: {
    marginTop: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  machinePhoto: {
    width: "100%",
    height: 200,
    backgroundColor: colors.surfaceMuted,
  },
  machinePhotoPlaceholder: {
    width: "100%",
    height: 150,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  machineBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeMuted: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  identityCard: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  identityGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  identityItem: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 90,
    gap: 1,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  qrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  qrImage: {
    width: 84,
    height: 84,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
  },
  qrText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  emptyHistory: {
    alignItems: "center",
    gap: spacing.xs,
  },
  historyCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  historyAvatar: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  historyWho: {
    flex: 1,
    gap: 1,
  },
  historyMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  historyPhotos: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  historyPhotoWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  historyPhoto: {
    width: "100%",
    height: 96,
    borderRadius: radius.sm,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
});
