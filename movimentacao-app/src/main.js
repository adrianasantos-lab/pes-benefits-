import "./style.css";
import { formatCpf, searchMovimentacoes } from "./search.js";

const EXAMPLES = [
  { label: "E-mail", value: "ana.mendes@example.com" },
  { label: "CPF", value: "12345678901" },
  { label: "Nome", value: "Bruno Ferreira" },
  { label: "Matrícula", value: "71429" },
];

const app = document.querySelector("#app");

app.innerHTML = `
  <div class="page">
    <header class="hero">
      <p class="eyebrow">Benefícios · PES</p>
      <h1>Busca de movimentação</h1>
      <p class="lede">
        Consulte inclusões, exclusões e retornos de operadora por e-mail, CPF, nome ou ID.
      </p>
    </header>

    <section class="panel" aria-label="Busca">
      <form id="search-form" class="search-form">
        <label class="field">
          <span>Consulta</span>
          <input
            id="consulta"
            name="consulta"
            type="search"
            placeholder="ex.: ana.mendes@example.com"
            autocomplete="off"
            required
            minlength="2"
          />
        </label>
        <label class="field tipo">
          <span>Tipo</span>
          <select id="tipo" name="tipo">
            <option value="auto">Detectar</option>
            <option value="email">E-mail</option>
            <option value="cpf">CPF</option>
            <option value="nome">Nome</option>
            <option value="id">ID / matrícula</option>
          </select>
        </label>
        <button type="submit" class="btn">Buscar</button>
      </form>
      <div class="chips" id="chips"></div>
      <p class="sample-note">
        Preview com <strong>dados de exemplo</strong>. O agente live lê as planilhas reais do Google Drive.
      </p>
    </section>

    <section class="results" id="results" aria-live="polite"></section>
  </div>
`;

const form = document.querySelector("#search-form");
const consultaInput = document.querySelector("#consulta");
const tipoSelect = document.querySelector("#tipo");
const resultsEl = document.querySelector("#results");
const chipsEl = document.querySelector("#chips");

chipsEl.innerHTML = EXAMPLES.map(
  (ex) =>
    `<button type="button" class="chip" data-value="${ex.value}">${ex.label}: ${ex.value}</button>`,
).join("");

chipsEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".chip");
  if (!btn) return;
  consultaInput.value = btn.dataset.value || "";
  form.requestSubmit();
});

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderResults(payload) {
  if (!payload.ok) {
    resultsEl.innerHTML = `<p class="empty">${escapeHtml(payload.error)}</p>`;
    return;
  }

  if (payload.results.length === 0) {
    resultsEl.innerHTML = `
      <p class="empty">
        Nenhuma movimentação encontrada para
        <strong>${escapeHtml(payload.consulta)}</strong>
        (${escapeHtml(payload.tipoDetectado)}).
      </p>`;
    return;
  }

  resultsEl.innerHTML = `
    <div class="results-head">
      <h2>${payload.results.length} resultado(s)</h2>
      <p>Tipo detectado: <strong>${escapeHtml(payload.tipoDetectado)}</strong></p>
    </div>
    <ul class="result-list">
      ${payload.results
        .map(
          (row) => `
        <li class="result-card">
          <div class="result-top">
            <span class="badge ${row.direcao}">${escapeHtml(row.direcao)}</span>
            <span class="meta">${escapeHtml(row.dataPasta)} · ${escapeHtml(row.arquivo)}</span>
          </div>
          <h3>${escapeHtml(row.nomeBeneficiario)}</h3>
          <dl>
            <div><dt>Titular</dt><dd>${escapeHtml(row.nomeTitular)} · ${escapeHtml(formatCpf(row.cpfTitular))}</dd></div>
            <div><dt>Beneficiário CPF</dt><dd>${escapeHtml(formatCpf(row.cpfBeneficiario))}</dd></div>
            <div><dt>E-mail</dt><dd>${escapeHtml(row.email)}</dd></div>
            <div><dt>Matrícula</dt><dd>${escapeHtml(row.matricula)}</dd></div>
            <div><dt>Movimentação</dt><dd>${escapeHtml(row.tipoMovimentacao)}</dd></div>
            <div><dt>Operadora / plano</dt><dd>${escapeHtml(row.operadora)} · ${escapeHtml(row.plano)}</dd></div>
            <div><dt>Vigência</dt><dd>${escapeHtml(row.vigenciaInicio || "—")}${row.dataExclusao ? ` → exclusão ${escapeHtml(row.dataExclusao)}` : ""}</dd></div>
            <div><dt>Status</dt><dd>${escapeHtml(row.status)}${row.statusDetalhe ? ` — ${escapeHtml(row.statusDetalhe)}` : ""}</dd></div>
          </dl>
        </li>`,
        )
        .join("")}
    </ul>
  `;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const payload = searchMovimentacoes(consultaInput.value, tipoSelect.value);
  renderResults(payload);
});

renderResults(searchMovimentacoes("ana.mendes@example.com", "email"));
