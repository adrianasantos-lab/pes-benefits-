import { SAMPLE_MOVIMENTACOES } from "./sample-data.js";

function digitsOnly(value) {
  return value.replace(/\D+/g, "");
}

function normalizeText(value) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function detectTipo(consulta) {
  const trimmed = consulta.trim();
  if (trimmed.includes("@")) return "email";
  const digits = digitsOnly(trimmed);
  if (digits.length === 11 && /^\d+$/.test(digits) && !trimmed.includes(" ")) {
    return "cpf";
  }
  if (/^\d{3,8}$/.test(trimmed) || /^[0-9a-f-]{20,}$/i.test(trimmed)) {
    return "id";
  }
  return "nome";
}

function matchesRow(row, consulta, tipo) {
  const resolved = tipo === "auto" ? detectTipo(consulta) : tipo;
  const q = consulta.trim();
  if (!q) return false;

  if (resolved === "email") {
    return normalizeText(row.email) === normalizeText(q);
  }
  if (resolved === "cpf") {
    const digits = digitsOnly(q);
    return (
      digitsOnly(row.cpfTitular) === digits ||
      digitsOnly(row.cpfBeneficiario) === digits
    );
  }
  if (resolved === "id") {
    return (
      String(row.matricula) === q ||
      String(row.runId).toLowerCase() === q.toLowerCase()
    );
  }
  const needle = normalizeText(q);
  return (
    normalizeText(row.nomeTitular).includes(needle) ||
    normalizeText(row.nomeBeneficiario).includes(needle)
  );
}

export function searchMovimentacoes(consulta, tipo = "auto") {
  const q = String(consulta || "").trim();
  if (q.length < 2) {
    return {
      ok: false,
      error: "Informe e-mail, CPF, nome ou ID (mín. 2 caracteres).",
      results: [],
    };
  }

  const tipoDetectado = tipo === "auto" ? detectTipo(q) : tipo;
  const results = SAMPLE_MOVIMENTACOES.filter((row) =>
    matchesRow(row, q, tipoDetectado),
  );

  return { ok: true, consulta: q, tipoDetectado, results };
}

export function formatCpf(value) {
  const d = digitsOnly(value);
  if (d.length !== 11) return value;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}
