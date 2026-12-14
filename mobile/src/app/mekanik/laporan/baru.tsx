import { Ionicons } from "@expo/vector-icons";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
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
import { fetchScanSession } from "@/api/machines";
import { updateMyLocation } from "@/api/location";
import { submitReport } from "@/api/reports";
import { useAuth } from "@/auth/AuthContext";
import { LiveClock } from "@/components/LiveClock";
import { MachinePicker } from "@/components/machine/MachinePicker";
import { PhotoCapture } from "@/components/report/PhotoCapture";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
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
  type DraftMachine,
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

/** Draft mesin ringkas: cukup untuk ditampilkan tanpa fetch ulang. */
type SelectedMachine = DraftMachine;

function machineToSummary(machine: Machine): SelectedMachine {
  return {
    id: machine.id,
    kodeMesin: machine.kodeMesin,
    namaMesin: machine.namaMesin,
    barcodeCode: machine.barcodeCode,
    machineTypeNama: machine.machineType?.namaType ?? null,
    positionNama: machine.position?.namaPosition ?? null,
    noMesin: machine.noMesin,
  };
}

function machineTitle(machine: SelectedMachine): string {
  return machine.machineTypeNama ?? machine.namaMesin ?? machine.kodeMesin;
}

function machineDetail(machine: SelectedMachine): string {
  const parts = [
    machine.positionNama,
    machine.noMesin !== null ? `Unit ${machine.noMesin}` : null,
  ].filter((value): value is string => Boolean(value));

  return parts.join(" • ");
}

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

const SCAN_ERROR_CODES = new Set([
  "SCAN_NOT_FOUND",
  "SCAN_USED",
  "SCAN_CANCELLED",
  "SCAN_EXPIRED",
  "SCAN_FORBIDDEN",
  "SCAN_MACHINE_MISMATCH",
]);

export default function LaporanBaruScreen() {
  const { user, token, signOut } = useAuth();
  const now = useNow(1000);
  const params = useLocalSearchParams<{ scanId?: string | string[] }>();
  const rawScanId = Array.isArray(params.scanId)
    ? params.scanId[0]
    : params.scanId;
  const routeScanId =
    rawScanId && /^\d+$/.test(rawScanId) ? Number(rawScanId) : null;

  const [machine, setMachine] = useState<SelectedMachine | null>(null);
  const [scanId, setScanId] = useState<number | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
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
  const scanRequestRef = useRef(false);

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

        setMachine(draft.machine);
        setScanId(draft.scanId);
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

  // Terapkan sesi scan yang dikirim dari layar hasil scan.
  useEffect(() => {
    if (!token || !hydrated || routeScanId === null) {
      return;
    }

    if (scanId === routeScanId) {
      return;
    }

    if (scanRequestRef.current) {
      return;
    }

    scanRequestRef.current = true;
    let active = true;

    void fetchScanSession(token, routeScanId)
      .then((result) => {
        if (!active) {
          return;
        }

        setMachine(machineToSummary(result.machine));
        setScanId(result.scan.id);
        setScanNotice(null);
        setTouched(true);
        clearFieldError("machineId");
      })
      .catch((caught: unknown) => {
        if (!active) {
          return;
        }

        setScanId(null);
        setMachine(null);
        setScanNotice(
          caught instanceof ApiError
            ? caught.message
            : "Sesi scan gagal dimuat. Pindai ulang QR mesin.",
        );
      })
      .finally(() => {
        if (active) {
          scanRequestRef.current = false;
        }
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, routeScanId, token]);

  // Simpan snapshot terbaru untuk flush saat aplikasi ke background/unmount.
  useEffect(() => {
    draftSnapshotRef.current =
      hydrated && touched
        ? {
            version: 2,
            machineId: machine?.id ?? null,
            scanId,
            machine,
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
    machine,
    scanId,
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
        version: 2,
        machineId: machine?.id ?? null,
        scanId,
        machine,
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
    machine,
    scanId,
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

  const directReportAllowed = user.role === "admin" || user.allowDirectReport;
  const scanLocked = scanId !== null;
  const canReport = scanLocked || directReportAllowed;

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

  const flushDraft = () => {
    if (!hydrated || !touched) {
      return;
    }

    const snapshot: ReportDraft = {
      version: 2,
      machineId: machine?.id ?? null,
      scanId,
      machine,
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

    if (!canReport) {
      errors.machineId =
        "Pindai QR mesin terlebih dahulu sebelum mengisi laporan.";
    } else if (!machine) {
      errors.machineId = "Pilih mesin terlebih dahulu.";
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
      !machine ||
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
        machineId: machine.id,
        scanId,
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

        if (SCAN_ERROR_CODES.has(error.code)) {
          setScanId(null);
          setMachine(null);
          setScanNotice(error.message);
          setFormError(
            "Sesi scan tidak lagi berlaku. Pindai ulang QR mesin, lalu kirim laporan.",
          );
          return;
        }

        if (error.code === "SCAN_REQUIRED") {
          setFormError(error.message);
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

            setMachine(null);
            setScanId(null);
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
            setScanNotice(null);
          },
        },
      ],
    );
  };

  const openScanner = () => {
    flushDraft();
    setScanNotice(null);
    router.push("/mekanik/scan");
  };

  return (
    <Screen>
      <PageHeader
        title="Laporan Kerja"
        subtitle="Pindai QR mesin, isi data, lalu kirim."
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

      {scanNotice ? (
        <View style={styles.notice}>
          <Banner tone="warning" message={scanNotice} />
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
        Identitas Mesin
      </AppText>

      {!canReport ? (
        <Card style={styles.gateCard}>
          <View style={styles.gateIcon}>
            <Ionicons name="qr-code-outline" size={26} color={colors.primary} />
          </View>
          <AppText variant="bodyStrong">
            Pindai QR mesin untuk memulai laporan
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Setiap laporan kerja harus terhubung ke unit mesin yang benar.
            Pindai label QR yang tertempel pada mesin, lalu isi laporan pada
            sesi 30 menit yang dibuat server.
          </AppText>
          <Button
            label="Pindai QR Mesin"
            icon="scan-outline"
            onPress={openScanner}
          />
          <AppText variant="caption" color={colors.textMuted} align="center">
            Butuh laporan tanpa scan? Minta Admin mengaktifkan izin laporan
            langsung pada akun Anda.
          </AppText>
        </Card>
      ) : scanLocked && machine ? (
        <Card style={styles.scanCard}>
          <View style={styles.scanHeader}>
            <View style={styles.scanIcon}>
              <Ionicons name="qr-code-outline" size={20} color={colors.success} />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color={colors.success}>
                Terverifikasi scan
              </AppText>
              <AppText variant="bodyStrong" numberOfLines={2}>
                {machineTitle(machine)}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pindai ulang mesin"
              hitSlop={6}
              onPress={openScanner}
            >
              <Ionicons name="refresh-outline" size={20} color={colors.primary} />
            </Pressable>
          </View>
          <View style={styles.scanMeta}>
            <ScanMeta label="Posisi" value={machine.positionNama ?? "-"} />
            <ScanMeta
              label="Unit"
              value={
                machine.noMesin !== null ? String(machine.noMesin) : "-"
              }
            />
            <ScanMeta label="Kode QR" value={machine.barcodeCode ?? "-"} />
          </View>
          <AppText variant="caption" color={colors.textMuted}>
            Mesin dikunci oleh sesi scan. Kirim laporan sebelum sesi berakhir
            (30 menit).
          </AppText>
        </Card>
      ) : (
        <>
          {!directReportAllowed ? null : (
            <View style={styles.directNotice}>
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={colors.warning}
              />
              <AppText
                variant="caption"
                color={colors.textMuted}
                style={styles.flex}
              >
                Akun Anda memiliki ACC Admin untuk laporan tanpa scan QR.
              </AppText>
            </View>
          )}
          <MachinePicker
            token={token ?? ""}
            value={
              machine
                ? {
                    id: machine.id,
                    title: machineTitle(machine),
                    subtitle:
                      machineDetail(machine) || machine.kodeMesin,
                    hasBarcode: Boolean(machine.barcodeCode),
                  }
                : null
            }
            onChange={(selected) => {
              setMachine(machineToSummary(selected));
              setTouched(true);
              clearFieldError("machineId");
            }}
            error={fieldErrors.machineId}
          />
        </>
      )}

      {canReport ? (
        <>
          <AppText variant="subheading" style={styles.sectionTitle}>
            Detail Pekerjaan
          </AppText>

          <Card style={styles.formCard}>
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
                <AppText
                  variant="caption"
                  color={colors.textMuted}
                  style={styles.timeLabel}
                >
                  Mulai
                </AppText>
                <AppText variant="caption" style={styles.timeValue}>
                  {startTime ? formatWibDateTime(startTime) : "Belum dimulai"}
                </AppText>
              </View>
              <View style={styles.timeRow}>
                <AppText
                  variant="caption"
                  color={colors.textMuted}
                  style={styles.timeLabel}
                >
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
              Laporan akan disimpan dengan status Selesai. Draft lokal
              dibersihkan setelah pengiriman berhasil.
            </AppText>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function ScanMeta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.scanMetaItem}>
      <AppText variant="label" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" numberOfLines={1}>
        {value}
      </AppText>
    </View>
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
  gateCard: {
    gap: spacing.md,
    alignItems: "stretch",
  },
  gateIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  scanCard: {
    gap: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.success,
  },
  scanHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  scanIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  scanMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  scanMetaItem: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 90,
    gap: 1,
  },
  directNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  formCard: {
    gap: spacing.lg,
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
