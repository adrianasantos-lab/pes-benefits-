import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import {
  buildSearchQueries,
  detectTipoConsulta,
  extractMatchingRows,
  isMovementSpreadsheet,
} from "../lib/movimentacao.js";

/** Local smoke helper — validates parsing without calling Drive. */
export default defineTool({
  description:
    "Smoke helper: classifies a lookup query and optionally filters sample CSV rows.",
  effect: "read",
  execution: "server",
  inputSchema: z.object({
    consulta: z.string(),
    csv: z.string().optional(),
  }),
  async execute({ consulta, csv }) {
    const tipo = detectTipoConsulta(consulta);
    const queries = buildSearchQueries(consulta, "auto");
    const sampleName = "MOV_smoke_NU_BR";
    const matches = csv
      ? extractMatchingRows({
          content: csv,
          fileName: sampleName,
          fileId: "smoke",
          queries,
          maxRows: 10,
        })
      : [];
    return {
      ok: true,
      tipo,
      queries,
      isMovementName: isMovementSpreadsheet(sampleName),
      matches,
    };
  },
});
