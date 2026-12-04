import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  PASTA_MOVIMENTACAO_ID,
  PASTA_MOVIMENTACAO_URL,
  buildSearchQueries,
  detectTipoConsulta,
  extractMatchingRows,
  isMovementSpreadsheet,
  mcpText,
  parseReadContent,
  parseSearchFiles,
  type ArquivoCandidato,
  type LinhaMatch,
  type TipoConsulta,
} from "../lib/movimentacao.js";

type McpResult = {
  isError?: boolean;
  content?: unknown;
  structuredContent?: unknown;
};

async function callDrive(
  ctx: { host: { mcp: { callTool: (a: string, b: string, c: Record<string, unknown>) => Promise<McpResult> } } },
  tool: string,
  args: Record<string, unknown>,
): Promise<McpResult> {
  return ctx.host.mcp.callTool("account", tool, args);
}

async function searchCandidates(
  ctx: Parameters<typeof callDrive>[0],
  queries: string[],
  opts: { modifiedAfter?: string; modifiedBefore?: string; pageSize: number },
): Promise<{ candidates: ArquivoCandidato[]; errors: string[] }> {
  const byId = new Map<string, ArquivoCandidato>();
  const errors: string[] = [];

  for (const query of queries) {
    const attempts: Array<Record<string, unknown>> = [
      {
        query,
        pageSize: opts.pageSize,
        includeContent: false,
        mimeTypeFilter: "application/vnd.google-apps.spreadsheet",
        ...(opts.modifiedAfter ? { modifiedAfter: opts.modifiedAfter } : {}),
        ...(opts.modifiedBefore ? { modifiedBefore: opts.modifiedBefore } : {}),
      },
      // folderId full-text is unreliable; keep as secondary attempt without mime filter
      {
        query,
        pageSize: opts.pageSize,
        includeContent: false,
        ...(opts.modifiedAfter ? { modifiedAfter: opts.modifiedAfter } : {}),
        ...(opts.modifiedBefore ? { modifiedBefore: opts.modifiedBefore } : {}),
      },
    ];

    for (const input of attempts) {
      const result = await callDrive(ctx, "search", input);
      if (result.isError) {
        errors.push(mcpText(result) || `search failed for ${query}`);
        continue;
      }
      const files = parseSearchFiles(
        result.structuredContent ?? mcpText(result),
      );
      for (const file of files) {
        if (!isMovementSpreadsheet(file.name, file.mimeType)) continue;
        if (!byId.has(file.fileId)) byId.set(file.fileId, file);
      }
      if (byId.size > 0) break;
    }
  }

  const candidates = [...byId.values()].sort((a, b) =>
    String(b.modifiedTime ?? "").localeCompare(String(a.modifiedTime ?? "")),
  );
  return { candidates, errors };
}

export default defineTool({
  description:
    "Busca movimentações de benefícios (sent/received) no Google Drive por e-mail, CPF, nome ou ID (matrícula / run). Usa a pasta diária de movimentação e devolve linhas casadas.",
  effect: "read",
  execution: "server",
  inputSchema: z.object({
    consulta: z
      .string()
      .min(2)
      .describe("E-mail, CPF, nome completo/parcial ou ID (matrícula / UUID de run)."),
    tipo: z
      .enum(["auto", "email", "cpf", "nome", "id"])
      .default("auto")
      .describe("Tipo da consulta. Use auto se não tiver certeza."),
    dataInicio: z
      .string()
      .optional()
      .describe("ISO date YYYY-MM-DD — só arquivos modificados a partir desta data."),
    dataFim: z
      .string()
      .optional()
      .describe("ISO date YYYY-MM-DD — só arquivos modificados até esta data."),
    maxArquivos: z.number().int().min(1).max(12).default(6),
    maxLinhas: z.number().int().min(1).max(80).default(30),
  }),
  async execute(input, ctx) {
    const tipo = (input.tipo ?? "auto") as TipoConsulta;
    const resolvedTipo = tipo === "auto" ? detectTipoConsulta(input.consulta) : tipo;
    const queries = buildSearchQueries(input.consulta, tipo);

    const modifiedAfter = input.dataInicio
      ? `${input.dataInicio}T00:00:00Z`
      : undefined;
    const modifiedBefore = input.dataFim
      ? `${input.dataFim}T23:59:59Z`
      : undefined;

    let search;
    try {
      search = await searchCandidates(ctx, queries, {
        modifiedAfter,
        modifiedBefore,
        pageSize: 20,
      });
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Falha ao chamar o Google Drive. Conecte o conector Google-drive no Deployed Agents.",
        pasta: PASTA_MOVIMENTACAO_URL,
        pastaId: PASTA_MOVIMENTACAO_ID,
        consulta: input.consulta,
        tipoDetectado: resolvedTipo,
      };
    }

    const matches: LinhaMatch[] = [];
    const lidos: Array<{ fileId: string; name: string; link?: string }> = [];
    const readErrors: string[] = [];

    for (const file of search.candidates.slice(0, input.maxArquivos ?? 6)) {
      if (matches.length >= (input.maxLinhas ?? 30)) break;
      const read = await callDrive(ctx, "read_file", {
        fileId: file.fileId,
        maxChars: 200000,
      });
      if (read.isError) {
        readErrors.push(`${file.name}: ${mcpText(read)}`);
        continue;
      }
      lidos.push({
        fileId: file.fileId,
        name: file.name,
        link: file.webViewLink,
      });
      const content = parseReadContent(read.structuredContent ?? mcpText(read));
      const rows = extractMatchingRows({
        content,
        fileName: file.name,
        fileId: file.fileId,
        link: file.webViewLink,
        modifiedTime: file.modifiedTime,
        queries,
        maxRows: (input.maxLinhas ?? 30) - matches.length,
      });
      matches.push(...rows);
    }

    return {
      ok: true,
      consulta: input.consulta,
      tipoDetectado: resolvedTipo,
      queriesUsadas: queries,
      pasta: PASTA_MOVIMENTACAO_URL,
      pastaId: PASTA_MOVIMENTACAO_ID,
      arquivosCandidatos: search.candidates.length,
      arquivosLidos: lidos,
      totalLinhas: matches.length,
      movimentacoes: matches,
      avisos: [...search.errors, ...readErrors].slice(0, 5),
    };
  },
});
