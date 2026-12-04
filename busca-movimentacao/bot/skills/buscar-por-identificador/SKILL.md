---
name: buscar-por-identificador
description: Busca movimentação de benefícios no Drive por e-mail, CPF, nome ou ID. Use when the user wants movement history for a person.
---

# Buscar movimentação

1. Extraia a consulta (e-mail, CPF, nome ou ID). Normalize CPF removendo
   pontuação só na tool — passe o valor original em `consulta`.
2. Chame `buscar_movimentacao` com `tipo: "auto"` (ou o tipo certo se souber).
3. Se houver `dataInicio` / `dataFim` no pedido, passe-os.
4. Formate o resultado em português com os campos-chave e o link do arquivo.
5. Se `totalLinhas` for 0, diga que não achou e ofereça ampliar o período ou
   trocar o identificador.
