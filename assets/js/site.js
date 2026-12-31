(function () {
  const DATA = window.HRI_SERIES;
  if (!DATA) return;

  const STEPS_PER_YEAR = DATA.stepsPerYear;
  const DATES = DATA.dates;
  const ANNUAL_SERIES = DATA.annualSeries;
  const META = DATA.meta || {};

  function hydrateSeries(item) {
    return {
      ...item,
      points: item.values.map((v, idx) => ({
        idx,
        date: DATES[idx],
        equity: v
      }))
    };
  }

  const strategyPaths = DATA.strategies.map(hydrateSeries);
  const totalPath = hydrateSeries(DATA.total);

  let activeRange = "all";
  let highlightedId = null;

  function formatPct(val) {
    const sign = val >= 0 ? "+" : "";
    return `${sign}${val.toFixed(1)}%`;
  }

  function renderAnnualTableAndKpis() {
    const tableBody = document.getElementById("annualTableBody");
    const kpiTotal = document.getElementById("kpiTotalReturn");
    const kpiCagr = document.getElementById("kpiCagr");

    const last = ANNUAL_SERIES[ANNUAL_SERIES.length - 1];
    const cagr = (Math.pow(last.equity / 100, 1 / ANNUAL_SERIES.length) - 1) * 100;

    if (kpiTotal) kpiTotal.textContent = `+${last.cumulativePct.toFixed(1)}%`;
    if (kpiCagr) kpiCagr.textContent = `+${cagr.toFixed(1)}%`;

    if (tableBody) {
      tableBody.innerHTML = ANNUAL_SERIES
        .map(
          (row) => `
          <tr>
            <td><strong>${row.year}</strong></td>
            <td class="right num-pos">+${row.returnPct.toFixed(1)}%</td>
            <td class="right">${row.equity.toFixed(1)}</td>
            <td class="right num-pos">+${row.cumulativePct.toFixed(1)}%</td>
          </tr>
        `
        )
        .join("");
    }
  }

  function slicePointsForRange(points, range) {
    if (range === "all") {
      return points.map((p) => ({ ...p, val: p.equity }));
    }
    const year = Number(range);
    const startIdx = (year - 2023) * STEPS_PER_YEAR;
    const endIdx = startIdx + STEPS_PER_YEAR;
    const base = points[startIdx].equity;
    return points.slice(startIdx, endIdx + 1).map((p) => ({
      ...p,
      val: (p.equity / base) * 100
    }));
  }

  function renderChartBoard() {
    const chartWrap = document.getElementById("marotChart");
    const legendList = document.getElementById("marotLegendList");
    const legendPeriod = document.getElementById("legendPeriodLabel");
    const chartSubtitle = document.getElementById("marotSubtitle");
    if (!chartWrap || !legendList) return;

    const allSeries = [...strategyPaths, totalPath].map((s) => {
      const sliced = slicePointsForRange(s.points, activeRange);
      const finalVal = sliced[sliced.length - 1].val;
      return {
        ...s,
        sliced,
        finalVal,
        retPct: finalVal - 100
      };
    });

    const periodText =
      activeRange === "all"
        ? "1 Ene 2023 al 30 Dic 2026"
        : activeRange === "2026"
          ? "Ene — 30 Dic 2026"
          : `Ene — Dic ${activeRange}`;

    if (chartSubtitle) chartSubtitle.textContent = periodText;
    if (legendPeriod) {
      legendPeriod.textContent = activeRange === "all" ? "Al 30 Dic 2026" : `Año ${activeRange}`;
    }

    const width = 780;
    const height = 400;
    const padLeft = 20;
    const padRight = 152;
    const padTop = 24;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = allSeries.flatMap((s) => s.sliced.map((p) => p.val));
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const useLog = activeRange === "all";
    const minVal = useLog ? Math.max(50, Math.floor((rawMin * 0.92) / 10) * 10) : Math.floor((rawMin - 4) / 5) * 5;
    const maxVal = useLog ? Math.ceil((rawMax * 1.12) / 50) * 50 : Math.ceil((rawMax + 5) / 10) * 10;

    const count = allSeries[0].sliced.length;
    const xFor = (i) => padLeft + (plotW / (count - 1)) * i;
    const yFor = (v) => {
      if (useLog) {
        const logMin = Math.log10(minVal);
        const logMax = Math.log10(maxVal);
        return padTop + plotH - ((Math.log10(Math.max(minVal, v)) - logMin) / (logMax - logMin)) * plotH;
      }
      return padTop + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;
    };

    let gridSvg = "";
    const ticks = useLog
      ? [100, 200, 400, 800, 1600].filter((t) => t >= minVal * 0.9 && t <= maxVal * 1.05)
      : Array.from({ length: 6 }, (_, i) => minVal + ((maxVal - minVal) / 5) * i);

    ticks.forEach((val) => {
      const y = yFor(val);
      const pctVal = Math.round(val - 100);
      const pctLabel = pctVal > 0 ? `+${pctVal}%` : `${pctVal}%`;
      gridSvg += `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="2,3" />
        <text x="${width - padRight + 10}" y="${(y + 4).toFixed(1)}" text-anchor="start" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="10">${pctLabel}</text>
      `;
    });

    let xLabelsSvg = "";
    if (activeRange === "all") {
      [
        { idx: 0, label: "Ene 2023" },
        { idx: STEPS_PER_YEAR, label: "2024" },
        { idx: STEPS_PER_YEAR * 2, label: "2025" },
        { idx: STEPS_PER_YEAR * 3, label: "2026" },
        { idx: STEPS_PER_YEAR * 4, label: "30 Dic 26" }
      ].forEach(({ idx, label }) => {
        const x = xFor(idx);
        const anchor = idx === 0 ? "start" : idx === STEPS_PER_YEAR * 4 ? "end" : "middle";
        xLabelsSvg += `
          <text x="${x.toFixed(1)}" y="${height - 12}" text-anchor="${anchor}" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="11">${label}</text>
        `;
      });
    } else {
      const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      months.forEach((m, i) => {
        const x = xFor(((i + 1) / 12) * STEPS_PER_YEAR);
        xLabelsSvg += `
          <text x="${x.toFixed(1)}" y="${height - 12}" text-anchor="middle" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10.5">${m}</text>
        `;
      });
    }

    const totalSeries = allSeries.find((s) => s.isTotal);
    const totalPathD = totalSeries.sliced
      .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.val).toFixed(1)}`)
      .join(" ");
    const baseY = padTop + plotH;
    const totalAreaD = `${totalPathD} L ${xFor(totalSeries.sliced.length - 1).toFixed(1)} ${baseY.toFixed(1)} L ${xFor(0).toFixed(1)} ${baseY.toFixed(1)} Z`;

    const pathsSvg = allSeries
      .map((s) => {
        const defaultOpacity = s.isTotal ? 1 : 0.72;
        const defaultWidth = s.isTotal ? 2.1 : 1.05;
        const dash = s.isTotal ? 'stroke-dasharray="4,2"' : "";
        const d = s.sliced
          .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.val).toFixed(1)}`)
          .join(" ");
        return `<path class="strategy-line" data-strategy-id="${s.id}" data-default-opacity="${defaultOpacity}" data-default-width="${defaultWidth}" d="${d}" fill="none" stroke="${s.color}" stroke-width="${defaultWidth}" stroke-linejoin="round" stroke-linecap="round" opacity="${defaultOpacity}" ${dash} />`;
      })
      .join("");

    const sortedForLabels = [...allSeries].sort((a, b) => b.finalVal - a.finalVal);
    const minGap = 15;
    const labelYs = sortedForLabels.map((s) => yFor(s.sliced[s.sliced.length - 1].val));
    for (let i = 1; i < labelYs.length; i++) {
      if (labelYs[i] - labelYs[i - 1] < minGap) {
        labelYs[i] = labelYs[i - 1] + minGap;
      }
    }
    const maxY = height - padBottom + 6;
    if (labelYs.length && labelYs[labelYs.length - 1] > maxY) {
      labelYs[labelYs.length - 1] = maxY;
      for (let i = labelYs.length - 2; i >= 0; i--) {
        if (labelYs[i + 1] - labelYs[i] < minGap) {
          labelYs[i] = labelYs[i + 1] - minGap;
        }
      }
    }
    const labelsSvg = sortedForLabels
      .map((s, idx) => {
        const y = labelYs[idx];
        return `
          <text class="strategy-label" data-strategy-id="${s.id}" x="${width - padRight + 52}" y="${(y + 3.5).toFixed(1)}" fill="${s.color}" font-family="JetBrains Mono, monospace" font-size="10" font-weight="${s.isTotal ? 700 : 600}" opacity="1">${s.id}</text>
        `;
      })
      .join("");

    chartWrap.innerHTML = `
      <svg id="marotSvg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Curvas diarias multi-estrategia HRI">
        <defs>
          <linearGradient id="hriTotalArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#059669" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#059669" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridSvg}
        ${xLabelsSvg}
        <path id="totalAreaFill" d="${totalAreaD}" fill="url(#hriTotalArea)" />
        ${pathsSvg}
        ${labelsSvg}
        <line id="crosshairLine" x1="0" y1="${padTop}" x2="0" y2="${baseY}" stroke="#94a3b8" stroke-width="1" opacity="0" />
        <circle id="crosshairDot" cx="0" cy="0" r="5" fill="#059669" stroke="#ffffff" stroke-width="2" opacity="0" />
        <rect id="chartHitArea" x="${padLeft}" y="${padTop}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
      </svg>
      <div id="chartTooltip" class="chart-tooltip">
        <div class="chart-tooltip-date" id="tooltipDate">—</div>
        <div class="chart-tooltip-row">
          <span id="tooltipLabel">HRI TOTAL</span>
          <span id="tooltipVal" class="chart-tooltip-val">0.00%</span>
        </div>
      </div>
    `;

    const svgEl = document.getElementById("marotSvg");
    const hitArea = document.getElementById("chartHitArea");
    const crossLine = document.getElementById("crosshairLine");
    const crossDot = document.getElementById("crosshairDot");
    const tooltip = document.getElementById("chartTooltip");
    const ttDate = document.getElementById("tooltipDate");
    const ttLabel = document.getElementById("tooltipLabel");
    const ttVal = document.getElementById("tooltipVal");

    if (hitArea && svgEl && tooltip) {
      hitArea.addEventListener("mousemove", (e) => {
        const rect = svgEl.getBoundingClientRect();
        const scaleX = width / rect.width;
        const mouseX = (e.clientX - rect.left) * scaleX;
        const ratio = Math.max(0, Math.min(1, (mouseX - padLeft) / plotW));
        const idx = Math.round(ratio * (count - 1));

        const targetSeries =
          (highlightedId && allSeries.find((s) => s.id === highlightedId)) || totalSeries;
        const pt = targetSeries.sliced[idx];
        const cx = xFor(idx);
        const cy = yFor(pt.val);
        const ret = pt.val - 100;

        crossLine.setAttribute("x1", cx.toFixed(1));
        crossLine.setAttribute("x2", cx.toFixed(1));
        crossLine.setAttribute("opacity", "1");
        crossDot.setAttribute("cx", cx.toFixed(1));
        crossDot.setAttribute("cy", cy.toFixed(1));
        crossDot.setAttribute("fill", targetSeries.color);
        crossDot.setAttribute("opacity", "1");

        ttDate.textContent = pt.date || "";
        ttLabel.textContent = targetSeries.id;
        ttVal.textContent = `${ret >= 0 ? "+" : ""}${ret.toFixed(2)}%`;
        ttVal.classList.toggle("neg", ret < 0);

        const pxX = (cx / width) * rect.width;
        const pxY = (cy / height) * rect.height;
        const placeLeft = pxX > rect.width * 0.56;
        tooltip.style.left = `${placeLeft ? Math.max(8, pxX - 186) : pxX + 14}px`;
        tooltip.style.top = `${Math.max(8, Math.min(rect.height - 76, pxY - 34))}px`;
        tooltip.classList.add("visible");
      });

      hitArea.addEventListener("mouseleave", () => {
        crossLine.setAttribute("opacity", "0");
        crossDot.setAttribute("opacity", "0");
        tooltip.classList.remove("visible");
      });
    }

    const strategyRows = allSeries
      .filter((s) => !s.isTotal)
      .sort((a, b) => b.retPct - a.retPct)
      .map(
        (s) => `
          <div class="legend-row" data-strategy-id="${s.id}">
            <span class="legend-name">
              <span class="legend-swatch" style="background: ${s.color};"></span>
              ${s.id}
            </span>
            <span class="legend-val ${s.retPct >= 0 ? "pos" : "neg"}">${formatPct(s.retPct)}</span>
          </div>
        `
      )
      .join("");

    const totalItem = allSeries.find((s) => s.isTotal);

    legendList.innerHTML = `
      ${strategyRows}
      <div class="legend-row legend-total" data-strategy-id="${totalItem.id}">
        <span class="legend-name">
          <span class="legend-swatch dashed" style="border-color: ${totalItem.color};"></span>
          ${totalItem.id}
        </span>
        <span class="legend-val pos">${formatPct(totalItem.retPct)}</span>
      </div>
    `;

    function applyHighlight(targetId) {
      const lines = chartWrap.querySelectorAll(".strategy-line");
      const labels = chartWrap.querySelectorAll(".strategy-label");
      const rows = legendList.querySelectorAll(".legend-row");

      lines.forEach((line) => {
        const id = line.getAttribute("data-strategy-id");
        const defOp = line.getAttribute("data-default-opacity");
        const defW = line.getAttribute("data-default-width");
        if (!targetId) {
          line.setAttribute("opacity", defOp);
          line.setAttribute("stroke-width", defW);
        } else if (id === targetId) {
          line.setAttribute("opacity", "1");
          line.setAttribute("stroke-width", "2.6");
        } else {
          line.setAttribute("opacity", "0.12");
          line.setAttribute("stroke-width", defW);
        }
      });

      labels.forEach((lbl) => {
        const id = lbl.getAttribute("data-strategy-id");
        lbl.setAttribute("opacity", !targetId || id === targetId ? "1" : "0.18");
      });

      rows.forEach((row) => {
        const id = row.getAttribute("data-strategy-id");
        row.classList.toggle("highlighted", Boolean(targetId && id === targetId));
        row.classList.toggle("dimmed", Boolean(targetId && id !== targetId));
      });
    }

    legendList.querySelectorAll(".legend-row").forEach((row) => {
      const id = row.getAttribute("data-strategy-id");
      row.addEventListener("mouseenter", () => {
        highlightedId = id;
        applyHighlight(highlightedId);
      });
    });

    legendList.onmouseleave = () => {
      highlightedId = null;
      applyHighlight(null);
    };

    applyHighlight(null);
  }

  function setupRangeTabs() {
    const tabs = document.querySelectorAll(".range-tab");
    if (!tabs.length) return;
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeRange = tab.getAttribute("data-range");
        highlightedId = null;
        renderChartBoard();
      });
    });
  }

  // Portal temporalmente cerrado para todo público
  function updateAuthUI() {
    const gate = document.getElementById("privateGate");
    const loginBtns = document.querySelectorAll("[data-open-login]");
    const logoutBtn = document.getElementById("logoutBtn");
    const badge = document.getElementById("sessionBadge");

    if (gate) gate.classList.add("locked");
    loginBtns.forEach((btn) => {
      if (btn.classList.contains("nav-login-btn")) btn.style.display = "inline-flex";
    });
    if (logoutBtn) logoutBtn.style.display = "none";
    if (badge) badge.style.display = "none";
  }

  function setupModal() {
    const modal = document.getElementById("loginModal");
    const closeBtn = document.getElementById("loginClose");
    const form = document.getElementById("loginForm");
    const errorEl = document.getElementById("loginError");

    document.querySelectorAll("[data-open-login]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        if (modal) modal.classList.add("open");
      });
    });

    if (closeBtn && modal) {
      closeBtn.addEventListener("click", () => modal.classList.remove("open"));
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.classList.remove("open");
      });
    }

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        updateAuthUI();
        if (errorEl) {
          errorEl.textContent = "Acceso restringido. Credenciales no válidas o portal temporalmente cerrado.";
          errorEl.style.display = "block";
        }
      });
    }
  }

  function setupReportFilters() {
    const pills = document.querySelectorAll(".filter-pill");
    const cards = document.querySelectorAll(".report-card");
    if (!pills.length || !cards.length) return;

    pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        pills.forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        const filter = pill.getAttribute("data-filter");

        cards.forEach((card) => {
          const year = card.getAttribute("data-year");
          card.style.display = filter === "all" || year === filter ? "flex" : "none";
        });
      });
    });
  }

  function buildSparklineSvg(points, color) {
    const w = 120;
    const h = 32;
    const pad = 2;
    const step = Math.max(1, Math.floor(points.length / 60));
    const sampled = points.filter((_, i) => i % step === 0 || i === points.length - 1);
    const vals = sampled.map((p) => p.equity);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const d = sampled
      .map((p, i) => {
        const x = pad + ((w - pad * 2) / (sampled.length - 1)) * i;
        const y = h - pad - ((p.equity - min) / span) * (h - pad * 2);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" /></svg>`;
  }

  function renderStrategyLedger(filter) {
    const container = document.getElementById("strategyLedgerList");
    const countEl = document.getElementById("catalogCount");
    if (!container) return;

    const items = strategyPaths
      .map((s, idx) => {
        const meta = META[s.id] || { name: s.id, tag: "Sistemático", horizon: "Multi-Horizonte", filter: "swing", summary: "" };
        const endEq = s.points[s.points.length - 1].equity;
        const totalPct = endEq - 100;
        return { ...s, meta, num: String(idx + 1).padStart(2, "0"), totalPct };
      })
      .filter((item) => !filter || filter === "all" || item.meta.filter === filter);

    if (countEl) {
      countEl.textContent = `${items.length} ${items.length === 1 ? "estrategia" : "estrategias"}`;
    }

    container.innerHTML = items
      .map((item) => {
        const yearCells = [2023, 2024, 2025, 2026]
          .map((yr, i) => {
            const val = item.returns[i];
            return `
              <div class="ledger-year-cell">
                <span>${yr}</span>
                <strong class="${val < 0 ? "neg" : ""}">${formatPct(val)}</strong>
              </div>
            `;
          })
          .join("");

        return `
          <div class="ledger-item" data-ledger-id="${item.id}">
            <button type="button" class="ledger-row" aria-expanded="false">
              <div class="ledger-id-wrap">
                <span class="ledger-id">
                  <span class="ledger-dot" style="background: ${item.color};"></span>
                  ${item.id}
                </span>
                <span class="ledger-idx">${item.num} · ${item.meta.tag}</span>
              </div>
              <div class="ledger-title-wrap">
                <strong>${item.meta.name}</strong>
                <span>${item.meta.summary.slice(0, 74)}...</span>
              </div>
              <div class="ledger-horizon">${item.meta.horizon}</div>
              <div class="ledger-spark">${buildSparklineSvg(item.points, item.color)}</div>
              <div class="ledger-return ${item.totalPct < 0 ? "neg" : ""}">${formatPct(item.totalPct)}</div>
              <div class="ledger-toggle">+</div>
            </button>
            <div class="ledger-detail">
              <p>${item.meta.summary}</p>
              <div class="ledger-years">${yearCells}</div>
            </div>
          </div>
        `;
      })
      .join("");

    container.querySelectorAll(".ledger-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parent = btn.closest(".ledger-item");
        const isOpen = parent.classList.contains("open");
        container.querySelectorAll(".ledger-item.open").forEach((el) => {
          el.classList.remove("open");
          el.querySelector(".ledger-row").setAttribute("aria-expanded", "false");
        });
        if (!isOpen) {
          parent.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });
  }

  function setupCatalogFilters() {
    const btns = document.querySelectorAll("[data-catalog-filter]");
    if (!btns.length) return;
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        btns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderStrategyLedger(btn.getAttribute("data-catalog-filter"));
      });
    });
    renderStrategyLedger("all");
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderAnnualTableAndKpis();
    setupRangeTabs();
    renderChartBoard();
    setupCatalogFilters();
    setupModal();
    updateAuthUI();
    setupReportFilters();
  });
})();
