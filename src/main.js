import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const COLOR_VAR = { IPI: 'var(--c-ipi)', COSMO: 'var(--c-cosmo)' };

const app = document.getElementById('app');
const picker = document.getElementById('month');
const tooltip = document.getElementById('tooltip');

const state = { companies: [], sales: [], eta: [], months: [], selected: null };

// ---------- formatting ----------
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const money = (n) => (n == null ? '—' : fmt.format(Math.round(n)));
const neg = (n) => (n ? `−${money(n)}` : "0");
const pct = (n, digits = 1) => (n == null || !isFinite(n) ? '—' : `${(n * 100).toFixed(digits)}%`);
const millions = (n) => `${(n / 1e6).toFixed(1)} م`;
const monthKey = (d) => d.slice(0, 7); // 'YYYY-MM'
const monthName = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_AR[m - 1]} ${y}`;
};
const monthEnd = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- data ----------
async function load() {
  const [c, s, e] = await Promise.all([
    supabase.from('companies').select('*').order('id'),
    supabase.from('monthly_sales').select('*').order('month'),
    supabase.from('eta_totals').select('*').order('period_start'),
  ]);
  const err = c.error || s.error || e.error;
  if (err) throw err;
  state.companies = c.data;
  state.sales = s.data.map((r) => ({
    ...r,
    key: monthKey(r.month),
    invoices: +r.invoices, returns: +r.returns, credit_notes: +r.credit_notes, net_sales: +r.net_sales,
  }));
  state.eta = e.data.map((r) => ({ ...r, eta_total: +r.eta_total }));
  state.months = [...new Set(state.sales.map((r) => r.key))].sort();
}

const row = (companyId, key) => state.sales.find((r) => r.company_id === companyId && r.key === key);

// ETA for exactly one month, or null if that month was only recorded inside a multi-month total.
function etaForMonth(companyId, key) {
  const r = state.eta.find((e) => e.company_id === companyId && e.period_start === `${key}-01` && e.period_end === monthEnd(key));
  return r ?? null;
}

// ETA from January to the end of `key`; null unless the stored periods line up with that range exactly.
function etaYtd(companyId, key) {
  const year = key.slice(0, 4);
  const end = monthEnd(key);
  const rows = state.eta.filter((e) => e.company_id === companyId && e.period_start >= `${year}-01-01` && e.period_end <= end);
  if (!rows.length) return null;
  const covered = rows.some((e) => e.period_start === `${year}-01-01`) && rows.some((e) => e.period_end === end);
  return covered ? rows.reduce((a, e) => a + e.eta_total, 0) : null;
}

function netYtd(companyId, key) {
  const year = key.slice(0, 4);
  return state.sales
    .filter((r) => r.company_id === companyId && r.key >= `${year}-01` && r.key <= key)
    .reduce((a, r) => a + r.net_sales, 0);
}

// ---------- rendering ----------
function render() {
  const key = state.selected;
  const idx = state.months.indexOf(key);
  const prevKey = idx > 0 ? state.months[idx - 1] : null;

  const totalNet = state.companies.reduce((a, c) => a + (row(c.id, key)?.net_sales ?? 0), 0);
  const prevTotal = prevKey ? state.companies.reduce((a, c) => a + (row(c.id, prevKey)?.net_sales ?? 0), 0) : null;

  app.innerHTML = `
    <section class="card">
      <h2>صافي مبيعات أودو للشركتين – ${monthName(key)}</h2>
      <div class="hero">
        <span class="big">${money(totalNet)}</span>
        <span class="label">جنيه صافي</span>
        ${deltaHtml(totalNet, prevTotal, prevKey)}
      </div>
    </section>

    <div class="grid-2">${state.companies.map((c) => companyCard(c, key, prevKey)).join('')}</div>

    <section class="card">
      <h2>صافي مبيعات أودو شهرياً</h2>
      <p class="hint">فواتير − مرتجعات RRec، بالجنيه (م = مليون). اضغط على أي شهر لاختياره.</p>
      <div class="legend">${state.companies.map((c) => `<span><i class="swatch" style="background:${COLOR_VAR[c.code]}"></i>${esc(companyLabel(c))}</span>`).join('')}</div>
      <div class="chart-wrap" id="chart"></div>
      <details>
        <summary>عرض البيانات كجدول</summary>
        ${monthlyTable()}
      </details>
    </section>

    <section class="card">
      <h2>الإجمالي من أول السنة – يناير إلى ${MONTHS_AR[+key.slice(5) - 1]}</h2>
      <p class="hint">النسبة = إجمالي المنظومة بالضريبة ÷ صافي مبيعات أودو.</p>
      ${ytdTable(key)}
    </section>`;

  drawChart(document.getElementById('chart'), key);
}

const companyLabel = (c) => (c.code === 'IPI' ? 'IPI – الدولية' : c.name_ar);

function deltaHtml(cur, prev, prevKey) {
  if (prev == null || !prev) return '';
  const d = (cur - prev) / prev;
  const cls = d >= 0 ? 'up' : 'down';
  const arrow = d >= 0 ? '▲' : '▼';
  return `<span class="delta ${cls}">${arrow} ${pct(Math.abs(d))} عن ${MONTHS_AR[+prevKey.slice(5) - 1]}</span>`;
}

function companyCard(c, key, prevKey) {
  const r = row(c.id, key);
  if (!r) return `<section class="card"><div class="company-head"><i class="swatch" style="background:${COLOR_VAR[c.code]}"></i><h3>${esc(companyLabel(c))}</h3></div><p class="state">مفيش بيانات للشهر ده.</p></section>`;
  const prev = prevKey ? row(c.id, prevKey) : null;
  const eta = etaForMonth(c.id, key);
  const ratio = eta ? eta.eta_total / r.net_sales : null;
  const flag = ratio == null ? '' : Math.abs(ratio - 1) <= 0.05
    ? '<span class="flag ok">✓ متطابق تقريباً</span>'
    : `<span class="flag warn">⚠ ${ratio > 1 ? 'المنظومة أعلى من أودو' : 'المنظومة أقل من أودو'}</span>`;

  return `
    <section class="card">
      <div class="company-head"><i class="swatch" style="background:${COLOR_VAR[c.code]}"></i><h3>${esc(companyLabel(c))}</h3></div>
      <p class="kpi-net">${money(r.net_sales)}</p>
      ${deltaHtml(r.net_sales, prev?.net_sales, prevKey)}
      <dl class="rows">
        <dt>الفواتير (${fmt.format(r.invoice_count)} فاتورة)</dt><dd>${money(r.invoices)}</dd>
        <dt>المرتجعات RRec</dt><dd>${neg(r.returns)}</dd>
        <dt>نسبة المرتجعات</dt><dd>${pct(r.returns / r.invoices)}</dd>
        <div class="sep"></div>
        <dt class="muted">إشعارات خصم RINV (للعلم، مش مخصومة)</dt><dd class="muted">${neg(r.credit_notes)}</dd>
      </dl>
      <div class="ratio">
        ${eta
          ? `<div><span class="pct">${pct(ratio)}</span>${flag}</div>
             <p>إجمالي المنظومة ${money(eta.eta_total)} من صافي أودو ${money(r.net_sales)}</p>
             ${eta.note ? `<p>${esc(eta.note)}</p>` : ''}`
          : '<p>إجمالي المنظومة للشهر ده مش متسجّل لوحده (متسجّل ضمن إجمالي مجمّع).</p>'}
      </div>
    </section>`;
}

function monthlyTable() {
  return `<table>
    <thead><tr><th>الشهر</th>${state.companies.map((c) => `<th class="num">${esc(companyLabel(c))}</th>`).join('')}<th class="num">الإجمالي</th></tr></thead>
    <tbody>${state.months.map((k) => {
      const vals = state.companies.map((c) => row(c.id, k)?.net_sales ?? 0);
      return `<tr><td>${monthName(k)}</td>${vals.map((v) => `<td class="num">${money(v)}</td>`).join('')}<td class="num">${money(vals.reduce((a, b) => a + b, 0))}</td></tr>`;
    }).join('')}</tbody>
  </table>`;
}

function ytdTable(key) {
  const rows = state.companies.map((c) => ({ c, net: netYtd(c.id, key), eta: etaYtd(c.id, key) }));
  const totNet = rows.reduce((a, r) => a + r.net, 0);
  const totEta = rows.every((r) => r.eta != null) ? rows.reduce((a, r) => a + r.eta, 0) : null;
  const line = (label, net, eta, cls = '') => `<tr class="${cls}"><td>${label}</td><td class="num">${money(net)}</td><td class="num">${money(eta)}</td><td class="num">${eta == null ? '—' : pct(eta / net)}</td></tr>`;
  return `<table>
    <thead><tr><th>الشركة</th><th class="num">صافي مبيعات أودو</th><th class="num">إجمالي المنظومة</th><th class="num">النسبة</th></tr></thead>
    <tbody>
      ${rows.map((r) => line(esc(companyLabel(r.c)), r.net, r.eta)).join('')}
      ${line('الشركتين', totNet, totEta, 'total')}
    </tbody>
  </table>
  ${totEta == null ? '<p class="hint" style="margin-top:10px">إجمالي المنظومة متاح بس للفترات المتسجّلة (يناير–أكتوبر مجمّع، ونوفمبر).</p>' : ''}`;
}

// ---------- chart: grouped bars, one y-axis ----------
function drawChart(el, selectedKey) {
  const W = 1100, H = 360, padL = 56, padR = 8, padT = 12, padB = 36;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const series = state.companies;
  const max = Math.max(1, ...state.sales.map((r) => r.net_sales));
  // pick a 1/2/5 × 10^n step so the axis fits the data, whether it is in thousands or millions
  const raw = max / 4, pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const top = Math.ceil(max / step) * step;
  const axisLabel = (v) => (top >= 1e6 ? `${+(v / 1e6).toFixed(1)} م` : fmt.format(v));
  const y = (v) => padT + plotH - (v / top) * plotH;
  const colW = plotW / state.months.length;
  const gap = 2;
  const barW = Math.min(30, (colW * 0.62 - gap) / series.length);
  const groupW = barW * series.length + gap * (series.length - 1);

  // bar with 4px rounded data-end, square at the baseline
  const barPath = (x, v) => {
    const y0 = y(0), y1 = y(v), r = Math.min(4, (y0 - y1) / 2, barW / 2);
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + barW - r}Q${x + barW},${y1} ${x + barW},${y1 + r}V${y0}Z`;
  };

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="صافي مبيعات أودو الشهري لكل شركة">`;
  for (let v = step; v <= top; v += step) {
    svg += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"/>`;
    svg += `<text x="${padL - 10}" y="${y(v) + 4}" text-anchor="end">${axisLabel(v)}</text>`;
  }
  state.months.forEach((k, i) => {
    const cx = padL + colW * i + colW / 2;
    const sel = k === selectedKey;
    if (sel) svg += `<rect class="sel-band" x="${padL + colW * i + 2}" y="${padT}" width="${colW - 4}" height="${plotH}" rx="6"/>`;
    svg += `<g data-key="${k}">`;
    series.forEach((c, j) => {
      const v = row(c.id, k)?.net_sales ?? 0;
      const x = cx - groupW / 2 + j * (barW + gap);
      svg += `<path class="bar" d="${barPath(x, v)}" fill="${COLOR_VAR[c.code]}"/>`;
    });
    svg += `</g>`;
    svg += `<text class="month-label${sel ? ' sel' : ''}" x="${cx}" y="${H - 10}" text-anchor="middle">${MONTHS_AR[+k.slice(5) - 1]}</text>`;
    svg += `<rect class="col-hit" data-key="${k}" x="${padL + colW * i}" y="${padT}" width="${colW}" height="${plotH + padB}"/>`;
  });
  svg += `<line class="base" x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}"/></svg>`;
  el.innerHTML = svg;

  const svgEl = el.querySelector('svg');
  el.querySelectorAll('.col-hit').forEach((hit) => {
    const k = hit.dataset.key;
    hit.addEventListener('mousemove', (ev) => {
      svgEl.classList.add('dim');
      svgEl.querySelectorAll('g[data-key] .bar').forEach((b) => b.classList.toggle('on', b.parentNode.dataset.key === k));
      showTip(ev, k);
    });
    hit.addEventListener('mouseleave', () => {
      svgEl.classList.remove('dim');
      tooltip.hidden = true;
    });
    hit.addEventListener('click', () => select(k));
  });
}

function showTip(ev, k) {
  const vals = state.companies.map((c) => ({ c, v: row(c.id, k)?.net_sales ?? 0 }));
  tooltip.innerHTML = `<div class="t-title">${monthName(k)}</div>
    ${vals.map(({ c, v }) => `<div class="t-row"><span><i class="swatch" style="background:${COLOR_VAR[c.code]}"></i>${esc(companyLabel(c))}</span><b>${money(v)}</b></div>`).join('')}
    <div class="t-row" style="margin-top:4px;border-top:1px solid var(--line);padding-top:4px"><span>الإجمالي</span><b>${money(vals.reduce((a, x) => a + x.v, 0))}</b></div>`;
  tooltip.hidden = false;
  const pad = 14, r = tooltip.getBoundingClientRect();
  let x = ev.clientX + pad, yPos = ev.clientY + pad;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
  if (yPos + r.height > innerHeight - 8) yPos = ev.clientY - r.height - pad;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${yPos}px`;
}

function select(key) {
  state.selected = key;
  picker.value = key;
  tooltip.hidden = true;
  history.replaceState(null, '', `#${key}`);
  render();
}

// ---------- start ----------
(async () => {
  try {
    await load();
    if (!state.months.length) {
      app.innerHTML = '<p class="state">مفيش بيانات في قاعدة البيانات لسه.</p>';
      return;
    }
    picker.innerHTML = state.months.slice().reverse().map((k) => `<option value="${k}">${monthName(k)}</option>`).join('');
    const fromHash = location.hash.slice(1);
    select(state.months.includes(fromHash) ? fromHash : state.months.at(-1));
    picker.addEventListener('change', () => select(picker.value));
  } catch (e) {
    console.error(e);
    app.innerHTML = `<p class="state error">تعذّر تحميل البيانات من Supabase: ${esc(e.message)}</p>`;
  }
})();
