/** Root folder of daily movement dumps (sent / received). */
export const PASTA_MOVIMENTACAO_ID = "1GrC-alZPaBsXnUniqmG4XR90sdukvccD";

export const PASTA_MOVIMENTACAO_URL =
  "https://drive.google.com/drive/folders/1GrC-alZPaBsXnUniqmG4XR90sdukvccD";

const MOV_NAME_RE =
  /^(MOV_|2nd-level_|Monitora|Moviment)/i;

export type TipoConsulta = "email" | "cpf" | "nome" | "id" | "auto";

export type ArquivoCandidato = {
  fileId: string;
  name: string;
  mimeType?: string;
  webViewLink?: string;
  modifiedTime?: string;
};

export type LinhaMatch = {
  arquivo: string;
  fileId: string;
  link?: string;
  modifiedTime?: string;
  linha: number;
  campos: Record<string, string>;
  trecho: string;
};

export function digitsOnly(value: string): string {
  return value.replace(/\D+/g, "");
}

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function detectTipoConsulta(consulta: string): Exclude<TipoConsulta, "auto"> {
  const trimmed = consulta.trim();
  if (trimmed.includes("@")) return "email";
  const digits = digitsOnly(trimmed);
  if (digits.length === 11 && /^\d+$/.test(digits) && !trimmed.includes(" ")) {
    return "cpf";
  }
  if (/^\d{3,8}$/.test(trimmed) || /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(trimmed)) {
    return "id";
  }
  return "nome";
}

export function buildSearchQueries(
  consulta: string,
  tipo: TipoConsulta,
): string[] {
  const resolved = tipo === "auto" ? detectTipoConsulta(consulta) : tipo;
  const trimmed = consulta.trim();
  const queries = new Set<string>();

  if (resolved === "cpf") {
    const digits = digitsOnly(trimmed);
    queries.add(digits);
    if (digits.length === 11) {
      queries.add(
        `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`,
      );
      // Sheets sometimes drop leading zeros
      queries.add(String(Number(digits)));
    }
  } else if (resolved === "email") {
    queries.add(trimmed.toLowerCase());
  } else if (resolved === "id") {
    queries.add(trimmed);
    const digits = digitsOnly(trimmed);
    if (digits) queries.add(digits);
  } else {
    queries.add(trimmed);
  }

  return [...queries].filter(Boolean);
}

export function isMovementSpreadsheet(name: string, mimeType?: string): boolean {
  const looksLikeSheet =
    !mimeType ||
    mimeType.includes("spreadsheet") ||
    mimeType.includes("csv") ||
    mimeType.includes("excel") ||
    mimeType === "application/vnd.ms-excel";
  return looksLikeSheet && MOV_NAME_RE.test(name);
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      cells.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current);
  return cells;
}

const KEY_FIELD_HINTS: Array<{ key: string; patterns: RegExp[] }> = [
  { key: "email", patterns: [/^e-?mail$/i, /^email$/i] },
  {
    key: "cpfTitular",
    patterns: [/cpf.*titular/i, /primary holder id/i, /^holder id$/i],
  },
  {
    key: "cpfBeneficiario",
    patterns: [/cpf.*benef/i, /beneficiary id/i],
  },
  {
    key: "nomeTitular",
    patterns: [/nome.*titular/i, /primary holder full name/i],
  },
  {
    key: "nomeBeneficiario",
    patterns: [/nome.*benef/i, /beneficiary full name/i],
  },
  {
    key: "matricula",
    patterns: [/matricula/i, /employee number/i, /certificate number/i],
  },
  {
    key: "tipoMovimentacao",
    patterns: [/tipo.*moviment/i, /movement type/i, /^tipo de moviment/i],
  },
  {
    key: "operadora",
    patterns: [/^operadora$/i, /operator \/ insurer/i, /insurer \/ provider/i],
  },
  {
    key: "produto",
    patterns: [/^produto$/i, /product \/ category/i, /c[oó]digo do plano/i, /plan code/i],
  },
  {
    key: "vigenciaInicio",
    patterns: [/in[ií]cio de vig[eê]ncia/i, /effective start/i],
  },
  {
    key: "dataExclusao",
    patterns: [/data de exclus/i, /exclusion date/i],
  },
  {
    key: "status",
    patterns: [/carrierstatus/i, /^status$/i],
  },
  {
    key: "runId",
    patterns: [/^run id$/i, /lota[cç][aã]o/i],
  },
];

function mapHeaderIndexes(headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const hint of KEY_FIELD_HINTS) {
    const idx = headers.findIndex((h) => hint.patterns.some((p) => p.test(h.trim())));
    if (idx >= 0) map[hint.key] = idx;
  }
  return map;
}

function rowMatchesQuery(rowText: string, queries: string[]): boolean {
  const lower = normalizeText(rowText);
  const rowDigits = digitsOnly(rowText);
  for (const q of queries) {
    const nq = normalizeText(q);
    if (nq && lower.includes(nq)) return true;
    const qd = digitsOnly(q);
    if (qd.length >= 5 && rowDigits.includes(qd)) return true;
  }
  return false;
}

/** Extract matching rows from a Drive sheet/CSV export (markdown tabs + CSV). */
export function extractMatchingRows(args: {
  content: string;
  fileName: string;
  fileId: string;
  link?: string;
  modifiedTime?: string;
  queries: string[];
  maxRows?: number;
}): LinhaMatch[] {
  const maxRows = args.maxRows ?? 40;
  const lines = args.content.split(/\r?\n/);
  const matches: LinhaMatch[] = [];
  let headers: string[] | null = null;
  let headerMap: Record<string, number> = {};
  let dataLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    const line = raw.replace(/^\uFEFF/, "").trimEnd();
    if (!line || line.startsWith("## ")) {
      headers = null;
      headerMap = {};
      continue;
    }

    const cells = parseCsvLine(line);
    if (!headers) {
      // Heuristic: header row mentions email/cpf/nome/movement
      const joined = cells.join(" ").toLowerCase();
      if (
        joined.includes("email") ||
        joined.includes("cpf") ||
        joined.includes("movement") ||
        joined.includes("moviment") ||
        joined.includes("primary holder")
      ) {
        headers = cells.map((c) => c.trim());
        headerMap = mapHeaderIndexes(headers);
      }
      continue;
    }

    dataLine += 1;
    if (!rowMatchesQuery(line, args.queries)) continue;

    const campos: Record<string, string> = {};
    for (const [key, idx] of Object.entries(headerMap)) {
      const value = cells[idx]?.trim();
      if (value) campos[key] = value;
    }

    matches.push({
      arquivo: args.fileName,
      fileId: args.fileId,
      link: args.link,
      modifiedTime: args.modifiedTime,
      linha: dataLine,
      campos,
      trecho: line.length > 400 ? `${line.slice(0, 400)}…` : line,
    });

    if (matches.length >= maxRows) break;
  }

  return matches;
}

export function mcpText(result: {
  isError?: boolean;
  content?: unknown;
  structuredContent?: unknown;
}): string {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return JSON.stringify(result.structuredContent);
  }
  const content = result.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text: unknown }).text ?? "");
        }
        return JSON.stringify(part);
      })
      .join("\n");
  }
  if (content == null) return "";
  return String(content);
}

export function parseSearchFiles(payload: unknown): ArquivoCandidato[] {
  let data = payload;
  if (typeof payload === "string") {
    try {
      data = JSON.parse(payload);
    } catch {
      return [];
    }
  }
  if (!data || typeof data !== "object") return [];
  const files = (data as { files?: unknown }).files;
  if (!Array.isArray(files)) return [];

  const out: ArquivoCandidato[] = [];
  for (const file of files) {
    if (!file || typeof file !== "object") continue;
    const f = file as Record<string, unknown>;
    const fileId = String(f.fileId ?? f.id ?? "");
    const name = String(f.name ?? "");
    if (!fileId || !name) continue;
    out.push({
      fileId,
      name,
      mimeType: f.mimeType ? String(f.mimeType) : undefined,
      webViewLink: f.webViewLink ? String(f.webViewLink) : undefined,
      modifiedTime: f.modifiedTime ? String(f.modifiedTime) : undefined,
    });
  }
  return out;
}

export function parseReadContent(payload: unknown): string {
  if (typeof payload === "string") {
    try {
      const parsed = JSON.parse(payload) as { content?: unknown };
      if (typeof parsed.content === "string") return parsed.content;
      return payload;
    } catch {
      return payload;
    }
  }
  if (payload && typeof payload === "object" && "content" in payload) {
    const content = (payload as { content: unknown }).content;
    if (typeof content === "string") return content;
  }
  return mcpText({ structuredContent: payload });
}
