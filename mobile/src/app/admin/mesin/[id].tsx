import { router, useLocalSearchParams } from "expo-router";

import { MachineForm } from "@/components/admin/MachineForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";

export default function EditMesinScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const machineId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/mesin");
    }
  };

  if (machineId === null) {
    return (
      <Screen>
        <PageHeader title="Edit Mesin" onBack={goBack} />
        <EmptyState
          icon="alert-circle-outline"
          title="ID mesin tidak valid"
          description="Tautan data mesin tidak dikenali."
          actionLabel="Kembali"
          onAction={goBack}
        />
      </Screen>
    );
  }

  return <MachineForm machineId={machineId} />;
}
