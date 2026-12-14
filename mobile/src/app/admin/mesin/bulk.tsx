import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { fetchDivisions } from "@/api/divisions";
import { bulkCreateMachines } from "@/api/machines";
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
import type {
  Division,
  MachinePosition,
  MachineType,
} from "@/types/admin";

const MAX_RANGE = 1000;

export default function BulkMesinScreen() {
  const { token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [types, setTypes] = useState<MachineType[]>([]);
  const [positions, setPositions] = useState<MachinePosition[]>([]);

  const [machineTypeId, setMachineTypeId] = useState<number | null>(null);
  const [positionId, setPositionId] = useState<number | null>(null);
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("10");
  const [divisionChoice, setDivisionChoice] = useState(0);
  const [merkTipe, setMerkTipe] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void Promise.all([
      fetchDivisions(token),
      fetchMachineTypes(token),
      fetchMachinePositions(token),
    ])
      .then(([divisionList, typeList, positionList]) => {
        if (!active) {
          return;
        }

        setDivisions(divisionList);
        setTypes(typeList);
        setPositions(positionList);
        setLoadError(null);
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(
            caught instanceof ApiError
              ? caught.message
              : "Data referensi gagal dimuat. Periksa koneksi lalu coba lagi.",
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

  const typeOptions = types.map((type) => ({
    value: type.id,
    label: type.namaType,
    description: `Kode ${type.kodeType}`,
  }));

  const positionOptions = positions.map((position) => ({
    value: position.id,
    label: position.namaPosition,
    description: `Kode ${position.kodePosition}`,
  }));

  const divisionOptions = [
    { value: 0, label: "Tanpa divisi", description: "Tidak dikelompokkan." },
    ...divisions.map((division) => ({
      value: division.id,
      label: division.namaDivisi,
      description: division.keterangan ?? undefined,
    })),
  ];

  const fromNumber = Number(from);
  const toNumber = Number(to);
  const previewCount =
    Number.isInteger(fromNumber) &&
    Number.isInteger(toNumber) &&
    toNumber >= fromNumber
      ? toNumber - fromNumber + 1
      : 0;

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!machineTypeId) {
      errors.machineTypeId = "Tipe mesin wajib dipilih.";
    }

    if (!positionId) {
      errors.positionId = "Posisi mesin wajib dipilih.";
    }

    if (!/^\d+$/.test(from) || fromNumber < 1) {
      errors.from = "Nomor awal wajib berupa angka minimal 1.";
    }

    if (!/^\d+$/.test(to) || toNumber < 1) {
      errors.to = "Nomor akhir wajib berupa angka minimal 1.";
    }

    if (fromNumber > toNumber && errors.from === undefined && errors.to === undefined) {
      errors.to = "Nomor akhir harus lebih besar atau sama dengan nomor awal.";
    }

    if (previewCount > MAX_RANGE) {
      errors.to = `Maksimal ${MAX_RANGE} unit per sekali tambah.`;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError("Lengkapi data rentang unit terlebih dahulu.");
      return false;
    }

    setFormError(null);
    return true;
  };

  const handleSave = async () => {
    if (!token || saving || !machineTypeId || !positionId) {
      return;
    }

    if (!validate()) {
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const result = await bulkCreateMachines(token, {
        machineTypeId,
        positionId,
        from: fromNumber,
        to: toNumber,
        divisionId: divisionChoice === 0 ? null : divisionChoice,
        merkTipe: merkTipe.trim() || null,
      });

      Alert.alert(
        "Unit ditambahkan",
        `${result.createdCount} unit baru dibuat dengan kode ${result.barcodePrefix}-xxx. ${result.skippedCount} unit dilewati karena nomor sudah ada.`,
        [{ text: "OK", onPress: goBack }],
      );
    } catch (caught) {
      if (caught instanceof ApiError) {
        setFormError(caught.message);
        setFieldErrors(caught.fieldErrors);
      } else {
        setFormError("Unit mesin gagal ditambahkan. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <PageHeader title="Tambah Unit Massal" onBack={goBack} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat tipe dan posisi mesin...
          </AppText>
        </View>
      </Screen>
    );
  }

  if (loadError || !token) {
    return (
      <Screen>
        <PageHeader title="Tambah Unit Massal" onBack={goBack} />
        <View style={styles.errorBlock}>
          <Banner
            tone="error"
            message={loadError ?? "Sesi login tidak ditemukan."}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        title="Tambah Unit Massal"
        subtitle="Buat banyak unit sekaligus, mis. nomor 1-512."
        onBack={goBack}
      />

      <Card style={styles.guideCard}>
        <View style={styles.guideIcon}>
          <Ionicons name="layers-outline" size={22} color={colors.primary} />
        </View>
        <View style={styles.guideText}>
          <AppText variant="bodyStrong">Kode QR dibuat otomatis</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Setiap unit mendapat kode TYPE-POS-NO. Nomor yang sudah dipakai
            akan dilewati sehingga proses aman diulang.
          </AppText>
        </View>
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Tipe & Posisi
      </AppText>

      <Card style={styles.card}>
        <SelectField
          label="Tipe Mesin"
          placeholder="Pilih tipe mesin"
          value={machineTypeId}
          options={typeOptions}
          onChange={(value) => {
            setMachineTypeId(value);
            setFieldErrors((current) => {
              const next = { ...current };
              delete next.machineTypeId;
              return next;
            });
          }}
          error={fieldErrors.machineTypeId}
          emptyText="Belum ada tipe mesin. Tambahkan di menu Tipe & Posisi."
        />

        <SelectField
          label="Posisi"
          placeholder="Pilih posisi mesin"
          value={positionId}
          options={positionOptions}
          onChange={(value) => {
            setPositionId(value);
            setFieldErrors((current) => {
              const next = { ...current };
              delete next.positionId;
              return next;
            });
          }}
          error={fieldErrors.positionId}
          emptyText="Belum ada posisi. Tambahkan di menu Tipe & Posisi."
        />
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Rentang Nomor Unit
      </AppText>

      <Card style={styles.card}>
        <View style={styles.rangeRow}>
          <TextField
            label="Dari Nomor"
            value={from}
            onChangeText={(value) => {
              setFrom(value.replace(/[^0-9]/g, ""));
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.from;
                return next;
              });
            }}
            placeholder="1"
            keyboardType="number-pad"
            error={fieldErrors.from}
            maxLength={6}
            style={styles.flex}
          />
          <TextField
            label="Sampai Nomor"
            value={to}
            onChangeText={(value) => {
              setTo(value.replace(/[^0-9]/g, ""));
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.to;
                return next;
              });
            }}
            placeholder="10"
            keyboardType="number-pad"
            error={fieldErrors.to}
            maxLength={6}
            style={styles.flex}
          />
        </View>

        <View style={styles.countBox}>
          <Ionicons name="calculator-outline" size={16} color={colors.primary} />
          <AppText variant="caption" color={colors.primary}>
            {previewCount > 0
              ? `${previewCount} unit akan dibuat (maksimal ${MAX_RANGE} sekali tambah).`
              : "Isi rentang nomor yang valid."}
          </AppText>
        </View>
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Penempatan (opsional)
      </AppText>

      <Card style={styles.card}>
        <SelectField
          label="Divisi"
          placeholder="Pilih divisi"
          value={divisionChoice}
          options={divisionOptions}
          onChange={setDivisionChoice}
        />

        <TextField
          label="Merk / Tipe (opsional)"
          value={merkTipe}
          onChangeText={setMerkTipe}
          placeholder="Berlaku untuk semua unit pada rentang ini"
          maxLength={100}
        />
      </Card>

      <View style={styles.submitSection}>
        {formError ? <Banner tone="error" message={formError} /> : null}

        <Button
          label={previewCount > 0 ? `Tambah ${previewCount} Unit` : "Tambah Unit"}
          icon="add-circle-outline"
          loading={saving}
          onPress={() => {
            void handleSave();
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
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
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  card: {
    gap: spacing.lg,
  },
  rangeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  countBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  submitSection: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
});
