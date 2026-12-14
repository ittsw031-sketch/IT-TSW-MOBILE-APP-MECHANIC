import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  StyleSheet,
  View,
} from "react-native";

import { ApiError } from "@/api/client";
import { buildMachineLabelsUrl } from "@/api/machines";
import { fetchMachinePositions } from "@/api/machine-positions";
import { fetchMachineTypes } from "@/api/machine-types";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type { MachinePosition, MachineType } from "@/types/admin";

export default function LabelMesinScreen() {
  const { token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [types, setTypes] = useState<MachineType[]>([]);
  const [positions, setPositions] = useState<MachinePosition[]>([]);

  const [machineTypeId, setMachineTypeId] = useState(0);
  const [positionId, setPositionId] = useState(0);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState("60");
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void Promise.all([fetchMachineTypes(token), fetchMachinePositions(token)])
      .then(([typeList, positionList]) => {
        if (!active) {
          return;
        }

        setTypes(typeList);
        setPositions(positionList);
        setLoadError(null);
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(
            caught instanceof ApiError
              ? caught.message
              : "Data tipe dan posisi gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/mesin");
    }
  };

  const typeOptions = [
    { value: 0, label: "Semua tipe", description: "Tanpa filter tipe." },
    ...types.map((type) => ({
      value: type.id,
      label: type.namaType,
      description: `Kode ${type.kodeType}`,
    })),
  ];

  const positionOptions = [
    { value: 0, label: "Semua posisi", description: "Tanpa filter posisi." },
    ...positions.map((position) => ({
      value: position.id,
      label: position.namaPosition,
      description: `Kode ${position.kodePosition}`,
    })),
  ];

  const handleOpen = async () => {
    if (!token || opening) {
      return;
    }

    const parsedLimit = Number(limit);
    const safeLimit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(Math.trunc(parsedLimit), 300)
        : 60;

    setOpening(true);

    try {
      const url = buildMachineLabelsUrl(token, {
        machineTypeId: machineTypeId || null,
        positionId: positionId || null,
        search,
        limit: safeLimit,
      });

      const supported = await Linking.canOpenURL(url);

      if (!supported) {
        Alert.alert(
          "Tidak dapat membuka browser",
          "Salin tautan label dari Admin di browser desktop untuk mencetak.",
        );
        return;
      }

      await Linking.openURL(url);
    } catch {
      Alert.alert(
        "Gagal membuka label",
        "Halaman label gagal dibuka. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setOpening(false);
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Cetak Label QR"
        subtitle="Buka halaman label siap cetak di browser."
        onBack={goBack}
      />

      <Card style={styles.guideCard}>
        <View style={styles.guideIcon}>
          <Ionicons name="print-outline" size={22} color={colors.primary} />
        </View>
        <View style={styles.guideText}>
          <AppText variant="bodyStrong">Label A4 siap tempel</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Halaman memuat QR, tipe, posisi, nomor unit, dan nama perusahaan.
            Di browser, tekan Ctrl/Cmd + P lalu pilih ukuran kertas A4.
          </AppText>
        </View>
      </Card>

      {loadError ? (
        <View style={styles.errorBlock}>
          <Banner tone="error" message={loadError} />
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat filter label...
          </AppText>
        </View>
      ) : (
        <>
          <AppText variant="subheading" style={styles.sectionTitle}>
            Filter Label
          </AppText>

          <Card style={styles.card}>
            <SelectField
              label="Tipe Mesin"
              placeholder="Semua tipe"
              value={machineTypeId}
              options={typeOptions}
              onChange={setMachineTypeId}
            />

            <SelectField
              label="Posisi"
              placeholder="Semua posisi"
              value={positionId}
              options={positionOptions}
              onChange={setPositionId}
            />

            <TextField
              label="Cari (opsional)"
              icon="search-outline"
              value={search}
              onChangeText={setSearch}
              placeholder="Kode QR, tipe, atau posisi"
              autoCapitalize="none"
            />

            <TextField
              label="Jumlah label"
              icon="layers-outline"
              value={limit}
              onChangeText={(value) => setLimit(value.replace(/[^0-9]/g, ""))}
              placeholder="60"
              keyboardType="number-pad"
              maxLength={3}
            />
          </Card>

          <View style={styles.submitSection}>
            <Button
              label="Buka Halaman Label"
              icon="open-outline"
              loading={opening}
              onPress={() => {
                void handleOpen();
              }}
            />
            <AppText variant="caption" color={colors.textMuted} align="center">
              Maksimal 300 label sekali buka. Persempit filter tipe/posisi untuk
              mencetak per kelompok mesin.
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  guideCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
  },
  guideIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  guideText: {
    flex: 1,
    gap: 2,
  },
  errorBlock: {
    marginTop: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  card: {
    gap: spacing.lg,
  },
  submitSection: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
});
