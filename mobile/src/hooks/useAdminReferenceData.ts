import { useEffect, useState } from "react";

import { fetchDivisions } from "@/api/divisions";
import { fetchMachines } from "@/api/machines";
import { fetchUsers } from "@/api/users";
import { ApiError } from "@/api/client";
import type { AdminUser, Division } from "@/types/admin";
import type { Machine } from "@/types/report";

export type AdminReferenceData = {
  users: AdminUser[];
  divisions: Division[];
  machines: Machine[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/**
 * Data referensi untuk filter admin: karyawan, divisi, dan mesin.
 * Dipakai layar rekapan dan grafik performa.
 */
export function useAdminReferenceData(
  token: string | null,
): AdminReferenceData {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        const [userList, divisionList, machineList] = await Promise.all([
          fetchUsers(token),
          fetchDivisions(token),
          fetchMachines(token),
        ]);

        if (!active) {
          return;
        }

        setUsers(userList);
        setDivisions(divisionList);
        setMachines(machineList);
        setError(null);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : "Data filter gagal dimuat. Periksa koneksi lalu coba lagi.",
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
  }, [reloadKey, token]);

  const reload = () => {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  return {
    users,
    divisions,
    machines,
    loading,
    error,
    reload,
  };
}
