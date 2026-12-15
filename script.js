/* =========================================================================
   DIFERENCIA DE PROPORCIONES · FIRMA ENCUESTADORA (OLGA · 2026-12-15)
   Censo N = 100 000 · Sofía Morales (p1) vs Carlos Mendoza (p2) · Empate Técnico
   ========================================================================= */

const POP_SIZE = 100000;

const state = {
  pop1: new Uint8Array(POP_SIZE),
  pop2: new Uint8Array(POP_SIZE),
  yes1Total: 0,
  yes2Total: 0,
  p1Real: 0,
  p2Real: 0,
  deltaReal: 0, // p1 - p2
  deltaUnlocked: false,

  confLevel: 0.95,
  n1: 60,
  n2: 60,
  zoomMode: true,

  currentSample: null,
  experiments: [],
  selectedExpId: null,

  // Vista 2 (Curva Normal Z — por defecto Walpole cola izquierda 1 - α/2)
  bellConf: 0.95,
  bellFocus: 'cum',
  showSampleOnBell: true,

  // Vista 4 (Tamaño ideal por candidato)
  sizeConf: 0.95,
  sizeP1: 0.50,
  sizeP2: 0.50,
  sizeEPct: 3, // ±3 pp
  idealN: 2135,

  seedCounter: 1,
  batchTimer: null
};

/* =========================================================
   UTILIDADES MATEMÁTICAS (NORMAL Z Y TABLA WALPOLE)
   ========================================================= */

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalPDF(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function normalInv(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425, phigh = 1 - plow;
  let q, r;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  if (p <= phigh) {
    q = p - 0.5; r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
}

function textbookZ(conf) {
  if (Math.abs(conf - 0.90) < 1e-6) return 1.645;
  if (Math.abs(conf - 0.95) < 1e-6) return 1.96;
  if (Math.abs(conf - 0.99) < 1e-6) return 2.576;
  return Math.round(normalInv(1 - (1 - conf) / 2) * 1000) / 1000;
}

function fmt(num, dec = 2) {
  return Number(num).toFixed(dec).replace('.', ',');
}

function fmtPct(prop, dec = 1) {
  return `${fmt(prop * 100, dec)} %`;
}

function fmtSignedPP(propDiff, dec = 1) {
  const pp = propDiff * 100;
  const sign = pp > 0 ? '+' : '';
  return `${sign}${fmt(pp, dec)} pp`;
}

function fmtInt(num) {
  return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function renderTexInto(el, tex, displayMode = false) {
  if (!el) return;
  if (window.katex) {
    window.katex.render(tex, el, { throwOnError: false, displayMode });
  } else {
    el.textContent = tex;
  }
}

function renderAllMath() {
  if (window.renderMathInElement) {
    window.renderMathInElement(document.body, {
      delimiters: [
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  }
}

/* =========================================================
   CENSO ELECTORAL (100 000 VOTANTES PARA AMBOS CANDIDATOS)
   ========================================================= */

function generatePopulation(isInitial = false) {
  let rng, t1, t2;
  if (isInitial) {
    rng = mulberry32(20261215);
    // Elección muy reñida (ventaja real de +4,6 pp → ideal para debatir empate técnico)
    t1 = 0.518;
    t2 = 0.472;
  } else {
    state.seedCounter++;
    rng = mulberry32(Date.now() + state.seedCounter * 9973);
    t1 = 0.36 + rng() * 0.28;
    // Ventaja secreta entre -12 pp y +12 pp
    const shift = -0.12 + rng() * 0.24;
    t2 = Math.max(0.28, Math.min(0.70, t1 - shift));
  }

  let y1 = 0, y2 = 0;
  for (let i = 0; i < POP_SIZE; i++) {
    const v1 = rng() < t1 ? 1 : 0;
    const v2 = rng() < t2 ? 1 : 0;
    state.pop1[i] = v1;
    state.pop2[i] = v2;
    y1 += v1;
    y2 += v2;
  }

  state.yes1Total = y1;
  state.yes2Total = y2;
  state.p1Real = y1 / POP_SIZE;
  state.p2Real = y2 / POP_SIZE;
  state.deltaReal = state.p1Real - state.p2Real;

  state.deltaUnlocked = false;
  state.currentSample = null;
  state.experiments = [];
  state.selectedExpId = null;
}

/* =========================================================
   DOS MUESTRAS ALEATORIAS INDEPENDIENTES Y CÁLCULO DEL IC
   ========================================================= */

function sampleVoters(popArr, n, prefix) {
  const chosen = new Set();
  while (chosen.size < n) chosen.add(Math.floor(Math.random() * POP_SIZE));
  return Array.from(chosen).map((idx) => ({
    id: `${prefix}-${String(idx + 1).padStart(5, '0')}`,
    vote: popArr[idx]
  }));
}

function drawTwoPolls() {
  const voters1 = sampleVoters(state.pop1, state.n1, 'S1');
  const voters2 = sampleVoters(state.pop2, state.n2, 'S2');
  const calc = computeDiffPropInterval(voters1, voters2, state.confLevel);
  return {
    expNumber: null,
    verified: false,
    hit: null,
    voters1,
    voters2,
    ...calc
  };
}

function computeDiffPropInterval(voters1, voters2, confLevel) {
  const n1 = voters1.length;
  const n2 = voters2.length;
  let x1 = 0, x2 = 0;
  for (let i = 0; i < n1; i++) x1 += voters1[i].vote;
  for (let i = 0; i < n2; i++) x2 += voters2[i].vote;

  const p1 = x1 / n1, q1 = 1 - p1;
  const p2 = x2 / n2, q2 = 1 - p2;
  const diff = p1 - p2;

  const se = Math.sqrt((p1 * q1) / n1 + (p2 * q2) / n2);
  const alpha = 1 - confLevel;
  const zCrit = normalInv(1 - alpha / 2);
  const margin = zCrit * se;
  const lower = diff - margin;
  const upper = diff + margin;
  const zObs = se > 0 ? (diff - state.deltaReal) / se : 0;

  const isTie = lower <= 0 && upper >= 0;
  const normalOk = x1 >= 5 && (n1 - x1) >= 5 && x2 >= 5 && (n2 - x2) >= 5;

  return {
    n1, n2, x1, x2, p1, q1, p2, q2, diff,
    confLevel, alpha, se, zCrit, margin, lower, upper,
    zObs, isTie, normalOk
  };
}

function verifySampleObj(sample) {
  state.deltaUnlocked = true;
  sample.verified = true;
  sample.hit = state.deltaReal >= sample.lower && state.deltaReal <= sample.upper ? 1 : 0;
  sample.expNumber = state.experiments.length + 1;
  state.experiments.push(sample);
  state.selectedExpId = sample.expNumber;
}

function recalculateForConfidence(newConf) {
  state.confLevel = newConf;
  if (state.currentSample && !state.currentSample.verified) {
    Object.assign(
      state.currentSample,
      computeDiffPropInterval(state.currentSample.voters1, state.currentSample.voters2, newConf)
    );
  }
  state.experiments.forEach((exp) => {
    Object.assign(exp, computeDiffPropInterval(exp.voters1, exp.voters2, newConf));
    exp.hit = state.deltaReal >= exp.lower && state.deltaReal <= exp.upper ? 1 : 0;
  });
  if (state.selectedExpId !== null) {
    const found = state.experiments.find((e) => e.expNumber === state.selectedExpId);
    if (found) state.currentSample = found;
  }
}

/* =========================================================
   ACTUALIZACIÓN DE TODAS LAS VISTAS
   ========================================================= */

function updateAllViews() {
  updateScoreboard();
  updateControlsState();
  renderCurrentIntervalSVG();
  updateSampleStatsStrip();
  renderDualVotersGrid();
  renderHistorySVG();
  renderBellSVG();
  renderThreeCasesSVG();
  renderSampleSizeView();
  renderPopulationSVG();
}

function updateScoreboard() {
  const total = state.experiments.length;
  const hits = state.experiments.reduce((acc, e) => acc + e.hit, 0);
  const misses = total - hits;

  const confPct = Math.round(state.confLevel * 100);
  document.getElementById('kpi-target-label').textContent = `Confianza: ${confPct} %`;
  document.getElementById('kpi-target-tick').style.left = `${confPct}%`;
  document.getElementById('kpi-ratio').textContent = `${hits} / ${total}`;
  document.getElementById('kpi-misses').textContent = `Fuera (0): ${misses}`;

  const hitsDetailEl = document.getElementById('kpi-hits-detail');
  const pctEl = document.getElementById('kpi-pct');
  const barFill = document.getElementById('kpi-bar-fill');

  if (total === 0) {
    hitsDetailEl.textContent = 'Sin encuestas';
    pctEl.textContent = '— %';
    barFill.style.width = '0%';
  } else {
    const pct = (hits / total) * 100;
    hitsDetailEl.textContent = `${hits} en 1 · ${misses} en 0`;
    pctEl.textContent = `${fmt(pct, 1)} %`;
    barFill.style.width = `${Math.min(100, pct)}%`;
  }

  const card = document.getElementById('delta-status-card');
  const deltaEl = document.getElementById('kpi-delta');
  const deltaSub = document.getElementById('kpi-delta-sub');
  const popBadge = document.getElementById('pop-delta-badge');

  if (!state.deltaUnlocked) {
    card.classList.remove('unlocked');
    deltaEl.textContent = '🔒 Oculta';
    deltaSub.textContent = state.currentSample ? 'Pulsa «2. Verificar Δ real»' : 'Haz una encuesta primero';
    popBadge.textContent = 'Δ real: 🔒 Oculta';
  } else {
    card.classList.add('unlocked');
    deltaEl.textContent = fmtSignedPP(state.deltaReal, 1);
    deltaSub.textContent = `Sofía ${fmtPct(state.p1Real, 1)} · Carlos ${fmtPct(state.p2Real, 1)}`;
    popBadge.textContent = `Δ = ${fmtSignedPP(state.deltaReal, 1)} (${fmtPct(state.p1Real, 1)} vs ${fmtPct(state.p2Real, 1)})`;
  }
}

function updateControlsState() {
  document.getElementById('btn-draw').textContent = `🗳️ 1. Encuestar (${state.n1} y ${state.n2})`;
  const btnVerify = document.getElementById('btn-verify');
  const hasUnverified = state.currentSample && !state.currentSample.verified;
  btnVerify.disabled = !hasUnverified;
  btnVerify.classList.toggle('pulse', Boolean(hasUnverified));
}

function updateSampleStatsStrip() {
  const s = state.currentSample;
  const badge = document.getElementById('verdict-badge');
  const tieBadge = document.getElementById('tie-badge');
  const warnPill = document.getElementById('normality-warn');
  const statusP = document.getElementById('current-sample-status');
  const titleH2 = document.getElementById('current-sample-title');
  const subFormula = document.getElementById('formula-substituted-text');
  const conclBox = document.getElementById('conclusion-box');
  const conclText = document.getElementById('conclusion-text');

  if (!s) {
    titleH2.textContent = 'Ficha de la Encuesta Comparativa';
    statusP.textContent = 'Extrae dos muestras aleatorias independientes para estimar p1 − p2 y evaluar empate técnico.';
    badge.className = 'verdict-badge hidden';
    tieBadge.className = 'tie-pill hidden';
    warnPill.className = 'warn-pill hidden';
    ['st-p1', 'st-p2', 'st-diff', 'st-se', 'st-crit-margin', 'st-ci'].forEach((id) => {
      document.getElementById(id).textContent = '—';
    });
    subFormula.textContent = 'Extrae una encuesta para ver la sustitución numérica exacta.';
    conclBox.className = 'conclusion-box';
    conclText.innerHTML = 'Aún no se ha levantado ninguna encuesta. Pulsa <strong>«1. Encuestar»</strong> para entrevistar a dos muestras independientes del censo electoral y evaluar si hay empate técnico.';
    return;
  }

  document.getElementById('st-p1').textContent = `${fmtPct(s.p1, 1)} (${s.x1}/${s.n1})`;
  document.getElementById('st-p2').textContent = `${fmtPct(s.p2, 1)} (${s.x2}/${s.n2})`;
  document.getElementById('st-diff').textContent = fmtSignedPP(s.diff, 1);
  document.getElementById('st-se').textContent = `${fmt(s.se, 4)} (${fmt(s.se * 100, 1)} pp)`;
  document.getElementById('st-crit-margin').textContent = `Z*=${fmt(s.zCrit, 3)} · ±${fmt(s.margin * 100, 1)} pp`;
  document.getElementById('st-ci').textContent = `[${fmtSignedPP(s.lower, 1)} , ${fmtSignedPP(s.upper, 1)}]`;

  if (!s.normalOk) {
    warnPill.className = 'warn-pill';
    warnPill.textContent = '⚠️ Algún np o nq < 5';
  } else {
    warnPill.className = 'warn-pill hidden';
  }

  if (s.isTie) {
    tieBadge.className = 'tie-pill tie-yes';
    tieBadge.textContent = '⚖️ Empate técnico (0 dentro)';
  } else if (s.lower > 0) {
    tieBadge.className = 'tie-pill tie-c1';
    tieBadge.textContent = '📈 Lidera Sofía Morales';
  } else {
    tieBadge.className = 'tie-pill tie-c2';
    tieBadge.textContent = '📈 Lidera Carlos Mendoza';
  }

  const f3 = (v) => fmt(v, 3).replace(',', '{,}');
  const f4 = (v) => fmt(v, 4).replace(',', '{,}');
  const f1 = (v) => fmt(v, 1).replace(',', '{,}');
  const texSub =
    `\\hat{\\Delta} = ${f3(s.p1)} - ${f3(s.p2)} = ${f3(s.diff)}` +
    `\\;\\longrightarrow\\; EE = \\sqrt{\\frac{${f3(s.p1)}\\cdot${f3(s.q1)}}{${s.n1}}+\\frac{${f3(s.p2)}\\cdot${f3(s.q2)}}{${s.n2}}} = ${f4(s.se)}` +
    `\\;\\longrightarrow\\; E = ${f3(s.zCrit)}\\cdot${f4(s.se)} = \\pm ${f1(s.margin * 100)}\\text{ pp}` +
    `\\;\\longrightarrow\\; [${f1(s.lower * 100)}\\text{ pp},\\; ${f1(s.upper * 100)}\\text{ pp}]`;
  renderTexInto(subFormula, texSub, false);

  const confPct = Math.round(s.confLevel * 100);
  const lowStr = fmtSignedPP(s.lower, 1);
  const highStr = fmtSignedPP(s.upper, 1);

  const tieExplain = s.isTie
    ? `Como el <strong>0 pp está dentro del intervalo</strong>, existe <strong>empate técnico</strong> al ${confPct} % de confianza: la diferencia observada (${fmtSignedPP(s.diff, 1)}) cae dentro del margen de error (± ${fmt(s.margin * 100, 1)} pp).`
    : s.lower > 0
      ? `Como todo el intervalo es <strong>positivo (no incluye al 0)</strong>, hay evidencia estadística al ${confPct} % de confianza de que <strong>Sofía Morales lidera</strong> la intención de voto sobre Carlos Mendoza.`
      : `Como todo el intervalo es <strong>negativo (no incluye al 0)</strong>, hay evidencia estadística al ${confPct} % de confianza de que <strong>Carlos Mendoza lidera</strong> la intención de voto sobre Sofía Morales.`;

  if (!s.verified) {
    titleH2.textContent = `Encuesta en curso (n1 = ${s.n1}, n2 = ${s.n2})`;
    statusP.textContent = `IC ${confPct} %: [${lowStr} , ${highStr}] · Margen: ± ${fmt(s.margin * 100, 1)} pp`;
    badge.className = 'verdict-badge verdict-pending';
    badge.textContent = '⏳ Sin verificar';
    conclBox.className = 'conclusion-box';
    conclText.innerHTML =
      `<strong>Conclusión de la encuesta:</strong> Con un <strong>${confPct} % de confianza</strong>, la diferencia real \\(p_1 - p_2\\) se estima entre <strong>${lowStr}</strong> y <strong>${highStr}</strong>. ${tieExplain}`;
  } else {
    titleH2.textContent = `Encuesta #${s.expNumber} (n1 = ${s.n1}, n2 = ${s.n2})`;
    statusP.textContent = `IC ${confPct} %: [${lowStr} , ${highStr}] · Δ real = ${fmtSignedPP(state.deltaReal, 1)}`;
    if (s.hit === 1) {
      badge.className = 'verdict-badge verdict-hit';
      badge.textContent = '✅ Cuenta = 1 (Δ dentro)';
      conclBox.className = 'conclusion-box is-hit';
      conclText.innerHTML =
        `<strong>Verificado (Acierto = 1):</strong> El intervalo <strong>[${lowStr} , ${highStr}]</strong> sí capturó la ventaja real del censo (<strong>Δ = ${fmtSignedPP(state.deltaReal, 1)}</strong>). ${tieExplain}`;
    } else {
      badge.className = 'verdict-badge verdict-miss';
      badge.textContent = '❌ Cuenta = 0 (Error Tipo I)';
      conclBox.className = 'conclusion-box is-miss';
      conclText.innerHTML =
        `<strong>Verificado (Fuera = 0 · Error Tipo I):</strong> El intervalo <strong>[${lowStr} , ${highStr}]</strong> no capturó la ventaja real del censo (<strong>Δ = ${fmtSignedPP(state.deltaReal, 1)}</strong>). ${tieExplain}`;
    }
  }
  if (window.renderMathInElement) {
    window.renderMathInElement(conclBox, {
      delimiters: [
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  }
}

/* =========================================================
   DOS COLUMNAS DE VOTANTES ENCUESTADOS (SOFÍA vs CARLOS)
   ========================================================= */

function renderDualVotersGrid() {
  const wrap = document.getElementById('dual-voters-wrap');
  const title = document.getElementById('voters-title');
  const pill = document.getElementById('voters-tally-pill');
  const s = state.currentSample;

  if (!s) {
    title.textContent = `Dos Muestras Independientes (${state.n1} y ${state.n2})`;
    pill.textContent = 'Sofía vs Carlos';
    wrap.innerHTML = `<div class="empty-state">Sin ciudadanos encuestados aún</div>`;
    return;
  }

  title.textContent = s.verified
    ? `Encuesta #${s.expNumber} (${fmtInt(s.n1 + s.n2)} entrevistas)`
    : `Encuesta actual (${fmtInt(s.n1 + s.n2)} entrevistas)`;
  pill.textContent = `p̂1=${fmtPct(s.p1, 1)} · p̂2=${fmtPct(s.p2, 1)}`;

  const MAX_SHOW = 60;
  const renderCol = (voters, yesCount, phat, cls, name) => {
    const items = voters.slice(0, MAX_SHOW).map((v) => `
      <div class="voter-chip ${v.vote === 1 ? 'yes' : ''}" title="${v.id}: ${v.vote === 1 ? 'SÍ' : 'NO'}">
        <span class="voter-id">${v.id}</span>
        <span class="voter-ans">${v.vote === 1 ? '✓ SÍ' : '✕ NO'}</span>
      </div>`).join('');
    const extra = voters.length > MAX_SHOW
      ? `<div class="voters-overflow-note">Mostrando ${MAX_SHOW} de ${fmtInt(voters.length)} · Sí: ${fmtInt(yesCount)}</div>`
      : '';
    return `
      <div class="cand-col ${cls}">
        <div class="cand-head">
          <span>${name} (n=${fmtInt(voters.length)})</span>
          <span>Sí: ${fmtInt(yesCount)} (${fmtPct(phat, 1)})</span>
        </div>
        <div class="mini-split-bar">
          <div class="split-yes" style="width:${(phat * 100).toFixed(1)}%"></div>
        </div>
        <div class="voters-mini-grid">${items}${extra}</div>
      </div>`;
  };

  wrap.innerHTML =
    renderCol(s.voters1, s.x1, s.p1, 'cand-col-1', 'Sofía Morales') +
    renderCol(s.voters2, s.x2, s.p2, 'cand-col-2', 'Carlos Mendoza');
}

/* =========================================================
   SVG 1: INTERVALO ACTUAL PARA Δ = p1 − p2 (EN PP)
   ========================================================= */

function renderCurrentIntervalSVG() {
  const svg = document.getElementById('svg-current-ci');
  const W = 860, H = 215;
  const padL = 55, padR = 55, plotW = W - padL - padR;
  const s = state.currentSample;

  if (!s) {
    svg.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
      <line x1="${padL}" y1="138" x2="${W - padR}" y2="138" stroke="#CBD5E1" stroke-width="2"/>
      ${[-40, -20, 0, 20, 40].map((v) => {
        const x = padL + ((v + 40) / 80) * plotW;
        return `
          <line x1="${x}" y1="133" x2="${x}" y2="143" stroke="#94A3B8" stroke-width="1.5"/>
          <text x="${x}" y="161" text-anchor="middle" font-size="12" fill="#64748B">${v > 0 ? '+' + v : v} pp</text>`;
      }).join('')}
      <text x="${W / 2}" y="88" text-anchor="middle" font-size="15" font-weight="700" fill="#64748B">
        Diferencia p1 − p2 (puntos porcentuales) · Pulsa «1. Encuestar»
      </text>`;
    return;
  }

  let minX = -0.50, maxX = 0.50;
  if (state.zoomMode) {
    const anchor = s.verified ? state.deltaReal : s.diff;
    let halfSpan = Math.max(
      0.16,
      Math.abs(s.lower - anchor) + 0.04,
      Math.abs(s.upper - anchor) + 0.04,
      Math.abs(0 - anchor) + 0.04
    );
    if (s.verified) {
      state.experiments.forEach((e) => {
        halfSpan = Math.max(halfSpan, Math.abs(e.lower - anchor) + 0.04, Math.abs(e.upper - anchor) + 0.04);
      });
    }
    halfSpan = Math.min(0.65, Math.ceil(halfSpan * 20) / 20);
    minX = anchor - halfSpan;
    maxX = anchor + halfSpan;
  }

  const xScale = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;
  const rangePP = (maxX - minX) * 100;
  const stepPP = rangePP <= 25 ? 2 : rangePP <= 55 ? 5 : 10;
  const firstTick = Math.ceil((minX * 100) / stepPP) * stepPP;

  let ticksHTML = '';
  for (let vp = firstTick; vp <= maxX * 100 + 0.001; vp += stepPP) {
    const tx = xScale(vp / 100);
    ticksHTML += `
      <line x1="${tx}" y1="158" x2="${tx}" y2="165" stroke="#94A3B8" stroke-width="1.4"/>
      <text x="${tx}" y="182" text-anchor="middle" font-size="11.5" fill="#64748B">${vp > 0 ? '+' + vp : vp}</text>`;
  }

  const xLow = xScale(Math.max(minX, s.lower));
  const xHigh = xScale(Math.min(maxX, s.upper));
  const xDiff = xScale(s.diff);
  const xZero = xScale(0);

  let ciColor = '#0F766E', ciFill = '#E6F7F5';
  if (s.verified) {
    ciColor = s.hit === 1 ? '#059669' : '#DC2626';
    ciFill = s.hit === 1 ? '#E6F8F0' : '#FEECEC';
  }

  const zeroLineHTML = (0 >= minX && 0 <= maxX) ? `
    <line x1="${xZero}" y1="36" x2="${xZero}" y2="160" stroke="#B45309" stroke-width="2.2" stroke-dasharray="3,3"/>
    <text x="${xZero}" y="47" text-anchor="middle" font-size="11" font-weight="800" fill="#B45309">0 (Empate técnico)</text>
  ` : '';

  let deltaHTML = '';
  if (s.verified) {
    const xD = xScale(state.deltaReal);
    deltaHTML = `
      <line x1="${xD}" y1="22" x2="${xD}" y2="160" stroke="#1E40AF" stroke-width="3" stroke-dasharray="6,4"/>
      <rect x="${xD - 66}" y="5" width="132" height="23" rx="11" fill="#1E40AF"/>
      <text x="${xD}" y="20" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">
        Δ real = ${fmtSignedPP(state.deltaReal, 1)}
      </text>`;
  } else {
    deltaHTML = `
      <rect x="${W / 2 - 78}" y="6" width="156" height="23" rx="11" fill="#FEF3C7" stroke="#F59E0B"/>
      <text x="${W / 2}" y="21" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">
        🔒 Δ real oculta
      </text>`;
  }

  const showArmLabels = (xHigh - xLow) > 130;

  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <rect x="${xLow}" y="56" width="${Math.max(2, xHigh - xLow)}" height="64" rx="8" fill="${ciFill}" opacity="0.9"/>

    ${zeroLineHTML}

    <line x1="${padL}" y1="158" x2="${W - padR}" y2="158" stroke="#94A3B8" stroke-width="1.8"/>
    ${ticksHTML}
    <text x="${W / 2}" y="203" text-anchor="middle" font-size="12" font-weight="700" fill="#64748B">
      ← Lidera Carlos Mendoza (pp)  ·  Diferencia p1 − p2  ·  Lidera Sofía Morales (pp) →
    </text>

    ${showArmLabels ? `
      <text x="${(xLow + xDiff) / 2}" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="${ciColor}">−E (${fmt(s.margin * 100, 1)} pp)</text>
      <text x="${(xDiff + xHigh) / 2}" y="66" text-anchor="middle" font-size="11" font-weight="700" fill="${ciColor}">+E (${fmt(s.margin * 100, 1)} pp)</text>
    ` : ''}

    <line x1="${xLow}" y1="90" x2="${xHigh}" y2="90" stroke="${ciColor}" stroke-width="6" stroke-linecap="round"/>
    <line x1="${xLow}" y1="76" x2="${xLow}" y2="104" stroke="${ciColor}" stroke-width="4" stroke-linecap="round"/>
    <line x1="${xHigh}" y1="76" x2="${xHigh}" y2="104" stroke="${ciColor}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="${xDiff}" cy="90" r="7.5" fill="#FFFFFF" stroke="${ciColor}" stroke-width="4"/>

    <text x="${xLow}" y="124" text-anchor="middle" font-size="11.5" font-weight="700" fill="${ciColor}">${fmtSignedPP(s.lower, 1)}</text>
    <text x="${xDiff}" y="142" text-anchor="middle" font-size="12" font-weight="800" fill="#0F172A">Δ̂ = ${fmtSignedPP(s.diff, 1)}</text>
    <text x="${xHigh}" y="124" text-anchor="middle" font-size="11.5" font-weight="700" fill="${ciColor}">${fmtSignedPP(s.upper, 1)}</text>

    ${deltaHTML}
  `;
}

/* =========================================================
   SVG 2: HISTORIAL DE ENCUESTAS
   ========================================================= */

function renderHistorySVG() {
  const svg = document.getElementById('svg-history');
  const exps = state.experiments;
  const W = 500;

  if (exps.length === 0) {
    svg.setAttribute('viewBox', `0 0 ${W} 210`);
    svg.innerHTML = `
      <rect x="0" y="0" width="${W}" height="210" fill="#FAFBFD"/>
      <text x="${W / 2}" y="110" text-anchor="middle" font-size="13.5" font-weight="700" fill="#94A3B8">
        Sin encuestas verificadas aún
      </text>`;
    return;
  }

  const rowH = 30, topPad = 36, botPad = 24;
  const H = Math.max(210, topPad + exps.length * rowH + botPad);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const padL = 54, padR = 54, plotW = W - padL - padR;
  let halfSpan = 0.22;
  exps.forEach((e) => {
    halfSpan = Math.max(halfSpan, Math.abs(e.lower - state.deltaReal) + 0.04, Math.abs(e.upper - state.deltaReal) + 0.04);
  });
  halfSpan = Math.min(0.65, halfSpan);
  const minX = state.deltaReal - halfSpan;
  const maxX = state.deltaReal + halfSpan;
  const xScale = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;
  const xD = xScale(state.deltaReal);

  const rowsHTML = exps.map((e, idx) => {
    const y = topPad + idx * rowH + rowH / 2;
    const x1 = xScale(Math.max(minX, e.lower));
    const x2 = xScale(Math.min(maxX, e.upper));
    const xm = xScale(e.diff);
    const isSel = state.selectedExpId === e.expNumber;
    const col = e.hit === 1 ? '#059669' : '#DC2626';
    const bg = e.hit === 1 ? '#E6F8F0' : '#FEECEC';
    return `
      <g class="hist-row-clickable" data-exp="${e.expNumber}">
        <rect class="row-bg" x="4" y="${y - rowH / 2 + 2}" width="${W - 8}" height="${rowH - 4}" rx="7"
              fill="${isSel ? '#E6F7F5' : 'transparent'}" stroke="${isSel ? '#0F766E' : 'transparent'}" stroke-width="1.2"/>
        <text x="27" y="${y + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#475569">#${e.expNumber}</text>
        <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="${x1}" y1="${y - 5}" x2="${x1}" y2="${y + 5}" stroke="${col}" stroke-width="2.1"/>
        <line x1="${x2}" y1="${y - 5}" x2="${x2}" y2="${y + 5}" stroke="${col}" stroke-width="2.1"/>
        <circle cx="${xm}" cy="${y}" r="4" fill="#FFFFFF" stroke="${col}" stroke-width="2.4"/>
        <rect x="${W - 49}" y="${y - 10}" width="38" height="20" rx="10" fill="${bg}" stroke="${col}" stroke-width="1"/>
        <text x="${W - 30}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="${col}">${e.hit}</text>
      </g>`;
  }).join('');

  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <text x="27" y="21" text-anchor="middle" font-size="11" font-weight="700" fill="#64748B">Enc.</text>
    <text x="${W - 30}" y="21" text-anchor="middle" font-size="11" font-weight="700" fill="#64748B">Cuenta</text>
    ${rowsHTML}
    <line x1="${xD}" y1="26" x2="${xD}" y2="${H - 14}" stroke="#1E40AF" stroke-width="2.2" stroke-dasharray="5,4"/>
    <rect x="${xD - 56}" y="4" width="112" height="20" rx="10" fill="#1E40AF"/>
    <text x="${xD}" y="18" text-anchor="middle" font-size="10.8" font-weight="700" fill="#FFFFFF">Δ = ${fmtSignedPP(state.deltaReal, 1)}</text>
  `;

  svg.querySelectorAll('.hist-row-clickable').forEach((g) => {
    g.addEventListener('click', () => {
      const id = Number(g.getAttribute('data-exp'));
      const found = state.experiments.find((x) => x.expNumber === id);
      if (found) {
        state.selectedExpId = id;
        state.currentSample = found;
        updateAllViews();
      }
    });
  });
}

/* =========================================================
   SVG 3 (VISTA 2): DISTRIBUCIÓN NORMAL Z (WALPOLE 1 − α/2)
   ========================================================= */

function renderBellSVG() {
  const svg = document.getElementById('svg-bell');
  const W = 860, H = 340;
  const padL = 55, padR = 55, baseY = 265, topY = 48;
  const plotW = W - padL - padR, plotH = baseY - topY;

  const conf = state.bellConf;
  const alpha = 1 - conf;
  const halfAlpha = alpha / 2;
  const zCrit = normalInv(1 - halfAlpha);

  const maxZ = 3.8;
  const xScale = (z) => padL + ((z + maxZ) / (2 * maxZ)) * plotW;
  const yMaxPDF = normalPDF(0);
  const yScale = (z) => baseY - (normalPDF(z) / yMaxPDF) * plotH;

  function areaPath(a, b, steps = 85) {
    let d = `M ${xScale(a).toFixed(1)} ${baseY}`;
    for (let i = 0; i <= steps; i++) {
      const z = a + ((b - a) * i) / steps;
      d += ` L ${xScale(z).toFixed(1)} ${yScale(z).toFixed(1)}`;
    }
    return d + ` L ${xScale(b).toFixed(1)} ${baseY} Z`;
  }

  let curvePath = '';
  for (let i = 0; i <= 150; i++) {
    const z = -maxZ + (2 * maxZ * i) / 150;
    curvePath += (i === 0 ? 'M ' : ' L ') + `${xScale(z).toFixed(1)} ${yScale(z).toFixed(1)}`;
  }

  const xCritL = xScale(-zCrit), xCritR = xScale(zCrit), xZero = xScale(0);
  const isWalpole = state.bellFocus === 'cum';
  let centerFill = 'rgba(5, 150, 105, 0.22)', leftTailFill = 'rgba(220, 38, 38, 0.34)', rightTailFill = 'rgba(220, 38, 38, 0.34)';
  let helperBanner = '';

  if (state.bellFocus === 'both') {
    helperBanner = `α = ${fmt(alpha * 100, 0)} %  →  α/2 = ${fmt(halfAlpha * 100, 1)} % (izq.) + ${fmt(halfAlpha * 100, 1)} % (der.)  →  Z* = ± ${fmt(zCrit, 3)}`;
  } else if (state.bellFocus === 'upper') {
    centerFill = leftTailFill = 'rgba(148, 163, 184, 0.14)';
    rightTailFill = 'rgba(220, 38, 38, 0.56)';
    helperBanner = `Cola derecha: P(Z > Z*) = α/2 = ${fmt(halfAlpha, 4)}  →  Z* = ${fmt(zCrit, 3)}`;
  } else {
    centerFill = leftTailFill = 'rgba(30, 64, 175, 0.26)';
    rightTailFill = 'rgba(220, 38, 38, 0.22)';
    helperBanner = `Tabla Walpole (cola izq.): P(Z ≤ Z*) = 1 − α/2 = ${fmt(1 - halfAlpha, 4)} (${fmt((1 - halfAlpha) * 100, 1)} %)  →  Z* = ${fmt(zCrit, 3)}`;
  }

  let samplePinHTML = '';
  if (state.showSampleOnBell && state.deltaUnlocked && state.currentSample && state.currentSample.verified) {
    const zObs = state.currentSample.zObs;
    const clampedZ = Math.max(-maxZ + 0.12, Math.min(maxZ - 0.12, zObs));
    const px = xScale(clampedZ);
    const pinCol = Math.abs(zObs) <= zCrit ? '#059669' : '#DC2626';
    samplePinHTML = `
      <line x1="${px}" y1="74" x2="${px}" y2="${baseY}" stroke="${pinCol}" stroke-width="2.6"/>
      <circle cx="${px}" cy="${baseY}" r="6" fill="${pinCol}" stroke="#FFF" stroke-width="2"/>
      <rect x="${px - 58}" y="48" width="116" height="24" rx="12" fill="${pinCol}"/>
      <text x="${px}" y="64" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">Z obs = ${fmt(zObs, 2)}</text>`;
  }

  document.getElementById('vc-conf-title').textContent = `1 − α = ${Math.round(conf * 100)} %`;
  document.getElementById('vc-alpha-title').textContent = `α = ${fmt(alpha * 100, 0)} % → ${fmt(halfAlpha * 100, 1)} % + ${fmt(halfAlpha * 100, 1)} %`;
  document.getElementById('vc-crit-title').textContent = `Z* = ± ${fmt(zCrit, 3)}`;
  document.getElementById('vc-crit-desc').textContent = `Buscar en Walpole: 1 − α/2 = ${fmt(1 - halfAlpha, 4)} (cola der. ${fmt(halfAlpha, 4)})`;

  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <rect x="35" y="10" width="${W - 70}" height="28" rx="14" fill="#E6F7F5"/>
    <text x="${W / 2}" y="28" text-anchor="middle" font-size="12.5" font-weight="700" fill="#115E59">${helperBanner}</text>

    <path d="${areaPath(-maxZ, -zCrit, 45)}" fill="${leftTailFill}"/>
    <path d="${areaPath(-zCrit, zCrit, 95)}" fill="${centerFill}"/>
    <path d="${areaPath(zCrit, maxZ, 45)}" fill="${rightTailFill}"/>
    <path d="${curvePath}" fill="none" stroke="#0F172A" stroke-width="2.6"/>

    <line x1="${xCritL}" y1="${yScale(-zCrit)}" x2="${xCritL}" y2="${baseY}" stroke="#0F766E" stroke-width="2.4" stroke-dasharray="5,4"/>
    <line x1="${xCritR}" y1="${yScale(zCrit)}" x2="${xCritR}" y2="${baseY}" stroke="#0F766E" stroke-width="2.4" stroke-dasharray="5,4"/>
    <line x1="${xZero}" y1="${topY}" x2="${xZero}" y2="${baseY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3,4"/>
    <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#475569" stroke-width="1.8"/>

    <text x="${xZero}" y="175" text-anchor="middle" font-size="18" font-weight="800" fill="${isWalpole ? '#1E40AF' : '#059669'}">
      ${isWalpole ? `Área izq. = ${fmt((1 - halfAlpha) * 100, 1)} %` : `${Math.round(conf * 100)} % central`}
    </text>
    <text x="${xZero}" y="196" text-anchor="middle" font-size="12.5" font-weight="700" fill="${isWalpole ? '#1E40AF' : '#059669'}">
      ${isWalpole ? `Walpole: 1 − α/2 = ${fmt(1 - halfAlpha, 4)}` : `(1 − α = ${fmt(conf, 2)})`}
    </text>

    <text x="${Math.max(105, xCritL - 54)}" y="232" text-anchor="middle" font-size="12.5" font-weight="700" fill="${isWalpole ? '#1E40AF' : '#DC2626'}">
      ${isWalpole ? 'Incluida en 1−α/2' : `α/2 = ${fmt(halfAlpha * 100, 1)} %`}
    </text>
    <text x="${Math.max(105, xCritL - 54)}" y="248" text-anchor="middle" font-size="11.5" fill="${isWalpole ? '#1E40AF' : '#DC2626'}">(${fmt(halfAlpha, 4)})</text>

    <text x="${Math.min(W - 95, xCritR + 54)}" y="232" text-anchor="middle" font-size="13" font-weight="700" fill="#DC2626">α/2 = ${fmt(halfAlpha * 100, 1)} %</text>
    <text x="${Math.min(W - 95, xCritR + 54)}" y="248" text-anchor="middle" font-size="11.5" fill="#DC2626">(${fmt(halfAlpha, 4)})</text>

    <rect x="${xCritL - 46}" y="${baseY + 8}" width="92" height="24" rx="6" fill="#0F766E"/>
    <text x="${xCritL}" y="${baseY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#FFFFFF">−Z* = −${fmt(zCrit, 3)}</text>
    <text x="${xZero}" y="${baseY + 23}" text-anchor="middle" font-size="13" font-weight="700" fill="#475569">0</text>
    <rect x="${xCritR - 46}" y="${baseY + 8}" width="92" height="24" rx="6" fill="#0F766E"/>
    <text x="${xCritR}" y="${baseY + 24}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#FFFFFF">+Z* = +${fmt(zCrit, 3)}</text>

    <text x="${W / 2}" y="320" text-anchor="middle" font-size="12" fill="#64748B">Distribución Normal Estándar Z ~ N(0, 1)</text>
    ${samplePinHTML}
  `;
}

/* =========================================================
   SVG 4 (VISTA 3): ESQUEMA VISUAL DE LOS 3 CASOS RESPECTO AL 0
   ========================================================= */

function renderThreeCasesSVG() {
  const svg = document.getElementById('svg-three-cases');
  if (!svg) return;
  const W = 540, H = 190;
  const xZero = W / 2;
  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <line x1="${xZero}" y1="22" x2="${xZero}" y2="170" stroke="#B45309" stroke-width="2.4" stroke-dasharray="5,4"/>
    <text x="${xZero}" y="16" text-anchor="middle" font-size="11.5" font-weight="800" fill="#B45309">0 pp (Empate)</text>

    <!-- Caso 1: Positivo -->
    <line x1="305" y1="54" x2="465" y2="54" stroke="#0F766E" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="385" cy="54" r="6" fill="#FFF" stroke="#0F766E" stroke-width="3"/>
    <text x="20" y="58" font-size="11.5" font-weight="700" fill="#0F766E">1. [+2, +11 pp] → Lidera Sofía</text>

    <!-- Caso 2: Empate técnico -->
    <line x1="195" y1="102" x2="355" y2="102" stroke="#D97706" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="275" cy="102" r="6" fill="#FFF" stroke="#D97706" stroke-width="3"/>
    <text x="20" y="106" font-size="11.5" font-weight="700" fill="#B45309">2. [−4, +6 pp] → Empate técnico</text>

    <!-- Caso 3: Negativo -->
    <line x1="85" y1="148" x2="235" y2="148" stroke="#4338CA" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="160" cy="148" r="6" fill="#FFF" stroke="#4338CA" stroke-width="3"/>
    <text x="300" y="152" font-size="11.5" font-weight="700" fill="#4338CA">3. [−12, −2 pp] → Lidera Carlos</text>
  `;
}

/* =========================================================
   VISTA 4: TAMAÑO IDEAL POR CANDIDATO (n1 = n2 = n)
   ========================================================= */

function renderSampleSizeView() {
  const eqBox = document.getElementById('size-equation-box');
  const svg = document.getElementById('svg-sample-size');
  const btnApply = document.getElementById('btn-apply-ideal-n');
  const pqHint = document.getElementById('size-pq-hint');
  if (!eqBox || !svg) return;

  const conf = state.sizeConf;
  const p1 = Math.max(0.05, Math.min(0.95, state.sizeP1 || 0.50));
  const p2 = Math.max(0.05, Math.min(0.95, state.sizeP2 || 0.50));
  const varSum = p1 * (1 - p1) + p2 * (1 - p2);
  const E = Math.max(0.01, Math.min(0.25, (state.sizeEPct || 3) / 100));

  const z = textbookZ(conf);
  const rawN = (z * z * varSum) / (E * E);
  const idealN = Math.max(15, Math.ceil(rawN));
  state.idealN = idealN;

  if (btnApply) btnApply.textContent = `🎯 Encuestar con n = ${fmtInt(idealN)} c/u`;
  if (pqHint) {
    const isMax = Math.abs(p1 - 0.5) < 0.005 && Math.abs(p2 - 0.5) < 0.005;
    pqHint.textContent = `p1q1 + p2q2 = ${fmt(varSum, 4)}${isMax ? ' (máximo conservador)' : ''}`;
  }

  const fz = fmt(z, z === 1.96 ? 2 : 3).replace(',', '{,}');
  const fp1 = fmt(p1, 2).replace(',', '{,}');
  const fq1 = fmt(1 - p1, 2).replace(',', '{,}');
  const fp2 = fmt(p2, 2).replace(',', '{,}');
  const fq2 = fmt(1 - p2, 2).replace(',', '{,}');
  const fe = fmt(E, E * 100 % 1 === 0 ? 2 : 3).replace(',', '{,}');
  const fraw = fmt(rawN, 2).replace(',', '{,}');

  const tex =
    `n \\ge \\frac{Z_{1-\\alpha/2}^2\\,[p_1(1-p_1) + p_2(1-p_2)]}{E^2} = ` +
    `\\frac{${fz}^2\\,[(${fp1})(${fq1}) + (${fp2})(${fq2})]}{(${fe})^2} = ${fraw}` +
    `\\;\\Longrightarrow\\; \\mathbf{n_1 = n_2 = ${fmtInt(idealN)}}\\;(\\text{total } ${fmtInt(2 * idealN)})`;
  renderTexInto(eqBox, tex, true);

  const W = 860, H = 245;
  const padL = 62, padR = 45, topY = 26, baseY = 200;
  const plotW = W - padL - padR, plotH = baseY - topY;

  const minN = 30;
  const maxN = Math.max(800, Math.ceil((idealN * 1.35) / 200) * 200);
  const errPctAt = (nv) => z * Math.sqrt(varSum / nv) * 100;
  const targetEPct = E * 100;
  const maxErrPct = Math.max(errPctAt(minN) * 1.05, targetEPct * 1.6, 20);

  const xScale = (nv) => padL + ((nv - minN) / (maxN - minN)) * plotW;
  const yScale = (ev) => baseY - (Math.min(maxErrPct, ev) / maxErrPct) * plotH;

  let curveD = '';
  for (let i = 0; i <= 120; i++) {
    const nv = minN + ((maxN - minN) * i) / 120;
    curveD += (i === 0 ? 'M ' : ' L ') + `${xScale(nv).toFixed(1)} ${yScale(errPctAt(nv)).toFixed(1)}`;
  }

  const yTargetE = yScale(targetEPct);
  const xIdeal = xScale(Math.min(maxN, idealN));
  const yIdeal = yScale(errPctAt(idealN));
  const x60 = xScale(60), e60 = errPctAt(60), y60 = yScale(e60);

  let ticksX = '';
  const stepN = maxN <= 1000 ? 200 : maxN <= 3000 ? 500 : 1000;
  for (let nv = stepN; nv <= maxN; nv += stepN) {
    const tx = xScale(nv);
    ticksX += `<line x1="${tx}" y1="${baseY}" x2="${tx}" y2="${baseY + 5}" stroke="#64748B" stroke-width="1.3"/>
               <text x="${tx}" y="${baseY + 20}" text-anchor="middle" font-size="11.5" fill="#475569">${nv}</text>`;
  }

  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <line x1="${padL}" y1="${yTargetE}" x2="${W - padR}" y2="${yTargetE}" stroke="#059669" stroke-width="2" stroke-dasharray="6,4"/>
    <text x="${W - padR - 6}" y="${yTargetE - 7}" text-anchor="end" font-size="12" font-weight="700" fill="#059669">Meta E = ± ${fmt(targetEPct, targetEPct % 1 === 0 ? 0 : 1)} pp</text>
    <path d="${curveD}" fill="none" stroke="#1E40AF" stroke-width="3"/>

    <line x1="${x60}" y1="${y60}" x2="${x60}" y2="${baseY}" stroke="#D97706" stroke-width="1.8" stroke-dasharray="4,3"/>
    <circle cx="${x60}" cy="${y60}" r="5.5" fill="#D97706" stroke="#FFF" stroke-width="2"/>
    <text x="${x60 + 8}" y="${Math.max(22, y60 - 6)}" font-size="11.5" font-weight="700" fill="#B45309">n=60 (±${fmt(e60, 1)} pp)</text>

    <line x1="${xIdeal}" y1="${yIdeal}" x2="${xIdeal}" y2="${baseY}" stroke="#0F766E" stroke-width="2.4" stroke-dasharray="5,3"/>
    <circle cx="${xIdeal}" cy="${yIdeal}" r="6.5" fill="#0F766E" stroke="#FFF" stroke-width="2"/>
    <rect x="${Math.min(W - padR - 134, Math.max(padL + 4, xIdeal - 67))}" y="${Math.max(8, yIdeal - 34)}" width="134" height="24" rx="12" fill="#0F766E"/>
    <text x="${Math.min(W - padR - 67, Math.max(padL + 71, xIdeal))}" y="${Math.max(24, yIdeal - 18)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">Ideal: n = ${fmtInt(idealN)}</text>

    <line x1="${padL}" y1="${topY}" x2="${padL}" y2="${baseY}" stroke="#64748B" stroke-width="1.6"/>
    <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#64748B" stroke-width="1.6"/>
    ${ticksX}
    <text x="${W / 2}" y="237" text-anchor="middle" font-size="12" font-weight="700" fill="#64748B">Tamaño de muestra por candidato (n1 = n2 = n)</text>
    <text x="18" y="${(topY + baseY) / 2}" transform="rotate(-90 18 ${(topY + baseY) / 2})" text-anchor="middle" font-size="12" font-weight="700" fill="#64748B">Margen ±E (pp)</text>
  `;
}

/* =========================================================
   SVG 5 (VISTA 5): CENSO REAL DE AMBOS CANDIDATOS
   ========================================================= */

function renderPopulationSVG() {
  const svg = document.getElementById('svg-population');
  const W = 860, H = 310;

  if (!state.deltaUnlocked) {
    svg.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
      <rect x="190" y="70" width="480" height="170" rx="18" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2" stroke-dasharray="7,5"/>
      <text x="${W / 2}" y="130" text-anchor="middle" font-size="23" font-weight="800" fill="#92400E">🔒 Censo Electoral Sellado</text>
      <text x="${W / 2}" y="164" text-anchor="middle" font-size="14" font-weight="600" fill="#92400E">Las intenciones reales p1, p2 y la ventaja Δ = p1 − p2 están ocultas.</text>
      <text x="${W / 2}" y="190" text-anchor="middle" font-size="13" fill="#B45309">Verifica al menos una encuesta en la pestaña 1 para abrir las urnas.</text>`;
    return;
  }

  const barX = 185, barW = 590, barH = 38;
  const w1 = state.p1Real * barW;
  const w2 = state.p2Real * barW;

  let m1 = '', m2 = '';
  if (state.currentSample) {
    const sx1 = barX + state.currentSample.p1 * barW;
    const sx2 = barX + state.currentSample.p2 * barW;
    m1 = `<line x1="${sx1}" y1="74" x2="${sx1}" y2="128" stroke="#D97706" stroke-width="3.5"/>
          <circle cx="${sx1}" cy="74" r="5" fill="#D97706" stroke="#FFF" stroke-width="1.6"/>
          <text x="${sx1}" y="64" text-anchor="middle" font-size="11.5" font-weight="700" fill="#B45309">p̂1 = ${fmtPct(state.currentSample.p1, 1)}</text>`;
    m2 = `<line x1="${sx2}" y1="164" x2="${sx2}" y2="218" stroke="#D97706" stroke-width="3.5"/>
          <circle cx="${sx2}" cy="164" r="5" fill="#D97706" stroke="#FFF" stroke-width="1.6"/>
          <text x="${sx2}" y="154" text-anchor="middle" font-size="11.5" font-weight="700" fill="#B45309">p̂2 = ${fmtPct(state.currentSample.p2, 1)}</text>`;
  }

  const leaderTxt = state.deltaReal > 0
    ? `Lidera Sofía Morales por ${fmtSignedPP(state.deltaReal, 1)}`
    : state.deltaReal < 0
      ? `Lidera Carlos Mendoza por ${fmt(Math.abs(state.deltaReal * 100), 1)} pp`
      : 'Empate exacto en el censo (0,0 pp)';

  svg.innerHTML = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FAFBFD"/>
    <text x="${W / 2}" y="32" text-anchor="middle" font-size="15" font-weight="800" fill="#0F172A">
      Resultado real en el censo (N = 100 000): ${leaderTxt}
    </text>

    <!-- Barra Sofía Morales -->
    <text x="${barX - 14}" y="106" text-anchor="end" font-size="13.5" font-weight="800" fill="#0F766E">Sofía Morales (p1)</text>
    <rect x="${barX}" y="82" width="${barW}" height="${barH}" rx="10" fill="#E2E8F0"/>
    <rect x="${barX}" y="82" width="${w1.toFixed(1)}" height="${barH}" rx="10" fill="#0F766E"/>
    <text x="${barX + 14}" y="106" font-size="13" font-weight="800" fill="#FFFFFF">${fmtPct(state.p1Real, 1)} (${fmtInt(state.yes1Total)} Sí)</text>
    ${m1}

    <!-- Barra Carlos Mendoza -->
    <text x="${barX - 14}" y="196" text-anchor="end" font-size="13.5" font-weight="800" fill="#4338CA">Carlos Mendoza (p2)</text>
    <rect x="${barX}" y="172" width="${barW}" height="${barH}" rx="10" fill="#E2E8F0"/>
    <rect x="${barX}" y="172" width="${w2.toFixed(1)}" height="${barH}" rx="10" fill="#4338CA"/>
    <text x="${barX + 14}" y="196" font-size="13" font-weight="800" fill="#FFFFFF">${fmtPct(state.p2Real, 1)} (${fmtInt(state.yes2Total)} Sí)</text>
    ${m2}

    <!-- Resumen inferior -->
    <rect x="185" y="244" width="590" height="42" rx="12" fill="#E8F0FE" stroke="#B5CEFA"/>
    <text x="${185 + 295}" y="270" text-anchor="middle" font-size="14" font-weight="800" fill="#1E40AF">
      Diferencia poblacional real: Δ = p1 − p2 = ${fmtSignedPP(state.deltaReal, 2)}
    </text>
  `;
}

/* =========================================================
   EVENTOS
   ========================================================= */

function stopBatchAnimation() {
  if (state.batchTimer !== null) {
    clearTimeout(state.batchTimer);
    state.batchTimer = null;
  }
  const b5 = document.getElementById('btn-quick-five');
  const b20 = document.getElementById('btn-quick-twenty');
  if (b5) b5.textContent = '+5';
  if (b20) b20.textContent = '+20';
}

function runAnimatedBatch(totalSteps, delayMs, triggerBtn) {
  if (state.batchTimer !== null) {
    stopBatchAnimation();
    return;
  }
  let done = 0;
  function step() {
    const s = drawTwoPolls();
    state.currentSample = s;
    verifySampleObj(s);
    updateAllViews();
    scrollHistoryToBottom();
    done++;
    if (triggerBtn) triggerBtn.textContent = `⏹ ${done}/${totalSteps}`;
    if (done < totalSteps) {
      state.batchTimer = setTimeout(step, delayMs);
    } else {
      stopBatchAnimation();
    }
  }
  step();
}

function initEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    });
  });

  document.getElementById('btn-draw').addEventListener('click', () => {
    stopBatchAnimation();
    state.selectedExpId = null;
    state.currentSample = drawTwoPolls();
    updateAllViews();
  });

  document.getElementById('btn-verify').addEventListener('click', () => {
    stopBatchAnimation();
    if (state.currentSample && !state.currentSample.verified) {
      verifySampleObj(state.currentSample);
      updateAllViews();
      scrollHistoryToBottom();
    }
  });

  document.getElementById('btn-quick-one').addEventListener('click', () => {
    stopBatchAnimation();
    const s = drawTwoPolls();
    state.currentSample = s;
    verifySampleObj(s);
    updateAllViews();
    scrollHistoryToBottom();
  });

  document.getElementById('btn-quick-five').addEventListener('click', (e) => {
    runAnimatedBatch(5, 260, e.currentTarget);
  });

  document.getElementById('btn-quick-twenty').addEventListener('click', (e) => {
    runAnimatedBatch(20, 130, e.currentTarget);
  });

  document.getElementById('btn-new-pop').addEventListener('click', () => {
    stopBatchAnimation();
    generatePopulation(false);
    updateAllViews();
  });

  document.getElementById('btn-clear-history').addEventListener('click', () => {
    stopBatchAnimation();
    state.experiments = [];
    state.selectedExpId = null;
    state.currentSample = null;
    updateAllViews();
  });

  document.querySelectorAll('#conf-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#conf-pills .pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const newConf = Number(btn.getAttribute('data-conf'));
      state.bellConf = newConf;
      document.querySelectorAll('#bell-conf-pills .pill-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-bconf')) === newConf);
      });
      recalculateForConfidence(newConf);
      updateAllViews();
    });
  });

  const inN1 = document.getElementById('input-n1');
  const inN2 = document.getElementById('input-n2');
  function applyEqualN(val) {
    const c = Math.max(15, Math.min(3000, Math.round(val || 60)));
    state.n1 = c; state.n2 = c;
    inN1.value = String(c); inN2.value = String(c);
    document.querySelectorAll('#n-quick-pills .pill-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.getAttribute('data-npill')) === c);
    });
    updateAllViews();
  }

  inN1.addEventListener('change', (e) => {
    state.n1 = Math.max(15, Math.min(3000, Math.round(Number(e.target.value) || 60)));
    inN1.value = String(state.n1);
    document.querySelectorAll('#n-quick-pills .pill-btn').forEach((b) => {
      b.classList.toggle('active', state.n1 === state.n2 && Number(b.getAttribute('data-npill')) === state.n1);
    });
    updateAllViews();
  });

  inN2.addEventListener('change', (e) => {
    state.n2 = Math.max(15, Math.min(3000, Math.round(Number(e.target.value) || 60)));
    inN2.value = String(state.n2);
    document.querySelectorAll('#n-quick-pills .pill-btn').forEach((b) => {
      b.classList.toggle('active', state.n1 === state.n2 && Number(b.getAttribute('data-npill')) === state.n1);
    });
    updateAllViews();
  });

  document.querySelectorAll('#n-quick-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyEqualN(Number(btn.getAttribute('data-npill'))));
  });

  document.getElementById('btn-scale-mode').addEventListener('click', (e) => {
    state.zoomMode = !state.zoomMode;
    e.currentTarget.textContent = state.zoomMode ? '🔍 Zoom' : '📏 −50 a +50 pp';
    renderCurrentIntervalSVG();
  });

  document.querySelectorAll('#bell-conf-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#bell-conf-pills .pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      state.bellConf = Number(btn.getAttribute('data-bconf'));
      renderBellSVG();
    });
  });

  document.querySelectorAll('#bell-focus-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#bell-focus-pills .pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      state.bellFocus = btn.getAttribute('data-bfocus');
      renderBellSVG();
    });
  });

  document.getElementById('chk-show-sample-z').addEventListener('change', (e) => {
    state.showSampleOnBell = e.target.checked;
    renderBellSVG();
  });

  document.querySelectorAll('#size-conf-pills .pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#size-conf-pills .pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      state.sizeConf = Number(btn.getAttribute('data-sconf'));
      renderSampleSizeView();
    });
  });

  const inP1 = document.getElementById('in-size-p1');
  const inP2 = document.getElementById('in-size-p2');
  const inE = document.getElementById('in-size-e');

  inP1.addEventListener('input', (e) => { state.sizeP1 = parseFloat(e.target.value) || 0.50; renderSampleSizeView(); });
  inP2.addEventListener('input', (e) => { state.sizeP2 = parseFloat(e.target.value) || 0.50; renderSampleSizeView(); });
  inE.addEventListener('input', (e) => {
    state.sizeEPct = parseFloat(e.target.value) || 3;
    document.querySelectorAll('#e-presets .mini-chip').forEach((c) => c.classList.toggle('active', Number(c.getAttribute('data-epct')) === state.sizeEPct));
    renderSampleSizeView();
  });

  document.querySelectorAll('#e-presets .mini-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.sizeEPct = Number(chip.getAttribute('data-epct'));
      inE.value = String(state.sizeEPct);
      document.querySelectorAll('#e-presets .mini-chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderSampleSizeView();
    });
  });

  document.getElementById('btn-use-conservative').addEventListener('click', () => {
    state.sizeP1 = 0.50; state.sizeP2 = 0.50;
    inP1.value = '0.50'; inP2.value = '0.50';
    renderSampleSizeView();
  });

  document.getElementById('btn-use-sample-p').addEventListener('click', () => {
    if (state.currentSample) {
      state.sizeP1 = Math.max(0.05, Math.min(0.95, Math.round(state.currentSample.p1 * 100) / 100));
      state.sizeP2 = Math.max(0.05, Math.min(0.95, Math.round(state.currentSample.p2 * 100) / 100));
      inP1.value = state.sizeP1.toFixed(2);
      inP2.value = state.sizeP2.toFixed(2);
      renderSampleSizeView();
    }
  });

  document.getElementById('btn-apply-ideal-n').addEventListener('click', () => {
    const ideal = Math.min(3000, state.idealN || 2135);
    const idealPill = document.getElementById('pill-ideal-n');
    if (idealPill) {
      idealPill.setAttribute('data-npill', String(ideal));
      idealPill.textContent = `${ideal} (ideal)`;
    }
    applyEqualN(ideal);
    document.querySelector('.tab-btn[data-tab="sim"]').click();
    state.selectedExpId = null;
    state.currentSample = drawTwoPolls();
    updateAllViews();
  });
}

function scrollHistoryToBottom() {
  const c = document.getElementById('history-container');
  if (c) c.scrollTop = c.scrollHeight;
}

document.addEventListener('DOMContentLoaded', () => {
  generatePopulation(true);
  initEvents();
  updateAllViews();
  if (window.renderMathInElement) {
    window.renderMathInElement(conclBox, {
      delimiters: [
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  }
});
