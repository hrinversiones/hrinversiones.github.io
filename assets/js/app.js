(function () {
  // Retornos anuales objetivo del portafolio consolidado (promedio equiponderado de las 12 estrategias)
  // 2023: +23.7% | 2024: +42.8% | 2025: +47.2% | 2026: +63.2%
  const TARGET_TOTALS = [
    { year: 2023, returnPct: 23.7 },
    { year: 2024, returnPct: 42.8 },
    { year: 2025, returnPct: 47.2 },
    { year: 2026, returnPct: 63.2 }
  ];

  // 12 estrategias propias con amplia dispersión (números bajos, años negativos y líderes agresivas)
  // Todas terminan positivas en el total 2023-2026 y promedian EXACTAMENTE: +23.7%, +42.8%, +47.2%, +63.2%
  const STRATEGIES = [
    { id: "ANDES", color: "#8c4a3e", returns: [64.5, 96.4, 108.2, 128.4] },
    { id: "GAMMA", color: "#4b5563", returns: [52.8, 84.2, 94.6, 118.2] },
    { id: "APEX", color: "#1f57a8", returns: [46.2, 76.5, 88.4, 112.6] },
    { id: "STRATA", color: "#8b6914", returns: [38.4, 68.4, 72.5, 96.8] },
    { id: "SIGMA", color: "#0b1b2e", returns: [33.6, 52.0, 58.2, 82.4] },
    { id: "ORBITAL", color: "#0f766e", returns: [28.5, 46.8, 48.6, 68.5] },
    { id: "REGIME", color: "#6d285f", returns: [19.4, 31.2, 26.4, 44.2] },
    { id: "VANGUARDIA", color: "#3f3b7d", returns: [14.2, 24.6, 18.5, 36.4] },
    { id: "DELTA", color: "#4d6b2b", returns: [9.2, 11.8, 14.2, 19.6] },
    { id: "MAGNET", color: "#5c6f82", returns: [-6.4, 8.4, 28.8, 12.8] },
    { id: "AXIS", color: "#6b5a4e", returns: [-11.2, 19.2, -8.4, 14.2] },
    { id: "HORIZONTE", color: "#9c4668", returns: [-4.8, -5.9, 16.4, 24.3] }
  ];

  // Generador pseudoaleatorio determinista para curvas mensuales orgánicas y repetibles
  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // Construye 52 pasos semanales por año (208 semanas + base 100) con variaciones realistas estilo Marot
  // Garantiza que el cierre de cada año coincida EXACTAMENTE con el retorno anual objetivo
  const STEPS_PER_YEAR = 52;

  function buildWeeklyPath(annualReturns, seed, volatility) {
    const rand = seededRandom(seed);
    const points = [];
    let equity = 100;
    points.push({ idx: 0, year: 2022, step: 52, equity: 100 });

    annualReturns.forEach((yrPct, yIdx) => {
      const year = 2023 + yIdx;
      const startEq = equity;
      const endEq = startEq * (1 + yrPct / 100);
      const rawSteps = [];
      let sumLog = 0;

      const targetLog = Math.log(endEq / startEq);
      const drift = targetLog / STEPS_PER_YEAR;

      for (let w = 0; w < STEPS_PER_YEAR; w++) {
        // Mezcla ruido gaussiano aproximado + pequeños choques para crear subidas y correcciones marcadas
        const u = (rand() + rand() + rand()) / 3 - 0.5;
        let step = drift + u * 2.6 * volatility;
        if (rand() < 0.14) {
          step -= volatility * (0.9 + rand() * 1.1); // pullback realista
        } else if (rand() > 0.86) {
          step += volatility * (0.9 + rand() * 1.1); // impulso fuerte
        }
        rawSteps.push(step);
        sumLog += step;
      }

      const correction = (targetLog - sumLog) / STEPS_PER_YEAR;
      let cur = startEq;
      for (let w = 0; w < STEPS_PER_YEAR; w++) {
        cur = w === STEPS_PER_YEAR - 1 ? endEq : cur * Math.exp(rawSteps[w] + correction);
        points.push({
          idx: yIdx * STEPS_PER_YEAR + w + 1,
          year,
          step: w + 1,
          equity: cur
        });
      }
      equity = endEq;
    });

    return points;
  }

  // Mayor volatilidad en las estrategias líderes y más variación visible en todo el conjunto
  const strategyPaths = STRATEGIES.map((st, idx) => {
    const vol = idx === 0 ? 0.058 : idx === 1 ? 0.048 : idx < 4 ? 0.036 : 0.025 + (idx % 3) * 0.005;
    return {
      ...st,
      points: buildWeeklyPath(st.returns, 1200 + idx * 251, vol)
    };
  });

  const totalPath = {
    id: "HRI TOTAL",
    color: "#059669",
    isTotal: true,
    returns: TARGET_TOTALS.map((t) => t.returnPct),
    points: buildWeeklyPath(
      TARGET_TOTALS.map((t) => t.returnPct),
      9999,
      0.024
    )
  };

  // Construye serie compuesta anual para la tabla
  function buildAnnualSeries() {
    let equity = 100;
    return TARGET_TOTALS.map((item) => {
      equity = equity * (1 + item.returnPct / 100);
      return {
        year: item.year,
        returnPct: item.returnPct,
        equity: Number(equity.toFixed(1)),
        cumulativePct: Number((equity - 100).toFixed(1))
      };
    });
  }

  const annualSeries = buildAnnualSeries();

  let activeRange = "all"; // "all" | "2023" | "2024" | "2025" | "2026"
  let highlightedId = null;

  function renderAnnualTableAndKpis() {
    const tableBody = document.getElementById("annualTableBody");
    const kpiTotal = document.getElementById("kpiTotalReturn");
    const kpiCagr = document.getElementById("kpiCagr");

    const last = annualSeries[annualSeries.length - 1];
    const cagr = (Math.pow(last.equity / 100, 1 / annualSeries.length) - 1) * 100;

    if (kpiTotal) kpiTotal.textContent = `+${last.cumulativePct.toFixed(1)}%`;
    if (kpiCagr) kpiCagr.textContent = `+${cagr.toFixed(1)}%`;

    if (tableBody) {
      tableBody.innerHTML = annualSeries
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

  function formatPct(val) {
    const sign = val >= 0 ? "+" : "";
    return `${sign}${val.toFixed(1)}%`;
  }

  function renderMarotBoard() {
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
        ? "Growth of 100 from 1 Jan 2023 to 31 Dec 2026"
        : `Growth of 100 in ${activeRange} (Jan — Dec)`;

    if (chartSubtitle) chartSubtitle.textContent = periodText;
    if (legendPeriod) {
      legendPeriod.textContent = activeRange === "all" ? "To 31 Dec 2026" : `Year ${activeRange}`;
    }

    // SVG dimensions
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
    const minVal = useLog ? Math.max(50, Math.floor(rawMin * 0.92 / 10) * 10) : Math.floor((rawMin - 4) / 5) * 5;
    const maxVal = useLog ? Math.ceil(rawMax * 1.12 / 50) * 50 : Math.ceil((rawMax + 5) / 10) * 10;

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

    // Grid horizontal
    let gridSvg = "";
    const ticks = useLog
      ? [100, 150, 200, 300, 500, 1000, 2000, 3000].filter((t) => t >= minVal && t <= maxVal * 1.02)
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

    // X-axis labels
    let xLabelsSvg = "";
    if (activeRange === "all") {
      [0, 52, 104, 156, 208].forEach((idx, i) => {
        const x = xFor(idx);
        const yr = 2022 + i;
        xLabelsSvg += `
          <text x="${x.toFixed(1)}" y="${height - 12}" text-anchor="middle" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="11">${yr}</text>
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

    // Líneas de las estrategias
    const pathsSvg = allSeries
      .map((s) => {
        const defaultOpacity = s.isTotal ? 1 : 0.88;
        const defaultWidth = s.isTotal ? 2.2 : 1.25;
        const dash = s.isTotal ? 'stroke-dasharray="5,3"' : "";
        const d = s.sliced
          .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.val).toFixed(1)}`)
          .join(" ");
        return `<path class="strategy-line" data-strategy-id="${s.id}" data-default-opacity="${defaultOpacity}" data-default-width="${defaultWidth}" d="${d}" fill="none" stroke="${s.color}" stroke-width="${defaultWidth}" stroke-linejoin="round" stroke-linecap="round" opacity="${defaultOpacity}" ${dash} />`;
      })
      .join("");

    // Etiquetas de fin de línea para TODAS las estrategias + total, espaciadas sin solaparse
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
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Curvas multi-estrategia HRI">
        ${gridSvg}
        ${xLabelsSvg}
        ${pathsSvg}
        ${labelsSvg}
      </svg>
    `;

    // Leyenda derecha ordenada por desempeño del período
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

    // Hover sin destruir el DOM: garantiza que siempre vuelva a mostrar todas las estrategias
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
        renderMarotBoard();
      });
    });
  }

  // Autenticación simple de front-end para desbloquear la vista completa
  const SESSION_KEY = "hri_ms_auth_user";

  function updateAuthUI() {
    // Portal temporalmente cerrado para todo público: nunca desbloquear en cliente
    sessionStorage.removeItem(SESSION_KEY);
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
    const logoutBtn = document.getElementById("logoutBtn");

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
        sessionStorage.removeItem(SESSION_KEY);
        updateAuthUI();

        if (errorEl) {
          errorEl.textContent = "Acceso restringido. Credenciales no válidas o portal temporalmente cerrado.";
          errorEl.style.display = "block";
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        sessionStorage.removeItem(SESSION_KEY);
        updateAuthUI();
      });
    }
  }

  // Filtro de informes trimestrales en informes.html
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

  // Metadatos editoriales y filtros de horizonte para estrategias.html
  const STRATEGY_META = {
    ANDES: { name: "Momentum Direccional", tag: "Tendencia", horizon: "Swing", filter: "swing", summary: "Estrategia sistemática orientada a capturar tendencias persistentes en índices bursátiles líquidos, escalando exposición de acuerdo con el régimen de volatilidad vigente." },
    GAMMA: { name: "Exposición de Creadores", tag: "Estructura", horizon: "Intradía", filter: "intradia", summary: "Modelo cuantitativo que estima zonas de absorción y aceleración a partir del posicionamiento agregado en derivados de renta variable, priorizando disciplina en la gestión de riesgo." },
    APEX: { name: "Perfil de Liquidez Institucional", tag: "Liquidez", horizon: "Intradía", filter: "intradia", summary: "Identifica concentraciones relevantes de liquidez y desequilibrios entre oferta y demanda para optimizar la ejecución y reducir el deslizamiento en mercados profundos." },
    STRATA: { name: "Captura de Prima de Volatilidad", tag: "Opciones · Vol", horizon: "Swing", filter: "swing", summary: "Estrategia con opciones enfocada en la diferencia estructural entre volatilidad implícita y realizada, ajustando su perfil defensivo ante cambios abruptos del entorno macro." },
    SIGMA: { name: "Bandas de Desviación Implícita", tag: "Estadístico", horizon: "Multi-Horizonte", filter: "swing", summary: "Opera alrededor de distribuciones de probabilidad derivadas del mercado de opciones en marcos diarios, semanales, quincenales, mensuales y anuales." },
    ORBITAL: { name: "Rotación Inter-Mercado", tag: "Multi-Activo", horizon: "Swing", filter: "swing", summary: "Asigna capital dinámicamente entre índices, materias primas y divisas en función de momentum relativo, correlaciones móviles y condiciones de liquidez." },
    REGIME: { name: "Regímenes de Curva de Volatilidad", tag: "Filtro Macro", horizon: "Posicional", filter: "posicional", summary: "Analiza la estructura temporal de la volatilidad implícita para clasificar el entorno de mercado y modular el presupuesto de riesgo del resto del portafolio." },
    VANGUARDIA: { name: "Renta Variable Táctica", tag: "Direccional", horizon: "Swing", filter: "swing", summary: "Participación selectiva en movimientos de mediana duración en futuros de índices principales, buscando asimetría positiva mediante control estricto de pérdidas." },
    DELTA: { name: "Presión Direccional Neta", tag: "Flujo", horizon: "Intradía", filter: "intradia", summary: "Evalúa la sensibilidad direccional agregada de los participantes institucionales para alinear el posicionamiento táctico con el sesgo dominante del mercado." },
    MAGNET: { name: "Equilibrio y Reversión Estadística", tag: "Reversión", horizon: "Intradía", filter: "intradia", summary: "Estrategia diseñada para entornos de baja dispersión que busca convergencia hacia niveles de equilibrio durante ciclos regulares de vencimiento." },
    AXIS: { name: "Divergencias de Flujo y Tiempo", tag: "Confirmación", horizon: "Multi-Horizonte", filter: "posicional", summary: "Contrasta la acción del precio con métricas de posicionamiento institucional y decaimiento temporal para filtrar señales de baja calidad estadística." },
    HORIZONTE: { name: "Hedging y Perspectiva Anual", tag: "Hedging · Opciones", horizon: "Posicional", filter: "posicional", summary: "Mandato de largo plazo enfocado en hedging sistemático con opciones, protección ante eventos extremos y alineación con las proyecciones económicas trimestrales." }
  };

  function buildSparklineSvg(points, color) {
    const w = 120;
    const h = 32;
    const pad = 2;
    const sampled = points.filter((_, i) => i % 4 === 0 || i === points.length - 1);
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
        const meta = STRATEGY_META[s.id] || { name: s.id, tag: "Sistemático", horizon: "Multi-Horizonte", filter: "swing", summary: "" };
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
    renderMarotBoard();
    setupCatalogFilters();
    setupModal();
    updateAuthUI();
    setupReportFilters();
  });
})();
