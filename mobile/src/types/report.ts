/** Status laporan, selaras dengan enum `work_reports.status`. */
export type ReportStatus = "draft" | "in_progress" | "selesai";

/** Sumber foto laporan. */
export type PhotoSource = "camera" | "gallery" | "mixed";

/** Status master mesin. */
export type MachineStatus = "normal" | "rusak" | "maintenance";

/** Data mesin dari `GET /api/machines`. */
export type Machine = {
  id: number;
  kodeMesin: string;
  namaMesin: string;
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  merkTipe: string | null;
  status: MachineStatus;
  updatedAt: string | null;
};

export type ReportUser = {
  id: number;
  nomorKaryawan: string | null;
  nama: string | null;
};

export type ReportMachine = {
  id: number;
  kodeMesin: string | null;
  namaMesin: string | null;
  merkTipe: string | null;
  status: MachineStatus | null;
};

/** Bentuk response laporan dari `GET/POST /api/reports`. */
export type WorkReport = {
  id: number;
  userId: number;
  nomorKaryawan: string;
  user: ReportUser;
  divisionId: number | null;
  division: { id: number; namaDivisi: string } | null;
  machineId: number;
  machine: ReportMachine | null;
  namaPelapor: string;
  kerusakan: string;
  keteranganTambahan: string | null;
  startTime: string | null;
  finishTime: string | null;
  durationSeconds: number | null;
  photoBeforeUrl: string | null;
  photoAfterUrl: string | null;
  photoSource: PhotoSource;
  latitude: string | null;
  longitude: string | null;
  status: ReportStatus;
  createdAt: string | null;
};

/** Foto lokal siap unggah. */
export type ReportPhotoInput = {
  uri: string;
  fileName: string;
  mimeType: string;
  source: "camera" | "gallery";
};

/** Payload yang dikirim sebagai multipart ke `POST /api/reports`. */
export type SubmitReportInput = {
  machineId: number;
  kerusakan: string;
  namaPelapor: string;
  keteranganTambahan: string | null;
  startTime: string;
  finishTime: string;
  latitude: number | null;
  longitude: number | null;
  photoBefore: ReportPhotoInput;
  photoAfter: ReportPhotoInput;
};
