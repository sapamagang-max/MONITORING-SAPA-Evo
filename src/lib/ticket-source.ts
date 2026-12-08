export type TicketUpdateSourceKind = "TOKO" | "AC" | "AM" | "HO" | "NONE";

export interface ParsedTicketSource {
  kind: TicketUpdateSourceKind;
  badgeLabel: string;
  actorName: string;
  raw: string;
}

export interface ParsedKendalaTag {
  tag: "REQ BATAL" | "AKAN DIKIRIM" | "DC BELUM KIRIM" | "TIDAK BISA POD" | null;
  cleanText: string;
}

/**
 * Mengurai nilai `monitoring_tickets.updated_by` untuk membedakan update dari TemPad-SAPA
 * (Anak Toko / AC / AM) vs PIC HO SistemSAPA.
 */
export function parseTicketUpdateSource(
  updatedBy: string | null | undefined
): ParsedTicketSource {
  const raw = updatedBy?.trim() ?? "";
  if (!raw) {
    return {
      kind: "NONE",
      badgeLabel: "",
      actorName: "",
      raw: "",
    };
  }

  const upper = raw.toUpperCase();
  if (upper.startsWith("TOKO:")) {
    return {
      kind: "TOKO",
      badgeLabel: "Update Toko",
      actorName: raw.slice(5).trim(),
      raw,
    };
  }

  if (upper.startsWith("AC:")) {
    return {
      kind: "AC",
      badgeLabel: "Update AC",
      actorName: raw.slice(3).trim(),
      raw,
    };
  }

  if (upper.startsWith("AM:")) {
    return {
      kind: "AM",
      badgeLabel: "Update AM",
      actorName: raw.slice(3).trim(),
      raw,
    };
  }

  return {
    kind: "HO",
    badgeLabel: "PIC HO",
    actorName: raw,
    raw,
  };
}

/**
 * Mengurai tag awalan yang ditulis oleh TemPad-SAPA pada kolom `kendala`.
 */
export function parseKendalaTag(
  kendala: string | null | undefined
): ParsedKendalaTag {
  const raw = kendala?.trim() ?? "";
  if (!raw) {
    return { tag: null, cleanText: "" };
  }

  const mappings: Array<{
    prefix: string;
    tag: ParsedKendalaTag["tag"];
  }> = [
    { prefix: "[REQ BATAL]", tag: "REQ BATAL" },
    { prefix: "[AKAN DIKIRIM]", tag: "AKAN DIKIRIM" },
    { prefix: "[BARANG DARI DC BELUM DIKIRIM]", tag: "DC BELUM KIRIM" },
    { prefix: "[BARANG SUDAH DITERIMA TIDAK BISA POD]", tag: "TIDAK BISA POD" },
  ];

  for (const item of mappings) {
    if (raw.toUpperCase().startsWith(item.prefix)) {
      return {
        tag: item.tag,
        cleanText: raw.slice(item.prefix.length).trim(),
      };
    }
  }

  return { tag: null, cleanText: raw };
}
