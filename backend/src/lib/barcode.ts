import QRCode from "qrcode";

/**
 * Identitas mesin berbasis QR.
 *
 * Kode selalu dibuat di server dengan format `TYPE-POS-NO` (huruf besar).
 * `TYPE` dan `POS` adalah kode pendek unik dari master tipe/posisi, sedangkan
 * `NO` adalah nomor unit 3 digit (mis. `SC-CAD-001`).
 */

export const BARCODE_CODE_MAX = 64;
export const BARCODE_UNIT_PAD = 3;

const CODE_BASE_MAX = 16;

/**
 * Mengubah nama master menjadi kode pendek deterministik:
 * - satu kata  -> 4 huruf pertama (`FINISHING` -> `FINI`)
 * - banyak kata -> inisial kata (`SCREW COMPRESSOR` -> `SC`)
 */
export function buildCodeBase(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "X";
  }

  if (words.length === 1) {
    return words[0].slice(0, 4) || "X";
  }

  return words
    .map((word) => word[0])
    .join("")
    .slice(0, 6);
}

/**
 * Membuat kode unik terhadap kumpulan kode yang sudah dipakai.
 * Bila bentrok, kode diberi akhiran angka (`SC`, `SC2`, `SC3`, ...).
 */
export function buildUniqueCode(name: string, taken: Set<string>): string {
  const base = buildCodeBase(name).slice(0, CODE_BASE_MAX) || "X";
  let code = base;
  let counter = 2;

  while (taken.has(code)) {
    const suffix = String(counter);
    code = `${base.slice(0, CODE_BASE_MAX - suffix.length)}${suffix}`;
    counter += 1;
  }

  taken.add(code);
  return code;
}

/** Kode QR statis: `TYPE-POS-NO`, seluruhnya huruf besar. */
export function formatBarcodeCode(
  typeCode: string,
  positionCode: string,
  noMesin: number,
): string {
  const type = typeCode.trim().toUpperCase();
  const position = positionCode.trim().toUpperCase();
  const unit = String(noMesin).padStart(BARCODE_UNIT_PAD, "0");

  return `${type}-${position}-${unit}`.slice(0, BARCODE_CODE_MAX);
}

/** Membersihkan hasil scan / input manual sebelum dicari ke database. */
export function normalizeScannedCode(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

/** SVG QR dengan koreksi error level Q dan quiet zone 4 modul. */
export function generateQrSvg(value: string): Promise<string> {
  return QRCode.toString(value, {
    type: "svg",
    errorCorrectionLevel: "Q",
    margin: 4,
    width: 512,
    color: {
      dark: "#0B1F33",
      light: "#FFFFFF",
    },
  });
}
