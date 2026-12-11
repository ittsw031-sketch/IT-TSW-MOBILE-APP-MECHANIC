import { Ionicons } from "@expo/vector-icons";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { ApiError, buildApiUrl } from "@/api/client";
import { fetchMachines } from "@/api/machines";
import { updateMyLocation } from "@/api/location";
import { submitReport } from "@/api/reports";
import { useAuth } from "@/auth/AuthContext";
import { LiveClock } from "@/components/LiveClock";
import { PhotoCapture } from "@/components/report/PhotoCapture";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import { useNow } from "@/hooks/useNow";
import {
  formatDurationClock,
  formatDurationText,
  formatWibDateTime,
  formatWibTime,
  secondsBetween,
} from "@/lib/datetime";
import {
  deleteDraftPhoto,
  draftPhotoExists,
  persistDraftPhoto,
} from "@/lib/photo-storage";
import {
  clearDraft,
  hasMeaningfulDraft,
  loadDraft,
  saveDraft,
  type DraftPhoto,
  type ReportDraft,
} from "@/lib/report-draft";
import { colors, radius, spacing } from "@/theme";
import type { Machine } from "@/types/report";

type PhotoSide = "before" | "after";
type PhotoSourceKind = "camera" | "gallery";

type AlertAction = {
  text: string;
  style?: "cancel" | "destructive" | "default";
  onPress?: () => void;
};

const DRAFT_SAVE_DELAY_MS = 350;
const LOCATION_TIMEOUT_MS = 10000;

function permissionAlert(
  title: string,
  message: string,
  canAskAgain: boolean,
): void {
  const buttons: AlertAction[] = [{ text: "Tutup", style: "cancel" }];

  if (!canAskAgain) {
    buttons.push({
      text: "Buka Pengaturan",
      onPress: () => {
        void Linking.openSettings();
      },
    });
  }

  Alert.alert(title, message, buttons);
}

/** Normalisasi semua foto ke JPEG agar sesuai validasi backend. */
async function preparePhoto(
  asset: ImagePicker.ImagePickerAsset,
  side: PhotoSide,
  source: PhotoSourceKind,
): Promise<DraftPhoto> {
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: 1600,
    maxHeight: 1600,
  });
  const rendered = await context.renderAsync();
  const normalized = await rendered.saveAsync({
    compress: 0.7,
    format: SaveFormat.JPEG,
  });

  const fileName = `${side}-${Date.now()}.jpg`;
  const uri = await persistDraftPhoto({
    uri: normalized.uri,
    side,
    mimeType: "image/jpeg",
    fileName,
  });

  return {
    uri,
    fileName,
    mimeType: "image/jpeg",
    source,
  };
}

/** Ambil koordinat tanpa menggagalkan pengiriman bila lokasi tidak tersedia. */
async function resolveLocation(
  onNotice: (message: string | null) => void,
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();

    if (!servicesEnabled) {
      onNotice(
        "Layanan lokasi perangkat tidak aktif. Laporan akan dikirim tanpa koordinat.",
      );
      return null;
    }

    const permission = await Location.requestForegroundPermissionsAsync();

    if (!permission.granted) {
      onNotice(
        "Izin lokasi tidak diberikan. Laporan akan dikirim tanpa koordinat. Aktifkan izin lokasi di Pengaturan bila diperlukan.",
      );
      return null;
    }

    const lastKnown = await Location.getLastKnownPositionAsync({
      maxAge: 120000,
    }).catch(() => null);

    const current = await Promise.race<
      Location.LocationObject | null
    >([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), LOCATION_TIMEOUT_MS);
      }),
    ]).catch(() => null);

    const position = current ?? lastKnown;

    if (!position) {
      onNotice(
        "Koordinat belum tersedia saat ini. Laporan tetap dikirim tanpa lokasi.",
      );
      return null;
    }

    onNotice(null);
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  } catch {
    onNotice(
      "Gagal mengambil lokasi perangkat. Laporan tetap dikirim tanpa koordinat.",
    );
    return null;
  }
}

export default function LaporanBaruScreen() {
  const { user, token, signOut } = useAuth();
  const now = useNow(1000);

  const [machines, setMachines] = useState<Machine[]>([]);
  const [machinesLoading, setMachinesLoading] = useState(true);
  const [machinesError, setMachinesError] = useState<string | null>(null);
  const [machinesReloadKey, setMachinesReloadKey] = useState(0);

  const [machineId, setMachineId] = useState<number | null>(null);
  const [kerusakan, setKerusakan] = useState("");
  const [namaPelapor, setNamaPelapor] = useState(user?.nama ?? "");
  const [keterangan, setKeterangan] = useState("");
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [finishTime, setFinishTime] = useState<Date | null>(null);
  const [photoBefore, setPhotoBefore] = useState<DraftPhoto | null>(null);
  const [photoAfter, setPhotoAfter] = useState<DraftPhoto | null>(null);
  const [photoBusy, setPhotoBusy] = useState<PhotoSide | null>(null);

  const [hydrated, setHydrated] = useState(false);
  const [restored, setRestored] = useState(false);
  const [touched, setTouched] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const draftSnapshotRef = useRef<ReportDraft | null>(null);

  const clearFieldError = (field: string) => {
    setFieldErrors((current) => {
      if (!current[field]) {
        return current;
      }

      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  // Muat daftar mesin.
  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void fetchMachines(token)
      .then((list) => {
        if (!active) {
          return;
        }

        setMachines(list);
        setMachinesError(null);
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }

        setMachinesError(
          error instanceof ApiError
            ? error.message
            : "Daftar mesin gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      })
      .finally(() => {
        if (active) {
          setMachinesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token, machinesReloadKey]);

  // Pulihkan draft lokal sekali saat layar dibuka.
  useEffect(() => {
    let active = true;

    if (!user) {
      return () => {
        active = false;
      };
    }

    void (async () => {
      let draft: ReportDraft | null = null;

      try {
        draft = await loadDraft(user.id);
      } catch {
        draft = null;
      }

      if (!active) {
        return;
      }

      if (draft) {
        const before =
          draft.photoBefore && draftPhotoExists(draft.photoBefore.uri)
            ? draft.photoBefore
            : null;
        const after =
          draft.photoAfter && draftPhotoExists(draft.photoAfter.uri)
            ? draft.photoAfter
            : null;

        if (draft.photoBefore && !before) {
          deleteDraftPhoto(draft.photoBefore.uri);
        }

        if (draft.photoAfter && !after) {
          deleteDraftPhoto(draft.photoAfter.uri);
        }

        const meaningful = hasMeaningfulDraft(
          { ...draft, photoBefore: before, photoAfter: after },
          user.nama,
        );

        setMachineId(draft.machineId);
        setKerusakan(draft.kerusakan);
        setNamaPelapor(draft.namaPelapor || user.nama);
        setKeterangan(draft.keteranganTambahan);
        setStartTime(draft.startTime ? new Date(draft.startTime) : null);
        setFinishTime(draft.finishTime ? new Date(draft.finishTime) : null);
        setPhotoBefore(before);
        setPhotoAfter(after);
        setRestored(meaningful);
        setTouched(meaningful);

        if (meaningful) {
          const savedAt = new Date(draft.savedAt);
          setLastSavedAt(Number.isNaN(savedAt.getTime()) ? null : savedAt);
        } else {
          void clearDraft(user.id).catch(() => {});
        }
      } else {
        setNamaPelapor(user.nama);
      }

      setHydrated(true);
    })();

    return () => {
      active = false;
    };
  }, [user]);

  // Simpan snapshot terbaru untuk flush saat aplikasi ke background/unmount.
  useEffect(() => {
    draftSnapshotRef.current =
      hydrated && touched
        ? {
            version: 1,
            machineId,
            kerusakan,
            namaPelapor,
            keteranganTambahan: keterangan,
            startTime: startTime ? startTime.toISOString() : null,
            finishTime: finishTime ? finishTime.toISOString() : null,
            photoBefore,
            photoAfter,
            savedAt: new Date().toISOString(),
          }
        : null;
  }, [
    hydrated,
    touched,
    machineId,
    kerusakan,
    namaPelapor,
    keterangan,
    startTime,
    finishTime,
    photoBefore,
    photoAfter,
  ]);

  // Simpan draft otomatis setelah jeda singkat.
  useEffect(() => {
    if (!hydrated || !touched || !user) {
      return;
    }

    const timer = setTimeout(() => {
      const snapshot: ReportDraft = {
        version: 1,
        machineId,
        kerusakan,
        namaPelapor,
        keteranganTambahan: keterangan,
        startTime: startTime ? startTime.toISOString() : null,
        finishTime: finishTime ? finishTime.toISOString() : null,
        photoBefore,
        photoAfter,
        savedAt: new Date().toISOString(),
      };

      void saveDraft(user.id, snapshot)
        .then(() => setLastSavedAt(new Date()))
        .catch(() => {
          // Penyimpanan lokal gagal; draft tetap ada di memori.
        });
    }, DRAFT_SAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [
    hydrated,
    touched,
    user,
    machineId,
    kerusakan,
    namaPelapor,
    keterangan,
    startTime,
    finishTime,
    photoBefore,
    photoAfter,
  ]);

  // Flush draft ketika aplikasi masuk background atau layar ditutup.
  useEffect(() => {
    if (!user) {
      return;
    }

    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && draftSnapshotRef.current) {
        void saveDraft(user.id, draftSnapshotRef.current).catch(() => {});
      }
    });

    return () => {
      subscription.remove();

      if (draftSnapshotRef.current) {
        void saveDraft(user.id, draftSnapshotRef.current).catch(() => {});
      }
    };
  }, [user]);

  if (!user) {
    return null;
  }

  const initials = user.nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const elapsedSeconds = startTime
    ? secondsBetween(startTime, finishTime ?? now)
    : 0;

  const timerLabel = finishTime
    ? "Selesai"
    : startTime
      ? "Berjalan"
      : "Belum dimulai";

  const timerTone = finishTime
    ? { background: colors.successSoft, foreground: colors.success }
    : startTime
      ? { background: colors.warningSoft, foreground: colors.warning }
      : { background: colors.surfaceMuted, foreground: colors.textMuted };

  const machineOptions = machines.map((machine) => ({
    value: machine.id,
    label: `${machine.kodeMesin} - ${machine.namaMesin}`,
    description:
      [machine.merkTipe, machine.division?.namaDivisi]
        .filter(Boolean)
        .join(" • ") || undefined,
  }));

  const machineIsValid =
    machineId === null ||
    machinesLoading ||
    machines.length === 0 ||
    machines.some((machine) => machine.id === machineId);

  const flushDraft = () => {
    if (!hydrated || !touched) {
      return;
    }

    const snapshot: ReportDraft = {
      version: 1,
      machineId,
      kerusakan,
      namaPelapor,
      keteranganTambahan: keterangan,
      startTime: startTime ? startTime.toISOString() : null,
      finishTime: finishTime ? finishTime.toISOString() : null,
      photoBefore,
      photoAfter,
      savedAt: new Date().toISOString(),
    };

    draftSnapshotRef.current = snapshot;
    void saveDraft(user.id, snapshot).catch(() => {});
  };

  const goBack = () => {
    flushDraft();

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/mekanik");
    }
  };

  const handleStart = () => {
    if (startTime) {
      return;
    }

    setStartTime(new Date());
    setFinishTime(null);
    setTouched(true);
    clearFieldError("startTime");
    clearFieldError("finishTime");
  };

  const handleFinish = () => {
    if (!startTime || finishTime) {
      return;
    }

    const finishedAt = new Date();

    if (finishedAt.getTime() < startTime.getTime()) {
      setFieldErrors((current) => ({
        ...current,
        finishTime: "Waktu selesai tidak boleh sebelum waktu mulai.",
      }));
      return;
    }

    setFinishTime(finishedAt);
    setTouched(true);
    clearFieldError("finishTime");
  };

  const handleResetTimer = () => {
    Alert.alert(
      "Reset timer?",
      "Waktu mulai dan waktu selesai akan dihapus. Foto dan isian form tetap tersimpan.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            setStartTime(null);
            setFinishTime(null);
            setTouched(true);
          },
        },
      ],
    );
  };

  const handlePickPhoto = async (
    side: PhotoSide,
    source: PhotoSourceKind,
  ) => {
    if (photoBusy) {
      return;
    }

    if (source === "gallery" && !user.allowGalleryUpload) {
      Alert.alert(
        "Galeri tidak diizinkan",
        "Upload foto dari galeri dinonaktifkan Admin. Gunakan kamera langsung.",
      );
      return;
    }

    setPhotoBusy(side);

    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        permissionAlert(
          source === "camera" ? "Izin kamera diperlukan" : "Izin galeri diperlukan",
          source === "camera"
            ? "Aktifkan izin kamera untuk mengambil foto Before dan After."
            : "Aktifkan izin galeri untuk memilih foto laporan.",
          permission.canAskAgain,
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

      const prepared = await preparePhoto(result.assets[0], side, source);

      if (side === "before") {
        if (photoBefore) {
          deleteDraftPhoto(photoBefore.uri);
        }

        setPhotoBefore(prepared);
        clearFieldError("photoBefore");
      } else {
        if (photoAfter) {
          deleteDraftPhoto(photoAfter.uri);
        }

        setPhotoAfter(prepared);
        clearFieldError("photoAfter");
      }

      setTouched(true);
      setFormError(null);
    } catch {
      Alert.alert(
        "Foto gagal diproses",
        "Pastikan foto berformat gambar yang didukung (JPEG/PNG/WebP) lalu coba lagi.",
      );
    } finally {
      setPhotoBusy(null);
    }
  };

  const handleRemovePhoto = (side: PhotoSide) => {
    if (side === "before") {
      deleteDraftPhoto(photoBefore?.uri ?? null);
      setPhotoBefore(null);
    } else {
      deleteDraftPhoto(photoAfter?.uri ?? null);
      setPhotoAfter(null);
    }

    setTouched(true);
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (machineId === null) {
      errors.machineId = "Pilih mesin terlebih dahulu.";
    } else if (!machineIsValid) {
      errors.machineId =
        "Mesin pada draft tidak ditemukan. Silakan pilih ulang.";
    }

    if (!kerusakan.trim()) {
      errors.kerusakan = "Kerusakan/pekerjaan wajib diisi.";
    }

    if (!namaPelapor.trim()) {
      errors.namaPelapor = "Nama pelapor wajib diisi.";
    }

    if (!startTime) {
      errors.startTime = "Tekan Start untuk memulai timer.";
    }

    if (!finishTime) {
      errors.finishTime = "Tekan Finish setelah pekerjaan selesai.";
    }

    if (!photoBefore) {
      errors.photoBefore = "Foto Before wajib diambil.";
    }

    if (!photoAfter) {
      errors.photoAfter = "Foto After wajib diambil.";
    }

    if (startTime && finishTime && finishTime.getTime() < startTime.getTime()) {
      errors.finishTime = "Waktu selesai tidak boleh sebelum waktu mulai.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError(
        "Lengkapi seluruh data wajib: mesin, kerusakan, pelapor, timer, dan kedua foto.",
      );
      return false;
    }

    setFormError(null);
    return true;
  };

  const handleSubmit = async () => {
    if (!token || !hydrated || submitting) {
      return;
    }

    if (!validate()) {
      return;
    }

    if (
      !machineId ||
      !startTime ||
      !finishTime ||
      !photoBefore ||
      !photoAfter
    ) {
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      const coordinates = user.allowLocationTracking
        ? await resolveLocation(setLocationNotice)
        : null;

      // Perbarui posisi terakhir untuk halaman tracking admin. Kegagalan
      // pembaruan posisi tidak boleh menggagalkan pengiriman laporan.
      if (coordinates) {
        void updateMyLocation(token, coordinates).catch(() => {
          // Abaikan; koordinat tetap dikirim bersama laporan.
        });
      }

      const report = await submitReport(token, {
        machineId,
        kerusakan: kerusakan.trim(),
        namaPelapor: namaPelapor.trim(),
        keteranganTambahan: keterangan.trim() || null,
        startTime: startTime.toISOString(),
        finishTime: finishTime.toISOString(),
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        photoBefore,
        photoAfter,
      });

      // Jangan simpan ulang draft setelah laporan berhasil dibuat.
      draftSnapshotRef.current = null;
      setTouched(false);
      deleteDraftPhoto(photoBefore.uri);
      deleteDraftPhoto(photoAfter.uri);

      try {
        await clearDraft(user.id);
      } catch {
        // Draft lokal akan ditimpa saat pengguna membuat laporan berikutnya.
      }

      Alert.alert(
        "Laporan terkirim",
        `Laporan #${report.id} berhasil disimpan. Durasi: ${formatDurationText(
          report.durationSeconds,
        )}.${
          user.allowLocationTracking && !coordinates
            ? " Lokasi tidak tersedia sehingga laporan dikirim tanpa koordinat."
            : ""
        }`,
        [
          {
            text: "Lihat Detail",
            onPress: () => {
              router.replace({
                pathname: "/mekanik/riwayat/[id]",
                params: { id: String(report.id) },
              });
            },
          },
        ],
      );
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          Alert.alert(
            "Sesi berakhir",
            "Silakan login kembali. Draft laporan tetap tersimpan di perangkat ini.",
            [
              {
                text: "OK",
                onPress: () => {
                  void signOut();
                },
              },
            ],
          );
          return;
        }

        if (error.status === 0) {
          setFormError(
            `Gagal terhubung ke ${buildApiUrl(
              "/api/reports",
            )}. Kode: ${error.code}. ${error.message} Draft tetap tersimpan.`,
          );
          return;
        }

        setFormError(
          `${error.message} (HTTP ${error.status} • ${error.code}). Draft tetap tersimpan.`,
        );
        setFieldErrors(error.fieldErrors);
      } else {
        setFormError(
          `Laporan gagal dikirim ke ${buildApiUrl(
            "/api/reports",
          )}. Terjadi kesalahan tak terduga. Draft tetap tersimpan.`,
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscardDraft = () => {
    Alert.alert(
      "Hapus draft?",
      "Seluruh isian, timer, dan foto draft akan dihapus dari perangkat ini.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            draftSnapshotRef.current = null;
            deleteDraftPhoto(photoBefore?.uri ?? null);
            deleteDraftPhoto(photoAfter?.uri ?? null);
            void clearDraft(user.id).catch(() => {});

            setMachineId(null);
            setKerusakan("");
            setNamaPelapor(user.nama);
            setKeterangan("");
            setStartTime(null);
            setFinishTime(null);
            setPhotoBefore(null);
            setPhotoAfter(null);
            setTouched(false);
            setRestored(false);
            setLastSavedAt(null);
            setFieldErrors({});
            setFormError(null);
            setLocationNotice(null);
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <PageHeader
        title="Laporan Kerja"
        subtitle="Isi data, jalankan timer, lalu kirim."
        onBack={goBack}
      />

      <View style={styles.draftStatus}>
        <Ionicons
          name={lastSavedAt ? "cloud-done-outline" : "cloud-upload-outline"}
          size={16}
          color={colors.textMuted}
        />
        <AppText variant="caption" color={colors.textMuted} style={styles.flex}>
          {lastSavedAt
            ? `Draft tersimpan otomatis pukul ${formatWibTime(lastSavedAt)} WIB.`
            : "Isian, timer, dan foto akan tersimpan otomatis di perangkat."}
        </AppText>
        {touched ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hapus draft laporan"
            onPress={handleDiscardDraft}
          >
            <AppText variant="caption" color={colors.danger}>
              Hapus draft
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {restored ? (
        <View style={styles.notice}>
          <Banner
            tone="info"
            message="Draft laporan sebelumnya berhasil dipulihkan. Periksa kembali data sebelum mengirim."
          />
        </View>
      ) : null}

      <View style={styles.clock}>
        <LiveClock compact />
      </View>

      <Card style={styles.identityCard}>
        <View style={styles.avatar}>
          <AppText variant="bodyStrong" color={colors.white}>
            {initials || "?"}
          </AppText>
        </View>
        <View style={styles.identityText}>
          <AppText variant="bodyStrong">{user.nama}</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {user.nomorKaryawan}
            {user.division ? ` • ${user.division.namaDivisi}` : ""}
          </AppText>
        </View>
        <View style={styles.autoBadge}>
          <Ionicons
            name="sync-outline"
            size={12}
            color={colors.primary}
          />
          <AppText variant="label" color={colors.primary}>
            Otomatis
          </AppText>
        </View>
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Detail Pekerjaan
      </AppText>

      <Card style={styles.formCard}>
        {machinesError ? (
          <View style={styles.retryBlock}>
            <Banner tone="error" message={machinesError} />
            <Button
              label="Muat ulang mesin"
              icon="refresh-outline"
              variant="secondary"
              onPress={() => {
                setMachinesError(null);
                setMachinesLoading(true);
                setMachinesReloadKey((key) => key + 1);
              }}
            />
          </View>
        ) : null}

        <SelectField
          label="Mesin"
          placeholder="Pilih mesin yang dikerjakan"
          value={machineId}
          options={machineOptions}
          onChange={(value) => {
            setMachineId(value);
            setTouched(true);
            clearFieldError("machineId");
          }}
          error={
            fieldErrors.machineId ??
            (!machineIsValid
              ? "Mesin pada draft tidak ditemukan. Silakan pilih ulang."
              : undefined)
          }
          loading={machinesLoading}
          disabled={Boolean(machinesError)}
          emptyText={
            machinesLoading ? "Memuat daftar mesin..." : "Belum ada data mesin."
          }
        />

        <TextField
          label="Kerusakan / Pekerjaan"
          value={kerusakan}
          onChangeText={(value) => {
            setKerusakan(value);
            setTouched(true);
            clearFieldError("kerusakan");
          }}
          placeholder="Uraikan kerusakan dan pekerjaan yang dilakukan"
          error={fieldErrors.kerusakan}
          multiline
          numberOfLines={4}
          maxLength={5000}
        />

        <TextField
          label="Nama Pelapor"
          value={namaPelapor}
          onChangeText={(value) => {
            setNamaPelapor(value);
            setTouched(true);
            clearFieldError("namaPelapor");
          }}
          placeholder="Nama pelapor"
          error={fieldErrors.namaPelapor}
          maxLength={100}
        />

        <TextField
          label="Keterangan Tambahan (opsional)"
          value={keterangan}
          onChangeText={(value) => {
            setKeterangan(value);
            setTouched(true);
          }}
          placeholder="Catatan tambahan, spare part, atau tindak lanjut"
          multiline
          numberOfLines={3}
          maxLength={5000}
        />
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Timer Pengerjaan
      </AppText>

      <Card style={styles.formCard}>
        <View style={styles.timerTop}>
          <View style={styles.timerValueWrap}>
            <AppText variant="label" color={colors.textMuted}>
              Durasi
            </AppText>
            <AppText variant="title" style={styles.timerValue}>
              {formatDurationClock(elapsedSeconds)}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {formatDurationText(elapsedSeconds)}
            </AppText>
          </View>
          <View
            style={[
              styles.timerBadge,
              { backgroundColor: timerTone.background },
            ]}
          >
            <AppText variant="label" color={timerTone.foreground}>
              {timerLabel}
            </AppText>
          </View>
        </View>

        <View style={styles.timeList}>
          <View style={styles.timeRow}>
            <AppText variant="caption" color={colors.textMuted} style={styles.timeLabel}>
              Mulai
            </AppText>
            <AppText variant="caption" style={styles.timeValue}>
              {startTime ? formatWibDateTime(startTime) : "Belum dimulai"}
            </AppText>
          </View>
          <View style={styles.timeRow}>
            <AppText variant="caption" color={colors.textMuted} style={styles.timeLabel}>
              Selesai
            </AppText>
            <AppText variant="caption" style={styles.timeValue}>
              {finishTime ? formatWibDateTime(finishTime) : "Belum selesai"}
            </AppText>
          </View>
        </View>

        <View style={styles.timerActions}>
          <Button
            label="Start"
            icon="play"
            fullWidth={false}
            disabled={startTime !== null || submitting}
            onPress={handleStart}
            style={styles.flex}
          />
          <Button
            label="Finish"
            icon="stop"
            variant="danger"
            fullWidth={false}
            disabled={!startTime || finishTime !== null || submitting}
            onPress={handleFinish}
            style={styles.flex}
          />
        </View>

        {startTime ? (
          <Button
            label="Reset timer"
            icon="refresh-outline"
            variant="ghost"
            onPress={handleResetTimer}
          />
        ) : null}

        {fieldErrors.startTime || fieldErrors.finishTime ? (
          <AppText variant="caption" color={colors.danger}>
            {fieldErrors.startTime ?? fieldErrors.finishTime}
          </AppText>
        ) : null}
      </Card>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Dokumentasi Foto
      </AppText>

      <View style={styles.photoGroup}>
        <PhotoCapture
          label="Foto Before"
          description="Ambil kondisi mesin sebelum dikerjakan."
          photo={photoBefore}
          galleryAllowed={user.allowGalleryUpload}
          busy={photoBusy === "before"}
          error={fieldErrors.photoBefore}
          onCamera={() => {
            void handlePickPhoto("before", "camera");
          }}
          onGallery={() => {
            void handlePickPhoto("before", "gallery");
          }}
          onRemove={() => handleRemovePhoto("before")}
        />

        <PhotoCapture
          label="Foto After"
          description="Ambil kondisi mesin setelah pekerjaan selesai."
          photo={photoAfter}
          galleryAllowed={user.allowGalleryUpload}
          busy={photoBusy === "after"}
          error={fieldErrors.photoAfter}
          onCamera={() => {
            void handlePickPhoto("after", "camera");
          }}
          onGallery={() => {
            void handlePickPhoto("after", "gallery");
          }}
          onRemove={() => handleRemovePhoto("after")}
        />
      </View>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Lokasi
      </AppText>

      <Card style={styles.locationCard}>
        <View style={styles.locationHeader}>
          <View style={styles.locationIcon}>
            <Ionicons
              name="location-outline"
              size={20}
              color={colors.primary}
            />
          </View>
          <View style={styles.locationText}>
            <AppText variant="bodyStrong">
              {user.allowLocationTracking
                ? "Lokasi disertakan saat kirim"
                : "Lokasi tidak diizinkan Admin"}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {user.allowLocationTracking
                ? "Koordinat diambil sekali saat tombol Kirim ditekan."
                : "Laporan tetap dapat dikirim tanpa koordinat."}
            </AppText>
          </View>
          <View
            style={[
              styles.locationBadge,
              {
                backgroundColor: user.allowLocationTracking
                  ? colors.successSoft
                  : colors.surfaceMuted,
              },
            ]}
          >
            <AppText
              variant="label"
              color={
                user.allowLocationTracking ? colors.success : colors.textMuted
              }
            >
              {user.allowLocationTracking ? "Aktif" : "Nonaktif"}
            </AppText>
          </View>
        </View>

        {locationNotice ? (
          <Banner tone="info" message={locationNotice} />
        ) : null}
      </Card>

      <View style={styles.submitSection}>
        {formError ? <Banner tone="error" message={formError} /> : null}

        <Button
          label="Kirim Laporan"
          icon="send-outline"
          loading={submitting}
          disabled={!token || !hydrated}
          onPress={() => {
            void handleSubmit();
          }}
        />

        <AppText
          variant="caption"
          color={colors.textMuted}
          align="center"
          style={styles.submitHint}
        >
          Laporan akan disimpan dengan status Selesai. Draft lokal dibersihkan
          setelah pengiriman berhasil.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  draftStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  notice: {
    marginTop: spacing.md,
  },
  clock: {
    marginTop: spacing.md,
  },
  identityCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  identityText: {
    flex: 1,
    gap: 1,
  },
  autoBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  formCard: {
    gap: spacing.lg,
  },
  retryBlock: {
    gap: spacing.sm,
  },
  timerTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  timerValueWrap: {
    flex: 1,
    gap: 2,
  },
  timerValue: {
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },
  timerBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
  },
  timeList: {
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  timeLabel: {
    width: 64,
  },
  timeValue: {
    flex: 1,
    textAlign: "right",
  },
  timerActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  photoGroup: {
    gap: spacing.md,
  },
  locationCard: {
    gap: spacing.md,
  },
  locationHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  locationIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  locationText: {
    flex: 1,
    gap: 1,
  },
  locationBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  submitSection: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
  submitHint: {
    lineHeight: 18,
    paddingHorizontal: spacing.md,
  },
});
