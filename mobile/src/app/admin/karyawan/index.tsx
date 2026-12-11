import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { ApiError } from "@/api/client";
import { deleteUser, fetchUsers } from "@/api/users";
import { useAuth } from "@/auth/AuthContext";
import { UserCard } from "@/components/admin/UserCard";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { colors, spacing } from "@/theme";
import type { AdminUser } from "@/types/admin";

type LoadMode = "initial" | "refresh" | "silent";

export default function KelolaKaryawanScreen() {
  const { token } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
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
        setUsers(await fetchUsers(token));
      } catch (caught) {
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Daftar karyawan gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      } finally {
        hasLoadedRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? "silent" : "initial");
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin");
    }
  };

  const query = search.trim().toLowerCase();
  const filteredUsers = query
    ? users.filter((user) =>
        [user.nama, user.nomorKaryawan, user.division?.namaDivisi ?? ""].some(
          (value) => value.toLowerCase().includes(query),
        ),
      )
    : users;

  const confirmDelete = (user: AdminUser) => {
    Alert.alert(
      "Hapus karyawan?",
      `${user.nama} (${user.nomorKaryawan}) akan dihapus permanen. Karyawan yang sudah memiliki riwayat laporan tidak dapat dihapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void handleDelete(user);
          },
        },
      ],
    );
  };

  const handleDelete = async (user: AdminUser) => {
    if (!token || deletingId !== null) {
      return;
    }

    setDeletingId(user.id);

    try {
      await deleteUser(token, user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      Alert.alert("Karyawan dihapus", `${user.nama} telah dihapus.`);
    } catch (caught) {
      Alert.alert(
        "Tidak dapat menghapus",
        caught instanceof ApiError
          ? caught.message
          : "Karyawan gagal dihapus. Silakan coba lagi.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Screen scroll={false} padded={false}>
      <View style={styles.header}>
        <PageHeader
          title="Kelola Karyawan"
          subtitle={`${users.length} karyawan terdaftar`}
          onBack={goBack}
        />

        <View style={styles.actionRow}>
          <Button
            label="Tambah"
            icon="add"
            fullWidth={false}
            onPress={() => router.push("/admin/karyawan/baru")}
            style={styles.flex}
          />
          <Button
            label="Import Excel"
            icon="cloud-upload-outline"
            variant="secondary"
            fullWidth={false}
            onPress={() => router.push("/admin/karyawan/import")}
            style={styles.flex}
          />
        </View>

        <TextField
          label="Cari"
          icon="search-outline"
          value={search}
          onChangeText={setSearch}
          placeholder="Nama, nomor karyawan, atau divisi"
          autoCapitalize="none"
          style={styles.search}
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
            Memuat daftar karyawan...
          </AppText>
        </View>
      ) : error && users.length === 0 ? null : (
        <FlatList
          style={styles.flex}
          data={filteredUsers}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <UserCard
              user={item}
              deleting={deletingId === item.id}
              onPress={() =>
                router.push({
                  pathname: "/admin/karyawan/[id]",
                  params: { id: String(item.id) },
                })
              }
              onDelete={() => confirmDelete(item)}
            />
          )}
          contentContainerStyle={[
            styles.list,
            filteredUsers.length === 0 && styles.listEmpty,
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
              icon={query ? "search-outline" : "people-outline"}
              title={
                query ? "Karyawan tidak ditemukan" : "Belum ada karyawan"
              }
              description={
                query
                  ? "Coba kata kunci lain atau hapus filter pencarian."
                  : "Tambahkan karyawan secara manual atau import dari file Excel."
              }
              actionLabel={query ? "Hapus Pencarian" : "Tambah Karyawan"}
              onAction={() => {
                if (query) {
                  setSearch("");
                } else {
                  router.push("/admin/karyawan/baru");
                }
              }}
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
  actionRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flex: {
    flex: 1,
  },
  search: {
    marginTop: spacing.md,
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
