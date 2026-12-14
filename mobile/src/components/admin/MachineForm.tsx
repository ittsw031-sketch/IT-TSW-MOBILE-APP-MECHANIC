import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { ApiError, buildApiUrl } from "@/api/client";
import { fetchDivisions } from "@/api/divisions";
import {
  createMachine,
  deleteMachinePhoto,
  fetchMachine,
  updateMachine,
  uploadMachinePhoto,
} from "@/api/machines";
import {
  fetchMachineTypes,
} from "@/api/machine-types";
import { fetchMachinePositions } from "@/api/machine-positions";
import type { Division, MachinePosition, MachineType } from "@/types/admin";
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
import { colors, radius, spacing } from "@/theme";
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

/** Normalisasi foto mesin ke JPEG sebelum diunggah. */
async function prepareMachinePhoto(asset: ImagePicker.ImagePickerAsset) {
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: 1600,
    maxHeight: 1600,
  });
  const rendered = await context.renderAsync();
  const normalized = await rendered.saveAsync({
    compress: 0.75,
    format: SaveFormat.JPEG,
  });

  return {
    uri: normalized.uri,
    fileName: `machine-${Date.now()}.jpg`,
    mimeType: "image/jpeg",
    source: "camera" as const,
  };
}

/** Form tambah/edit mesin untuk admin, termasuk tipe, posisi, QR, dan foto. */
export function MachineForm({ machineId }: MachineFormProps) {
  const { token } = useAuth();
  const isEdit = typeof machineId === "number";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [machineTypes, setMachineTypes] = useState<MachineType[]>([]);
  const [machinePositions, setMachinePositions] = useState<MachinePosition[]>(
    [],
  );

  const [current, setCurrent] = useState<Machine | null>(null);
  const [kodeMesin, setKodeMesin] = useState("");
  const [namaMesin, setNamaMesin] = useState("");
  const [divisionChoice, setDivisionChoice] = useState(0);
  const [machineTypeId, setMachineTypeId] = useState<number | null>(null);
  const [positionId, setPositionId] = useState<number | null>(null);
  const [noMesin, setNoMesin] = useState("");
  const [merkTipe, setMerkTipe] = useState("");
  const [status, setStatus] = useState<MachineStatus>("normal");

  const [photoBusy, setPhotoBusy] = useState(false);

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
        const [divisionList, typeList, positionList, found] = await Promise.all([
          fetchDivisions(token),
          fetchMachineTypes(token),
          fetchMachinePositions(token),
          isEdit && typeof machineId === "number"
            ? fetchMachine(token, machineId).catch((error: unknown) => {
                if (error instanceof ApiError && error.status === 404) {
                  return null;
                }

                throw error;
              })
            : Promise.resolve<Machine | null>(null),
        ]);

        if (!active) {
          return;
        }

        setDivisions(divisionList);
        setMachineTypes(typeList);
        setMachinePositions(positionList);
        setLoadError(null);

        if (isEdit && typeof machineId === "number") {
          if (!found) {
            setNotFound(true);
            setLoading(false);
            return;
          }

          setCurrent(found);
          setKodeMesin(found.kodeMesin);
          setNamaMesin(found.namaMesin);
          setDivisionChoice(found.divisionId ?? 0);
          setMerkTipe(found.merkTipe ?? "");
          setStatus(found.status);
          setMachineTypeId(found.machineTypeId);
          setPositionId(found.positionId);
          setNoMesin(found.noMesin !== null ? String(found.noMesin) : "");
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

  const clearFieldError = (field: string) => {
    setFieldErrors((currentErrors) => {
      if (!currentErrors[field]) {
        return currentErrors;
      }

      const next = { ...currentErrors };
      delete next[field];
      return next;
    });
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

  const typeOptions = machineTypes.map((type) => ({
    value: type.id,
    label: type.namaType,
    description: `Kode ${type.kodeType} • ${type.machineCount} unit`,
  }));

  const positionOptions = machinePositions.map((position) => ({
    value: position.id,
    label: position.namaPosition,
    description: `Kode ${position.kodePosition} • ${position.machineCount} unit`,
  }));

  const divisionExists =
    divisionChoice === 0 ||
    divisions.some((division) => division.id === divisionChoice);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!namaMesin.trim()) {
      errors.namaMesin = "Nama mesin wajib diisi.";
    }

    if (!machineTypeId) {
      errors.machineTypeId = "Tipe mesin wajib dipilih.";
    }

    if (!positionId) {
      errors.positionId = "Posisi mesin wajib dipilih.";
    }

    if (!/^\d+$/.test(noMesin.trim()) || Number(noMesin) < 1) {
      errors.noMesin = "Nomor unit wajib berupa angka minimal 1.";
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
      kodeMesin: kodeMesin.trim() ? kodeMesin.trim() : undefined,
      namaMesin: namaMesin.trim(),
      divisionId: divisionChoice === 0 ? null : divisionChoice,
      merkTipe: merkTipe.trim() || null,
      status,
      machineTypeId,
      positionId,
      noMesin: Number(noMesin),
    };

    try {
      let saved: Machine;

      if (isEdit && typeof machineId === "number") {
        saved = await updateMachine(token, machineId, payload);
      } else {
        saved = await createMachine(token, payload);
      }

      setCurrent(saved);
      setKodeMesin(saved.kodeMesin);

      Alert.alert(
        isEdit ? "Mesin diperbarui" : "Mesin ditambahkan",
        saved.barcodeCode
          ? `Kode QR mesin: ${saved.barcodeCode}.`
          : "Perubahan data mesin berhasil disimpan.",
        [{ text: "OK", onPress: goBack }],
      );
    } catch (caught) {
      if (caught instanceof ApiError) {
        setFormError(caught.message);
        setFieldErrors(caught.fieldErrors);

        if (caught.code === "MACHINE_EXISTS") {
          setFieldErrors((currentErrors) => ({
            ...currentErrors,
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

  const handlePickPhoto = async (source: "camera" | "gallery") => {
    if (!token || !current || photoBusy) {
      if (!current) {
        Alert.alert(
          "Simpan mesin dulu",
          "Simpan data mesin terlebih dahulu, lalu unggah foto mesin.",
        );
      }

      return;
    }

    setPhotoBusy(true);

    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          source === "camera" ? "Izin kamera diperlukan" : "Izin galeri diperlukan",
          "Aktifkan izin tersebut di Pengaturan perangkat untuk mengunggah foto mesin.",
        );
        return;
      }

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              allowsEditing: false,
              quality: 1,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: false,
              quality: 1,
            });

      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const prepared = await prepareMachinePhoto(result.assets[0]);
      const updated = await uploadMachinePhoto(token, current.id, prepared);
      setCurrent(updated);
    } catch (caught) {
      Alert.alert(
        "Foto gagal diunggah",
        caught instanceof ApiError
          ? caught.message
          : "Foto mesin gagal diunggah. Coba lagi.",
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!token || !current || photoBusy) {
      return;
    }

    setPhotoBusy(true);

    try {
      await deleteMachinePhoto(token, current.id);
      setCurrent({ ...current, photoUrl: null });
    } catch (caught) {
      Alert.alert(
        "Foto gagal dihapus",
        caught instanceof ApiError
          ? caught.message
          : "Foto mesin gagal dihapus. Coba lagi.",
      );
    } finally {
      setPhotoBusy(false);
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

  const barcodeCode = current?.barcodeCode ?? null;

  return (
    <Screen>
      <PageHeader
        title={isEdit ? "Edit Mesin" : "Tambah Mesin"}
        subtitle="Identitas unit, lokasi, dan status operasional."
        onBack={goBack}
      />

      <AppText variant="subheading" style={styles.sectionTitle}>
        Identitas Unit
      </AppText>

      <Card style={styles.card}>
        <SelectField
          label="Tipe Mesin"
          placeholder="Pilih tipe mesin"
          value={machineTypeId}
          options={typeOptions}
          onChange={(value) => {
            setMachineTypeId(value);
            clearFieldError("machineTypeId");

            if (!namaMesin.trim()) {
              const found = machineTypes.find((type) => type.id === value);

              if (found) {
                setNamaMesin(found.namaType);
                clearFieldError("namaMesin");
              }
            }
          }}
          error={fieldErrors.machineTypeId}
          emptyText={
            machineTypes.length === 0
              ? "Belum ada tipe mesin. Tambahkan pada menu Tipe & Posisi."
              : "Tipe mesin tidak ditemukan."
          }
        />

        <SelectField
          label="Posisi"
          placeholder="Pilih posisi mesin"
          value={positionId}
          options={positionOptions}
          onChange={(value) => {
            setPositionId(value);
            clearFieldError("positionId");
          }}
          error={fieldErrors.positionId}
          emptyText={
            machinePositions.length === 0
              ? "Belum ada posisi. Tambahkan pada menu Tipe & Posisi."
              : "Posisi tidak ditemukan."
          }
        />

        <TextField
          label="Nomor Unit"
          icon="keypad-outline"
          value={noMesin}
          onChangeText={(value) => {
            setNoMesin(value.replace(/[^0-9]/g, ""));
            clearFieldError("noMesin");
          }}
          placeholder="Contoh: 1"
          keyboardType="number-pad"
          error={fieldErrors.noMesin}
          maxLength={6}
        />

        <TextField
          label="Nama Mesin"
          icon="construct-outline"
          value={namaMesin}
          onChangeText={(value) => {
            setNamaMesin(value);
            clearFieldError("namaMesin");
          }}
          placeholder="Nama mesin"
          error={fieldErrors.namaMesin}
          maxLength={100}
        />

        <TextField
          label="Kode Mesin (opsional)"
          icon="barcode-outline"
          value={kodeMesin}
          onChangeText={(value) => {
            setKodeMesin(value);
            clearFieldError("kodeMesin");
          }}
          placeholder="Otomatis dari kode QR"
          error={fieldErrors.kodeMesin}
          maxLength={50}
          autoCapitalize="characters"
        />

        <AppText variant="caption" color={colors.textMuted}>
          Kode QR dibuat otomatis oleh server dari tipe, posisi, dan nomor unit
          (contoh: SC-CAD-001).
        </AppText>
      </Card>

      {barcodeCode ? (
        <>
          <AppText variant="subheading" style={styles.sectionTitle}>
            Label QR
          </AppText>

          <Card style={styles.qrCard}>
            <Image
              source={{
                uri: buildApiUrl(`/api/machines/${current?.id}/qrcode.svg`),
                ...(token
                  ? { headers: { Authorization: `Bearer ${token}` } }
                  : {}),
              }}
              style={styles.qrImage}
              contentFit="contain"
            />
            <View style={styles.qrInfo}>
              <AppText variant="bodyStrong">{barcodeCode}</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                Tempelkan label ini pada unit mesin agar mekanik dapat memindai
                sebelum membuat laporan.
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/admin/mesin/label")}
              >
                <AppText variant="caption" color={colors.primary}>
                  Buka halaman cetak label
                </AppText>
              </Pressable>
            </View>
          </Card>
        </>
      ) : null}

      <AppText variant="subheading" style={styles.sectionTitle}>
        Foto Mesin
      </AppText>

      <Card style={styles.photoCard}>
        {current?.photoUrl ? (
          <Image
            source={{
              uri: current.photoUrl,
              ...(token
                ? { headers: { Authorization: `Bearer ${token}` } }
                : {}),
            }}
            style={styles.photo}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={styles.photoPlaceholder}>
            <Ionicons
              name="image-outline"
              size={30}
              color={colors.textMuted}
            />
            <AppText variant="caption" color={colors.textMuted}>
              {isEdit
                ? "Belum ada foto mesin."
                : "Simpan mesin terlebih dahulu untuk mengunggah foto."}
            </AppText>
          </View>
        )}

        <View style={styles.photoActions}>
          <Button
            label="Kamera"
            icon="camera-outline"
            variant="secondary"
            fullWidth={false}
            loading={photoBusy}
            disabled={!current}
            onPress={() => {
              void handlePickPhoto("camera");
            }}
            style={styles.flex}
          />
          <Button
            label="Galeri"
            icon="images-outline"
            variant="secondary"
            fullWidth={false}
            disabled={!current || photoBusy}
            onPress={() => {
              void handlePickPhoto("gallery");
            }}
            style={styles.flex}
          />
        </View>

        {current?.photoUrl ? (
          <Button
            label="Hapus foto mesin"
            icon="trash-outline"
            variant="ghost"
            disabled={photoBusy}
            onPress={() => {
              Alert.alert(
                "Hapus foto mesin?",
                "Foto identitas mesin akan dihapus dari server.",
                [
                  { text: "Batal", style: "cancel" },
                  {
                    text: "Hapus",
                    style: "destructive",
                    onPress: () => {
                      void handleRemovePhoto();
                    },
                  },
                ],
              );
            }}
          />
        ) : null}
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Penempatan & Status
      </AppText>

      <Card style={styles.card}>
        <SelectField
          label="Divisi"
          placeholder="Pilih divisi mesin"
          value={divisionChoice}
          options={divisionOptions}
          onChange={(value) => {
            setDivisionChoice(value);
            clearFieldError("divisionId");
          }}
          error={fieldErrors.divisionId}
        />

        <TextField
          label="Merk / Tipe (opsional)"
          value={merkTipe}
          onChangeText={(value) => {
            setMerkTipe(value);
            clearFieldError("merkTipe");
          }}
          placeholder="Contoh: Siemens 1LE1"
          error={fieldErrors.merkTipe}
          maxLength={100}
        />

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
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  card: {
    gap: spacing.lg,
  },
  qrCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  qrImage: {
    width: 96,
    height: 96,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
  },
  qrInfo: {
    flex: 1,
    gap: 2,
  },
  photoCard: {
    gap: spacing.md,
  },
  photo: {
    width: "100%",
    height: 200,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  photoPlaceholder: {
    width: "100%",
    height: 140,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  photoActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  submitSection: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
});
