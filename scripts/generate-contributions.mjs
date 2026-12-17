// Gera contributions.svg (grafico de contribuicoes dos ultimos 31 dias) direto no repo,
// sem depender de servico de terceiros. Uso: GITHUB_TOKEN=... node scripts/generate-contributions.mjs
// Modo teste sem rede: node scripts/generate-contributions.mjs --mock

import { writeFileSync } from "node:fs";

const USER = process.env.GH_USER || "JoaoArthurM";
const DAYS = 31;
const OUT = process.env.OUT || "contributions.svg";

const W = 860;
const H = 300;
const M = { left: 52, right: 28, top: 70, bottom: 58 };

async function fetchDays() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN nao definido");

  const to = new Date();
  const from = new Date(to.getTime() - (DAYS + 7) * 86400000);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){
      contributionsCollection(from:$from,to:$to){
        contributionCalendar{ weeks{ contributionDays{ date contributionCount } } }
      }
    }
  }`;

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "contributions-svg-generator",
    },
    body: JSON.stringify({
      query,
      variables: { login: USER, from: from.toISOString(), to: to.toISOString() },
    }),
  });
  if (!res.ok) throw new Error(`GitHub API HTTP ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GitHub API: ${JSON.stringify(json.errors)}`);
  const user = json.data && json.data.user;
  if (!user) throw new Error(`Usuario ${USER} nao encontrado`);

  const all = user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .sort((a, b) => a.date.localeCompare(b.date));
  return all.slice(-DAYS);
}

function mockDays() {
  const out = [];
  const base = Date.UTC(2026, 10, 17);
  for (let i = 0; i < DAYS; i++) {
    const d = new Date(base + i * 86400000);
    out.push({
      date: d.toISOString().slice(0, 10),
      contributionCount: [0, 3, 7, 2, 12, 0, 1, 5, 9, 4][(i * 7) % 10],
    });
  }
  return out;
}

function niceMax(v) {
  if (v <= 5) return 5;
  const step = v <= 20 ? 5 : v <= 50 ? 10 : 20;
  return Math.ceil(v / step) * step;
}

function render(days) {
  const counts = days.map((d) => d.contributionCount);
  const total = counts.reduce((a, b) => a + b, 0);
  const best = Math.max(...counts);
  const bestDay = days[counts.indexOf(best)].date;
  const yMax = niceMax(best);

  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const x = (i) => M.left + (plotW * i) / (days.length - 1);
  const y = (v) => M.top + plotH - (plotH * v) / yMax;

  const pts = days.map((d, i) => [x(i), y(d.contributionCount)]);
  const line = pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const baseY = M.top + plotH;
  const area = `${M.left},${baseY} ${line} ${x(days.length - 1).toFixed(1)},${baseY}`;

  const gridSteps = 5;
  let grid = "";
  for (let g = 0; g <= gridSteps; g++) {
    const v = (yMax * g) / gridSteps;
    const gy = y(v).toFixed(1);
    grid += `<line x1="${M.left}" y1="${gy}" x2="${W - M.right}" y2="${gy}" stroke="#21262d" stroke-width="1"/>`;
    grid += `<text x="${M.left - 10}" y="${(+gy + 4).toFixed(1)}" text-anchor="end" class="axis">${Number.isInteger(v) ? v : v.toFixed(1)}</text>`;
  }

  let xlabels = "";
  days.forEach((d, i) => {
    if (i % 5 !== 0 && i !== days.length - 1) return;
    const [, mm, dd] = d.date.split("-");
    xlabels += `<text x="${x(i).toFixed(1)}" y="${baseY + 20}" text-anchor="middle" class="axis">${dd}/${mm}</text>`;
  });

  const dots = pts
    .map(([px, py]) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="#7ee787"/>`)
    .join("");

  const [by, bm, bd] = bestDay.split("-");
  const footer = `total: ${total} contribuicoes  |  melhor dia: ${best} em ${bd}/${bm}/${by}`;

  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Grafico de contribuicoes do GitHub dos ultimos ${DAYS} dias">
  <style>
    text { font-family: 'Courier New', Courier, monospace; }
    .axis { font-size: 11px; fill: #8b949e; }
    .title { font-size: 11px; fill: #8b949e; }
    .foot { font-size: 12px; fill: #7ee787; }
    .prompt { font-size: 12px; fill: #7ee787; }
  </style>
  <rect width="${W}" height="${H}" rx="10" fill="#0d1117"/>
  <rect width="${W}" height="${H}" rx="10" fill="none" stroke="#30363d" stroke-width="1"/>
  <rect width="${W}" height="36" rx="10" fill="#161b22"/>
  <rect y="26" width="${W}" height="10" fill="#161b22"/>
  <circle cx="20" cy="18" r="5" fill="#ff5f57"/>
  <circle cx="38" cy="18" r="5" fill="#febc2e"/>
  <circle cx="56" cy="18" r="5" fill="#28c840"/>
  <text x="${W / 2}" y="23" text-anchor="middle" class="title">arthur@github ~ contributions - ultimos ${DAYS} dias</text>
  <text x="${M.left}" y="56" class="prompt">arthur@github~ $ ./contributions.sh</text>
  ${grid}
  <polygon points="${area}" fill="#39d353" fill-opacity="0.12"/>
  <polyline points="${line}" fill="none" stroke="#39d353" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
  ${dots}
  ${xlabels}
  <text x="${W - M.right}" y="${H - 14}" text-anchor="end" class="foot">${footer}</text>
</svg>
`;
}

const mock = process.argv.includes("--mock");
const days = mock ? mockDays() : await fetchDays();
if (days.length < 2) throw new Error("Dados insuficientes para gerar o grafico");
writeFileSync(OUT, render(days));
console.log(`${OUT} gerado com ${days.length} dias (${mock ? "mock" : USER})`);
