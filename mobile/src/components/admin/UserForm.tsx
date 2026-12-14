import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { fetchDivisions } from "@/api/divisions";
import {
  createUser,
  fetchUsers,
  resetUserPassword,
  updateUser,
} from "@/api/users";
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
import { SwitchField } from "@/components/ui/SwitchField";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type { UserRole } from "@/types/auth";
import type { AdminUser, Division } from "@/types/admin";

const ROLE_OPTIONS: {
  value: UserRole;
  label: string;
  description: string;
}[] = [
  {
    value: "mekanik",
    label: "Mekanik",
    description: "Laporan kerja & riwayat",
  },
  {
    value: "admin",
    label: "Admin",
    description: "Akses pengelolaan penuh",
  },
];

type UserFormProps = {
  userId?: number;
};

/** Form tambah/edit karyawan, termasuk izin dan reset password. */
export function UserForm({ userId }: UserFormProps) {
  const { token } = useAuth();
  const isEdit = typeof userId === "number";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [divisions, setDivisions] = useState<Division[]>([]);

  const [nomorKaryawan, setNomorKaryawan] = useState("");
  const [nama, setNama] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("mekanik");
  const [divisionChoice, setDivisionChoice] = useState(0);
  const [allowGalleryUpload, setAllowGalleryUpload] = useState(false);
  const [allowLocationTracking, setAllowLocationTracking] = useState(true);
  const [allowDirectReport, setAllowDirectReport] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        const [divisionList, userList] = await Promise.all([
          fetchDivisions(token),
          isEdit ? fetchUsers(token) : Promise.resolve([] as AdminUser[]),
        ]);

        if (!active) {
          return;
        }

        setDivisions(divisionList);
        setLoadError(null);

        if (isEdit && typeof userId === "number") {
          const found = userList.find((user) => user.id === userId);

          if (!found) {
            setNotFound(true);
            setLoading(false);
            return;
          }

          setNomorKaryawan(found.nomorKaryawan);
          setNama(found.nama);
          setRole(found.role);
          setDivisionChoice(found.divisionId ?? 0);
          setAllowGalleryUpload(found.allowGalleryUpload);
          setAllowLocationTracking(found.allowLocationTracking);
          setAllowDirectReport(found.allowDirectReport);
          setIsActive(found.isActive);
        }
      } catch (caught) {
        if (active) {
          setLoadError(
            caught instanceof ApiError
              ? caught.message
              : "Data form gagal dimuat. Periksa koneksi lalu coba lagi.",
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
  }, [isEdit, reloadKey, token, userId]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/karyawan");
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
      description: "Karyawan belum ditempatkan pada divisi.",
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

    if (!nomorKaryawan.trim()) {
      errors.nomorKaryawan = "Nomor karyawan wajib diisi.";
    }

    if (!nama.trim()) {
      errors.nama = "Nama wajib diisi.";
    }

    if (!isEdit) {
      if (password.length < 6) {
        errors.password = "Password minimal 6 karakter.";
      } else if (password.length > 200) {
        errors.password = "Password maksimal 200 karakter.";
      }
    }

    if (!divisionExists) {
      errors.divisionId = "Divisi yang dipilih tidak ditemukan.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError("Lengkapi data karyawan terlebih dahulu.");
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

    try {
      if (isEdit && typeof userId === "number") {
        await updateUser(token, userId, {
          nomorKaryawan: nomorKaryawan.trim(),
          nama: nama.trim(),
          role,
          divisionId: divisionChoice === 0 ? null : divisionChoice,
          allowGalleryUpload,
          allowLocationTracking,
          allowDirectReport,
          isActive,
        });

        Alert.alert("Karyawan diperbarui", "Perubahan data berhasil disimpan.", [
          { text: "OK", onPress: goBack },
        ]);
      } else {
        await createUser(token, {
          nomorKaryawan: nomorKaryawan.trim(),
          nama: nama.trim(),
          password,
          role,
          divisionId: divisionChoice === 0 ? null : divisionChoice,
          allowGalleryUpload,
          allowLocationTracking,
          allowDirectReport,
          isActive,
        });

        Alert.alert("Karyawan ditambahkan", "Akun karyawan baru berhasil dibuat.", [
          { text: "OK", onPress: goBack },
        ]);
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setFormError(caught.message);
        setFieldErrors(caught.fieldErrors);

        if (caught.code === "USER_EXISTS") {
          setFieldErrors((current) => ({
            ...current,
            nomorKaryawan: caught.message,
          }));
        }
      } else {
        setFormError("Data karyawan gagal disimpan. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  const openResetPassword = () => {
    setNewPassword("");
    setConfirmPassword("");
    setResetError(null);
    setResetOpen(true);
  };

  const handleResetPassword = async () => {
    if (!token || typeof userId !== "number" || resetting) {
      return;
    }

    if (newPassword.length < 6) {
      setResetError("Password baru minimal 6 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setResetError("Konfirmasi password belum sama.");
      return;
    }

    setResetting(true);
    setResetError(null);

    try {
      await resetUserPassword(token, userId, newPassword);
      setResetOpen(false);
      Alert.alert("Password direset", "Password karyawan berhasil diperbarui.");
    } catch (caught) {
      setResetError(
        caught instanceof ApiError
          ? caught.message
          : "Password gagal direset. Silakan coba lagi.",
      );
    } finally {
      setResetting(false);
    }
  };

  if (loading && token) {
    return (
      <Screen>
        <PageHeader
          title={isEdit ? "Edit Karyawan" : "Tambah Karyawan"}
          onBack={goBack}
        />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.textMuted}>
            Memuat data karyawan...
          </AppText>
        </View>
      </Screen>
    );
  }

  if (notFound) {
    return (
      <Screen>
        <PageHeader title="Edit Karyawan" onBack={goBack} />
        <EmptyState
          icon="person-outline"
          title="Karyawan tidak ditemukan"
          description="Data karyawan ini tidak tersedia."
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
          title={isEdit ? "Edit Karyawan" : "Tambah Karyawan"}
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
    <>
      <Screen>
        <PageHeader
          title={isEdit ? "Edit Karyawan" : "Tambah Karyawan"}
          subtitle="Data akun, role, divisi, dan izin."
          onBack={goBack}
        />

        <AppText variant="subheading" style={styles.sectionTitle}>
          Data Karyawan
        </AppText>

        <Card style={styles.card}>
          <TextField
            label="Nomor Karyawan"
            icon="id-card-outline"
            value={nomorKaryawan}
            onChangeText={(value) => {
              setNomorKaryawan(value);
              if (fieldErrors.nomorKaryawan) {
                setFieldErrors((current) => {
                  const next = { ...current };
                  delete next.nomorKaryawan;
                  return next;
                });
              }
            }}
            placeholder="Contoh: MKN004"
            error={fieldErrors.nomorKaryawan}
            maxLength={50}
          />

          <TextField
            label="Nama Lengkap"
            icon="person-outline"
            value={nama}
            onChangeText={(value) => {
              setNama(value);
              if (fieldErrors.nama) {
                setFieldErrors((current) => {
                  const next = { ...current };
                  delete next.nama;
                  return next;
                });
              }
            }}
            placeholder="Nama karyawan"
            error={fieldErrors.nama}
            maxLength={100}
          />

          {isEdit ? (
            <View style={styles.resetBox}>
              <View style={styles.resetText}>
                <AppText variant="bodyStrong">Password akun</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Password lama tidak dapat ditampilkan. Gunakan reset untuk
                  membuat password baru.
                </AppText>
              </View>
              <Button
                label="Reset Password"
                icon="key-outline"
                variant="secondary"
                fullWidth={false}
                onPress={openResetPassword}
                style={styles.resetButton}
              />
            </View>
          ) : (
            <TextField
              label="Password Awal"
              icon="lock-closed-outline"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (fieldErrors.password) {
                  setFieldErrors((current) => {
                    const next = { ...current };
                    delete next.password;
                    return next;
                  });
                }
              }}
              placeholder="Minimal 6 karakter"
              secureTextEntry
              error={fieldErrors.password}
              hint="Berikan password ini kepada karyawan."
              maxLength={200}
            />
          )}

          <ChoiceField
            label="Role"
            value={role}
            options={ROLE_OPTIONS}
            onChange={(value) => {
              setRole(value);
              setFormError(null);
            }}
          />

          <SelectField
            label="Divisi"
            placeholder="Pilih divisi karyawan"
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
        </Card>

        <AppText variant="subheading" style={styles.sectionTitle}>
          Status & Izin
        </AppText>

        <Card style={styles.card}>
          <SwitchField
            label="Akun aktif"
            description="Akun nonaktif tidak dapat login ke aplikasi."
            value={isActive}
            onValueChange={setIsActive}
          />
          <View style={styles.divider} />
          <SwitchField
            label="Izinkan upload galeri"
            description="Mekanik dapat memilih foto Before/After dari galeri."
            value={allowGalleryUpload}
            onValueChange={setAllowGalleryUpload}
          />
          <View style={styles.divider} />
          <SwitchField
            label="Izinkan tracking lokasi"
            description="Koordinat disertakan saat mekanik mengirim laporan."
            value={allowLocationTracking}
            onValueChange={setAllowLocationTracking}
          />
          <View style={styles.divider} />
          <SwitchField
            label="Izinkan laporan tanpa scan QR"
            description="ACC khusus: mekanik boleh membuat laporan langsung tanpa memindai QR mesin. Laporan ditandai sebagai override admin."
            value={allowDirectReport}
            onValueChange={setAllowDirectReport}
          />
        </Card>

        <View style={styles.submitSection}>
          {formError ? <Banner tone="error" message={formError} /> : null}

          <Button
            label={isEdit ? "Simpan Perubahan" : "Tambah Karyawan"}
            icon="save-outline"
            loading={saving}
            onPress={() => {
              void handleSave();
            }}
          />

          <AppText variant="caption" color={colors.textMuted} align="center">
            Perubahan role dan status berlaku pada sesi berikutnya karyawan.
          </AppText>
        </View>
      </Screen>

      <Modal
        visible={resetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!resetting) {
            setResetOpen(false);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            accessibilityLabel="Tutup reset password"
            onPress={() => {
              if (!resetting) {
                setResetOpen(false);
              }
            }}
            style={styles.backdrop}
          />

          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.xl },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitle}>
                <AppText variant="subheading">Reset Password</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Password baru minimal 6 karakter.
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                disabled={resetting}
                hitSlop={8}
                onPress={() => setResetOpen(false)}
                style={styles.close}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {resetError ? <Banner tone="error" message={resetError} /> : null}

              <TextField
                label="Password Baru"
                icon="lock-closed-outline"
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="Minimal 6 karakter"
                secureTextEntry
                maxLength={200}
                style={styles.modalField}
              />

              <TextField
                label="Ulangi Password Baru"
                icon="lock-closed-outline"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Ketik ulang password baru"
                secureTextEntry
                maxLength={200}
                style={styles.modalField}
              />

              <Button
                label="Simpan Password"
                icon="key-outline"
                loading={resetting}
                onPress={() => {
                  void handleResetPassword();
                }}
                style={styles.sheetAction}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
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
  resetBox: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  resetText: {
    gap: 2,
  },
  resetButton: {
    alignSelf: "flex-start",
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  submitSection: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(9, 41, 70, 0.45)",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    maxHeight: "86%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  sheetTitle: {
    flex: 1,
    gap: 2,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  sheetAction: {
    marginTop: spacing.sm,
  },
  modalField: {
    marginTop: spacing.sm,
  },
});
