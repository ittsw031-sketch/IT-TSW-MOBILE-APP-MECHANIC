import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  RECAP_TIMEZONE,
  formatWibDateTime,
  type RecapDataset,
  type RecapPeriod,
} from "./recap";

const PERIOD_LABELS: Record<RecapPeriod, string> = {
  weekly: "Mingguan",
  monthly: "Bulanan",
  yearly: "Tahunan",
  employee: "Per Karyawan",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  in_progress: "Sedang Berjalan",
  selesai: "Selesai",
};

export function formatDuration(seconds: number | null): string {
  if (seconds === null) {
    return "-";
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  const parts: string[] = [];

  if (hours > 0) {
    parts.push(`${hours} jam`);
  }

  if (minutes > 0 || hours > 0) {
    parts.push(`${minutes} menit`);
  }

  parts.push(`${remainder} detik`);

  return parts.join(" ");
}

export function recapPeriodLabel(period: RecapPeriod): string {
  return PERIOD_LABELS[period];
}

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

function filterLabel(dataset: RecapDataset): string {
  const { query } = dataset;
  const parts: string[] = [];

  if (query.employee) {
    parts.push(
      `Karyawan: ${query.employee.nomorKaryawan} - ${query.employee.nama}`,
    );
  }

  if (query.division) {
    parts.push(`Divisi: ${query.division.namaDivisi}`);
  }

  if (query.machine) {
    parts.push(
      `Mesin: ${query.machine.kodeMesin} - ${query.machine.namaMesin}`,
    );
  }

  return parts.length > 0 ? parts.join("; ") : "Semua data";
}

export function buildRecapFilename(
  dataset: RecapDataset,
  extension: "xlsx" | "pdf",
): string {
  const { range, employee } = dataset.query;
  const employeePart = employee
    ? `-${employee.nomorKaryawan.replace(/[^a-zA-Z0-9_-]/g, "-")}`
    : "";

  return `rekap-${range.period}-${range.from}_${range.to}${employeePart}.${extension}`;
}

type HeaderCell = string;

function writeHeaderRow(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  headers: HeaderCell[],
): void {
  const row = sheet.getRow(rowNumber);

  headers.forEach((header, index) => {
    const cell = row.getCell(index + 1);
    cell.value = header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F4E79" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  row.height = 22;
}

function setMetaRow(
  sheet: ExcelJS.Worksheet,
  rowNumber: number,
  label: string,
  value: string | number,
): void {
  const labelCell = sheet.getCell(rowNumber, 1);
  labelCell.value = label;
  labelCell.font = { bold: true };

  const valueCell = sheet.getCell(rowNumber, 2);
  valueCell.value = value;
  sheet.mergeCells(rowNumber, 2, rowNumber, 5);
}

/**
 * Workbook berisi dua sheet:
 *  - "Rekap": ringkasan periode + tabel agregat per karyawan.
 *  - "Detail": seluruh laporan pada periode terpilih.
 */
export async function buildRecapExcel(
  dataset: RecapDataset,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TSW MECHANIC APP";
  workbook.created = new Date();

  const { query, summary, employees, reports } = dataset;
  const sheet = workbook.addWorksheet("Rekap");

  sheet.columns = [
    { width: 22 },
    { width: 32 },
    { width: 20 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 22 },
    { width: 22 },
  ];

  sheet.getCell("A1").value = "REKAPAN LAPORAN KERJA MEKANIK";
  sheet.mergeCells("A1:E1");
  sheet.getCell("A1").font = { bold: true, size: 16 };

  sheet.getCell("A2").value = "PT THREE SIX WORLD";
  sheet.mergeCells("A2:E2");
  sheet.getCell("A2").font = { bold: true, size: 11, color: { argb: "FF555555" } };

  setMetaRow(
    sheet,
    4,
    "Periode",
    `${recapPeriodLabel(query.range.period)} ` +
      `(${query.range.from} s.d. ${query.range.to} WIB)`,
  );
  setMetaRow(sheet, 5, "Zona Waktu", RECAP_TIMEZONE);
  setMetaRow(sheet, 6, "Filter", filterLabel(dataset));

  sheet.getCell("A8").value = "RINGKASAN";
  sheet.getCell("A8").font = { bold: true, size: 12 };

  setMetaRow(sheet, 9, "Total Laporan", summary.totalReports);
  setMetaRow(sheet, 10, "Laporan Selesai", summary.completedReports);
  setMetaRow(sheet, 11, "Belum Selesai", summary.unfinishedReports);
  setMetaRow(
    sheet,
    12,
    "Total Durasi",
    formatDuration(summary.totalDurationSeconds),
  );
  setMetaRow(
    sheet,
    13,
    "Rata-rata Durasi",
    formatDuration(summary.averageDurationSeconds),
  );

  sheet.getCell("A15").value = "REKAP PER KARYAWAN";
  sheet.getCell("A15").font = { bold: true, size: 12 };

  const employeeHeaderRow = 17;
  const employeeHeaders = [
    "No",
    "Nomor Karyawan",
    "Nama",
    "Divisi",
    "Total Laporan",
    "Selesai",
    "Belum Selesai",
    "Total Durasi",
    "Rata-rata Durasi",
  ];

  writeHeaderRow(sheet, employeeHeaderRow, employeeHeaders);

  employees.forEach((employee, index) => {
    const row = sheet.getRow(employeeHeaderRow + 1 + index);
    row.values = [
      index + 1,
      employee.nomorKaryawan,
      employee.nama,
      employee.division?.namaDivisi ?? "-",
      employee.totalReports,
      employee.completedReports,
      employee.unfinishedReports,
      formatDuration(employee.totalDurationSeconds),
      formatDuration(employee.averageDurationSeconds),
    ];
  });

  sheet.autoFilter = {
    from: { row: employeeHeaderRow, column: 1 },
    to: {
      row: employeeHeaderRow + employees.length,
      column: employeeHeaders.length,
    },
  };
  sheet.views = [{ state: "frozen", ySplit: employeeHeaderRow }];

  const detail = workbook.addWorksheet("Detail");
  const detailHeaders = [
    "No",
    "Tanggal (WIB)",
    "Karyawan",
    "Divisi",
    "Mesin",
    "Pelapor",
    "Kerusakan",
    "Status",
    "Mulai (WIB)",
    "Selesai (WIB)",
    "Durasi",
  ];

  detail.columns = [
    { width: 6 },
    { width: 20 },
    { width: 28 },
    { width: 20 },
    { width: 30 },
    { width: 22 },
    { width: 48 },
    { width: 18 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
  ];

  writeHeaderRow(detail, 1, detailHeaders);

  reports.forEach((report, index) => {
    const row = detail.getRow(index + 2);
    row.values = [
      index + 1,
      formatWibDateTime(report.createdAt),
      `${report.user.nomorKaryawan} - ${report.user.nama}`,
      report.division?.namaDivisi ?? "-",
      `${report.machine.kodeMesin} - ${report.machine.namaMesin}`,
      report.namaPelapor,
      report.kerusakan,
      statusLabel(report.status),
      formatWibDateTime(report.startTime),
      formatWibDateTime(report.finishTime),
      formatDuration(report.durationSeconds),
    ];
  });

  detail.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: reports.length + 1, column: detailHeaders.length },
  };
  detail.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

type JsPdfWithTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const PDF_MARGIN = 36;

/**
 * PDF ringkas: ringkasan + tabel per karyawan. Pada mode per karyawan,
 * ditambahkan tabel detail laporan agar hasil export tetap informatif.
 */
export function buildRecapPdf(dataset: RecapDataset): Buffer {
  const { query, summary, employees, reports } = dataset;
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("REKAPAN LAPORAN KERJA MEKANIK", PDF_MARGIN, 38);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("PT THREE SIX WORLD", PDF_MARGIN, 54);
  doc.text(
    `Periode: ${recapPeriodLabel(query.range.period)} ` +
      `(${query.range.from} s.d. ${query.range.to} WIB)`,
    PDF_MARGIN,
    72,
  );
  doc.text(`Zona waktu: ${RECAP_TIMEZONE}`, PDF_MARGIN, 86);
  doc.text(`Filter: ${filterLabel(dataset)}`, PDF_MARGIN, 100);
  doc.text(
    `Total laporan: ${summary.totalReports} | Selesai: ` +
      `${summary.completedReports} | Belum selesai: ` +
      `${summary.unfinishedReports} | Rata-rata durasi: ` +
      `${formatDuration(summary.averageDurationSeconds)}`,
    PDF_MARGIN,
    114,
  );

  const addPageFooter = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(
      `Halaman ${doc.getNumberOfPages()}`,
      pageWidth - PDF_MARGIN,
      pageHeight - 18,
      { align: "right" },
    );
  };

  autoTable(doc, {
    startY: 128,
    head: [
      [
        "No",
        "Nomor Karyawan",
        "Nama",
        "Divisi",
        "Total",
        "Selesai",
        "Belum",
        "Total Durasi",
        "Rata-rata",
      ],
    ],
    body: employees.map((employee, index) => [
      String(index + 1),
      employee.nomorKaryawan,
      employee.nama,
      employee.division?.namaDivisi ?? "-",
      String(employee.totalReports),
      String(employee.completedReports),
      String(employee.unfinishedReports),
      formatDuration(employee.totalDurationSeconds),
      formatDuration(employee.averageDurationSeconds),
    ]),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [31, 78, 121] },
    alternateRowStyles: { fillColor: [242, 246, 250] },
    margin: { left: PDF_MARGIN, right: PDF_MARGIN },
    didDrawPage: addPageFooter,
  });

  if (query.range.period === "employee" && reports.length > 0) {
    const finalY =
      (doc as JsPdfWithTable).lastAutoTable?.finalY ?? 128;

    if (finalY > pageHeight - 120) {
      doc.addPage();
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    const titleY =
      finalY > pageHeight - 120 ? 40 : finalY + 24;
    doc.text("DETAIL LAPORAN", PDF_MARGIN, titleY);

    autoTable(doc, {
      startY: titleY + 10,
      head: [
        [
          "No",
          "Tanggal (WIB)",
          "Mesin",
          "Kerusakan",
          "Pelapor",
          "Mulai (WIB)",
          "Selesai (WIB)",
          "Durasi",
          "Status",
        ],
      ],
      body: reports.map((report, index) => [
        String(index + 1),
        formatWibDateTime(report.createdAt),
        `${report.machine.kodeMesin} - ${report.machine.namaMesin}`,
        report.kerusakan,
        report.namaPelapor,
        formatWibDateTime(report.startTime),
        formatWibDateTime(report.finishTime),
        formatDuration(report.durationSeconds),
        statusLabel(report.status),
      ]),
      styles: { fontSize: 7, cellPadding: 3 },
      headStyles: { fillColor: [31, 78, 121] },
      alternateRowStyles: { fillColor: [242, 246, 250] },
      margin: { left: PDF_MARGIN, right: PDF_MARGIN },
      didDrawPage: addPageFooter,
    });
  }

  return Buffer.from(doc.output("arraybuffer"));
}
