import { StyleSheet, View } from "react-native";

import { AppText } from "../ui/AppText";
import { Card } from "../ui/Card";
import { ChoiceField } from "../ui/ChoiceField";
import { DateField } from "../ui/DateField";
import { SelectField } from "../ui/SelectField";
import { colors, spacing } from "@/theme";
import type { AdminUser, Division } from "@/types/admin";
import type { Machine } from "@/types/report";
import {
  RECAP_PERIOD_LABELS,
  type RecapFilterState,
  type RecapPeriod,
} from "@/types/recap";

const ALL_PERIODS: RecapPeriod[] = [
  "weekly",
  "monthly",
  "yearly",
  "employee",
];

type RecapFilterFieldsProps = {
  value: RecapFilterState;
  onChange: (patch: Partial<RecapFilterState>) => void;
  users: AdminUser[];
  divisions: Division[];
  machines: Machine[];
  loadingReferenceData?: boolean;
  allowEmployee?: boolean;
};

/** Filter periode rekapan dengan batas tanggal kalender WIB. */
export function RecapFilterFields({
  value,
  onChange,
  users,
  divisions,
  machines,
  loadingReferenceData = false,
  allowEmployee = true,
}: RecapFilterFieldsProps) {
  const periodOptions = (allowEmployee ? ALL_PERIODS : ALL_PERIODS.slice(0, 3)).map(
    (period) => ({
      value: period,
      label: RECAP_PERIOD_LABELS[period],
    }),
  );

  const employeeOptions = [
    {
      value: 0,
      label: "Pilih karyawan",
      description: "Wajib dipilih untuk rekapan per karyawan.",
    },
    ...users.map((user) => ({
      value: user.id,
      label: `${user.nama} (${user.nomorKaryawan})`,
      description: user.division?.namaDivisi ?? "Tanpa divisi",
    })),
  ];

  const userOptions = [
    {
      value: 0,
      label: "Semua karyawan",
      description: "Tanpa filter karyawan.",
    },
    ...users.map((user) => ({
      value: user.id,
      label: `${user.nama} (${user.nomorKaryawan})`,
      description: user.division?.namaDivisi ?? "Tanpa divisi",
    })),
  ];

  const divisionOptions = [
    {
      value: 0,
      label: "Semua divisi",
      description: "Tanpa filter divisi.",
    },
    ...divisions.map((division) => ({
      value: division.id,
      label: division.namaDivisi,
      description: division.keterangan ?? undefined,
    })),
  ];

  const machineOptions = [
    {
      value: 0,
      label: "Semua mesin",
      description: "Tanpa filter mesin.",
    },
    ...machines.map((machine) => ({
      value: machine.id,
      label: `${machine.kodeMesin} - ${machine.namaMesin}`,
      description:
        [machine.merkTipe, machine.division?.namaDivisi]
          .filter(Boolean)
          .join(" • ") || undefined,
    })),
  ];

  const isEmployee = value.period === "employee";

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <AppText variant="subheading">Filter Rekapan</AppText>
        <AppText variant="caption" color={colors.textMuted}>
          Tanggal mengikuti kalender Asia/Jakarta (WIB).
        </AppText>
      </View>

      <ChoiceField
        label="Periode"
        value={value.period}
        options={periodOptions}
        onChange={(period) => onChange({ period })}
      />

      {isEmployee ? (
        <>
          <SelectField
            label="Karyawan"
            placeholder="Pilih karyawan"
            value={value.userId ?? 0}
            options={employeeOptions}
            onChange={(userId) =>
              onChange({ userId: userId === 0 ? null : userId })
            }
            loading={loadingReferenceData}
          />

          <DateField
            label="Dari Tanggal (WIB)"
            value={value.from}
            onChange={(from) => onChange({ from })}
          />

          <DateField
            label="Sampai Tanggal (WIB)"
            value={value.to}
            onChange={(to) => onChange({ to })}
          />
        </>
      ) : (
        <>
          <DateField
            label="Tanggal Acuan (WIB)"
            value={value.date}
            onChange={(date) => onChange({ date })}
          />

          <SelectField
            label="Filter Karyawan"
            placeholder="Semua karyawan"
            value={value.userId ?? 0}
            options={userOptions}
            onChange={(userId) =>
              onChange({ userId: userId === 0 ? null : userId })
            }
            loading={loadingReferenceData}
          />

          <SelectField
            label="Filter Divisi"
            placeholder="Semua divisi"
            value={value.divisionId ?? 0}
            options={divisionOptions}
            onChange={(divisionId) =>
              onChange({ divisionId: divisionId === 0 ? null : divisionId })
            }
            loading={loadingReferenceData}
          />

          <SelectField
            label="Filter Mesin"
            placeholder="Semua mesin"
            value={value.machineId ?? 0}
            options={machineOptions}
            onChange={(machineId) =>
              onChange({ machineId: machineId === 0 ? null : machineId })
            }
            loading={loadingReferenceData}
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    marginTop: spacing.md,
  },
  heading: {
    gap: 2,
  },
});
