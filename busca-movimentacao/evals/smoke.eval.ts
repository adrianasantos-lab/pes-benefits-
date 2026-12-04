import { defineEval } from "@grok/agent-sdk/evals";

const SAMPLE_CSV = `## MMB
Country,Movement Type,Primary Holder Full Name,Primary Holder ID,Beneficiary Full Name,Beneficiary ID,Email,Employee Number
1,5,Lais Hoffmann Lourenco,04019712107,Lais Hoffmann Lourenco,04019712107,lais.hoffmann@nubank.com.br,49671
1,2,Other Person,11111111111,Other Person,11111111111,other@nubank.com.br,99999
`;

export default defineEval({
  tags: ["smoke"],
  description: "Classifies a CPF lookup and filters matching movement rows.",
  async test(t) {
    await t.send(
      `Use the echo tool with consulta "04019712107" and this csv:\n${SAMPLE_CSV}`,
    );
    t.succeeded();
    t.calledTool("echo");
  },
});
