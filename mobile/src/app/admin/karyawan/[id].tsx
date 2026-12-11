import { router, useLocalSearchParams } from "expo-router";

import { UserForm } from "@/components/admin/UserForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";

export default function EditKaryawanScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const userId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/karyawan");
    }
  };

  if (userId === null) {
    return (
      <Screen>
        <PageHeader title="Edit Karyawan" onBack={goBack} />
        <EmptyState
          icon="alert-circle-outline"
          title="ID karyawan tidak valid"
          description="Tautan data karyawan tidak dikenali."
          actionLabel="Kembali"
          onAction={goBack}
        />
      </Screen>
    );
  }

  return <UserForm userId={userId} />;
}
