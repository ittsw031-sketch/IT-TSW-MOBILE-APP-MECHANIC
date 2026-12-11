import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { fetchDivisions } from "@/api/divisions";
import {
  createMachine,
  fetchMachines,
  updateMachine,
} from "@/api/machines";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChoiceField } from "@/components/ui/ChoiceField";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { colors, spacing } from "@/theme";
import type { Division } from "@/types/admin";
import type { Machine, MachineStatus } from "@/types/report";

const STATUS_OPTIONS: {
  value: MachineStatus;
  label: string;
  description: string;
}[] = [
  { value: "normal", label: "Normal", description: "Siap digunakan" },
  { value: "rusak", label: "Rusak", description: "Perlu perbaikan" },
  {
    value: "maintenance",
    label: "Maintenance",
    description: "Sedang dirawat",
  },
];

type MachineFormProps = {
  machineId?: number;
};

/** Form tambah/edit mesin untuk admin. */
export function MachineForm({ machineId }: MachineFormProps) {
  const { token } = useAuth();
  const isEdit = typeof machineId === "number";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [divisions, setDivisions] = useState<Division[]>([]);

  const [kodeMesin, setKodeMesin] = useState("");
  const [namaMesin, setNamaMesin] = useState("");
  const [divisionChoice, setDivisionChoice] = useState(0);
  const [merkTipe, setMerkTipe] = useState("");
  const [status, setStatus] = useState<MachineStatus>("normal");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        const [divisionList, machineList] = await Promise.all([
          fetchDivisions(token),
          isEdit ? fetchMachines(token) : Promise.resolve([] as Machine[]),
        ]);

        if (!active) {
          return;
        }

        setDivisions(divisionList);
        setLoadError(null);

        if (isEdit && typeof machineId === "number") {
          const found = machineList.find((machine) => machine.id === machineId);

          if (!found) {
            setNotFound(true);
            setLoading(false);
            return;
          }

          setKodeMesin(found.kodeMesin);
          setNamaMesin(found.namaMesin);
          setDivisionChoice(found.divisionId ?? 0);
          setMerkTipe(found.merkTipe ?? "");
          setStatus(found.status);
        }
      } catch (caught) {
        if (active) {
          setLoadError(
            caught instanceof ApiError
              ? caught.message
              : "Data mesin gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isEdit, machineId, reloadKey, token]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/mesin");
    }
  };

  const retryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    setReloadKey((key) => key + 1);
  };

  const divisionOptions = [
    {
      value: 0,
      label: "Tanpa divisi",
      description: "Mesin belum dikelompokkan.",
    },
    ...divisions.map((division) => ({
      value: division.id,
      label: division.namaDivisi,
      description: division.keterangan ?? undefined,
    })),
  ];

  const divisionExists =
    divisionChoice === 0 ||
    divisions.some((division) => division.id === divisionChoice);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!kodeMesin.trim()) {
      errors.kodeMesin = "Kode mesin wajib diisi.";
    }

    if (!namaMesin.trim()) {
      errors.namaMesin = "Nama mesin wajib diisi.";
    }

    if (!divisionExists) {
      errors.divisionId = "Divisi yang dipilih tidak ditemukan.";
    }

    if (merkTipe.trim().length > 100) {
      errors.merkTipe = "Merk/tipe maksimal 100 karakter.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError("Lengkapi data mesin terlebih dahulu.");
      return false;
    }

    setFormError(null);
    return true;
  };

  const handleSave = async () => {
    if (!token || saving) {
      return;
    }

    if (!validate()) {
      return;
    }

    setSaving(true);
    setFormError(null);

    const payload = {
      kodeMesin: kodeMesin.trim(),
      namaMesin: namaMesin.trim(),
      divisionId: divisionChoice === 0 ? null : divisionChoice,
      merkTipe: merkTipe.trim() || null,
      status,
    };

    try {
      if (isEdit && typeof machineId === "number") {
        await updateMachine(token, machineId, payload);
        Alert.alert("Mesin diperbarui", "Perubahan data mesin berhasil disimpan.", [
          { text: "OK", onPress: goBack },
        ]);
      } else {
        await createMachine(token, payload);
        Alert.alert("Mesin ditambahkan", "Mesin baru berhasil dibuat.", [
          { text: "OK", onPress: goBack },
        ]);
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setFormError(caught.message);
        setFieldErrors(caught.fieldErrors);

        if (caught.code === "MACHINE_EXISTS") {
          setFieldErrors((current) => ({
            ...current,
            kodeMesin: caught.message,
          }));
        }
      } else {
        setFormError("Data mesin gagal disimpan. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading && token) {
    return (
      <Screen>
        <PageHeader
          title={isEdit ? "Edit Mesin" : "Tambah Mesin"}
          onBack={goBack}
        />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat data mesin...
          </AppText>
        </View>
      </Screen>
    );
  }

  if (notFound) {
    return (
      <Screen>
        <PageHeader title="Edit Mesin" onBack={goBack} />
        <EmptyState
          icon="construct-outline"
          title="Mesin tidak ditemukan"
          description="Data mesin ini tidak tersedia."
          actionLabel="Kembali"
          onAction={goBack}
        />
      </Screen>
    );
  }

  if (loadError || !token) {
    return (
      <Screen>
        <PageHeader
          title={isEdit ? "Edit Mesin" : "Tambah Mesin"}
          onBack={goBack}
        />
        <View style={styles.errorBlock}>
          <Banner
            tone="error"
            message={loadError ?? "Sesi login tidak ditemukan."}
          />
          <Button
            label="Coba lagi"
            icon="refresh-outline"
            variant="secondary"
            onPress={retryLoad}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader
        title={isEdit ? "Edit Mesin" : "Tambah Mesin"}
        subtitle="Data mesin, divisi, dan status operasional."
        onBack={goBack}
      />

      <AppText variant="subheading" style={styles.sectionTitle}>
        Data Mesin
      </AppText>

      <Card style={styles.card}>
        <TextField
          label="Kode Mesin"
          icon="barcode-outline"
          value={kodeMesin}
          onChangeText={(value) => {
            setKodeMesin(value);
            if (fieldErrors.kodeMesin) {
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.kodeMesin;
                return next;
              });
            }
          }}
          placeholder="Contoh: MES-001"
          error={fieldErrors.kodeMesin}
          maxLength={50}
          autoCapitalize="characters"
        />

        <TextField
          label="Nama Mesin"
          icon="construct-outline"
          value={namaMesin}
          onChangeText={(value) => {
            setNamaMesin(value);
            if (fieldErrors.namaMesin) {
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.namaMesin;
                return next;
              });
            }
          }}
          placeholder="Nama mesin"
          error={fieldErrors.namaMesin}
          maxLength={100}
        />

        <SelectField
          label="Divisi"
          placeholder="Pilih divisi mesin"
          value={divisionChoice}
          options={divisionOptions}
          onChange={(value) => {
            setDivisionChoice(value);
            if (fieldErrors.divisionId) {
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.divisionId;
                return next;
              });
            }
          }}
          error={fieldErrors.divisionId}
        />

        <TextField
          label="Merk / Tipe (opsional)"
          value={merkTipe}
          onChangeText={(value) => {
            setMerkTipe(value);
            if (fieldErrors.merkTipe) {
              setFieldErrors((current) => {
                const next = { ...current };
                delete next.merkTipe;
                return next;
              });
            }
          }}
          placeholder="Contoh: Siemens 1LE1"
          error={fieldErrors.merkTipe}
          maxLength={100}
        />
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Status Mesin
      </AppText>

      <Card style={styles.card}>
        <ChoiceField
          label="Status"
          value={status}
          options={STATUS_OPTIONS}
          onChange={setStatus}
        />
        <AppText variant="caption" color={colors.textMuted}>
          Status ini membantu admin dan mekanik mengetahui kondisi mesin saat
          ini.
        </AppText>
      </Card>

      <View style={styles.submitSection}>
        {formError ? <Banner tone="error" message={formError} /> : null}

        <Button
          label={isEdit ? "Simpan Perubahan" : "Tambah Mesin"}
          icon="save-outline"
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
