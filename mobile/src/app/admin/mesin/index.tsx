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
import { deleteMachine, fetchMachines } from "@/api/machines";
import { useAuth } from "@/auth/AuthContext";
import { MachineCard } from "@/components/admin/MachineCard";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { colors, spacing } from "@/theme";
import type { Machine } from "@/types/report";

type LoadMode = "initial" | "refresh" | "silent";

function deleteErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Mesin gagal dihapus. Silakan coba lagi.";
  }

  if (typeof error.details === "object" && error.details !== null) {
    const reports = (error.details as { reports?: unknown }).reports;

    if (typeof reports === "number") {
      return `${error.message} (${reports} laporan)`;
    }
  }

  return error.message;
}

export default function MesinScreen() {
  const { token } = useAuth();
  const [machines, setMachines] = useState<Machine[]>([]);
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
        setMachines(await fetchMachines(token));
      } catch (caught) {
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Daftar mesin gagal dimuat. Periksa koneksi lalu coba lagi.",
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
  const filteredMachines = query
    ? machines.filter((machine) =>
        [
          machine.namaMesin,
          machine.kodeMesin,
          machine.merkTipe ?? "",
          machine.division?.namaDivisi ?? "",
        ].some((value) => value.toLowerCase().includes(query)),
      )
    : machines;

  const confirmDelete = (machine: Machine) => {
    Alert.alert(
      "Hapus mesin?",
      `${machine.namaMesin} (${machine.kodeMesin}) akan dihapus permanen. Mesin yang sudah dipakai pada laporan kerja tidak dapat dihapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void handleDelete(machine);
          },
        },
      ],
    );
  };

  const handleDelete = async (machine: Machine) => {
    if (!token || deletingId !== null) {
      return;
    }

    setDeletingId(machine.id);

    try {
      await deleteMachine(token, machine.id);
      setMachines((current) =>
        current.filter((item) => item.id !== machine.id),
      );
      Alert.alert("Mesin dihapus", `${machine.namaMesin} telah dihapus.`);
    } catch (caught) {
      Alert.alert("Tidak dapat menghapus", deleteErrorMessage(caught));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Screen scroll={false} padded={false}>
      <View style={styles.header}>
        <PageHeader
          title="Master Mesin"
          subtitle={`${machines.length} mesin terdaftar`}
          onBack={goBack}
        />
        <Button
          label="Tambah Mesin"
          icon="add"
          onPress={() => router.push("/admin/mesin/baru")}
          style={styles.addButton}
        />
        <TextField
          label="Cari"
          icon="search-outline"
          value={search}
          onChangeText={setSearch}
          placeholder="Nama, kode, merk, atau divisi"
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
            Memuat daftar mesin...
          </AppText>
        </View>
      ) : error && machines.length === 0 ? null : (
        <FlatList
          style={styles.flex}
          data={filteredMachines}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <MachineCard
              machine={item}
              deleting={deletingId === item.id}
              onPress={() =>
                router.push({
                  pathname: "/admin/mesin/[id]",
                  params: { id: String(item.id) },
                })
              }
              onDelete={() => confirmDelete(item)}
            />
          )}
          contentContainerStyle={[
            styles.list,
            filteredMachines.length === 0 && styles.listEmpty,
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
              icon={query ? "search-outline" : "construct-outline"}
              title={query ? "Mesin tidak ditemukan" : "Belum ada mesin"}
              description={
                query
                  ? "Coba kata kunci lain atau hapus filter pencarian."
                  : "Tambahkan mesin agar mekanik dapat memilihnya pada laporan kerja."
              }
              actionLabel={query ? "Hapus Pencarian" : "Tambah Mesin"}
              onAction={() => {
                if (query) {
                  setSearch("");
                } else {
                  router.push("/admin/mesin/baru");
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
  addButton: {
    marginTop: spacing.md,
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
  flex: {
    flex: 1,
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
