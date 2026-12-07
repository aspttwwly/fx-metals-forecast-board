import { formatPrice } from "./number-policy.js?v=20261018-display-v1";
import { hoverCardPosition } from "./chart-hover.js?v=20261019-crosshair-v1";
import { REVIEW_URL, renderMethodReview } from "./method-review.js?v=20261018-display-v1";
import { createDataLoader } from "./data-loader.js?v=20261113-aligned-weekly";
import { jevStatusLabel, jevReviewView } from "./model-monitor.js?v=20261013-jev-review-v1";
import { renderReplayEvidence } from "./replay-evidence.js?v=20261015-fixed-origin-v2";
import { FREQUENCIES, validateHorizon, forecastCsv } from "./forecast-frequency.js?v=20261015-versions-v1";
import { VERSION_NOTES, versionedView, comparisonCsv, recentComparison } from "./forecast-versions.js?v=20261017-daily-display-v1";
import { forecastBatchPresentation, forecastBoundaryLayout } from "./forecast-batches.js?v=20261113-aligned-weekly";
import { dailyObservation, observedDisplaySeries, dailyActualsCsv } from "./daily-actuals.js?v=20261017-daily-display-v1";

const manifestUrl = "/data/manifest.json";
const visitEndpoint = "/api/visits";
const localVisitKey = "fxForecastBoard.visitCount.v1";
const qualityPanelOffsetKey = "fxForecastBoard.qualityPanelOffset.v2";
const viewPreferenceKey = "fxForecastBoard.interface.v1";
const atlasModePreferenceKey = "fxForecastBoard.atlasMode.v1";

const state = {
  manifest: null,
  data: null,
  displayData: null,
  legacyData: null,
  version: "V0.1.2",
  evidenceMode: "issued",
  frequency: "weekly",
  horizon: 13,
  historyHorizon: 13,
  downloadUrls: [],
  symbol: null,
  pinnedSymbol: null,
  requestId: 0,
  visitTracked: false,
  qualityOffset: { x: 0, y: 0 },
  zoomStart: 0,
  zoomEnd: 100,
  view: "observatory",
  atlasWeek: 0,
  atlasData: new Map(),
  atlasBaselines: new Map(),
  atlasTimer: null,
  atlasCamera: { yaw: -0.5, pitch: 0.28, zoom: 1 },
  atlasDragging: null,
  atlasAutoOrbit: false,
  atlasOrbitFrame: null,
  atlasRenderFrame: null,
  atlasMode: "market",
  terrainRange: "3Y",
  terrainMode: "price",
  terrainScaleMode: "local",
  terrainZoomStart: 0,
  terrainZoomEnd: 100,
  terrainSplit: 0.26,
  terrainSplitDragging: false,
  terrainRenderFrame: null,
  terrainSeriesCache: new Map(),
};

const els = {
  instruments: document.querySelector("[data-instruments]"),
  chart: document.querySelector("[data-chart]"),
  tooltip: document.querySelector("[data-tooltip]"),
  table: document.querySelector("[data-table]"),
  riskDialog: document.querySelector("[data-risk-dialog]"),
  dockState: document.querySelector("[data-dock-state]"),
  zoomStart: document.querySelector("[data-zoom-start]"),
  zoomEnd: document.querySelector("[data-zoom-end]"),
  zoomWindow: document.querySelector("[data-zoom-window]"),
  zoomFrom: document.querySelector("[data-zoom-from]"),
  zoomTo: document.querySelector("[data-zoom-to]"),
  zoomReset: document.querySelector("[data-zoom-reset]"),
  zoomPanel: document.querySelector("[data-zoom-panel]"),
  qualityPanel: document.querySelector("[data-quality-panel]"),
  visitCount: document.querySelector("[data-visit-count]"),
  constellationView: document.querySelector("[data-constellation-view]"),
  atlasSvg: document.querySelector("[data-atlas-svg]"),
  atlasNodes: document.querySelector("[data-atlas-nodes]"),
  atlasWeek: document.querySelector("[data-atlas-week]"),
  atlasWeekmarks: document.querySelector("[data-atlas-weekmarks]"),
  atlasPlay: document.querySelector("[data-atlas-play]"),
  atlasField: document.querySelector("[data-atlas-field]"),
  atlasReset: document.querySelector("[data-atlas-reset]"),
  atlasAuto: document.querySelector("[data-atlas-auto]"),
  atlasZoom: document.querySelector("[data-atlas-zoom]"),
  atlasZoomIn: document.querySelector("[data-atlas-zoom-in]"),
  atlasZoomOut: document.querySelector("[data-atlas-zoom-out]"),
  terrainView: document.querySelector("[data-terrain-view]"),
  terrainChart: document.querySelector("[data-terrain-chart]"),
  terrainField: document.querySelector("[data-terrain-field]"),
  terrainTooltip: document.querySelector("[data-terrain-tooltip]"),
  terrainSymbols: document.querySelector("[data-terrain-symbols]"),
  terrainZoomStart: document.querySelector("[data-terrain-zoom-start]"),
  terrainZoomEnd: document.querySelector("[data-terrain-zoom-end]"),
  terrainZoomSlider: document.querySelector("[data-terrain-zoom-slider]"),
  terrainZoomDates: document.querySelector("[data-terrain-zoom-dates]"),
  terrainZoomSummary: document.querySelector("[data-terrain-zoom-summary]"),
  terrainZoomReset: document.querySelector("[data-terrain-zoom-reset]"),
  terrainSplitter: document.querySelector("[data-terrain-splitter]"),
};

const formatDate = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function formatNumber(value) {
  return formatPrice(value, state.symbol);
}

function formatSigned(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "--";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value)}`;
}

function formatInteger(value) {
  if (!Number.isFinite(value)) return "--";
  return Math.round(value).toLocaleString("en-US");
}

function formatPercent(value, digits = 1) {
  if (!Number.isFinite(value)) return "--";
  return `${value.toFixed(digits)}%`;
}

function formatShortDate(value) {
  return formatDate.format(parseDate(value)).slice(0, 7);
}

function text(selector, value) {
  const node = document.querySelector(selector);
  if (node) node.textContent = value;
}

function field(name, value) {
  document.querySelectorAll(`[data-field="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function summary(name, value) {
  document.querySelectorAll(`[data-summary="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function monitor(name, value) {
  document.querySelectorAll(`[data-monitor="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function evidence(name, value) {
  document.querySelectorAll(`[data-evidence="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function terrain(name, value) {
  document.querySelectorAll(`[data-terrain="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function quality(name, value) {
  document.querySelectorAll(`[data-quality="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function atlas(name, value) {
  document.querySelectorAll(`[data-atlas="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function terrainPage(name, value) {
  document.querySelectorAll(`[data-terrain-page="${name}"]`).forEach((node) => {
    node.textContent = value;
  });
}

const dataLoader = createDataLoader();
const fetchJson = (url) => dataLoader.load(url);

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculateSeriesQuality(series, limit = 52) {
  const comparable = series.filter(
    (point) => point.evaluationEligible !== false && !point.future && isFiniteNumber(point.actual) && isFiniteNumber(point.forecast),
  );
  const recent = comparable.slice(-limit);
  const absoluteErrors = recent.map((point) => Math.abs(point.actual - point.forecast));
  const percentageErrors = recent
    .filter((point) => Math.abs(point.actual) > Number.EPSILON)
    .map((point) => Math.abs((point.actual - point.forecast) / point.actual));
  const bandChecks = recent.filter(
    (point) => isFiniteNumber(point.lower) && isFiniteNumber(point.upper),
  );
  const covered = bandChecks.filter((point) => point.actual >= point.lower && point.actual <= point.upper).length;
  const mae = mean(absoluteErrors);
  const mape = mean(percentageErrors);
  const rmse = absoluteErrors.length
    ? Math.sqrt(mean(absoluteErrors.map((value) => value * value)))
    : null;
  const coverage = bandChecks.length ? covered / bandChecks.length : null;

  return {
    samples: recent.length,
    mae,
    mape,
    rmse,
    coverage,
  };
}

function calculateForecastQuality(data) {
  if (data.forecastScope === 'ROLLING_REFERENCE_AS_ISSUED') {
    const h4 = data.qualityByHorizon?.find(row=>row.horizon===4) || {};
    return {samples:h4.sampleCount || 0, mae:h4.mae ?? null, mape:h4.mape ?? null,
      rmse:h4.rmse ?? null, coverage:null};
  }
  if (data.forecastScope === "CURRENT_DECISION_CHAIN_AS_ISSUED") {
    const horizons = data.forecastEvidence?.current?.horizons || [];
    const h4 = horizons.find((row) => row.horizonWeeks === 4) || {};
    return { samples: h4.observations || 0, mae: h4.mae ?? null, mape: h4.mape ?? null,
      rmse: h4.rmse ?? null, coverage: null };
  }
  return calculateSeriesQuality(data.series, 52);
}

function qualityGrade(metrics) {
  if (!metrics.samples || !Number.isFinite(metrics.mape)) return "样本不足";
  const mape = metrics.mape * 100;
  const coverage = Number.isFinite(metrics.coverage) ? metrics.coverage * 100 : null;

  if (mape <= 1.5 && (coverage === null || coverage >= 72)) return "较高";
  if (mape <= 3.5 && (coverage === null || coverage >= 58)) return "中等";
  return "偏低";
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function qualityScore(metrics) {
  if (!metrics.samples || !Number.isFinite(metrics.mape)) return 32;
  const errorScore = clamp(100 - metrics.mape * 100 * 18, 18, 98);
  const coverageScore = Number.isFinite(metrics.coverage) ? metrics.coverage * 100 : 58;
  return clamp(errorScore * 0.68 + coverageScore * 0.32, 18, 96);
}

function standardDeviation(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function percentileRank(values, value) {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!valid.length || !Number.isFinite(value)) return 0.5;
  const below = valid.filter((item) => item < value).length;
  const equal = valid.filter((item) => item === value).length;
  return clamp((below + equal * 0.5) / valid.length, 0, 1);
}

function uncertaintyPercent(point) {
  if (!isFiniteNumber(point?.forecast) || !point.forecast || !isFiniteNumber(point.lower) || !isFiniteNumber(point.upper)) return null;
  return (Math.abs(point.upper - point.lower) / Math.abs(point.forecast)) * 50;
}

function buildAtlasBaseline(data) {
  const actual = data.series.filter((point) => !point.future && isFiniteNumber(point.actual)).slice(-53);
  const returns = actual.slice(1).map((point, index) => ((point.actual / actual[index].actual) - 1) * 100);
  const realizedVolatility = Math.max(standardDeviation(returns), 0.05);

  const comparable = data.series.filter(
    (point) => !point.future && isFiniteNumber(point.actual) && isFiniteNumber(point.forecast),
  );
  const qualityHistory = [];
  for (let end = 16; end <= comparable.length; end += 4) {
    qualityHistory.push(qualityScore(calculateSeriesQuality(comparable.slice(0, end), 52)));
  }
  const uncertaintyHistory = data.series
    .filter((point) => !point.future)
    .map(uncertaintyPercent)
    .filter(Number.isFinite);

  return { realizedVolatility, qualityHistory, uncertaintyHistory };
}

function renderQuality(data) {
  if (data.appVersion) {
    const metrics=data.qualityMetrics || {};
    quality('grade',data.qualityLabel || '待验证');
    quality('mape',Number.isFinite(metrics.mape)?formatPercent(metrics.mape*100,2):'--');
    quality('mae',Number.isFinite(metrics.mae)?formatNumber(metrics.mae):'--');
    quality('rmse',Number.isFinite(metrics.rmse)?formatNumber(metrics.rmse):'--');
    quality('coverage','未校准');
    const unit=data.frequencyKey==='monthly'?'个月':'周';
    quality('note',`${data.appVersion} · ${data.evidenceMode==='legacy'?'原版混合期限留存，不评分':`${data.comparisonHorizon}${unit} · ${metrics.n||0} 个成熟目标 · ${data.qualityLabel}`}；不用于自动准入`);
    return;
  }
  if (data.frequencyKey === "monthly") {
    const row = data.evidence?.horizons?.find(item => item.horizonMonths === data.selectedHorizon) || {};
    quality("grade", "月频研究");
    quality("mape", Number.isFinite(row.mape) ? formatPercent(row.mape * 100, 2) : "--");
    quality("mae", Number.isFinite(row.mae) ? formatNumber(row.mae) : "--");
    quality("rmse", Number.isFinite(row.rmse) ? formatNumber(row.rmse) : "--");
    quality("coverage", "未估计");
    quality("note", `独立月频 h${data.selectedHorizon} · ${row.observations || 0} 个成熟预测月；多月结果可能重叠，未作准入验证`);
    return;
  }
  const metrics = calculateForecastQuality(data);

  quality("grade", qualityGrade(metrics));
  quality("mape", Number.isFinite(metrics.mape) ? formatPercent(metrics.mape * 100, 2) : "--");
  quality("mae", Number.isFinite(metrics.mae) ? formatNumber(metrics.mae) : "--");
  quality("rmse", Number.isFinite(metrics.rmse) ? formatNumber(metrics.rmse) : "--");
  quality("coverage", Number.isFinite(metrics.coverage) ? formatPercent(metrics.coverage * 100, 0) : "--");
  quality("note", `${metrics.samples || 0} 个新版 h4 已成熟预测周；主线为当期预测；参考带未校准，无覆盖率承诺${data.selectedHorizon > 13 ? '；h4 指标不代表 14–52 周' : ''}`);
}

function updateVisitCount(value, scope = "") {
  if (!els.visitCount) return;
  const label = scope ? `${formatInteger(value)} ${scope}` : formatInteger(value);
  els.visitCount.setAttribute("aria-label", label);
  els.visitCount.textContent = formatInteger(value);
}

function trackLocalVisit() {
  try {
    const current = Number(localStorage.getItem(localVisitKey) || "0");
    const next = Number.isFinite(current) ? current + 1 : 1;
    localStorage.setItem(localVisitKey, String(next));
    updateVisitCount(next, "本机");
  } catch {
    updateVisitCount(1, "本机");
  }
}

async function trackVisit(symbol) {
  if (state.visitTracked || !els.visitCount) return;
  state.visitTracked = true;

  try {
    const response = await fetch(visitEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol, path: location.pathname, at: new Date().toISOString() }),
    });
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.includes("application/json")) throw new Error("Visit endpoint unavailable");
    const payload = await response.json();
    if (!Number.isFinite(payload.total)) throw new Error("Visit endpoint returned no total");
    updateVisitCount(payload.total);
  } catch {
    trackLocalVisit();
  }
}

function applyQualityPanelOffset() {
  if (!els.qualityPanel) return;
  els.qualityPanel.style.setProperty("--quality-x", `${state.qualityOffset.x}px`);
  els.qualityPanel.style.setProperty("--quality-y", `${state.qualityOffset.y}px`);
}

function restoreQualityPanelOffset() {
  try {
    const saved = JSON.parse(localStorage.getItem(qualityPanelOffsetKey) || "null");
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
      state.qualityOffset = { x: saved.x, y: saved.y };
    }
  } catch {
    state.qualityOffset = { x: 0, y: 0 };
  }

  applyQualityPanelOffset();
}

function saveQualityPanelOffset() {
  try {
    localStorage.setItem(qualityPanelOffsetKey, JSON.stringify(state.qualityOffset));
  } catch {
    // Dragging still works for the current page even when storage is unavailable.
  }
}

function clampQualityOffset(x, y) {
  const panel = els.qualityPanel;
  const wrap = panel?.parentElement;
  if (!panel || !wrap) return { x, y };

  const panelRect = panel.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const baseLeft = panelRect.left - state.qualityOffset.x;
  const baseTop = panelRect.top - state.qualityOffset.y;
  const minX = wrapRect.left - baseLeft + 8;
  const maxX = wrapRect.right - baseLeft - panelRect.width - 8;
  const minY = wrapRect.top - baseTop + 8;
  const maxY = wrapRect.bottom - baseTop - panelRect.height - 8;

  return {
    x: Math.min(Math.max(x, minX), maxX),
    y: Math.min(Math.max(y, minY), maxY),
  };
}

function bindQualityPanelDrag() {
  const panel = els.qualityPanel;
  if (!panel) return;
  restoreQualityPanelOffset();

  let drag = null;
  panel.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: state.qualityOffset.x,
      originY: state.qualityOffset.y,
    };
    panel.classList.add("dragging");
    panel.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  panel.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    state.qualityOffset = clampQualityOffset(
      drag.originX + event.clientX - drag.startX,
      drag.originY + event.clientY - drag.startY,
    );
    applyQualityPanelOffset();
  });

  const endDrag = (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    panel.classList.remove("dragging");
    saveQualityPanelOffset();
  };

  panel.addEventListener("pointerup", endDrag);
  panel.addEventListener("pointercancel", endDrag);
  panel.addEventListener("dblclick", () => {
    state.qualityOffset = { x: 0, y: 0 };
    applyQualityPanelOffset();
    saveQualityPanelOffset();
  });
}

function currentRouteView(usePreference = true) {
  const requested = new URL(location.href).searchParams.get("view");
  if (["observatory", "constellation", "terrain"].includes(requested)) return requested;
  if (!usePreference) return "observatory";
  try {
    const saved = localStorage.getItem(viewPreferenceKey);
    return ["observatory", "constellation", "terrain"].includes(saved) ? saved : "observatory";
  } catch {
    return "observatory";
  }
}

function currentAtlasMode(usePreference = true) {
  const requested = new URL(location.href).searchParams.get("space");
  if (["market", "tunnel"].includes(requested)) return requested;
  if (!usePreference) return "market";
  try {
    const saved = localStorage.getItem(atlasModePreferenceKey);
    return ["market", "tunnel"].includes(saved) ? saved : "market";
  } catch {
    return "market";
  }
}

function setAtlasMode(mode, options = {}) {
  state.atlasMode = mode === "tunnel" ? "tunnel" : "market";
  document.querySelectorAll("[data-atlas-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.atlasMode === state.atlasMode));
  });
  els.constellationView?.classList.toggle("mode-tunnel", state.atlasMode === "tunnel");
  try {
    localStorage.setItem(atlasModePreferenceKey, state.atlasMode);
  } catch {
    // Local persistence is optional.
  }
  if (options.updateRoute !== false) {
    const url = new URL(location.href);
    if (state.atlasMode === "tunnel") url.searchParams.set("space", "tunnel");
    else url.searchParams.delete("space");
    history.replaceState({ view: state.view, space: state.atlasMode }, "", `${url.pathname}${url.search}${url.hash}`);
  }
  if (state.atlasData.size) renderAtlas();
}

function routeUrl(symbol = state.symbol, view = state.view) {
  const url = new URL(location.href);
  url.pathname = `/${symbol || state.manifest?.defaultSymbol || "USDCNH"}`;
  if (view === "constellation") {
    url.searchParams.set("view", "constellation");
    if (state.atlasMode === "tunnel") url.searchParams.set("space", "tunnel");
    else url.searchParams.delete("space");
  } else if (view === "terrain") {
    url.searchParams.set("view", "terrain");
    url.searchParams.delete("space");
  } else {
    url.searchParams.delete("view");
    url.searchParams.delete("space");
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

function openView(view) {
  const next = ["constellation", "terrain"].includes(view) ? view : "observatory";
  if (["constellation", "terrain"].includes(next) && currentRouteView(false) !== next) {
    location.assign(routeUrl(state.symbol, next));
    return;
  }
  setView(next);
}

function updateDocumentTitle() {
  const viewName = state.view === "constellation"
    ? "资产预测空间"
    : state.view === "terrain"
      ? "GMMA 等高线"
      : "汇率与贵金属预测观察";
  document.title = ["Pythia", state.symbol, viewName].filter(Boolean).join(" · ");
}

async function setView(view, options = {}) {
  const next = ["constellation", "terrain"].includes(view) ? view : "observatory";
  const previous = state.view;
  state.view = next;
  updateDocumentTitle();
  document.body.dataset.view = next;
  els.constellationView.hidden = next !== "constellation";
  if (els.terrainView) els.terrainView.hidden = next !== "terrain";
  document.querySelectorAll("[data-view-switch]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.viewSwitch === next));
  });
  try {
    localStorage.setItem(viewPreferenceKey, next);
  } catch {
    // Browsing with storage disabled should not block the interface.
  }

  if (options.updateRoute !== false) {
    const method = options.replace ? "replaceState" : "pushState";
    history[method]({ view: next }, "", routeUrl(state.symbol, next));
  }

  if (next === "constellation") {
    await ensureAtlasData();
    renderAtlas();
  } else if (next === "terrain") {
    stopAtlasPulse();
    stopAtlasAutoOrbit();
    await ensureTerrainSeries(state.data);
    renderTerrainPage(state.data);
  } else {
    stopAtlasPulse();
    stopAtlasAutoOrbit();
  }

  if (previous !== next && options.scroll !== false) {
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
}

function currentRouteSymbol() {
  const slug = decodeURIComponent(location.pathname).split("/").filter(Boolean)[0];
  const known = state.manifest?.symbols.map((item) => item.symbol) || [];
  return known.includes(slug) ? slug : state.manifest.defaultSymbol;
}

function groupSymbols() {
  return Object.entries(state.manifest.groups).map(([group, symbols]) => ({
    group,
    symbols: symbols.map((symbol) => state.manifest.symbols.find((item) => item.symbol === symbol)),
  }));
}

function allSymbols() {
  return state.manifest.symbols.map((item) => item.symbol);
}

function renderInstrumentRail() {
  const symbols = groupSymbols().flatMap(({ group, symbols }) =>
    symbols.map((item) => ({ ...item, group })),
  );

  els.instruments.innerHTML = symbols
    .map(
      (item) => `
        <button class="instrument-button" type="button" data-symbol="${item.symbol}" aria-label="${item.name}" aria-pressed="false">
          <span class="shape" aria-hidden="true"></span>
          <strong>${item.symbol}</strong>
          <small>${item.group} · ${directionGlyph(item.direction)}</small>
        </button>
      `,
    )
    .join("");

  els.instruments.addEventListener("click", (event) => {
    const button = event.target.closest("[data-symbol]");
    if (!button) return;
    pinSymbol(button.dataset.symbol);
  });

  const handlePreview = (event) => {
    const button = event.target.closest("[data-symbol]");
    if (!button || state.pinnedSymbol) return;
    previewSymbol(button.dataset.symbol);
  };

  els.instruments.addEventListener("pointerover", handlePreview);
  els.instruments.addEventListener("mouseover", handlePreview);

  els.instruments.addEventListener("focusin", (event) => {
    const button = event.target.closest("[data-symbol]");
    if (!button || state.pinnedSymbol) return;
    previewSymbol(button.dataset.symbol);
  });
}

function directionGlyph(direction) {
  if (direction === "上行") return "UP";
  if (direction === "下行") return "DN";
  return "FL";
}

function navigateTo(symbol) {
  if (!symbol) return;
  if (decodeURIComponent(location.pathname).split("/").filter(Boolean)[0] !== symbol) {
    history.pushState({ view: state.view }, "", routeUrl(symbol, state.view));
  }
  if (symbol !== state.symbol) {
    loadSymbol(symbol, { source: "pinned" });
  }
}

function previewSymbol(symbol) {
  if (!symbol || symbol === state.symbol) return;
  loadSymbol(symbol, { source: "preview" });
}

function pinSymbol(symbol) {
  if (!symbol) return;
  if (state.pinnedSymbol === symbol) {
    state.pinnedSymbol = null;
    updateActiveInstrument();
    return;
  }

  state.pinnedSymbol = symbol;
  navigateTo(symbol);
  updateActiveInstrument();
}

function updateActiveInstrument() {
  document.querySelectorAll("[data-symbol]").forEach((node) => {
    node.classList.toggle("active", node.dataset.symbol === state.symbol);
    node.classList.toggle("pinned", node.dataset.symbol === state.pinnedSymbol);
    node.setAttribute("aria-pressed", String(node.dataset.symbol === state.pinnedSymbol));
  });

  if (els.dockState) {
    els.dockState.textContent = state.pinnedSymbol
      ? `已固定 ${state.pinnedSymbol}`
      : "悬停预览 / 点击固定";
  }
}

function siblingSymbol(delta) {
  const symbols = allSymbols();
  const index = symbols.indexOf(state.symbol);
  return symbols[(index + delta + symbols.length) % symbols.length];
}

function buildDisplaySeries(data) {
  const start = parseDate("2021-01-01").getTime();
  return observedDisplaySeries(data)
    .map((point) => ({ ...point, time: parseDate(point.date).getTime() }))
    .filter((point) => point.time >= start);
}

function zoomSeries(series) {
  if (!series.length || (state.zoomStart <= 0 && state.zoomEnd >= 100)) return series;

  const xMin = Math.min(...series.map((point) => point.time));
  const xMax = Math.max(...series.map((point) => point.time));
  const span = xMax - xMin || 1;
  const startTime = xMin + span * (state.zoomStart / 100);
  const endTime = xMin + span * (state.zoomEnd / 100);
  const firstIndex = series.findIndex((point) => point.time >= startTime);
  const lastIndex = series.findLastIndex((point) => point.time <= endTime);

  if (firstIndex < 0 || lastIndex < 0 || firstIndex > lastIndex) return series;
  return series.slice(Math.max(0, firstIndex - 1), Math.min(series.length, lastIndex + 2));
}

function zoomDateAt(series, percent) {
  if (!series.length) return "--";
  const xMin = Math.min(...series.map((point) => point.time));
  const xMax = Math.max(...series.map((point) => point.time));
  const time = xMin + (xMax - xMin || 1) * (percent / 100);
  return formatDate.format(new Date(time)).slice(0, 7);
}

function syncZoomUi(series) {
  if (!els.zoomStart || !els.zoomEnd) return;

  els.zoomStart.value = String(state.zoomStart);
  els.zoomEnd.value = String(state.zoomEnd);
  els.zoomWindow.style.left = `${state.zoomStart}%`;
  els.zoomWindow.style.right = `${100 - state.zoomEnd}%`;
  els.zoomFrom.textContent = zoomDateAt(series, state.zoomStart);
  els.zoomTo.textContent = zoomDateAt(series, state.zoomEnd);
}

function extent(series) {
  const values = [];
  series.forEach((point) => {
    ["actual", "dailyClose", "forecast", "historicalForecast", "lower", "upper"].forEach((key) => {
      if (point[key] !== null && point[key] !== undefined) values.push(point[key]);
    });
  });

  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min || Math.abs(max) || 1) * 0.12;
  return [min - pad, max + pad];
}

function linePath(points, x, y, key) {
  let connected=false;
  return points.map(point=>{
    if (!Number.isFinite(point[key])) { connected=false; return ''; }
    const command=connected?'L':'M'; connected=true;
    return `${command} ${x(point.time).toFixed(2)} ${y(point[key]).toFixed(2)}`;
  }).join(' ');
}

function bandBoundaryPath(points, x, y, key) {
  return points
    .filter((point) => point[key] !== null && point[key] !== undefined && point.forecast !== null)
    .map((point, index) => `${index === 0 ? "M" : "L"} ${x(point.time).toFixed(2)} ${y(point[key]).toFixed(2)}`)
    .join(" ");
}

function futureForecastPath(points, x, y, latestTime) {
  const valid = points.filter(
    (point) => point.forecast !== null && point.forecast !== undefined && point.time >= latestTime,
  );
  if (valid.length < 2) return "";
  return valid
    .map((point, index) => `${index === 0 ? "M" : "L"} ${x(point.time).toFixed(2)} ${y(point.forecast).toFixed(2)}`)
    .join(" ");
}

function areaPath(points, x, y, lowerKey, upperKey, mix = 1) {
  const valid = points.filter(
    (point) => point.lower !== null && point.upper !== null && point.forecast !== null,
  );
  if (!valid.length) return "";

  const top = valid.map((point) => {
    const upper = point.forecast + (point.upper - point.forecast) * mix;
    return `${x(point.time).toFixed(2)} ${y(upper).toFixed(2)}`;
  });
  const bottom = valid
    .map((point) => {
      const lower = point.forecast - (point.forecast - point.lower) * mix;
      return `${x(point.time).toFixed(2)} ${y(lower).toFixed(2)}`;
    })
    .reverse();

  return `M ${top[0]} L ${top.slice(1).join(" L ")} L ${bottom.join(" L ")} Z`;
}

function axisTicks(min, max, count) {
  const step = (max - min) / Math.max(count - 1, 1);
  return Array.from({ length: count }, (_, index) => min + step * index);
}

function renderChart(data) {
  if (data === state.data) data = state.displayData;
  if (!data) return;
  const fullSeries = buildDisplaySeries(data);
  const series = zoomSeries(fullSeries);
  syncZoomUi(fullSeries);

  const bounds = els.chart.getBoundingClientRect();
  const width = Math.max(280, bounds.width || 1120);
  const height = Math.max(250, bounds.height || 430);
  const pad = { top: 44, right: 24, bottom: 36, left: 66 };
  const chartWidth = width - pad.left - pad.right;
  const chartHeight = height - pad.top - pad.bottom;
  const xMin = Math.min(...series.map((point) => point.time));
  const xMax = Math.max(...series.map((point) => point.time));
  const [yMin, yMax] = extent(series);
  const latestTime = parseDate(data.latestActual.date).getTime();

  const x = (value) => pad.left + ((value - xMin) / (xMax - xMin || 1)) * chartWidth;
  const y = (value) => pad.top + (1 - (value - yMin) / (yMax - yMin || 1)) * chartHeight;

  const yTicks = axisTicks(yMin, yMax, 4);
  const xTicks = axisTicks(xMin, xMax, width < 500 ? 3 : 5);
  const observation = dailyObservation(data);
  const actualKey = observation.available ? 'dailyClose' : 'actual';
  const actualPoints = observation.available ? series.filter(point => Number.isFinite(point.dailyClose)) : series;
  const actualPath = linePath(actualPoints, x, y, actualKey);
  const forecastPath = linePath(series.filter(point => !point.dailyOnly), x, y, "historicalForecast");
  const futurePath = futureForecastPath(series, x, y, latestTime);
  const futureX = Math.max(pad.left, Math.min(pad.left + chartWidth, x(latestTime)));
  const observedDate = observation.latest?.date || data.latestActual.date;
  const latestActualPoint = series.find((point) => point.date === observedDate && Number.isFinite(point[actualKey]));
  const futureForecastPoint = series.find((point) => point.future && point.forecast !== null);
  const batch = forecastBatchPresentation(data);
  const boundary = batch.hasFuture ? forecastBoundaryLayout(latestTime, xMin, xMax, pad.left, width - pad.right) : null;
  text('[data-history-legend]', batch.historyLabel);
  text('[data-actual-legend]', observation.available ? '每日实际收盘' : '周/月实际值（日行情未接入）');
  text('[data-future-legend]', batch.futureLabel);
  text('[data-chart-batch-heading]', batch.heading);
  text('[data-chart-batch-description]', batch.description);

  els.tooltip.hidden = true;
  els.chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  els.chart.innerHTML = `
    <defs>
      <pattern id="future-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="10" stroke="rgba(22,22,22,0.16)" stroke-width="1" />
      </pattern>
      <pattern id="band-hatch-wide" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <line x1="0" y1="0" x2="0" y2="14" stroke="rgba(22,22,22,0.16)" stroke-width="1" />
      </pattern>
      <filter id="future-glow" x="-20%" y="-80%" width="140%" height="260%">
        <feGaussianBlur stdDeviation="4" result="blur" />
        <feColorMatrix in="blur" type="matrix" values="0 0 0 0 0.1 0 0 0 0 0.42 0 0 0 0 1 0 0 0 0.95 0" result="glow" />
        <feMerge>
          <feMergeNode in="glow" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <filter id="actual-glow" x="-120%" y="-120%" width="340%" height="340%">
        <feGaussianBlur stdDeviation="5" result="blur" />
        <feColorMatrix in="blur" type="matrix" values="1 0 0 0 1 0 0 0 0 0.08 0 0 0 0 0.06 0 0 0 0.9 0" result="glow" />
        <feMerge>
          <feMergeNode in="glow" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <rect class="future-zone" fill="url(#future-hatch)" x="${futureX}" y="${pad.top}" width="${pad.left + chartWidth - futureX}" height="${chartHeight}" />
    ${yTicks
      .map(
        (tick) => `
          <line class="grid-line" x1="${pad.left}" x2="${pad.left + chartWidth}" y1="${y(tick)}" y2="${y(tick)}" />
          <text class="axis-label" x="${pad.left - 12}" y="${y(tick) + 4}" text-anchor="end">${formatNumber(tick)}</text>
        `,
      )
      .join("")}
    ${xTicks
      .map((tick) => {
        const label = formatDate.format(new Date(tick)).slice(0, 7);
        return `<text class="axis-label" x="${x(tick)}" y="${height - 10}" text-anchor="middle">${label}</text>`;
      })
      .join("")}
    <path class="forecast-band" fill="url(#band-hatch-wide)" d="${areaPath(series, x, y, "lower", "upper", 1)}"></path>
    <path class="forecast-band-edge" d="${bandBoundaryPath(series, x, y, "upper")}"></path>
    <path class="forecast-band-edge" d="${bandBoundaryPath(series, x, y, "lower")}"></path>
    ${boundary ? `<g class="forecast-batch-boundary" aria-hidden="true">
      <line x1="${boundary.x}" y1="${pad.top}" x2="${boundary.x}" y2="${height - pad.bottom}"></line>
      <rect x="${boundary.labelLeft}" y="10" width="${boundary.labelWidth}" height="24"></rect>
      <text x="${boundary.labelCenter}" y="26" text-anchor="middle">${batch.boundaryLabel}</text>
    </g>` : ''}
    <path class="actual-line" d="${actualPath}"></path>
    <path class="forecast-line" d="${forecastPath}"></path>
    ${series.filter(point=>Number.isFinite(point.historicalForecast)).map(point=>`<circle class="historical-forecast-point" data-target="${point.date}" cx="${x(point.time)}" cy="${y(point.historicalForecast)}" r="3" fill="#c45b18" stroke="#fff" stroke-width="0.8"><title>${point.date} · 历史预测 ${formatNumber(point.historicalForecast)} · 实际 ${formatNumber(point.actual)}</title></circle>`).join('')}
    ${futurePath ? `<path class="future-flow future-flow-shadow" d="${futurePath}" filter="url(#future-glow)"></path>` : ""}
    ${futurePath ? `<path class="future-flow" d="${futurePath}"></path>` : ""}
    ${boundary && Number.isFinite(batch.anchorValue) ? `<circle class="forecast-batch-anchor" cx="${boundary.x}" cy="${y(batch.anchorValue)}" r="7.5"><title>${batch.heading} · ${formatNumber(batch.anchorValue)}</title></circle>` : ''}
    ${
      latestActualPoint
        ? `
          <circle class="actual-current-glow" cx="${x(latestActualPoint.time)}" cy="${y(latestActualPoint[actualKey])}" r="10" filter="url(#actual-glow)"></circle>
          <circle class="actual-current-point" cx="${x(latestActualPoint.time)}" cy="${y(latestActualPoint[actualKey])}" r="4.8"></circle>
        `
        : ""
    }
    ${
      futureForecastPoint
        ? `<circle class="forecast-point" cx="${x(futureForecastPoint.time)}" cy="${y(futureForecastPoint.forecast)}" r="5"></circle>`
        : ""
    }
  `;

  const guide = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  guide.setAttribute('class', 'hover-date-guide');
  guide.setAttribute('data-hover-guide', '');
  guide.setAttribute('aria-hidden', 'true');
  guide.setAttribute('y1', pad.top);
  guide.setAttribute('y2', height - pad.bottom);
  guide.style.display = 'none';
  els.chart.append(guide);
  wireTooltip(series, { width, height, pad, xMin, xMax, x, y }, batch);
}

function wireTooltip(series, scale, batch) {
  const wrap = els.chart.parentElement;
  const { pad, xMin, xMax } = scale;
  const guide = els.chart.querySelector('[data-hover-guide]');
  const hide = () => { els.tooltip.hidden = true; guide.style.display = 'none'; };

  wrap.onmousemove = (event) => {
    const rect = els.chart.getBoundingClientRect();
    const localX = ((event.clientX - rect.left) / rect.width) * scale.width;
    if (!series.length || localX < pad.left || localX > scale.width - pad.right
        || event.clientY < rect.top || event.clientY > rect.bottom) {
      hide();
      return;
    }
    const time = xMin + ((localX - pad.left) / (scale.width - pad.left - pad.right)) * (xMax - xMin);
    const nearest = series.reduce((best, point) => {
      const current = Math.abs(point.time - time);
      return current < best.distance ? { point, distance: current } : best;
    }, { point: series[0], distance: Infinity }).point;
    const guideX = scale.x(nearest.time);
    guide.setAttribute('x1', guideX);
    guide.setAttribute('x2', guideX);
    guide.setAttribute('data-date', nearest.date);
    guide.style.display = '';

    els.tooltip.innerHTML = `
      <strong>${nearest.date}</strong>
      ${Number.isFinite(nearest.dailyClose) ? `日收盘 ${formatNumber(nearest.dailyClose)}<br />` : ''}
      ${Number.isFinite(nearest.actual) ? `周/月评估实际值 ${formatNumber(nearest.actual)}<br />` : ''}
      ${Number.isFinite(nearest.historicalForecast) ? `历史预测 ${formatNumber(nearest.historicalForecast)}<br />
      模拟/发行起点 ${nearest.predictionOrigin || '--'} · 提前 ${nearest.comparisonHorizon} ${state.frequency==='monthly'?'个月':'周'}<br />
      历史差值 ${Number.isFinite(nearest.actual) ? formatSigned(nearest.historicalForecast-nearest.actual) : '--'}<br />` : ''}
      ${nearest.future ? `${batch.futureLabel} ${formatNumber(nearest.forecast)}` : nearest.date === batch.origin
        ? `${batch.temporaryAnchor ? 'h=0 临时倒数起点（非正向实际价）' : batch.actualAnchor ? '本期 h=0 实际价锚点' : '批次连接点'} ${formatNumber(nearest.forecast)}（不计误差）` : ''}
    `;
    els.tooltip.hidden = false;
    const wrapRect = wrap.getBoundingClientRect();
    els.tooltip.style.maxWidth = `${Math.max(120, Math.min(260, rect.width - 16))}px`;
    const position = hoverCardPosition({
      pointerX: event.clientX - wrapRect.left, pointerY: event.clientY - wrapRect.top,
      guideX: rect.left - wrapRect.left + guideX * rect.width / scale.width,
      left: rect.left - wrapRect.left, top: rect.top - wrapRect.top,
      width: rect.width, height: rect.height,
      cardWidth: els.tooltip.offsetWidth, cardHeight: els.tooltip.offsetHeight,
    });
    els.tooltip.style.left = `${position.left}px`;
    els.tooltip.style.top = `${position.top}px`;
  };

  wrap.onmouseleave = hide;
}

function renderTable(data) {
  const batch = forecastBatchPresentation(data);
  const rows = data.series
    .filter((point) => Number.isFinite(point.historicalForecast) || point.date >= data.latestActual.date)
    .reverse();

  els.table.innerHTML = rows
    .map(
      (point) => `
        <tr>
          <td>${point.date}</td>
          <td>${formatNumber(point.actual)}</td>
          <td>${formatNumber(point.historicalForecast ?? point.forecast)}</td>
          <td>${Number.isFinite(point.actual) && Number.isFinite(point.historicalForecast) ? formatSigned(point.historicalForecast-point.actual) : '--'}</td>
          <td>${point.predictionOrigin || (point.future?'未来 · 实际值待兑现':batch.temporaryAnchor && point.date===batch.origin?'临时倒数起点 · CNHAUD 倒数 · 非实际收盘':data.evidenceMode==='legacy'?'原版混合期限留存':'当期锚点')}</td>
        </tr>
      `,
    )
    .join("");
}

function renderSummary(data) {
  const observation = dailyObservation(data);
  const batch = forecastBatchPresentation(data);
  const originLabel = batch.temporaryAnchor ? '临时倒数预测起点' : '预测起点';
  const displayedActual = observation.latest ? {date:observation.latest.date,value:observation.latest.close} : batch.temporaryAnchor ? {date:'暂无正向实际行情',value:null} : data.latestActual;
  const actual = `${displayedActual.date} / ${formatNumber(displayedActual.value)}`;
  const forecast = `${data.nextForecast.date} / ${formatNumber(data.nextForecast.value)}`;
  const updated = formatDate.format(parseDate(data.sourceUpdatedAt.slice(0, 10)));
  text('[data-meta="actual-cutoff"]', observation.latest?.date || '暂无');
  const generated = formatDate.format(parseDate(data.generatedAt));
  const directionCard = document.querySelector("[data-direction-card]");

  field("symbol", `${data.symbol}`);
  field("latestActual", formatNumber(displayedActual.value));
  text('[data-actual-label]', observation.available ? '最新日收盘' : batch.temporaryAnchor ? '正向实际行情暂缺' : '周/月起点实际值');
  text('[data-daily-date]', displayedActual.date);
  text('[data-daily-note]', observation.available
    ? `每日实际行情截至 ${observation.latest.date}；${originLabel}为 ${data.latestActual.date} / ${formatNumber(data.latestActual.value)}。${batch.temporaryAnchor ? '起点由 Alpha Vantage CNHAUD 倒数计算，不属于 AUDCNH 正向实际行情。' : ''}日行情仅作观测，不提前计入周/月误差。${observation.latest.date >= data.nextForecast.date ? ' 本批第1期已到目标日；“未来段”指相对本批起点的预测，不代表重新发出。' : ''}${data.localPreview ? ' 本地预览：预测沿用原公开批次，日行情来自本机；尚未发布。' : ''}`
    : batch.temporaryAnchor ? '当前制品尚未接入日行情；临时倒数起点不作为正向实际行情展示或评分。' : '当前制品尚未接入日行情；图中仍为周/月实际值，不以更新时间冒充行情日期。');
  field("nextForecast", formatNumber(data.nextForecast.value));
  field("direction", data.direction);
  field("deviation", formatSigned(data.deviation));
  summary("actual", actual);
  text('[data-origin-label]', originLabel);
  summary('origin', `${data.latestActual.date} / ${formatNumber(data.latestActual.value)}`);
  summary("forecast", forecast);
  summary("selectedEnd", `${data.selectedEnd?.date || "--"} / ${formatNumber(data.selectedEnd?.value)}`);
  summary("version", data.modelVersion);
  summary("generated", generated);
  summary("note", `${data.name}：本批第1期较${originLabel}（${data.latestActual.date}）${data.direction} ${formatSigned(data.deviation)}`);
  const lifecycle = data.modelMonitor;
  const parameterLifecycle = data.parameterLifecycle || {};
  monitor("runDate", lifecycle?.forecastRunDate?.slice(0, 10) || "暂无");
  monitor("dataCutoff", lifecycle?.sourceDataCutoff?.slice(0, 10) || "暂无");
  monitor("params", parameterLifecycle.activeParamsRunId || lifecycle?.paramsRunId || "暂无");
  monitor("candidateParams", parameterLifecycle.candidateReleaseId || parameterLifecycle.candidateBatchId || "暂无候选");
  monitor("parameterState", parameterLifecycleStatusLabel(
    parameterLifecycle.status,
    parameterLifecycle.blockerCodes || [],
  ) || "尚未初始化");
  monitor("rollbackTarget", parameterLifecycle.previousParamsRunId || parameterLifecycle.previousReleaseId || "--");
  const oosCount = lifecycle?.oosObservations == null ? null : Number(lifecycle.oosObservations);
  monitor("oos", Number.isFinite(oosCount) ? `${oosCount} 期${oosCount < 13 ? " · 样本不足" : ""}` : "暂无");
  monitor("revisions", lifecycle?.revisionComparisons ? `${lifecycle.revisionComparisons} 个可比目标周` : "暂无可比快照");
  const governanceStatus = admissionStatusLabel(data.modelAdmission?.status)
    || admissionStatusLabel(lifecycle?.governanceStatus)
    || (lifecycle?.jevStatus === "UNAVAILABLE_NO_KEY" ? "未评估 · 未配置密钥" : "未评估");
  monitor("jev", governanceStatus);
  monitor("jevService", jevStatusLabel(lifecycle || {}));
  monitor("note", lifecycle?.oosFlag?.includes("short_oos")
    ? "冻结参数验证样本不足；当前完整决策链继续积累可比证据。"
    : "治理状态由确定性证据门控制；JEV 意见单独标记为影子复核。");
  text('[data-meta="updated"]', updated);

  directionCard.classList.toggle("down", data.direction === "下行");
  directionCard.classList.toggle("flat", data.direction === "持平");

  document.querySelector('[data-download="forecast"]').href = data.files.forecast;
  document.querySelector('[data-download="history"]').href = data.files.history;
  document.querySelector('[data-download="forecast"]').setAttribute("download", `${data.symbol}_forecast.xlsx`);
  document.querySelector('[data-download="history"]').setAttribute("download", `${data.symbol}_diff_0th_diff.xlsx`);
  ["terrain", "tradeSignals"].forEach((key) => {
    const link = document.querySelector(`[data-download="${key}"]`);
    if (!link) return;
    link.hidden = !data.files[key];
    if (data.files[key]) link.href = data.files[key];
  });

  renderTerrainCard(data);
  renderEvidence(data);
  renderReplayEvidence(data);
  renderJevReview(data);
}

function renderJevReview(data) {
  const view = jevReviewView(data.modelMonitor || {});
  const values = {
    symbol: `${data.symbol} · 当前品种`, status: view.status,
    review: view.review.label, reviewConfidence: view.review.confidence,
    issue: view.issue.label, issueConfidence: view.issue.confidence,
    legacy: view.legacy.label, legacyConfidence: view.legacy.confidence,
    model: view.model, time: view.time, note: view.note, confidenceNote: view.confidenceNote,
  };
  Object.entries(values).forEach(([key, value]) => {
    document.querySelectorAll(`[data-jev-review="${key}"]`).forEach((node) => { node.textContent = value; });
  });
}

function parameterLifecycleStatusLabel(value, blockerCodes = []) {
  if (value === "CANDIDATE_HELD" && blockerCodes.includes("CANDIDATE_EVIDENCE_NOT_BOUND")) {
    return "候选等待专属证据";
  }
  if (value === "CANDIDATE_HELD" && blockerCodes.includes("CANDIDATE_SHADOW_EVALUATION_ERROR")) {
    return "候选影子评估失败";
  }
  if (value === "CANDIDATE_HELD" && blockerCodes.some((code) => (
    code.startsWith("CANDIDATE_SKILL_")
    || code.startsWith("CANDIDATE_HAC_")
    || code.startsWith("CANDIDATE_DIRECTION_")
  ))) {
    return "候选影子未过准入";
  }
  if (value === "CANDIDATE_HELD" && blockerCodes.includes("CANDIDATE_HOLDOUT_OBSERVATIONS_BELOW_MINIMUM")) {
    return "候选历史窗口不足";
  }
  return ({
    ACTIVE_LOCKED: "在用参数锁定",
    CANDIDATE_HELD: "候选等待准入",
    CANDIDATE_STALE: "候选基线已过期",
    PROMOTED: "候选已晋级",
    ROLLBACK_COMPLETED: "已恢复上一版",
    ROLLBACK_BLOCKED: "回滚目标缺失",
  })[value] || "";
}

function renderEvidence(data) {
  const payload = data.forecastEvidence;
  const lifecycle = data.modelMonitor || {};
  const admission = data.modelAdmission || {};
  const body = document.querySelector("[data-evidence-table]");
  const legacyBadge = document.querySelector('[data-evidence-badge="legacy"]');
  const currentBadge = document.querySelector('[data-evidence-badge="current"]');
  if (!body || !legacyBadge || !currentBadge) return;

  [legacyBadge, currentBadge].forEach((badge) => badge.classList.remove("is-ready", "is-building", "is-warning"));
  if (!payload) {
    legacyBadge.textContent = "历史基础模型：暂无证据";
    currentBadge.textContent = "当前决策链：暂无证据";
    legacyBadge.classList.add("is-warning");
    currentBadge.classList.add("is-warning");
    evidence("governance", "证据缺失");
    evidence("coverage", "--");
    evidence("jevRaw", "--");
    evidence("note", "尚未生成无前视预测证据。请先运行本地证据生成步骤。");
    body.innerHTML = '<tr><td colspan="7">暂无历史证据</td></tr>';
    return;
  }

  const legacy = payload.legacy || {};
  const current = payload.current || {};
  const legacyReady = legacy.status === "AVAILABLE";
  const currentReady = current.status === "AVAILABLE";
  legacyBadge.textContent = `历史基础模型：${legacyReady ? "已有证据" : "暂无证据"}`;
  currentBadge.textContent = `当前决策链：${currentReady ? "证据达标" : "积累中"}`;
  legacyBadge.classList.add(legacyReady ? "is-ready" : "is-warning");
  currentBadge.classList.add(currentReady ? "is-ready" : "is-building");

  evidence("governance", admissionStatusLabel(admission.status) || "准入状态未生成");
  const minimum = Number(current.minimumObservationsPerHorizon) || 0;
  const coverage = (current.horizons || [])
    .map((row) => `h${row.horizonWeeks} 唯一周 ${row.observations || 0} · 非重叠最小组 ${row.nonoverlapObservations || 0}/${minimum}`)
    .join(" · ");
  evidence("coverage", `当前政策合格 ${current.eligibleUniqueWeeks || 0} 个预测周${coverage ? ` · ${coverage}` : ""}（每周最早发布版，旧版本不计入）`);

  const reviewLabels = {
    routine: "常规观察",
    watch: "加密观察",
    investigate: "建议人工调查",
    evidence_building: "当前证据积累中",
    insufficient_evidence: "证据不足",
  };
  const legacyLabels = {
    competitive: "历史模型具竞争力",
    mixed: "历史模型表现混合",
    underperforming: "历史模型落后基准",
    insufficient_evidence: "历史证据不足",
  };
  const rawParts = [reviewLabels[lifecycle.reviewNeed], legacyLabels[lifecycle.legacyAssessment]].filter(Boolean);
  evidence("jevRaw", lifecycle.jevStatus === "SHADOW_EVALUATED" && rawParts.length
    ? rawParts.join(" · ") : jevStatusLabel(lifecycle));
  const threshold = Number(admission.policy?.minimumCurrentObservations) || minimum;
  evidence("note", `数据截至 ${admission.sourceDataCutoff || legacy.sourceDataCutoff || "--"}。历史 yhat_adj 只作旧模型参考；新版成熟预测周按每周最早发布版去重，排除旧政策。多周期预测仍有重叠，不能视为独立样本。准入要求每个期限的非重叠最小组至少 ${threshold || "--"} 个成熟预测周，并通过其他检验；未获准入时保持观望，旧版补测不会自动放行。`);

  const signedSkill = (value) => {
    if (!Number.isFinite(value)) return "--";
    const percent = value * 100;
    return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
  };
  const admissionByHorizon = new Map((admission.horizons || []).map((row) => [Number(row.horizonWeeks), row]));
  body.innerHTML = (legacy.horizons || []).map((row) => {
    const gate = admissionByHorizon.get(Number(row.horizonWeeks)) || {};
    const blocker = admissionBlockerLabel((gate.blockerCodes || [])[0]);
    return `
    <tr>
      <td>${row.horizonWeeks} 周</td>
      <td><span class="admission-pill ${admissionStatusClass(gate.status)}">${admissionStatusLabel(gate.status) || "--"}</span>${blocker ? `<small class="admission-reason">${blocker}</small>` : ""}</td>
      <td>${formatInteger(Number(gate.currentObservations))}</td>
      <td>${formatInteger(Number(row.observations))}</td>
      <td>${formatNumber(row.rmse)}</td>
      <td class="${Number(row.rmseSkillVsNaive) >= 0 ? "is-positive" : "is-negative"}">${signedSkill(row.rmseSkillVsNaive)}</td>
      <td>${Number.isFinite(row.directionAccuracy) ? formatPercent(row.directionAccuracy * 100, 1) : "--"}</td>
    </tr>
  `;
  }).join("") || '<tr><td colspan="7">暂无成熟样本</td></tr>';
}

function admissionStatusLabel(value) {
  return ({
    RESEARCH_ONLY: "研究使用",
    EVIDENCE_BUILDING: "证据积累中",
    SHADOW_QUALIFIED: "影子验证合格",
    PRODUCTION_ELIGIBLE: "可申请生产",
    SUSPENDED: "已暂停",
    ROLLBACK_REQUIRED: "需要回滚",
    EVIDENCE_MISSING: "证据缺失",
  })[value] || "";
}

function admissionStatusClass(value) {
  return ({
    PRODUCTION_ELIGIBLE: "is-admitted",
    SHADOW_QUALIFIED: "is-shadow",
    EVIDENCE_BUILDING: "is-building",
    RESEARCH_ONLY: "is-research",
    SUSPENDED: "is-suspended",
    ROLLBACK_REQUIRED: "is-rollback",
  })[value] || "";
}

function admissionBlockerLabel(value) {
  return ({
    CURRENT_OBSERVATIONS_BELOW_MINIMUM: "成熟样本未满门槛",
    CURRENT_METRICS_MISSING: "当前指标尚未形成",
    RMSE_SKILL_VS_NAIVE_BELOW_GATE: "未超过朴素基准",
    RMSE_SKILL_VS_DRIFT4_BELOW_GATE: "未超过漂移基准",
    DIRECTION_ACCURACY_BELOW_GATE: "方向准确率未达标",
    OOS_OBSERVATIONS_BELOW_MINIMUM: "冻结样本不足",
    REVISION_HISTORY_BELOW_MINIMUM: "修订历史不足",
    REVISION_FLIP_RATE_ABOVE_LIMIT: "方向翻转过多",
    STALE_SOURCE_DATA: "行情数据过期",
    CRITICAL_PIPELINE_ALERT: "存在关键数据告警",
  })[value] || "";
}

function terrainStateLabel(value) {
  return ({ UP: "上升地形", DOWN: "下降地形", NEUTRAL: "中性地形", UNAVAILABLE: "暂无数据" })[value] || "暂无数据";
}

function tradeDirectionLabel(value) {
  return ({ LONG: "做多", SHORT: "做空", FLAT: "观望" })[value] || "--";
}

function terrainActionLabel(value) {
  return ({
    CONFIRM: "同向确认",
    BLOCK_STRONG_CONFLICT: "强冲突拦截",
    REDUCE_CONFLICT: "反向降仓",
    REDUCE_NEUTRAL: "中性降仓",
    NO_SIGNAL: "无交易信号",
    BYPASS: "过滤已关闭",
    ADMISSION_BLOCKED: "模型未准入",
  })[value] || "等待信号";
}

function terrainActionNote(value, alignment) {
  if (value === "ADMISSION_BLOCKED") return "当前四周期限未通过模型准入门，公开操作状态强制保持观望。";
  if (value === "BLOCK_STRONG_CONFLICT") return "四周策略方向与强地形趋势相反，本期执行信号已拦截。";
  if (value === "REDUCE_CONFLICT") return "四周策略方向与地形相反但强度未达拦截线，本期保留方向并降低仓位。";
  if (value === "CONFIRM") return "四周策略方向与地形趋势一致，按地形强度配置执行仓位。";
  if (value === "NO_SIGNAL") return "预测变化未达到开仓阈值，本期保持观望。";
  if (alignment === "DISABLED") return "地形过滤当前关闭，仅展示诊断数据。";
  return "地形结构不明确，本期采用保守仓位。";
}

function renderTerrainCard(data) {
  const card = document.querySelector("[data-terrain-card]");
  const gateBar = document.querySelector("[data-terrain-gate]");
  const terrainData = data.terrain;
  const trade = data.tradeSignal;
  if (!card || !terrainData || !trade) {
    card?.classList.remove("is-up", "is-down", "is-blocked", "is-flat");
    terrain("state", "暂无地形数据");
    terrain("action", "--");
    terrain("direction", "--");
    terrain("gate", "--");
    terrain("coherence", "--");
    terrain("size", "--");
    terrain("levels", "--");
    terrain("date", "--");
    terrain("note", "等待策略地形数据");
    if (gateBar) gateBar.style.width = "0%";
    return;
  }

  const admission = (data.modelAdmission?.horizons || []).find((row) => Number(row.horizonWeeks) === 4);
  const executionEligible = admission?.executionEligible === true;
  const effectiveAction = executionEligible ? trade.action : "ADMISSION_BLOCKED";
  const effectiveDirection = executionEligible ? trade.direction : "FLAT";
  const gate = isFiniteNumber(terrainData.gate) ? clamp(terrainData.gate, 0, 1) : 0;
  const multiplier = executionEligible && isFiniteNumber(trade.sizeMultiplier) ? clamp(trade.sizeMultiplier, 0, 1) : 0;
  const coherence = isFiniteNumber(terrainData.coherence) ? `${Math.round(terrainData.coherence)}/6` : "--";
  const rawDirection = tradeDirectionLabel(trade.rawDirection);
  const finalDirection = tradeDirectionLabel(effectiveDirection);

  card.classList.toggle("is-up", terrainData.state === "UP");
  card.classList.toggle("is-down", terrainData.state === "DOWN");
  card.classList.toggle("is-blocked", effectiveAction === "BLOCK_STRONG_CONFLICT" || effectiveAction === "ADMISSION_BLOCKED");
  card.classList.toggle("is-flat", effectiveDirection === "FLAT");
  terrain("state", terrainStateLabel(terrainData.state));
  terrain("action", terrainActionLabel(effectiveAction));
  terrain("direction", `${rawDirection} → ${finalDirection}`);
  terrain("gate", formatPercent(gate * 100, 1));
  terrain("coherence", coherence);
  terrain("size", formatPercent(multiplier * 100, 1));
  terrain("levels", executionEligible ? `${formatNumber(trade.takeProfit)} / ${formatNumber(trade.stopLoss)}` : "-- / --");
  terrain("date", terrainData.date || trade.terrainDate || "--");
  terrain("note", terrainActionNote(effectiveAction, trade.alignment));
  if (gateBar) gateBar.style.width = `${Math.max(2, gate * 100).toFixed(1)}%`;
}

function terrainBaseHistory(data) {
  const source = Array.isArray(data?.terrainSeries) ? data.terrainSeries : [];
  const limit = state.terrainRange === "1Y" ? 260 : state.terrainRange === "3Y" ? 780 : source.length;
  return source.slice(-limit).map((point) => ({ ...point, time: parseDate(point.date).getTime() }));
}

function terrainHistory(data) {
  const source = terrainBaseHistory(data);
  if (source.length < 2) return source;
  const startIndex = Math.floor((state.terrainZoomStart / 100) * (source.length - 1));
  const endIndex = Math.ceil((state.terrainZoomEnd / 100) * (source.length - 1));
  return source.slice(startIndex, Math.max(startIndex + 2, endIndex + 1));
}

function updateTerrainZoomControl(data) {
  const source = terrainBaseHistory(data);
  const start = clamp(state.terrainZoomStart, 0, 95);
  const end = clamp(state.terrainZoomEnd, start + 5, 100);
  state.terrainZoomStart = start;
  state.terrainZoomEnd = end;
  if (els.terrainZoomStart) els.terrainZoomStart.value = String(start);
  if (els.terrainZoomEnd) els.terrainZoomEnd.value = String(end);
  els.terrainZoomSlider?.style.setProperty("--terrain-zoom-start", `${start}%`);
  els.terrainZoomSlider?.style.setProperty("--terrain-zoom-end", `${end}%`);
  if (!source.length) {
    if (els.terrainZoomDates) els.terrainZoomDates.textContent = "--";
    if (els.terrainZoomSummary) els.terrainZoomSummary.textContent = "暂无历史地形数据";
    return;
  }
  const startIndex = Math.floor((start / 100) * (source.length - 1));
  const endIndex = Math.ceil((end / 100) * (source.length - 1));
  const visibleCount = Math.max(1, endIndex - startIndex + 1);
  if (els.terrainZoomDates) els.terrainZoomDates.textContent = `${source[startIndex].date} — ${source[endIndex].date}`;
  if (els.terrainZoomSummary) els.terrainZoomSummary.textContent = start === 0 && end === 100 ? `显示全部 · ${source.length} 个交易日` : `已放大 · ${visibleCount} / ${source.length} 个交易日`;
}

function scheduleTerrainChartRender() {
  if (state.terrainRenderFrame) window.cancelAnimationFrame(state.terrainRenderFrame);
  state.terrainRenderFrame = window.requestAnimationFrame(() => {
    state.terrainRenderFrame = null;
    if (state.data && state.view === "terrain") renderTerrainChart(state.data);
  });
}

function setTerrainZoomWindow(changedSide) {
  const minSpan = 5;
  let start = Number(els.terrainZoomStart?.value ?? state.terrainZoomStart);
  let end = Number(els.terrainZoomEnd?.value ?? state.terrainZoomEnd);
  if (end - start < minSpan) {
    if (changedSide === "start") start = end - minSpan;
    else end = start + minSpan;
  }
  state.terrainZoomStart = clamp(start, 0, 100 - minSpan);
  state.terrainZoomEnd = clamp(end, minSpan, 100);
  updateTerrainZoomControl(state.data);
  scheduleTerrainChartRender();
}

function resetTerrainZoom() {
  state.terrainZoomStart = 0;
  state.terrainZoomEnd = 100;
}

function updateTerrainSplitFromPointer(clientY) {
  const rect = els.terrainChart?.getBoundingClientRect();
  if (!rect?.height) return;
  const svgY = ((clientY - rect.top) / rect.height) * 650;
  state.terrainSplit = clamp((svgY - 30) / (458 - 30), 0.18, 0.58);
  scheduleTerrainChartRender();
}

function bindTerrainHeightSplitter() {
  const splitter = els.terrainSplitter;
  if (!splitter) return;
  const stopDragging = (event) => {
    if (!state.terrainSplitDragging) return;
    state.terrainSplitDragging = false;
    document.body.classList.remove("is-terrain-splitting");
    if (event?.pointerId !== undefined && splitter.hasPointerCapture?.(event.pointerId)) splitter.releasePointerCapture(event.pointerId);
  };
  const startDragging = (event) => {
    event.preventDefault();
    state.terrainSplitDragging = true;
    document.body.classList.add("is-terrain-splitting");
    if (event.pointerId !== undefined) splitter.setPointerCapture?.(event.pointerId);
    updateTerrainSplitFromPointer(event.clientY);
  };
  const continueDragging = (event) => {
    if (!state.terrainSplitDragging) return;
    event.preventDefault();
    updateTerrainSplitFromPointer(event.clientY);
  };
  splitter.addEventListener("pointerdown", startDragging);
  splitter.addEventListener("mousedown", (event) => {
    if (!state.terrainSplitDragging) startDragging(event);
  });
  window.addEventListener("pointermove", continueDragging, { passive: false });
  window.addEventListener("mousemove", continueDragging, { passive: false });
  window.addEventListener("pointerup", stopDragging);
  window.addEventListener("mouseup", stopDragging);
  window.addEventListener("pointercancel", stopDragging);
  splitter.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    state.terrainSplit = clamp(state.terrainSplit + (event.key === "ArrowDown" ? 0.02 : -0.02), 0.18, 0.58);
    renderTerrainChart(state.data);
  });
}

async function ensureTerrainSeries(data) {
  if (!data || Array.isArray(data.terrainSeries)) return;
  if (state.terrainSeriesCache.has(data.symbol)) {
    data.terrainSeries = state.terrainSeriesCache.get(data.symbol);
    return;
  }
  if (!data.terrainSeriesUrl) {
    data.terrainSeries = [];
    return;
  }
  const payload = await fetchJson(data.terrainSeriesUrl);
  const series = Array.isArray(payload?.series) ? payload.series : [];
  state.terrainSeriesCache.set(data.symbol, series);
  data.terrainSeries = series;
}

function terrainPath(points, x, y, getter) {
  return points
    .map((point, index) => `${index ? "L" : "M"} ${x(point.time).toFixed(2)} ${y(getter(point)).toFixed(2)}`)
    .join(" ");
}

function terrainRibbon(points, x, y, lower, upper) {
  if (!points.length) return "";
  const top = points.map((point, index) => `${index ? "L" : "M"} ${x(point.time).toFixed(2)} ${y(upper(point)).toFixed(2)}`).join(" ");
  const bottom = points.slice().reverse().map((point) => `L ${x(point.time).toFixed(2)} ${y(lower(point)).toFixed(2)}`).join(" ");
  return `${top} ${bottom} Z`;
}

function renderTerrainSymbols() {
  if (!els.terrainSymbols || !state.manifest) return;
  els.terrainSymbols.innerHTML = state.manifest.symbols.map((item) => {
    const terrainState = item.terrain?.state || "NEUTRAL";
    const label = terrainState === "UP" ? "上升" : terrainState === "DOWN" ? "下降" : "中性";
    return `<button type="button" data-symbol="${item.symbol}" class="${terrainState.toLowerCase()}" aria-pressed="${item.symbol === state.symbol}"><strong>${item.symbol}</strong><span>${label}</span></button>`;
  }).join("");
}

function numericQuantile(values, q) {
  const sorted = values.filter(isFiniteNumber).slice().sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const mix = position - lower;
  return sorted[lower] * (1 - mix) + sorted[upper] * mix;
}

function densityColor(value) {
  const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const scaled = clamp(value, 0, 1) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const mix = scaled - index;
  return stops[index].map((channel, channelIndex) => Math.round(channel + (stops[index + 1][channelIndex] - channel) * mix));
}

function divergingColor(value) {
  const strength = clamp(Math.abs(value), 0, 1);
  const base = value >= 0 ? [190, 42, 70] : [50, 88, 190];
  return `rgba(${base[0]},${base[1]},${base[2]},${(0.08 + strength * 0.82).toFixed(3)})`;
}

function buildScalarField(history, mode, yMin, yMax, columns = 340, bins = 170) {
  const count = Math.min(columns, history.length);
  const sampled = Array.from({ length: count }, (_, index) => history[Math.round(index * (history.length - 1) / Math.max(count - 1, 1))]);
  const field = Array.from({ length: bins }, () => Array(count).fill(0));
  let maxDensity = 0;
  sampled.forEach((point, column) => {
    const centers = [...point.fast, ...point.slow].map((ema) => mode === "density" ? ema - point.close : ema);
    const spanFallback = Math.max((yMax - yMin) * 0.012, 1e-8);
    const sigma = Math.max((point.atr || 0) * (mode === "density" ? 0.35 : 0.60), spanFallback);
    for (let row = 0; row < bins; row += 1) {
      const yValue = yMin + (row / Math.max(bins - 1, 1)) * (yMax - yMin);
      let density = 0;
      centers.forEach((center) => {
        const distance = (yValue - center) / sigma;
        density += Math.exp(-0.5 * distance * distance);
      });
      field[row][column] = density;
      maxDensity = Math.max(maxDensity, density);
    }
  });
  field.forEach((row) => row.forEach((value, index) => { row[index] = maxDensity > 0 ? value / maxDensity : 0; }));
  return { field, sampled, bins, columns: count };
}

function drawScalarField(canvas, scalar, bounds) {
  const context = canvas.getContext("2d");
  canvas.width = 1160;
  canvas.height = 650;
  context.clearRect(0, 0, canvas.width, canvas.height);
  const plotWidth = bounds.historyRight - bounds.left;
  const plotHeight = bounds.bottom - bounds.top;
  const cellWidth = plotWidth / scalar.columns;
  const cellHeight = plotHeight / scalar.bins;
  scalar.field.forEach((row, rowIndex) => {
    row.forEach((value, columnIndex) => {
      const [r, g, b] = densityColor(value);
      context.fillStyle = `rgba(${r},${g},${b},${(0.10 + value * 0.78).toFixed(3)})`;
      context.fillRect(bounds.left + columnIndex * cellWidth, bounds.bottom - (rowIndex + 1) * cellHeight, cellWidth + 1, cellHeight + 1);
    });
  });

  context.lineWidth = 0.65;
  [0.20, 0.40, 0.60, 0.80].forEach((level) => {
    context.strokeStyle = `rgba(18,22,18,${0.18 + level * 0.32})`;
    context.beginPath();
    for (let column = 0; column < scalar.columns - 1; column += 1) {
      for (let row = 0; row < scalar.bins - 1; row += 1) {
        const corners = [scalar.field[row][column], scalar.field[row][column + 1], scalar.field[row + 1][column + 1], scalar.field[row + 1][column]];
        const points = [];
        const x0 = bounds.left + column * cellWidth;
        const x1 = x0 + cellWidth;
        const y0 = bounds.bottom - row * cellHeight;
        const y1 = y0 - cellHeight;
        const edge = (a, b, ax, ay, bx, by) => {
          if ((a < level && b >= level) || (a >= level && b < level)) {
            const mix = (level - a) / (b - a);
            points.push([ax + (bx - ax) * mix, ay + (by - ay) * mix]);
          }
        };
        edge(corners[0], corners[1], x0, y0, x1, y0);
        edge(corners[1], corners[2], x1, y0, x1, y1);
        edge(corners[2], corners[3], x1, y1, x0, y1);
        edge(corners[3], corners[0], x0, y1, x0, y0);
        for (let index = 0; index + 1 < points.length; index += 2) {
          context.moveTo(points[index][0], points[index][1]);
          context.lineTo(points[index + 1][0], points[index + 1][1]);
        }
      }
    }
    context.stroke();
  });

  const barX = 1113;
  const gradient = context.createLinearGradient(0, bounds.bottom, 0, bounds.top);
  [0, 0.25, 0.5, 0.75, 1].forEach((stop) => {
    const [r, g, b] = densityColor(stop);
    gradient.addColorStop(stop, `rgb(${r},${g},${b})`);
  });
  context.fillStyle = gradient;
  context.fillRect(barX, bounds.top, 13, bounds.bottom - bounds.top);
}

function ridgeContourPath(history, x, y, scoreNorm, level, sign) {
  let path = "";
  let drawing = false;
  history.forEach((point, index) => {
    const height = scoreNorm[index];
    if (height < level || !point.atr) {
      drawing = false;
      return;
    }
    const offset = point.atr * 0.60 * Math.sqrt(Math.max(0, -2 * Math.log(level / Math.max(height, 1e-6))));
    const command = drawing ? "L" : "M";
    path += `${command} ${x(point.time).toFixed(2)} ${y(point.close + sign * offset).toFixed(2)} `;
    drawing = true;
  });
  return path;
}

function renderTerrainChart(data) {
  if (!els.terrainChart || !els.terrainField) return;
  const history = terrainHistory(data);
  if (!history.length) {
    els.terrainChart.innerHTML = `<text x="580" y="325" text-anchor="middle" class="terrain-empty">暂无 GMMA 历史地形数据</text>`;
    els.terrainField.getContext("2d")?.clearRect(0, 0, els.terrainField.width, els.terrainField.height);
    return;
  }

  const mode = state.terrainMode;
  const width = 1160;
  const left = 72;
  const right = 62;
  const actualTop = 30;
  const priceBottom = 458;
  const splitY = actualTop + clamp(state.terrainSplit, 0.18, 0.58) * (priceBottom - actualTop);
  const actualBottom = splitY - 17;
  const top = splitY + 17;
  const layerTop = 510;
  const layerBottom = 594;
  const anchor = history[history.length - 1];
  const weekly = currentWeeklyView(data);
  const futurePlot = weekly.series.filter(point => isFiniteNumber(point.forecast))
    .map(point => ({...point, time:parseDate(point.date).getTime()}));
  const showFuture = state.terrainZoomEnd === 100 && futurePlot.length > 1 && mode === "price";
  const endTime = showFuture ? Math.max(anchor.time, futurePlot.at(-1).time) : anchor.time;
  const startTime = history[0].time;
  const plotRight = width - right;
  const x = (time) => left + ((time - startTime) / Math.max(endTime - startTime, 1)) * (plotRight - left);
  const historyRight = x(anchor.time);

  let actualMin = Math.min(...history.map((point) => point.close));
  let actualMax = Math.max(...history.map((point) => point.close));
  const actualPad = Math.max((actualMax - actualMin) * 0.10, Math.abs(actualMax) * 0.001);
  actualMin -= actualPad;
  actualMax += actualPad;
  const actualY = (value) => actualBottom - ((value - actualMin) / Math.max(actualMax - actualMin, 1e-12)) * (actualBottom - actualTop);
  const actualPath = terrainPath(history, x, actualY, (point) => point.close);

  const scaleHistory = state.terrainScaleMode === "global" ? terrainBaseHistory(data) : history;
  const deviations = scaleHistory.flatMap((point) => [...point.fast, ...point.slow].map((ema) => ema - point.close));
  const priceValues = scaleHistory.flatMap((point) => [point.close, ...point.fast, ...point.slow]);
  const futurePrices = futurePlot.flatMap((point) => [point.forecast, point.lower, point.upper]).filter(isFiniteNumber);
  let yMin;
  let yMax;
  if (mode === "density") {
    yMin = state.terrainScaleMode === "global" ? Math.min(...deviations) : numericQuantile(deviations, 0.01);
    yMax = state.terrainScaleMode === "global" ? Math.max(...deviations) : numericQuantile(deviations, 0.99);
    const pad = Math.max((yMax - yMin) * (state.terrainScaleMode === "global" ? 0.06 : 0.12), 1e-8);
    yMin -= pad;
    yMax += pad;
  } else {
    yMin = Math.min(...priceValues, ...futurePrices);
    yMax = Math.max(...priceValues, ...futurePrices);
    const pad = Math.max((yMax - yMin) * 0.08, Math.abs(yMax) * 0.002);
    yMin -= pad;
    yMax += pad;
  }
  const y = (value) => priceBottom - ((value - yMin) / Math.max(yMax - yMin, 1e-12)) * (priceBottom - top);
  const scalar = buildScalarField(history, mode, yMin, yMax);
  drawScalarField(els.terrainField, scalar, { left, historyRight, top, bottom: priceBottom });

  const scores = history.map((point) => point.score || 0);
  const scoreLo = numericQuantile(scores, 0.05);
  const scoreHi = Math.max(numericQuantile(scores, 0.95), scoreLo + 1e-12);
  const scoreNorm = scores.map((value) => clamp((value - scoreLo) / (scoreHi - scoreLo), 0, 1));
  const yTicks = axisTicks(yMin, yMax, 5);
  const xTicks = Array.from({ length: 6 }, (_, index) => startTime + ((endTime - startTime) * index) / 5);

  const ridgeLines = mode === "price" ? [0.25, 0.45, 0.65, 0.85].flatMap((level) => [-1, 1].map((sign) => `<path class="terrain-ridge level-${String(level).replace(".", "-")}" d="${ridgeContourPath(history, x, y, scoreNorm, level, sign)}"></path>`)).join("") : "";
  const closeSegments = mode === "price" ? history.slice(0, -1).map((point, index) => {
    const next = history[index + 1];
    const signedGate = (point.gate || 0) * Math.sign(point.trend || 0);
    const color = signedGate >= 0 ? `rgba(190,42,70,${(0.35 + Math.abs(signedGate) * 0.65).toFixed(3)})` : `rgba(50,88,190,${(0.35 + Math.abs(signedGate) * 0.65).toFixed(3)})`;
    return `<line class="terrain-energy-segment" x1="${x(point.time)}" y1="${y(point.close)}" x2="${x(next.time)}" y2="${y(next.close)}" stroke="${color}" stroke-width="${(0.9 + scoreNorm[index] * 2.4).toFixed(2)}"></line>`;
  }).join("") : "";

  const areaScales = Array.from({ length: 6 }, (_, layer) => Math.max(numericQuantile(history.map((point) => Math.abs(point.area?.[layer] || 0)), 0.95), 1e-12));
  const weights = [0.35, 0.25, 0.18, 0.12, 0.07, 0.03];
  const layerStride = Math.max(1, Math.ceil(history.length / 190));
  const layerCells = [];
  for (let index = 0; index < history.length; index += layerStride) {
    const point = history[index];
    const next = history[Math.min(index + layerStride, history.length - 1)];
    const master = Math.sign(point.d?.[0] || 0);
    for (let layer = 0; layer < 6; layer += 1) {
      const aligned = Math.sign(point.d?.[layer] || 0) === master && master !== 0;
      const magnitude = clamp(Math.abs(point.area?.[layer] || 0) / areaScales[layer], 0, 1) * weights[layer] / weights[0];
      const signed = (aligned ? magnitude : -magnitude) * Math.sign(point.trend || 0);
      const cellY = layerTop + (5 - layer) * ((layerBottom - layerTop) / 6);
      layerCells.push(`<rect x="${x(point.time)}" y="${cellY}" width="${Math.max(1, x(next.time) - x(point.time) + 0.6)}" height="${(layerBottom - layerTop) / 6 + 0.4}" fill="${divergingColor(signed)}"></rect>`);
    }
  }

  const emaDeviationLines = "";
  const futureBand = showFuture && futurePlot.every(p=>isFiniteNumber(p.lower)&&isFiniteNumber(p.upper)) ? terrainRibbon(futurePlot, x, y, (point) => point.lower, (point) => point.upper) : "";
  const futureLine = showFuture ? terrainPath(futurePlot, x, y, (point) => point.forecast) : "";

  els.terrainChart.innerHTML = `
    <title>${data.symbol} GMMA 标量密度、能量山脊与未来预测</title>
    <desc>顶部独立显示实际行情，主图区显示十二条 GMMA 经高斯核转换后的标量密度，底部 A1 至 A6 显示转换能量贡献。鼠标悬停可读取具体日期。</desc>
    <defs>
      <linearGradient id="terrain-future-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c18b21" stop-opacity="0.25"></stop><stop offset="1" stop-color="#c18b21" stop-opacity="0.04"></stop></linearGradient>
      <clipPath id="terrain-main-clip"><rect x="${left}" y="${top}" width="${plotRight - left}" height="${priceBottom - top}"></rect></clipPath>
    </defs>
    <rect class="terrain-actual-panel" x="${left}" y="${actualTop}" width="${historyRight - left}" height="${actualBottom - actualTop}"></rect>
    <text class="terrain-actual-label" x="${left}" y="${actualTop - 10}">ACTUAL MARKET / 实际行情走势</text>
    <text class="terrain-actual-axis" x="${left - 10}" y="${actualTop + 5}" text-anchor="end">${formatNumber(actualMax)}</text>
    <text class="terrain-actual-axis" x="${left - 10}" y="${actualBottom}" text-anchor="end">${formatNumber(actualMin)}</text>
    ${yTicks.map((tick) => `<line class="terrain-grid" x1="${left}" x2="${plotRight}" y1="${y(tick)}" y2="${y(tick)}"></line><text class="terrain-axis-label" x="${left - 10}" y="${y(tick) + 4}" text-anchor="end">${mode === "density" ? formatSigned(tick) : formatNumber(tick)}</text>`).join("")}
    ${xTicks.map((tick) => `<line class="terrain-grid vertical" x1="${x(tick)}" x2="${x(tick)}" y1="${actualTop}" y2="${layerBottom}"></line><text class="terrain-axis-label" x="${x(tick)}" y="${layerBottom + 27}" text-anchor="middle">${new Date(tick).toISOString().slice(0, 7)}</text>`).join("")}
    <text class="terrain-scale-label" x="${plotRight}" y="${top - 10}" text-anchor="end">Y-SCALE / ${state.terrainScaleMode === "global" ? "GLOBAL EXTREMES" : "LOCAL DETAIL"}</text>
    <g clip-path="url(#terrain-main-clip)">
      ${emaDeviationLines}${ridgeLines}${closeSegments}
      ${mode === "density" ? `<line class="terrain-zero" x1="${left}" x2="${historyRight}" y1="${y(0)}" y2="${y(0)}"></line>` : ""}
      ${showFuture ? `<path class="terrain-future-band" d="${futureBand}"></path><path class="terrain-future-line" d="${futureLine}"></path>` : ""}
    </g>
    <line class="terrain-now" x1="${historyRight}" x2="${historyRight}" y1="${actualTop}" y2="${layerBottom}"></line>
    <text class="terrain-now-label" x="${historyRight - 7}" y="${top + 14}" text-anchor="end">${state.terrainZoomEnd === 100 ? "NOW" : "WINDOW END"}</text>
    <g class="terrain-layer-energy">${layerCells.join("")}</g>
    ${Array.from({ length: 6 }, (_, index) => `<text class="terrain-layer-label" x="${left - 9}" y="${layerTop + (5 - index + 0.72) * ((layerBottom - layerTop) / 6)}" text-anchor="end">A${index + 1}</text>`).join("")}
    <text class="terrain-gate-label" x="${left}" y="${layerTop - 12}">LAYER ENERGY / 蓝=下降贡献 · 红=上升贡献</text>
    <text class="terrain-density-label" x="1131" y="${top + 8}">1.0</text><text class="terrain-density-label" x="1131" y="${priceBottom}">0</text><text class="terrain-density-label vertical" x="1149" y="${(top + priceBottom) / 2}">DENSITY</text>
    <path class="terrain-actual-halo" d="${actualPath}"></path>
    <path class="terrain-actual-line" d="${actualPath}"></path>
    <circle class="terrain-actual-last" cx="${historyRight}" cy="${actualY(anchor.close)}" r="4.5"></circle>
    <text class="terrain-actual-value" x="${historyRight - 8}" y="${actualY(anchor.close) - 8}" text-anchor="end">${formatNumber(anchor.close)}</text>
    <line class="terrain-cursor" data-terrain-cursor x1="0" x2="0" y1="${actualTop}" y2="${layerBottom}" hidden></line>
    <circle class="terrain-hover-marker" data-terrain-hover-marker cx="0" cy="0" r="5" hidden></circle>
  `;
  if (els.terrainSplitter) {
    els.terrainSplitter.style.top = `${(splitY / 650) * 100}%`;
    els.terrainSplitter.setAttribute("aria-label", `上下拖动调整图形高度。实际行情约 ${Math.round(actualBottom - actualTop)}，等高线约 ${Math.round(priceBottom - top)}`);
  }

  const cursor = els.terrainChart.querySelector("[data-terrain-cursor]");
  const hoverMarker = els.terrainChart.querySelector("[data-terrain-hover-marker]");
  els.terrainChart.onmousemove = (event) => {
    const rect = els.terrainChart.getBoundingClientRect();
    const svgX = ((event.clientX - rect.left) / rect.width) * width;
    const ratio = clamp((svgX - left) / Math.max(historyRight - left, 1), 0, 1);
    const point = history[Math.round(ratio * (history.length - 1))];
    const cursorX = x(point.time);
    cursor.hidden = false;
    cursor.setAttribute("x1", cursorX);
    cursor.setAttribute("x2", cursorX);
    hoverMarker.hidden = false;
    hoverMarker.setAttribute("cx", cursorX);
    hoverMarker.setAttribute("cy", actualY(point.close));
    els.terrainTooltip.innerHTML = `<strong>${point.date}</strong><span>收盘 ${formatNumber(point.close)}</span><span>地形强度 ${formatPercent(point.gate * 100, 1)}</span><span>转化能量/ATR ${formatNumber(point.energyAtr)}</span><span>一致度 ${point.coherence}/6</span>`;
    els.terrainTooltip.hidden = false;
    els.terrainTooltip.style.left = `${clamp(event.clientX - rect.left + 14, 8, rect.width - 180)}px`;
    els.terrainTooltip.style.top = `${clamp(event.clientY - rect.top - 82, 8, rect.height - 110)}px`;
  };
  els.terrainChart.onmouseleave = () => {
    cursor.hidden = true;
    hoverMarker.hidden = true;
    els.terrainTooltip.hidden = true;
  };
}

function renderTerrainPage(data) {
  if (!data || !els.terrainView) return;
  const latest = data.terrainSeries?.at(-1);
  const terrainData = latest && {state:latest.trend>0?'UP':latest.trend<0?'DOWN':'NEUTRAL',
    gate:latest.gate, coherence:latest.coherence, energyAtr:latest.energyAtr,
    trendScore:latest.score, regimeAge:latest.regimeAge};
  const trade = null;
  terrainPage("symbol", data.symbol);
  const last = data.terrainSeries?.at(-1);
  const weekly = data.rollingReference?.weekly;
  terrainPage("subtitle", `${data.name} · GMMA 截至 ${last?.date || '--'} · V0.1.2 周频起点 ${weekly?.latestActual?.date || '--'}`);
  terrainPage("state", terrainStateLabel(terrainData?.state));
  terrainPage("action", terrainActionLabel(trade?.action));
  terrainPage("direction", `${tradeDirectionLabel(trade?.rawDirection)} → ${tradeDirectionLabel(trade?.direction)}`);
  terrainPage("gate", isFiniteNumber(terrainData?.gate) ? formatPercent(terrainData.gate * 100, 1) : "--");
  terrainPage("coherence", isFiniteNumber(terrainData?.coherence) ? `${Math.round(terrainData.coherence)}/6` : "--");
  terrainPage("energy", isFiniteNumber(terrainData?.energyAtr) ? formatNumber(terrainData.energyAtr) : "--");
  terrainPage("score", isFiniteNumber(terrainData?.trendScore) ? formatNumber(terrainData.trendScore) : "--");
  terrainPage("size", isFiniteNumber(trade?.sizeMultiplier) ? formatPercent(trade.sizeMultiplier * 100, 1) : "--");
  terrainPage("regime", isFiniteNumber(terrainData?.regimeAge) ? `${Math.round(terrainData.regimeAge)} 个交易日` : "--");
  terrainPage("target", formatNumber(trade?.targetPrice));
  terrainPage("levels", `${formatNumber(trade?.takeProfit)} / ${formatNumber(trade?.stopLoss)}`);
  terrainPage("note", terrainActionNote(trade?.action, trade?.alignment));
  els.terrainView.classList.toggle("is-up", terrainData?.state === "UP");
  els.terrainView.classList.toggle("is-down", terrainData?.state === "DOWN");
  document.querySelectorAll("[data-terrain-range]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.terrainRange === state.terrainRange)));
  document.querySelectorAll("[data-terrain-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.terrainMode === state.terrainMode)));
  document.querySelectorAll("[data-terrain-scale]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.terrainScale === state.terrainScaleMode)));
  renderTerrainSymbols();
  updateTerrainZoomControl(data);
  renderTerrainChart(data);
}

function currentWeeklyView(data) {
  const batch = data.rollingReference?.weekly;
  if (!batch) throw new Error('缺少正式周频参考批次');
  const observed = new Map(data.series.filter(p=>p.date<batch.latestActual.date && isFiniteNumber(p.actual))
    .map(p=>[p.date,{date:p.date,actual:p.actual,forecast:null,future:false}]));
  for (const point of batch.issuedActuals || []) observed.set(point.date, {...point, forecast:null});
  return {...data, ...batch, forecastScope:'ROLLING_REFERENCE_AS_ISSUED',
    series:[...observed.values()].sort((a,b)=>a.date.localeCompare(b.date))
      .concat(batch.series.map(p=>({...p,evaluationEligible:false})))};
}

function futureSeries(data) {
  return data.series.filter((point) => point.future && isFiniteNumber(point.forecast));
}

function atlasPoint(data, weekIndex) {
  const future = futureSeries(data);
  const point = future[Math.min(weekIndex, Math.max(0, future.length - 1))];
  if (!point) return null;
  const quality = data.qualityByHorizon?.find(row=>row.horizon===point.horizon);
  const metrics = {samples:quality?.sampleCount || 0,mape:quality?.mape ?? null};
  const baseline = state.atlasBaselines.get(data.symbol) || buildAtlasBaseline(data);
  const move = ((point.forecast / data.latestActual.value) - 1) * 100;
  const uncertainty = baseline.realizedVolatility * Math.sqrt(point.horizon);
  const confidence = metrics.samples ? qualityScore(metrics) : null;
  const peerQuality = [...state.atlasData.values()].map(peer=> {
    const row = peer.qualityByHorizon?.find(row=>row.horizon===point.horizon);
    return row?.sampleCount && Number.isFinite(row.mape) ? -row.mape : null;
  });
  const peerVolatility = [...state.atlasBaselines.values()].map(peer=>peer.realizedVolatility);
  const qualityPercentile = percentileRank(peerQuality, confidence === null ? null : -metrics.mape);
  const uncertaintyPercentile = percentileRank(peerVolatility, baseline.realizedVolatility);
  const xSignal = move / baseline.realizedVolatility;
  const ySignal = (qualityPercentile - 0.5) * 2;
  const zSignal = (uncertaintyPercentile - 0.5) * 2;
  return {
    data,
    point,
    metrics,
    move,
    uncertainty,
    confidence,
    xSignal,
    ySignal,
    zSignal,
    qualityPercentile,
    uncertaintyPercentile,
    weekIndex,
  };
}

function atlasSnapshots(weekIndex = state.atlasWeek) {
  return allSymbols()
    .map((symbol) => state.atlasData.get(symbol))
    .filter(Boolean)
    .map((data) => atlasPoint(data, weekIndex))
    .filter(Boolean);
}

function atlasMoveExtent(snapshots) {
  const moves = snapshots.map((snapshot) => Math.abs(snapshot.xSignal));
  return Math.max(1.25, Math.ceil(Math.max(...moves, 0) * 1.15 * 4) / 4);
}

function atlasSpaceExtents(snapshots) {
  return {
    x: atlasMoveExtent(snapshots),
  };
}

function atlasWorldPoint(snapshot, extents) {
  return {
    x: (clamp(snapshot.xSignal, -extents.x, extents.x) / extents.x) * 370,
    y: clamp(snapshot.ySignal, -1, 1) * 220,
    z: clamp(snapshot.zSignal, -1, 1) * 250,
  };
}

function projectWorldPoint(world) {
  const { yaw, pitch, zoom } = state.atlasCamera;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const rotatedX = world.x * cosYaw - world.z * sinYaw;
  const yawDepth = world.x * sinYaw + world.z * cosYaw;
  const rotatedY = world.y * cosPitch - yawDepth * sinPitch;
  const depth = world.y * sinPitch + yawDepth * cosPitch;
  const perspective = clamp(860 / (860 - depth * 0.72), 0.62, 1.7);
  return {
    x: 500 + rotatedX * zoom * perspective,
    y: 310 - rotatedY * zoom * perspective,
    depth,
    scale: perspective,
  };
}

function projectAtlasPoint(snapshot, extents) {
  return projectWorldPoint(atlasWorldPoint(snapshot, extents));
}

function worldPath(points) {
  return points.map((point, index) => {
    const position = projectWorldPoint(point);
    return `${index ? "L" : "M"}${position.x.toFixed(1)},${position.y.toFixed(1)}`;
  }).join(" ");
}

function atlasTrailPath(data, extents) {
  return futureSeries(data)
    .map((_, index) => atlasPoint(data, index))
    .filter(Boolean)
    .map((snapshot, index) => {
      const position = projectAtlasPoint(snapshot, extents);
      return `${index ? "L" : "M"}${position.x.toFixed(1)},${position.y.toFixed(1)}`;
    })
    .join(" ");
}

function atlasSceneGrid() {
  const lines = [];
  [-360, -180, 0, 180, 360].forEach((x) => {
    lines.push(`<path class="atlas-grid-3d" d="${worldPath([{ x, y: -220, z: -250 }, { x, y: -220, z: 250 }])}"></path>`);
  });
  [-250, -125, 0, 125, 250].forEach((z) => {
    lines.push(`<path class="atlas-grid-3d" d="${worldPath([{ x: -370, y: -220, z }, { x: 370, y: -220, z }])}"></path>`);
  });

  const axes = [
    { key: "X", className: "x", points: [{ x: -410, y: 0, z: 0 }, { x: 410, y: 0, z: 0 }] },
    { key: "Y", className: "y", points: [{ x: 0, y: -250, z: 0 }, { x: 0, y: 250, z: 0 }] },
    { key: "Z", className: "z", points: [{ x: 0, y: 0, z: -290 }, { x: 0, y: 0, z: 290 }] },
  ];
  const axisMarkup = axes.map((axis) => {
    const negative = projectWorldPoint(axis.points[0]);
    const positive = projectWorldPoint(axis.points[1]);
    return `
      <path class="atlas-axis-3d ${axis.className}" d="${worldPath(axis.points)}"></path>
      <text class="atlas-axis-label-3d ${axis.className}" x="${negative.x}" y="${negative.y - 8}">${axis.key}−</text>
      <text class="atlas-axis-label-3d ${axis.className}" x="${positive.x}" y="${positive.y - 8}">${axis.key}+</text>
    `;
  }).join("");
  return `${lines.join("")}${axisMarkup}`;
}

function setAtlasSpaceCopy(mode) {
  const tunnel = mode === "tunnel";
  text("[data-atlas-space-title]", tunnel ? "TIME TUNNEL / 历史—未来" : "MARKET COORDINATES / 市场坐标");
  document.querySelector('[data-atlas-axis="x"]').textContent = tunnel ? "T−历史 / T+未来" : "X−看跌 / X+看涨";
  document.querySelector('[data-atlas-axis="y"]').textContent = tunnel ? "Y−下跌 / Y+上涨" : "Y−弱 / Y+强";
  document.querySelector('[data-atlas-axis="z"]').textContent = tunnel ? "Z−低估 / Z+高估" : "Z−确定 / Z+不确定";
  document.querySelector('[data-atlas-key="x"]').textContent = tunnel ? "T" : "X";
  document.querySelector('[data-atlas-key="y"]').textContent = "Y";
  document.querySelector('[data-atlas-key="z"]').textContent = "Z";
  document.querySelectorAll("[data-atlas-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.atlasMode === mode));
  });
  els.constellationView?.classList.toggle("mode-tunnel", tunnel);
}

function projectedPolygon(points) {
  return points.map((point) => {
    const projected = projectWorldPoint(point);
    return `${projected.x.toFixed(1)},${projected.y.toFixed(1)}`;
  }).join(" ");
}

function buildTimeTunnel(data) {
  const historical = data.series
    .filter((point) => !point.future && isFiniteNumber(point.actual))
    .slice(-52);
  const future = futureSeries(data);
  const reference = data.latestActual.value;
  const toReturn = (value) => isFiniteNumber(value) ? ((value / reference) - 1) * 100 : null;

  const horizonOne = new Map((data.issuedComparisons || [])
    .filter(row => row.horizon === 1 && isFiniteNumber(row.forecast) && isFiniteNumber(row.actual))
    .map(row => [row.target, row]));
  const historyRecords = historical.map((point, index) => ({
    comparison: horizonOne.get(point.date),
    point,
    step: index - historical.length + 1,
    actualReturn: toReturn(point.actual),
    forecastReturn: toReturn(horizonOne.get(point.date)?.forecast),
    error: horizonOne.has(point.date)
      ? ((horizonOne.get(point.date).forecast / horizonOne.get(point.date).actual) - 1) * 100 : null,
  }));
  const baseline = state.atlasBaselines.get(data.symbol) || buildAtlasBaseline(data);
  const futureRecords = future.map((point, index) => {
    const uncertainty = baseline.realizedVolatility * Math.sqrt(point.horizon);
    return {
      point, step: index + 1, forecastReturn: toReturn(point.forecast), uncertainty,
      lowerReturn: toReturn(point.forecast * (1 - uncertainty / 100)),
      upperReturn: toReturn(point.forecast * (1 + uncertainty / 100)),
    };
  });
  const yValues = historyRecords.flatMap((item) => [item.actualReturn, item.forecastReturn])
    .concat(futureRecords.flatMap((item) => [item.forecastReturn, item.lowerReturn, item.upperReturn]))
    .filter(Number.isFinite);
  const zValues = historyRecords.map((item) => Math.abs(item.error)).filter(Number.isFinite)
    .concat(futureRecords.map((item) => item.uncertainty).filter(Number.isFinite));
  const yExtent = Math.max(1, Math.max(...yValues.map(Math.abs), 0) * 1.08);
  const zExtent = Math.max(0.25, Math.max(...zValues, 0) * 1.08);
  const historyDenominator = Math.max(1, historical.length - 1);
  const futureDenominator = Math.max(1, future.length);
  const timeX = (step) => step <= 0 ? (step / historyDenominator) * 370 : (step / futureDenominator) * 370;
  const priceY = (value) => (clamp(value ?? 0, -yExtent, yExtent) / yExtent) * 220;
  const errorZ = (value) => (clamp(value ?? 0, -zExtent, zExtent) / zExtent) * 220;

  return {
    historical,
    future,
    historyRecords,
    futureRecords,
    yExtent,
    zExtent,
    actualWorld: historyRecords.map((item) => ({ x: timeX(item.step), y: priceY(item.actualReturn), z: 0 })),
    historyForecastWorld: historyRecords.filter((item) => Number.isFinite(item.forecastReturn) && Number.isFinite(item.error))
      .map((item) => ({ x: timeX(item.step), y: priceY(item.forecastReturn), z: errorZ(item.error) })),
    futureWorld: futureRecords.map((item) => ({ x: timeX(item.step), y: priceY(item.forecastReturn), z: 0 })),
    futureUpperWorld: futureRecords.map((item) => ({ x: timeX(item.step), y: priceY(item.upperReturn), z: errorZ(item.uncertainty) })),
    futureLowerWorld: futureRecords.map((item) => ({ x: timeX(item.step), y: priceY(item.lowerReturn), z: errorZ(-item.uncertainty) })),
    timeX,
    priceY,
    errorZ,
  };
}

function timeTunnelSceneGrid() {
  const lines = [];
  [-220, -110, 0, 110, 220].forEach((z) => {
    lines.push(`<path class="atlas-grid-3d tunnel" d="${worldPath([{ x: -390, y: -220, z }, { x: 390, y: -220, z }])}"></path>`);
  });
  [-220, 0, 220].forEach((y) => {
    lines.push(`<path class="atlas-grid-3d tunnel" d="${worldPath([{ x: -390, y, z: -220 }, { x: 390, y, z: -220 }])}"></path>`);
  });
  const zeroPlane = projectedPolygon([
    { x: 0, y: -235, z: -235 },
    { x: 0, y: 235, z: -235 },
    { x: 0, y: 235, z: 235 },
    { x: 0, y: -235, z: 235 },
  ]);
  const axes = [
    { labels: ["T−", "T+"], className: "x", points: [{ x: -410, y: 0, z: 0 }, { x: 410, y: 0, z: 0 }] },
    { labels: ["Y−", "Y+"], className: "y", points: [{ x: 0, y: -250, z: 0 }, { x: 0, y: 250, z: 0 }] },
    { labels: ["Z−", "Z+"], className: "z", points: [{ x: 0, y: 0, z: -250 }, { x: 0, y: 0, z: 250 }] },
  ].map((axis) => {
    const negative = projectWorldPoint(axis.points[0]);
    const positive = projectWorldPoint(axis.points[1]);
    return `
      <path class="atlas-axis-3d ${axis.className}" d="${worldPath(axis.points)}"></path>
      <text class="atlas-axis-label-3d ${axis.className}" x="${negative.x}" y="${negative.y - 8}">${axis.labels[0]}</text>
      <text class="atlas-axis-label-3d ${axis.className}" x="${positive.x}" y="${positive.y - 8}">${axis.labels[1]}</text>
    `;
  }).join("");
  return `<polygon class="tunnel-now-plane" points="${zeroPlane}"></polygon>${lines.join("")}${axes}`;
}

function selectedAtlasSnapshot() {
  const selected = state.atlasData.get(state.symbol) || state.atlasData.values().next().value;
  return selected ? atlasPoint(selected, state.atlasWeek) : null;
}

function renderAtlasFocus(snapshot, snapshots) {
  if (!snapshot) return;
  const { data, point, move, confidence } = snapshot;
  const index = allSymbols().indexOf(data.symbol) + 1;
  const lower = isFiniteNumber(point.lower) ? formatNumber(point.lower) : "--";
  const upper = isFiniteNumber(point.upper) ? formatNumber(point.upper) : "--";
  const direction = move > 0.01 ? "上行" : move < -0.01 ? "下行" : "近乎持平";

  atlas("index", `${String(index).padStart(2, "0")} / ${String(snapshots.length).padStart(2, "0")}`);
  atlas("group", data.group);
  atlas("symbol", data.symbol);
  atlas("name", data.name);
  atlas("actual", formatNumber(data.latestActual.value));
  atlas("forecast", formatNumber(point.forecast));
  atlas("move", `${move > 0 ? "+" : ""}${formatPercent(move, 2)}`);
  atlas("confidence", confidence === null ? "暂无成熟样本" : `${Math.round(confidence)} / 100 · ${snapshot.metrics.samples} 个样本`);
  atlas("uncertainty", formatPercent(snapshot.uncertainty, 2));
  atlas("range", `${lower} — ${upper}`);
  const yRelative = snapshot.ySignal * 50;
  const zRelative = snapshot.zSignal * 50;
  atlas("coordinate", `X ${snapshot.xSignal > 0 ? "+" : ""}${snapshot.xSignal.toFixed(2)}σ / Y ${yRelative >= 0 ? "+" : ""}${yRelative.toFixed(0)} / Z ${zRelative >= 0 ? "+" : ""}${zRelative.toFixed(0)}`);
  atlas("date", point.date);
  atlas("note", `${point.date} 的模型路径指向${direction}，标准化方向强度为 ${snapshot.xSignal > 0 ? "+" : ""}${snapshot.xSignal.toFixed(2)}σ。Y ${yRelative >= 0 ? "+" : ""}${yRelative.toFixed(0)} 表示同期限已兑现预测误差的横截面排名（无样本时居中），Z ${zRelative >= 0 ? "+" : ""}${zRelative.toFixed(0)} 表示历史周波动的横截面排名。波动按期限平方根缩放，仅供空间对照。`);

  const focus = document.querySelector(".atlas-focus");
  focus?.classList.toggle("is-up", move >= 0);
  focus?.classList.toggle("is-down", move < 0);
}

function renderAtlasControls(currentDate) {
  atlas("horizon", `WEEK ${String(state.atlasWeek + 1).padStart(2, "0")}`);
  atlas("date", currentDate || "--");
  atlas("updated", (state.atlasData.get(state.symbol)?.issuedAt || "").slice(0,10));
  const yawDegrees = Math.round((state.atlasCamera.yaw * 180) / Math.PI);
  const pitchDegrees = Math.round((state.atlasCamera.pitch * 180) / Math.PI);
  atlas("camera", `YAW ${yawDegrees}° / PITCH ${pitchDegrees}° / ${state.atlasCamera.zoom.toFixed(1)}×`);
  atlas("zoom", `${Math.round(state.atlasCamera.zoom * 100)}%`);
  if (els.atlasZoom) els.atlasZoom.value = String(Math.round(state.atlasCamera.zoom * 100));
  els.atlasWeek.value = String(state.atlasWeek);
  els.atlasWeekmarks.innerHTML = Array.from({ length: Number(els.atlasWeek.max) + 1 }, (_, index) => `
    <button type="button" data-atlas-week-jump="${index}" class="${index === state.atlasWeek ? "active" : ""}">
      W${String(index + 1).padStart(2, "0")}
    </button>
  `).join("");
}

function renderTimeTunnel(snapshots, selected) {
  const data = state.atlasData.get(state.symbol) || state.atlasData.values().next().value;
  if (!data || !selected) return;
  const tunnel = buildTimeTunnel(data);
  const bandPoints = tunnel.futureUpperWorld.concat([...tunnel.futureLowerWorld].reverse());
  const band = projectedPolygon(bandPoints);
  const connectorStep = Math.max(1, Math.floor(tunnel.historyRecords.length / 13));
  const errorConnectors = tunnel.historyRecords.map((item, index) => {
    if (index % connectorStep !== 0 || !Number.isFinite(item.forecastReturn) || !Number.isFinite(item.error)) return "";
    const actual = tunnel.actualWorld[index];
    const forecast = {
      x: tunnel.timeX(item.step),
      y: tunnel.priceY(item.forecastReturn),
      z: tunnel.errorZ(item.error),
    };
    const errorClass = item.error >= 0 ? " over" : " under";
    return `<path class="tunnel-error-link${errorClass}" d="${worldPath([actual, forecast])}"></path>`;
  }).join("");
  const selectedFutureIndex = Math.min(state.atlasWeek, Math.max(0, tunnel.futureWorld.length - 1));
  const selectedFuture = tunnel.futureWorld[selectedFutureIndex];
  const selectedUpper = tunnel.futureUpperWorld[selectedFutureIndex];
  const selectedLower = tunnel.futureLowerWorld[selectedFutureIndex];
  const selectionCross = selectedFuture && selectedUpper && selectedLower
    ? `<path class="tunnel-selection-cross" d="${worldPath([selectedLower, selectedUpper])}"></path>`
    : "";

  els.atlasSvg.innerHTML = `
    <defs>
      <linearGradient id="tunnel-band-gradient" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#ad8cff" stop-opacity="0.04" />
        <stop offset="1" stop-color="#ad8cff" stop-opacity="0.28" />
      </linearGradient>
    </defs>
    ${timeTunnelSceneGrid()}
    ${bandPoints.length ? `<polygon class="tunnel-future-band" points="${band}"></polygon>` : ""}
    ${errorConnectors}
    <path class="tunnel-actual-path" d="${worldPath(tunnel.actualWorld)}"></path>
    <path class="tunnel-history-forecast" d="${worldPath(tunnel.historyForecastWorld)}"></path>
    <path class="tunnel-future-path ${selected.move >= 0 ? "up" : "down"}" d="${worldPath(tunnel.futureWorld)}"></path>
    <path class="tunnel-boundary upper" d="${worldPath(tunnel.futureUpperWorld)}"></path>
    <path class="tunnel-boundary lower" d="${worldPath(tunnel.futureLowerWorld)}"></path>
    ${selectionCross}
  `;

  const currentWorld = tunnel.actualWorld[tunnel.actualWorld.length - 1];
  const currentPosition = currentWorld ? projectWorldPoint(currentWorld) : null;
  const futurePosition = selectedFuture ? projectWorldPoint(selectedFuture) : null;
  els.atlasNodes.innerHTML = `
    ${currentPosition ? `
      <div class="tunnel-marker actual" style="--atlas-x:${(currentPosition.x / 10).toFixed(2)}%;--atlas-y:${(currentPosition.y / 6.2).toFixed(2)}%">
        <i></i><strong>NOW / ACTUAL</strong><small>${formatNumber(data.latestActual.value)}</small>
      </div>
    ` : ""}
    ${futurePosition ? `
      <div class="tunnel-marker forecast ${selected.move >= 0 ? "up" : "down"}" style="--atlas-x:${(futurePosition.x / 10).toFixed(2)}%;--atlas-y:${(futurePosition.y / 6.2).toFixed(2)}%">
        <i></i><strong>W${String(state.atlasWeek + 1).padStart(2, "0")} / FORECAST</strong><small>${formatNumber(selected.point.forecast)}</small>
      </div>
    ` : ""}
  `;

  renderAtlasFocus(selected, snapshots);
  const historicalErrors = tunnel.historyRecords.map((item) => Math.abs(item.error)).filter(Number.isFinite);
  atlas("up-count", String(tunnel.historyRecords.length));
  atlas("down-count", String(tunnel.futureRecords.length));
  atlas("avg-move", historicalErrors.length ? formatPercent(mean(historicalErrors), 2) : "--");
  text('[data-atlas-stat="one"]', "历史周数");
  text('[data-atlas-stat="two"]', "未来周数");
  text('[data-atlas-stat="three"]', "历史平均绝对误差");
  text('[data-atlas-stat="note"]', "白线为历史实际，金线为已兑现的一周预测，连接线表示误差。蓝色或红色中心线为正式周频预测，半透明空间为按期限平方根缩放的历史周波动参考。");
  renderAtlasControls(selected.point.date);
}

function renderAtlas() {
  if (!state.atlasData.size || !els.atlasSvg || !els.atlasNodes) return;
  const snapshots = atlasSnapshots();
  const selected = selectedAtlasSnapshot();
  setAtlasSpaceCopy(state.atlasMode);
  els.atlasField?.classList.toggle("tunnel-mode", state.atlasMode === "tunnel");
  if (state.atlasMode === "tunnel") {
    renderTimeTunnel(snapshots, selected);
    return;
  }
  const extents = atlasSpaceExtents(snapshots);

  const trails = snapshots.map((snapshot) => {
    const active = snapshot.data.symbol === state.symbol ? " active" : "";
    const direction = snapshot.move >= 0 ? " up" : " down";
    return `<path class="atlas-trail${active}${direction}" d="${atlasTrailPath(snapshot.data, extents)}"></path>`;
  }).join("");

  els.atlasSvg.innerHTML = `
    <defs>
      <filter id="atlas-blur"><feGaussianBlur stdDeviation="12" /></filter>
      <radialGradient id="atlas-core-up"><stop offset="0" stop-color="#ffffff"/><stop offset="0.24" stop-color="#93fff0"/><stop offset="1" stop-color="#19d7bb"/></radialGradient>
      <radialGradient id="atlas-core-down"><stop offset="0" stop-color="#ffffff"/><stop offset="0.24" stop-color="#ffb1d9"/><stop offset="1" stop-color="#ff3f92"/></radialGradient>
    </defs>
    ${atlasSceneGrid()}
    ${trails}
  `;

  const projectedNodes = snapshots.map((snapshot) => ({
    snapshot,
    position: projectAtlasPoint(snapshot, extents),
  })).sort((left, right) => left.position.depth - right.position.depth);

  els.atlasNodes.innerHTML = projectedNodes.map(({ snapshot, position }) => {
    const active = snapshot.data.symbol === state.symbol ? " active" : "";
    const direction = snapshot.move >= 0 ? " up" : " down";
    const size = clamp(58 + snapshot.uncertainty * 9, 58, 92);
    const glow = clamp(16 + snapshot.uncertainty * 9, 18, 54);
    const depthScale = clamp(position.scale, 0.68, 1.42);
    const depthOpacity = clamp(0.5 + depthScale * 0.42, 0.68, 1);
    return `
      <button class="atlas-node${active}${direction}" type="button" data-symbol="${snapshot.data.symbol}"
        style="--atlas-x:${(position.x / 10).toFixed(2)}%;--atlas-y:${(position.y / 6.2).toFixed(2)}%;--atlas-size:${size.toFixed(1)}px;--atlas-glow:${glow.toFixed(1)}px;--atlas-depth-scale:${depthScale.toFixed(3)};--atlas-depth-opacity:${depthOpacity.toFixed(3)}"
        aria-label="${snapshot.data.name}，预期变化 ${formatPercent(snapshot.move, 2)}，相对质量分 ${snapshot.confidence === null ? "暂无成熟样本" : Math.round(snapshot.confidence)}，历史波动参考 ${formatPercent(snapshot.uncertainty, 2)}">
        <span class="atlas-node-core"></span>
        <strong>${snapshot.data.symbol}</strong>
        <small>${snapshot.move > 0 ? "+" : ""}${formatPercent(snapshot.move, 2)}</small>
      </button>
    `;
  }).join("");

  updateActiveInstrument();
  renderAtlasFocus(selected, snapshots);
  const up = snapshots.filter((item) => item.move >= 0).length;
  const averageMove = mean(snapshots.map((item) => Math.abs(item.move))) || 0;
  atlas("up-count", String(up).padStart(2, "0"));
  atlas("down-count", String(snapshots.length - up).padStart(2, "0"));
  atlas("avg-move", formatPercent(averageMove, 2));
  text('[data-atlas-stat="one"]', "上行信号");
  text('[data-atlas-stat="two"]', "下行信号");
  text('[data-atlas-stat="three"]', "平均绝对变化");
  text('[data-atlas-stat="note"]', "X、Y、Z 均以品种自身历史常态为零点；正负代表相对常态的方向与偏离。");
  renderAtlasControls(selected?.point.date);
}

async function ensureAtlasData() {
  if (state.atlasData.size === allSymbols().length) return;
  const records = await Promise.all(allSymbols().map(async (symbol) => [symbol, currentWeeklyView(await fetchJson(`/data/${symbol}.json`))]));
  state.atlasData = new Map(records);
  state.atlasBaselines = new Map(records.map(([symbol, data]) => [symbol, buildAtlasBaseline(data)]));
  const maxWeeks = Math.max(...records.map(([, data]) => futureSeries(data).length), 1);
  els.atlasWeek.max = String(maxWeeks - 1);
}

function scheduleAtlasRender() {
  if (state.atlasRenderFrame) return;
  state.atlasRenderFrame = window.requestAnimationFrame(() => {
    state.atlasRenderFrame = null;
    renderAtlas();
  });
}

function stopAtlasAutoOrbit() {
  state.atlasAutoOrbit = false;
  if (state.atlasOrbitFrame) window.cancelAnimationFrame(state.atlasOrbitFrame);
  state.atlasOrbitFrame = null;
  els.atlasAuto?.classList.remove("active");
  if (els.atlasAuto) els.atlasAuto.textContent = "◎ AUTO ORBIT";
}

function toggleAtlasAutoOrbit() {
  if (state.atlasAutoOrbit) {
    stopAtlasAutoOrbit();
    return;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  state.atlasAutoOrbit = true;
  els.atlasAuto?.classList.add("active");
  if (els.atlasAuto) els.atlasAuto.textContent = "Ⅱ PAUSE ORBIT";
  let previousTime = 0;
  const orbit = (time) => {
    if (!state.atlasAutoOrbit) return;
    if (previousTime && time - previousTime < 30) {
      state.atlasOrbitFrame = window.requestAnimationFrame(orbit);
      return;
    }
    const delta = previousTime ? Math.min(32, time - previousTime) : 16;
    previousTime = time;
    state.atlasCamera.yaw += delta * 0.00022;
    renderAtlas();
    state.atlasOrbitFrame = window.requestAnimationFrame(orbit);
  };
  state.atlasOrbitFrame = window.requestAnimationFrame(orbit);
}

function resetAtlasCamera() {
  stopAtlasAutoOrbit();
  state.atlasCamera = { yaw: -0.5, pitch: 0.28, zoom: 1 };
  renderAtlas();
}

function setAtlasZoom(value) {
  state.atlasCamera.zoom = clamp(value, 0.45, 2);
  scheduleAtlasRender();
}

function bindAtlasOrbitControls() {
  const field = els.atlasField;
  if (!field) return;

  field.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button, input")) return;
    stopAtlasAutoOrbit();
    state.atlasDragging = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      yaw: state.atlasCamera.yaw,
      pitch: state.atlasCamera.pitch,
    };
    field.classList.add("dragging");
    field.setPointerCapture?.(event.pointerId);
  });

  field.addEventListener("pointermove", (event) => {
    const drag = state.atlasDragging;
    if (!drag || drag.pointerId !== event.pointerId) return;
    state.atlasCamera.yaw = drag.yaw + (event.clientX - drag.x) * 0.009;
    state.atlasCamera.pitch = clamp(drag.pitch + (event.clientY - drag.y) * 0.008, -1.52, 1.52);
    scheduleAtlasRender();
  });

  const endDrag = (event) => {
    if (!state.atlasDragging || state.atlasDragging.pointerId !== event.pointerId) return;
    state.atlasDragging = null;
    field.classList.remove("dragging");
    field.releasePointerCapture?.(event.pointerId);
  };
  field.addEventListener("pointerup", endDrag);
  field.addEventListener("pointercancel", endDrag);

  field.addEventListener("wheel", (event) => {
    event.preventDefault();
    stopAtlasAutoOrbit();
    setAtlasZoom(state.atlasCamera.zoom * Math.exp(-event.deltaY * 0.0012));
  }, { passive: false });

  field.addEventListener("dblclick", (event) => {
    if (event.target.closest("button")) return;
    resetAtlasCamera();
  });

  field.addEventListener("keydown", (event) => {
    const step = 0.12;
    if (event.key === "ArrowLeft") state.atlasCamera.yaw -= step;
    else if (event.key === "ArrowRight") state.atlasCamera.yaw += step;
    else if (event.key === "ArrowUp") state.atlasCamera.pitch = clamp(state.atlasCamera.pitch - step, -1.52, 1.52);
    else if (event.key === "ArrowDown") state.atlasCamera.pitch = clamp(state.atlasCamera.pitch + step, -1.52, 1.52);
    else if (event.key === "+" || event.key === "=") state.atlasCamera.zoom = clamp(state.atlasCamera.zoom + 0.1, 0.45, 2);
    else if (event.key === "-" || event.key === "_") state.atlasCamera.zoom = clamp(state.atlasCamera.zoom - 0.1, 0.45, 2);
    else if (event.key === "0") resetAtlasCamera();
    else return;
    event.preventDefault();
    scheduleAtlasRender();
  });

  els.atlasReset?.addEventListener("click", resetAtlasCamera);
  els.atlasAuto?.addEventListener("click", toggleAtlasAutoOrbit);
  els.atlasZoom?.addEventListener("input", () => {
    stopAtlasAutoOrbit();
    setAtlasZoom(Number(els.atlasZoom.value) / 100);
  });
  els.atlasZoomIn?.addEventListener("click", () => {
    stopAtlasAutoOrbit();
    setAtlasZoom(state.atlasCamera.zoom + 0.1);
  });
  els.atlasZoomOut?.addEventListener("click", () => {
    stopAtlasAutoOrbit();
    setAtlasZoom(state.atlasCamera.zoom - 0.1);
  });
}

function stopAtlasPulse() {
  if (state.atlasTimer) window.clearInterval(state.atlasTimer);
  state.atlasTimer = null;
  els.atlasPlay?.classList.remove("active");
  if (els.atlasPlay) els.atlasPlay.querySelector("span").textContent = "▶";
}

function toggleAtlasPulse() {
  if (state.atlasTimer) {
    stopAtlasPulse();
    return;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  els.atlasPlay.classList.add("active");
  els.atlasPlay.querySelector("span").textContent = "Ⅱ";
  state.atlasTimer = window.setInterval(() => {
    state.atlasWeek = (state.atlasWeek + 1) % (Number(els.atlasWeek.max) + 1);
    renderAtlas();
  }, 1700);
}

function renderSelectedForecast() {
  if (!state.data) return;
  if (state.version==='V0.1.2') state.evidenceMode='issued';
  const error = document.querySelector("[data-frequency-error]");
  const control = document.querySelector('[data-aligned-weekly]');
  const aligned = state.alignedWeekly?.pairs?.[state.symbol];
  const official = state.data.rollingReference?.weekly;
  const eligible = state.frequency === 'weekly' && state.version !== 'V0.1.2'
    && aligned?.v012RunId === official?.runId && aligned?.origin === official?.latestActual?.date
    && aligned?.series?.[state.version]?.length === 14;
  control.closest('label').hidden = !eligible;
  const useAligned = eligible && control.checked;
  if (useAligned) state.horizon = Math.min(state.horizon, 13);
  const spec = {...FREQUENCIES[state.frequency],...((useAligned || state.version==='V0.1.0')?{max:13}:{})};
  document.body.dataset.forecastFrequency = state.frequency;
  document.body.dataset.forecastVersion = state.version;
  document.body.dataset.evidenceMode = state.evidenceMode;
  document.querySelector('[data-version]').value = state.version;
  text('[data-version-note]',VERSION_NOTES[state.version]);
  document.querySelector('[data-evidence-source]').disabled=state.version==='V0.1.2';
  document.querySelector('[data-evidence-source]').value=state.evidenceMode;
  document.querySelector('[data-evidence-source] option[value="backtest"]').textContent=state.version==='V0.1.0'?'旧版历史重算（回补）':'历史滚动回测';
  document.querySelector('[data-frequency] option[value="monthly"]').disabled=state.version==='V0.1.0';
  document.querySelector("[data-frequency]").value = state.frequency;
  const input = document.querySelector("[data-horizon]");
  input.value = state.horizon;
  input.max = spec.max;
  input.setCustomValidity("");
  const historyInput = document.querySelector('[data-history-horizon]');
  historyInput.value = state.historyHorizon;
  historyInput.max = spec.max;
  historyInput.disabled = state.version==='V0.1.0' && state.evidenceMode==='issued';
  historyInput.setCustomValidity('');
  text('[data-history-horizon-unit]', spec.unit);
  text("[data-horizon-unit]", spec.unit);
  text("[data-horizon-range]", `1–${spec.max} ${spec.unit} · 默认 ${spec.defaultHorizon} ${spec.unit}`);
  text('[data-meta="frequency"]', spec.label);
  try {
    state.displayData = { ...versionedView(state.data,state.legacyData,state.version,state.frequency,state.horizon,state.evidenceMode,state.historyHorizon),
      dailyActuals: state.data.dailyActuals, localPreview: state.data.localPreview };
    if (useAligned) {
      const selected = state.displayData;
      const path = aligned.series[state.version].slice(0, state.horizon + 1);
      const anchor = path[0];
      if (anchor.date !== aligned.origin || Math.abs(anchor.forecast - official.latestActual.value) > 1e-10
          || path.some((row, index) => row.date !== official.series[index]?.date
            || !Number.isFinite(row.forecast) || row.forecast <= 0)) {
        throw new Error('同起点对照批次的日期或价格校验失败');
      }
      const points = new Map(selected.series.map(row => [row.date, {...row,
        forecast:null, future:false, lower:null, upper:null}]));
      path.forEach((row, index) => points.set(row.date, {...points.get(row.date), ...row,
        date:row.date, actual:index === 0 ? anchor.forecast : points.get(row.date)?.actual ?? null,
        horizon:index, lower:null, upper:null, future:index > 0}));
      selected.series = [...points.values()].sort((a,b)=>a.date.localeCompare(b.date));
      selected.latestActual = {date:anchor.date, value:anchor.forecast};
      selected.nextForecast = {date:path[1].date, value:path[1].forecast};
      selected.selectedEnd = {date:path.at(-1).date, value:path.at(-1).forecast};
      selected.deviation = path[1].forecast - anchor.forecast;
      selected.direction = selected.deviation > 0 ? '上行' : selected.deviation < 0 ? '下行' : '持平';
      selected.forecastScope = 'ALIGNED_WEEKLY_COMPARISON';
      selected.referenceInput = aligned.referenceInput || null;
      if (selected.referenceInput) {
        selected.latestActual.valueRole = 'DERIVED_REFERENCE_ANCHOR';
        points.get(anchor.date).actual = null;
      }
      selected.modelVersion = state.version;
      selected.policyVersion = aligned.policy[state.version];
      selected.sourceUpdatedAt = aligned.generatedAt[state.version];
      selected.generatedAt = selected.sourceUpdatedAt.slice(0,10);
      selected.trainEnd = anchor.date;
      selected.displaySourceCutoff = anchor.date;
      selected.researchNote = '同起点周频对照，仅供参考。取消勾选可查看原版本的留存预测。';
      selected.comparisonNote = '蓝线为同起点周频对照。历史虚线沿用所选版本与对照来源。';
      selected.modelMonitor = null; selected.modelAdmission = null; selected.parameterLifecycle = null;
      selected.terrain = null; selected.tradeSignal = null; selected.files = {};
    }
    document.body.dataset.forecastUnavailable = "false";
    error.hidden = true;
    const selected = state.displayData;
    document.body.dataset.evidenceMode = selected.evidenceMode;
    text('[data-comparison-note]',selected.comparisonNote);
    renderVersionedMetrics(selected);
    renderRollingValidation(selected);
    const review = document.querySelector('[data-method-review]');
    review.hidden = selected.symbol !== 'USDCHF' || state.frequency !== 'weekly' || state.version !== 'V0.1.2';
    if (!review.hidden) renderMethodReview(review, state.methodReview?.value, 13, state.methodReview?.error);
    renderSummary(selected);
    renderQuality(selected);
    renderChart(selected);
    renderTable(selected);
    document.querySelector("[data-monthly-summary]").hidden = state.frequency !== "monthly";
    text('[data-monthly="trainEnd"]', selected.trainEnd || "--");
    text('[data-monthly="status"]',state.version==='V0.1.2'?'参考预测已发布 · 交易未准入':'研究阶段 · 未准入');
    text('[data-monthly="count"]', selected.trainingMonths ? `${selected.trainingMonths} 个月` : "--");
    text('[data-monthly="sourceCutoff"]', selected.displaySourceCutoff || "--");
    const monthlyNote=document.querySelector('[data-monthly-summary] .frequency-note');
    monthlyNote.textContent=state.version==='V0.1.2'
      ? '独立月频滚动增量寻优；通过已确认的换参验证才更新参考参数，否则沿用旧参数。真实发布成绩从本版本单独积累。'
      : selected.forecastScope==='WALKFORWARD_RESEARCH_CURRENT'
      ? '每月独立滚动寻优并立即启用；与历史回测使用同一预测核心。未改变线上参数准入，回测不等于真实发布验证。'
      : '原月频发布留存：固定参数初版；回测结果不计入真实发布样本。';
    const training = state.frequency === "monthly"
      ? state.version==='V0.1.2'
        ? `训练截至 ${selected.trainEnd}，回看 ${selected.trainingMonths} 个月内的完整月份。`
        : `训练月末 ${selected.trainStart}—${selected.trainEnd}（${selected.trainingMonths} 个月）。` : "";
    text("[data-frequency-note]", `未来 ${state.horizon} ${spec.unit}：${selected.nextForecast.date}—${selected.selectedEnd.date}。${training}${state.version==='V0.1.0'?'':selected.researchNote}${state.frequency === 'monthly' ? ' 三维与地形页面仍为原周频口径。' : ''}`);
    // Keep existing protected weekly surfaces on state.data; only Observatory changes frequency.
    document.querySelectorAll("[data-symbol] small").forEach(node => {
      const symbol = node.closest("[data-symbol]").dataset.symbol;
      const item = state.manifest.symbols.find(row => row.symbol === symbol);
      node.textContent = state.frequency === "weekly" && state.version==='V0.1.1' && state.evidenceMode==='issued' ? `${item.group} · ${directionGlyph(item.direction)}` : item.group;
    });
    for (const url of state.downloadUrls) URL.revokeObjectURL(url);
    state.downloadUrls = [];
    const originalWeekly = document.querySelector('[data-download="originalWeekly"]');
    originalWeekly.hidden = state.frequency !== "weekly" || state.version!=='V0.1.1' || state.evidenceMode!=='issued';
    originalWeekly.href = state.data.files.forecast;
    originalWeekly.download = `${state.data.symbol}_forecast.xlsx`;
    for (const kind of ["forecast", "history"]) {
      const url = URL.createObjectURL(new Blob([forecastCsv(selected, kind)], {type:"text/csv;charset=utf-8"}));
      state.downloadUrls.push(url);
      const link = document.querySelector(`[data-download="${kind}"]`);
      link.href = url;
      link.download = `${selected.symbol}_${state.version}_${state.frequency}_${kind === 'forecast' ? state.horizon : 'history'}.csv`;
      link.textContent = kind === "forecast" ? `当前 ${state.horizon} ${spec.unit}预测 CSV` : `${spec.label}历史收盘 CSV`;
    }
    const comparisonUrl=URL.createObjectURL(new Blob([comparisonCsv(selected)],{type:'text/csv;charset=utf-8'}));
    state.downloadUrls.push(comparisonUrl);
    const comparisonLink=document.querySelector('[data-download="comparison"]');
    comparisonLink.href=comparisonUrl;
    comparisonLink.download=`${selected.symbol}_${state.version}_${state.frequency}_h${selected.comparisonHorizon}_${selected.evidenceMode}_comparison.csv`;
    const dailyLink=document.querySelector('[data-download="daily"]');
    dailyLink.hidden=!dailyObservation(selected).available;
    if(!dailyLink.hidden) {
      const dailyUrl=URL.createObjectURL(new Blob([dailyActualsCsv(selected)],{type:'text/csv;charset=utf-8'}));
      state.downloadUrls.push(dailyUrl); dailyLink.href=dailyUrl;
      dailyLink.download=`${selected.symbol}_daily_actuals.csv`;
    }
  } catch (failure) {
    state.displayData = null;
    document.body.dataset.forecastUnavailable = "true";
    error.textContent = failure.message;
    error.hidden = false;
    text('[data-comparison-note]','');
    text("[data-frequency-note]", `${state.data.symbol} · ${spec.label}数据不可用，请选择其他范围；未混用另一频率的预测。`);
  }
}

function renderRollingValidation(data) {
  const visible=data.appVersion==='V0.1.2';
  document.querySelector('[data-rolling-validation]').hidden=!visible;
  if(!visible) return;
  const decision=data.selection || {}, metrics=decision.metrics;
  text('[data-rolling-decision]',decision.decision==='PROMOTE_REFERENCE_ONLY'?'新参数通过 · 仅参考预测':'继续使用旧参数');
  text('[data-rolling-validation-note]',metrics
    ? `${decision.origins} 个可比历史起点，最低要求 ${decision.minimumOrigins} 个。候选 MAE ${decision.maeImprovement>=0?'改善':'增加'} ${formatPercent(Math.abs(decision.maeImprovement)*100,2)}；${decision.selectedBaselineLabel||decision.baselineLabel}。完整未来路径已固定，切换显示长度不会重算。`
    : '时间隔离后的可比样本仍在积累，暂不换参；基准表现也不能据此判定。');
  document.querySelector('[data-rolling-validation-metrics]').innerHTML=metrics
    ? [['old','旧参数'],['candidate','候选参数'],['naive','价格不变基准'],['drift','最近 4 期漂移基准']].map(([key,label])=>{
      const row=metrics[key];return `<tr><td>${label}</td><td>${formatNumber(row.mae)}</td><td>${formatNumber(row.rmse)}</td><td>${formatPercent(row.directionAccuracy*100,2)}</td></tr>`;
    }).join('') : '<tr><td colspan="4">暂无合格对照样本</td></tr>';
}

function renderVersionedMetrics(data) {
  const visible=data.evidenceMode==='backtest';
  document.querySelector('[data-versioned-replay]').hidden=!visible;
  if(!visible) return;
  const replay=data.replayProgress;
  text('[data-versioned-label]',`/ WALK-FORWARD · ${data.appVersion}`);
  text('[data-versioned-status]',replay.status==='COMPLETE'?'本品种已完成':replay.status==='FAILED'?'回测失败 · 仅展示已完成部分':'计算中 · 部分结果');
  text('[data-versioned-method]',`${data.frequencyKey==='monthly'?'每月':'每周'}重新寻优并即时启用；目标窗口自 ${data.historyStart}，首个成熟目标 ${data.firstTarget||'暂无'}。已完成 ${replay.completed||0}/${replay.total||'--'} 个预测起点（含预热）。历史按 ${data.comparisonHorizon} ${FREQUENCIES[data.frequencyKey].unit} 期限对齐实际值，不随未来展示长度变化。${data.appVersion==='V0.1.0'?'旧版核心保留原有缺陷；不与新版不同日期范围的总指标直接排名。':''}`);
  const horizons=[...new Set([...(data.frequencyKey==='monthly'?[1,3,6,12]:data.appVersion==='V0.1.0'?[1,4,8,13]:[1,4,8,13,26,52]),data.comparisonHorizon])].sort((a,b)=>a-b);
  const percent=value=>Number.isFinite(value)?formatPercent(value*100,2):'--';
  document.querySelector('[data-versioned-metrics]').innerHTML=horizons.map(h=>{
    const row=replay.metrics?.find(r=>r.horizon===h)||{};
    return `<tr${h===data.comparisonHorizon?' class="selected-horizon"':''}><td>${h} ${FREQUENCIES[data.frequencyKey].unit}</td><td>${row.n||0}</td><td>${(row.nonoverlapRange||[0,0]).join('–')}</td><td>${percent(row.mape)}</td><td>${Number.isFinite(row.rmse)?formatNumber(row.rmse):'--'}</td><td>${Number.isFinite(row.mae)?formatNumber(row.mae):'--'}</td><td>${percent(row.direction)}</td><td>${percent(row.skillNaive)}</td><td>${percent(row.skillDrift)}</td><td>${recentComparison(replay.rows||[],h,data.frequencyKey)}</td></tr>`;
  }).join('');
}

async function loadSymbol(symbol, options = {}) {
  const requestId = ++state.requestId;
  if (state.symbol !== symbol) resetTerrainZoom();
  state.symbol = symbol;
  updateActiveInstrument();
  const [data,legacy,review] = await Promise.all([
    fetchJson(`/data/${symbol}.json`), fetchJson(`/data/versions/v0.1.0/${symbol}.json`).catch(()=>null),
    symbol === 'USDCHF' ? fetchJson(REVIEW_URL).then(value => ({value})).catch(error => ({error: error.message})) : null,
  ]);
  if (requestId !== state.requestId) return;
  // Terrain attaches its derived series to the view, never to the verified cache.
  state.data = { ...data };
  state.legacyData = legacy;
  state.methodReview = review;
  updateActiveInstrument();
  renderSelectedForecast();
  if (state.view === "constellation" && state.atlasData.size) renderAtlas();
  if (state.view === "terrain") {
    await ensureTerrainSeries(state.data);
    renderTerrainPage(state.data);
  }
  updateDocumentTitle();
}

function bindUi() {
  document.querySelector('[data-aligned-weekly]').addEventListener('change',renderSelectedForecast);
  document.querySelector('[data-version]').addEventListener('change',event=>{
    state.version=event.target.value;
    if(state.version==='V0.1.0') {state.frequency='weekly';state.horizon=13;state.historyHorizon=13;state.evidenceMode='issued';}
    else if(state.version==='V0.1.2') {
      state.evidenceMode='issued';
      if(!state.data?.rollingReference?.[state.frequency] && state.data?.rollingReference?.monthly) {
        state.frequency='monthly';state.horizon=3;state.historyHorizon=3;
      }
    } else state.evidenceMode='backtest';
    state.zoomStart=0;state.zoomEnd=100;renderSelectedForecast();
  });
  document.querySelector('[data-evidence-source]').addEventListener('change',event=>{
    state.evidenceMode=event.target.value;
    state.zoomStart=0;state.zoomEnd=100;renderSelectedForecast();
  });
  const frequency = document.querySelector("[data-frequency]");
  const horizon = document.querySelector("[data-horizon]");
  const historyHorizon = document.querySelector('[data-history-horizon]');
  frequency.addEventListener("change", () => {
    state.frequency = frequency.value;
    state.horizon = FREQUENCIES[state.frequency].defaultHorizon;
    state.historyHorizon = FREQUENCIES[state.frequency].defaultHorizon;
    state.zoomStart = 0; state.zoomEnd = 100;
    renderSelectedForecast();
  });
  horizon.addEventListener("input", () => {
    try { validateHorizon(state.frequency, horizon.value); horizon.setCustomValidity(""); }
    catch (failure) { horizon.setCustomValidity(failure.message); }
  });
  historyHorizon.addEventListener('input', () => {
    try { validateHorizon(state.frequency, historyHorizon.value); historyHorizon.setCustomValidity(''); }
    catch (failure) { historyHorizon.setCustomValidity(failure.message); }
  });
  document.querySelector("[data-frequency-form]").addEventListener("submit", event => {
    event.preventDefault();
    try { state.horizon = validateHorizon(state.frequency, horizon.value); }
    catch (failure) { horizon.setCustomValidity(failure.message); horizon.reportValidity(); return; }
    try { state.historyHorizon = validateHorizon(state.frequency, historyHorizon.value); }
    catch (failure) { historyHorizon.setCustomValidity(failure.message); historyHorizon.reportValidity(); return; }
    state.zoomStart = 0; state.zoomEnd = 100;
    renderSelectedForecast();
  });
  document.querySelector("[data-prev]").addEventListener("click", () => pinSymbol(siblingSymbol(-1)));
  document.querySelector("[data-next]").addEventListener("click", () => pinSymbol(siblingSymbol(1)));
  document.querySelector("[data-open-risk]")?.addEventListener("click", () => els.riskDialog.showModal());
  document.querySelectorAll("[data-view-switch]").forEach((button) => {
    button.addEventListener("click", () => openView(button.dataset.viewSwitch));
  });
  document.querySelectorAll("[data-atlas-mode]").forEach((button) => {
    button.addEventListener("click", () => setAtlasMode(button.dataset.atlasMode));
  });
  document.querySelectorAll("[data-terrain-range]").forEach((button) => {
    button.addEventListener("click", () => {
      state.terrainRange = button.dataset.terrainRange;
      resetTerrainZoom();
      renderTerrainPage(state.data);
    });
  });
  document.querySelectorAll("[data-terrain-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.terrainMode = button.dataset.terrainMode === "density" ? "density" : "price";
      renderTerrainPage(state.data);
    });
  });
  document.querySelectorAll("[data-terrain-scale]").forEach((button) => {
    button.addEventListener("click", () => {
      state.terrainScaleMode = button.dataset.terrainScale === "global" ? "global" : "local";
      renderTerrainPage(state.data);
    });
  });
  els.terrainZoomStart?.addEventListener("input", () => setTerrainZoomWindow("start"));
  els.terrainZoomEnd?.addEventListener("input", () => setTerrainZoomWindow("end"));
  els.terrainZoomReset?.addEventListener("click", () => {
    resetTerrainZoom();
    renderTerrainPage(state.data);
  });
  bindTerrainHeightSplitter();
  document.querySelector("[data-terrain-prev]")?.addEventListener("click", () => navigateTo(siblingSymbol(-1)));
  document.querySelector("[data-terrain-next]")?.addEventListener("click", () => navigateTo(siblingSymbol(1)));
  els.terrainSymbols?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-symbol]");
    if (button) navigateTo(button.dataset.symbol);
  });
  els.atlasNodes?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-symbol]");
    if (!button) return;
    state.pinnedSymbol = button.dataset.symbol;
    navigateTo(button.dataset.symbol);
    updateActiveInstrument();
    renderAtlas();
  });
  els.atlasWeek?.addEventListener("input", () => {
    stopAtlasPulse();
    state.atlasWeek = Number(els.atlasWeek.value);
    renderAtlas();
  });
  els.atlasWeekmarks?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-atlas-week-jump]");
    if (!button) return;
    stopAtlasPulse();
    state.atlasWeek = Number(button.dataset.atlasWeekJump);
    renderAtlas();
  });
  els.atlasPlay?.addEventListener("click", toggleAtlasPulse);
  bindAtlasOrbitControls();
  bindQualityPanelDrag();
  // Container height also changes when the sidebar's details are expanded.
  const chartResizeObserver = new ResizeObserver(() => {
    if (!state.data || state.view !== "observatory" || !els.chart.clientWidth) return;
    if (state.displayData) renderChart(state.displayData);
    state.qualityOffset = clampQualityOffset(state.qualityOffset.x, state.qualityOffset.y);
    applyQualityPanelOffset();
  });
  chartResizeObserver.observe(els.chart);
  window.addEventListener("popstate", async () => {
    const routeView = currentRouteView(false);
    state.atlasMode = currentAtlasMode(false);
    state.pinnedSymbol = currentRouteSymbol();
    await loadSymbol(state.pinnedSymbol, { source: "pinned" });
    await setView(routeView, { updateRoute: false });
  });
  window.addEventListener("resize", () => {
    if (state.displayData) renderChart(state.displayData);
    if (state.view === "constellation" && state.atlasData.size) renderAtlas();
    if (state.view === "terrain" && state.data) renderTerrainChart(state.data);
    state.qualityOffset = clampQualityOffset(state.qualityOffset.x, state.qualityOffset.y);
    applyQualityPanelOffset();
  });

  const setZoom = (changedSide) => {
    const minSpan = 8;
    let start = Number(els.zoomStart.value);
    let end = Number(els.zoomEnd.value);

    if (end - start < minSpan) {
      if (changedSide === "start") start = end - minSpan;
      if (changedSide === "end") end = start + minSpan;
    }

    state.zoomStart = Math.max(0, Math.min(start, 100 - minSpan));
    state.zoomEnd = Math.min(100, Math.max(end, minSpan));

    if (state.zoomEnd - state.zoomStart < minSpan) {
      state.zoomEnd = Math.min(100, state.zoomStart + minSpan);
    }

    if (state.displayData) renderChart(state.displayData);
  };

  els.zoomStart.addEventListener("input", () => setZoom("start"));
  els.zoomEnd.addEventListener("input", () => setZoom("end"));
  els.zoomReset.addEventListener("click", () => {
    state.zoomStart = 0;
    state.zoomEnd = 100;
    if (state.displayData) renderChart(state.displayData);
  });

  const hideChartTooltip = (event) => {
    els.tooltip.hidden = true;
    const guide = els.chart.querySelector('[data-hover-guide]');
    if (guide) guide.style.display = 'none';
    event.stopPropagation();
  };

  ["pointerenter", "pointermove", "mousemove", "mousedown", "touchstart"].forEach((eventName) => {
    els.zoomPanel.addEventListener(eventName, hideChartTooltip);
    els.qualityPanel?.addEventListener(eventName, hideChartTooltip);
  });
}

async function init() {
  if (new URLSearchParams(location.search).get("requestAudit") === "1") {
    const { startRequestAudit } = await import("./request-audit.js?v=20261018-v1");
    startRequestAudit();
  }
  state.manifest = await fetchJson(manifestUrl);
  state.alignedWeekly = await fetchJson('/data/aligned-weekly.json').catch(()=>null);
  state.view = currentRouteView(false);
  state.atlasMode = currentAtlasMode();
  renderInstrumentRail();
  bindUi();

  const symbol = currentRouteSymbol();
  if (location.pathname === "/") history.replaceState({ view: state.view }, "", routeUrl(symbol, state.view));
  await loadSymbol(symbol, { source: "initial" });
  await setView(state.view, { updateRoute: false });
  await trackVisit(symbol);
}

init().catch((error) => {
  document.body.innerHTML = `<main class="load-error"><h1>数据加载失败</h1><p>${error.message}</p></main>`;
});
