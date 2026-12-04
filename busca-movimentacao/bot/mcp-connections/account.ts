import { defineConnection } from "@grok/agent-sdk/connections";

/** Google Drive connector from the Cursor account (Deployed Agents dashboard). */
export default defineConnection({
  cursorAccount: true,
  servers: ["Google-drive"],
  advertiseTools: true,
  tools: ["search", "read_file", "list_folder", "get_file_metadata"],
  optional: true,
});
