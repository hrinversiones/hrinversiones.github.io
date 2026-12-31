/* ============================================================================
   HRI Multi-Strategy — Informes interactivos
   Motor ligero de gráficos SVG + interacciones (sin dependencias externas).
   ============================================================================ */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var PALETTE = ['#059669', '#0b1b2e', '#1f57a8', '#b45309', '#0f766e', '#64748b', '#dc2626', '#7c3aed', '#0891b2', '#a16207'];
  var COLORS = {
    emerald: '#059669',
    navy: '#0b1b2e',
    blue: '#1f57a8',
    amber: '#b45309',
    teal: '#0f766e',
    slate: '#64748b',
    red: '#dc2626',
    soft: '#94a3b8'
  };

  function svgEl(tag, attrs, text) {
    var el = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function fmtNum(value, decimals) {
    var d = decimals === undefined || decimals === null ? 1 : decimals;
    return Number(value).toLocaleString('es-CL', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function fmtVal(value, spec, opts) {
    opts = opts || {};
    if (value === null || value === undefined || isNaN(value)) return 'n/d';
    var decimals = spec.decimals === undefined || spec.decimals === null ? 1 : spec.decimals;
    var signed = opts.signed === undefined ? !!spec.signed : opts.signed;
    var number = fmtNum(value, decimals);
    var sign = signed && value > 0 ? '+' : '';
    if (spec.format === 'pct') return sign + number + '%';
    return sign + number + (spec.suffix || '');
  }

  function fmtTick(value, spec, step) {
    var decimals = spec.decimals === undefined || spec.decimals === null ? 1 : spec.decimals;
    var d = step !== undefined && Math.abs(step - Math.round(step)) < 1e-9 ? 0 : Math.min(2, decimals);
    if (spec.format === 'index') d = step !== undefined && Math.abs(step - Math.round(step)) < 1e-9 ? 0 : 1;
    var text = Number(value).toLocaleString('es-CL', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
    if (spec.format === 'pct') text += '%';
    return text;
  }

  function niceNum(range, round) {
    var safe = range || 1;
    var exp = Math.floor(Math.log10(safe));
    var fraction = safe / Math.pow(10, exp);
    var nice;
    if (round) {
      nice = fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10;
    } else {
      nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    }
    return nice * Math.pow(10, exp);
  }

  function niceTicks(min, max, count) {
    if (min === max) {
      if (min === 0) { min = -1; max = 1; }
      else if (min > 0) { min = 0; }
      else { max = 0; }
    }
    var span = niceNum(max - min, false);
    var step = niceNum(span / Math.max(1, count - 1), true);
    var nmin = Math.floor(min / step) * step;
    var nmax = Math.ceil(max / step) * step;
    var ticks = [];
    for (var v = nmin; v <= nmax + step / 2; v += step) {
      ticks.push(Math.round(v * 1e10) / 1e10);
    }
    return { min: nmin, max: nmax, step: step, ticks: ticks };
  }

  function resolveColor(value, spec, index) {
    if (spec.colors && spec.colors.length) return spec.colors[index % spec.colors.length];
    if (spec.color === 'sign') return value < 0 ? COLORS.red : (value > 0 ? COLORS.emerald : COLORS.slate);
    if (spec.color && spec.color.charAt(0) === '#') return spec.color;
    if (spec.color && COLORS[spec.color]) return COLORS[spec.color];
    return COLORS.emerald;
  }

  function truncate(text, max) {
    var chars = Array.from(String(text || ''));
    if (chars.length <= max) return chars.join('');
    return chars.slice(0, Math.max(1, max - 1)).join('') + '…';
  }

  function wrapLabel(text, maxChars, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      var candidate = line ? line + ' ' + word : word;
      if (Array.from(candidate).length <= maxChars || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = truncate(lines[maxLines - 1], Math.max(6, maxChars - 1));
    }
    return lines.map(function (line) { return truncate(line, maxChars); });
  }

  function showTip(tip, canvas, x, y, title, value) {
    tip.textContent = '';
    var strong = document.createElement('strong');
    strong.textContent = title || '';
    tip.appendChild(strong);
    if (value) {
      var span = document.createElement('span');
      span.textContent = value;
      tip.appendChild(span);
    }
    tip.classList.add('is-visible');
    var width = canvas.clientWidth;
    var tipWidth = tip.offsetWidth || 130;
    var tipHeight = tip.offsetHeight || 44;
    var left = Math.max(tipWidth / 2 + 6, Math.min(width - tipWidth / 2 - 6, x));
    var below = y < tipHeight + 18;
    tip.classList.toggle('is-below', below);
    tip.style.left = left + 'px';
    tip.style.top = (below ? y + 16 : y - 10) + 'px';
  }

  function hideTip(tip) {
    tip.classList.remove('is-visible');
  }

  function bindMarks(canvas, tip) {
    var marks = canvas.querySelectorAll('.viz-mark');
    marks.forEach(function (mark) {
      var title = mark.getAttribute('data-tip-title') || '';
      var value = mark.getAttribute('data-tip-value') || '';
      function pointerPosition(event) {
        var rect = canvas.getBoundingClientRect();
        var x;
        var y;
        if (event && event.clientX !== undefined && event.clientX !== 0) {
          x = event.clientX - rect.left;
          y = event.clientY - rect.top;
        } else {
          var markRect = mark.getBoundingClientRect();
          x = markRect.left + markRect.width / 2 - rect.left;
          y = markRect.top - rect.top;
        }
        showTip(tip, canvas, x, y, title, value);
      }
      mark.addEventListener('pointerenter', function (event) {
        canvas.classList.add('has-hot');
        mark.classList.add('is-hot');
        pointerPosition(event);
      });
      mark.addEventListener('pointermove', pointerPosition);
      mark.addEventListener('pointerdown', function (event) {
        canvas.classList.add('has-hot');
        mark.classList.add('is-hot');
        pointerPosition(event);
      });
      function clearMark() {
        canvas.classList.remove('has-hot');
        mark.classList.remove('is-hot');
        hideTip(tip);
      }
      mark.addEventListener('pointerleave', clearMark);
      mark.addEventListener('pointercancel', clearMark);
      mark.addEventListener('focus', function () {
        canvas.classList.add('has-hot');
        mark.classList.add('is-hot');
        pointerPosition(null);
      });
      mark.addEventListener('blur', clearMark);
    });
  }

  function appendSvgText(svg, x, y, text, attrs) {
    var el = svgEl('text', Object.assign({ x: x, y: y, 'font-family': 'Hanken Grotesk, Segoe UI, sans-serif', 'font-size': 11, fill: '#475569' }, attrs || {}), text);
    svg.appendChild(el);
    return el;
  }

  function drawNoData(canvas) {
    var empty = document.createElement('div');
    empty.className = 'viz-empty';
    empty.textContent = 'Sin datos disponibles para esta vista.';
    canvas.appendChild(empty);
  }

  /* --------------------------------------------------------------------------
     Barras horizontales y verticales agrupadas
     -------------------------------------------------------------------------- */
  function drawBars(canvas, spec, view, width, isMobile) {
    var categories = view.categories || spec.categories || [];
    var values = view.values;
    var series = view.series || [];
    var orientation = spec.orientation || (series.length ? 'v' : 'h');
    var svg = svgEl('svg', { viewBox: '0 0 ' + width + ' 1', width: width, height: 1, role: 'img', 'aria-label': spec.title || 'Gráfico de barras' });

    if (orientation === 'v' && series.length) {
      var visibleSeries = series.filter(function (item) { return !(view.hiddenNames && view.hiddenNames[item.name]); });
      if (!visibleSeries.length) {
        drawNoData(canvas);
        return;
      }
      var h = isMobile ? 292 : 312;
      svg.setAttribute('height', h);
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + h);
      var m = { top: 30, right: 12, bottom: 46, left: isMobile ? 38 : 46 };
      var pw = Math.max(30, width - m.left - m.right);
      var ph = Math.max(40, h - m.top - m.bottom);
      var allValues = [];
      visibleSeries.forEach(function (s) { (s.values || []).forEach(function (v) { if (v !== null && v !== undefined && !isNaN(v)) allValues.push(v); }); });
      if (!allValues.length) { drawNoData(canvas); return; }
      var minV = Math.min.apply(null, allValues.concat([0]));
      var maxV = Math.max.apply(null, allValues.concat([0]));
      var domain = niceTicks(minV, maxV, 5);
      var yOf = function (v) { return m.top + ph - ((v - domain.min) / (domain.max - domain.min)) * ph; };
      domain.ticks.forEach(function (tick) {
        var y = yOf(tick);
        svg.appendChild(svgEl('line', { x1: m.left, x2: m.left + pw, y1: y, y2: y, stroke: Math.abs(tick) < 1e-9 ? '#94a3b8' : '#e2e8f0', 'stroke-width': Math.abs(tick) < 1e-9 ? 1.2 : 1 }));
        appendSvgText(svg, m.left - 8, y + 3.5, fmtTick(tick, spec, domain.step), { 'text-anchor': 'end', 'font-size': 9.5, fill: '#64748b' });
      });
      var n = Math.max(1, categories.length);
      var groupW = pw / n;
      var innerPad = isMobile ? 5 : 9;
      var barGap = 3;
      var barW = Math.max(5, Math.min(isMobile ? 20 : 28, (groupW - innerPad * 2 - barGap * (visibleSeries.length - 1)) / visibleSeries.length));
      var groupInner = barW * visibleSeries.length + barGap * (visibleSeries.length - 1);
      categories.forEach(function (category, ci) {
        var centerX = m.left + groupW * ci + groupW / 2;
        var startX = centerX - groupInner / 2;
        if (ci > 0) {
          svg.appendChild(svgEl('line', { x1: m.left + groupW * ci, x2: m.left + groupW * ci, y1: m.top, y2: m.top + ph, stroke: '#f1f5f9', 'stroke-width': 1 }));
        }
        visibleSeries.forEach(function (s, si) {
          var raw = s.values && s.values[ci];
          if (raw === null || raw === undefined || isNaN(raw)) return;
          var zeroY = yOf(0);
          var valY = yOf(raw);
          var y = Math.min(zeroY, valY);
          var barH = Math.max(1, Math.abs(valY - zeroY));
          var bar = svgEl('rect', {
            x: startX + si * (barW + barGap),
            y: y,
            width: barW,
            height: barH,
            rx: 3,
            fill: s.color || PALETTE[si % PALETTE.length],
            class: 'viz-mark viz-bar',
            'data-tip-title': category,
            'data-tip-value': s.name + ': ' + fmtVal(raw, spec, { signed: spec.signed })
          });
          svg.appendChild(bar);
          if (!isMobile && raw !== 0) {
            appendSvgText(svg, startX + si * (barW + barGap) + barW / 2, valY + (raw >= 0 ? -5 : 12), fmtVal(raw, spec, { signed: spec.signed }), { 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 600, fill: '#334155' });
          }
        });
        appendSvgText(svg, centerX, h - 17, truncate(category, isMobile ? 13 : 20), { 'text-anchor': 'middle', 'font-size': isMobile ? 9.5 : 10.5, fill: '#475569' });
      });
      canvas.appendChild(svg);
      return;
    }

    if (!values || !categories.length) { drawNoData(canvas); return; }
    values = values.map(function (v) { return (v === null || v === undefined || isNaN(v)) ? null : Number(v); });
    var numeric = values.filter(function (v) { return v !== null; });
    if (!numeric.length) { drawNoData(canvas); return; }
    var rawMin = Math.min.apply(null, numeric.concat([0]));
    var rawMax = Math.max.apply(null, numeric.concat([0]));
    var dom = niceTicks(rawMin, rawMax, isMobile ? 4 : 5);
    var labelChars = 0;
    categories.forEach(function (c) { labelChars = Math.max(labelChars, Array.from(String(c)).length); });
    var labelW = Math.max(isMobile ? 86 : 112, Math.min(isMobile ? 124 : 172, labelChars * (isMobile ? 5.6 : 6.7) + 10));
    var top = 12;
    var rowH = isMobile ? 29 : 31;
    var bottom = 30;
    var chartH = top + categories.length * rowH + bottom;
    var plotLeft = labelW + 8;
    var plotRight = width - (isMobile ? 48 : 58);
    var plotW = Math.max(40, plotRight - plotLeft);
    var xOf = function (v) { return plotLeft + ((v - dom.min) / (dom.max - dom.min)) * plotW; };
    var zeroX = xOf(0);
    svg.setAttribute('height', chartH);
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + chartH);
    var plotTop = top;
    var plotBottom = top + categories.length * rowH;
    dom.ticks.forEach(function (tick) {
      var x = xOf(tick);
      svg.appendChild(svgEl('line', { x1: x, x2: x, y1: plotTop, y2: plotBottom, stroke: '#e2e8f0', 'stroke-width': 1 }));
      appendSvgText(svg, x, chartH - 10, fmtTick(tick, spec, dom.step), { 'text-anchor': 'middle', 'font-size': 9, fill: '#64748b' });
    });
    if (dom.min < 0 && dom.max > 0) {
      svg.appendChild(svgEl('line', { x1: zeroX, x2: zeroX, y1: plotTop, y2: plotBottom, stroke: '#94a3b8', 'stroke-width': 1.3 }));
    }
    categories.forEach(function (category, i) {
      var y = top + i * rowH;
      var centerY = y + rowH / 2;
      var value = values[i];
      appendSvgText(svg, labelW, centerY + 3.5, truncate(category, isMobile ? 18 : 26), { 'text-anchor': 'end', 'font-size': isMobile ? 10 : 11, fill: '#334155' });
      if (value === null) {
        appendSvgText(svg, zeroX + 5, centerY + 3.5, 'n/d', { 'font-size': 10, fill: '#94a3b8' });
        return;
      }
      var valX = xOf(value);
      var x = Math.min(zeroX, valX);
      var barWid = Math.max(1, Math.abs(valX - zeroX));
      var fill = resolveColor(value, spec, i);
      var bar = svgEl('rect', {
        x: x,
        y: centerY - 8,
        width: barWid,
        height: 16,
        rx: 3,
        fill: fill,
        class: 'viz-mark viz-bar',
        'data-tip-title': category,
        'data-tip-value': fmtVal(value, spec, { signed: spec.signed })
      });
      svg.appendChild(bar);
      var label = fmtVal(value, spec, { signed: spec.signed });
      var approxText = label.length * 6.2;
      var labelX;
      var anchor;
      var labelFill = fill;
      if (value >= 0) {
        if (valX + 6 + approxText <= width - 4) {
          labelX = valX + 6; anchor = 'start';
        } else {
          labelX = Math.max(plotLeft + 3, valX - 6); anchor = 'end'; labelFill = '#ffffff';
        }
      } else {
        if (valX - 6 - approxText >= labelW + 4) {
          labelX = valX - 6; anchor = 'end';
        } else {
          labelX = Math.min(plotRight - 3, valX + 6); anchor = 'start'; labelFill = '#ffffff';
        }
      }
      appendSvgText(svg, labelX, centerY + 3.5, label, { 'text-anchor': anchor, 'font-size': 10, 'font-weight': 700, fill: labelFill });
    });
    canvas.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     Líneas
     -------------------------------------------------------------------------- */
  function drawLines(canvas, spec, view, width, isMobile) {
    var categories = view.categories || spec.categories || [];
    var series = (view.series || []).filter(function (item) { return !(view.hiddenNames && view.hiddenNames[item.name]); });
    if (!categories.length || !series.length) { drawNoData(canvas); return; }
    var all = [];
    series.forEach(function (s) { (s.values || []).forEach(function (v) { if (v !== null && v !== undefined && !isNaN(v)) all.push(Number(v)); }); });
    if (!all.length) { drawNoData(canvas); return; }
    var h = isMobile ? 274 : 304;
    var showEnds = spec.endLabels !== false && !isMobile;
    var m = { top: 22, right: showEnds ? 50 : 16, bottom: 40, left: isMobile ? 38 : 46 };
    var pw = Math.max(40, width - m.left - m.right);
    var ph = Math.max(40, h - m.top - m.bottom);
    var rawMin = Math.min.apply(null, all);
    var rawMax = Math.max.apply(null, all);
    var domain = niceTicks(rawMin, rawMax, isMobile ? 4 : 5);
    var xOf = function (i) { return categories.length === 1 ? m.left + pw / 2 : m.left + (i / (categories.length - 1)) * pw; };
    var yOf = function (v) { return m.top + ph - ((v - domain.min) / (domain.max - domain.min)) * ph; };
    var svg = svgEl('svg', { viewBox: '0 0 ' + width + ' ' + h, width: width, height: h, role: 'img', 'aria-label': spec.title || 'Gráfico de líneas' });
    domain.ticks.forEach(function (tick) {
      var y = yOf(tick);
      svg.appendChild(svgEl('line', { x1: m.left, x2: m.left + pw, y1: y, y2: y, stroke: Math.abs(tick) < 1e-9 ? '#94a3b8' : '#e2e8f0', 'stroke-width': Math.abs(tick) < 1e-9 ? 1.2 : 1 }));
      appendSvgText(svg, m.left - 8, y + 3.5, fmtTick(tick, spec, domain.step), { 'text-anchor': 'end', 'font-size': 9.5, fill: '#64748b' });
    });
    var maxLabels = Math.max(2, Math.floor(pw / (isMobile ? 62 : 76)));
    var step = Math.max(1, Math.ceil(categories.length / maxLabels));
    categories.forEach(function (cat, i) {
      if (i % step !== 0 && i !== categories.length - 1) return;
      if (i === categories.length - 1 && i % step !== 0 && (categories.length - 1) % step < Math.max(1, Math.floor(step / 2))) return;
      appendSvgText(svg, xOf(i), h - 14, truncate(cat, isMobile ? 8 : 13), { 'text-anchor': 'middle', 'font-size': isMobile ? 8.8 : 10, fill: '#475569' });
    });
    svg.appendChild(svgEl('line', { x1: m.left, x2: m.left + pw, y1: m.top + ph, y2: m.top + ph, stroke: '#cbd5e1', 'stroke-width': 1 }));
    series.forEach(function (s, si) {
      var color = s.color || PALETTE[si % PALETTE.length];
      var coords = [];
      (s.values || []).forEach(function (v, i) {
        if (v === null || v === undefined || isNaN(v)) return;
        coords.push({ x: xOf(i), y: yOf(Number(v)), value: Number(v), index: i });
      });
      if (!coords.length) return;
      var d = coords.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p.x.toFixed(2) + ' ' + p.y.toFixed(2); }).join(' ');
      if (series.length === 1 && spec.area) {
        var areaD = d + ' L' + coords[coords.length - 1].x.toFixed(2) + ' ' + (m.top + ph) + ' L' + coords[0].x.toFixed(2) + ' ' + (m.top + ph) + ' Z';
        svg.appendChild(svgEl('path', { d: areaD, fill: color, opacity: 0.08 }));
      }
      svg.appendChild(svgEl('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 2.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
      coords.forEach(function (p) {
        var category = categories[p.index];
        var dot = svgEl('circle', { cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: isMobile ? 3 : 3.4, fill: '#ffffff', stroke: color, 'stroke-width': 2, 'pointer-events': 'none' });
        svg.appendChild(dot);
        var hit = svgEl('circle', { cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: 10, fill: 'transparent', class: 'viz-mark viz-point', 'data-tip-title': category, 'data-tip-value': s.name + ': ' + fmtVal(p.value, spec, { signed: spec.signed }) });
        svg.appendChild(hit);
      });
      if (showEnds) {
        var last = coords[coords.length - 1];
        appendSvgText(svg, last.x + 7, last.y + 3.5, fmtVal(last.value, spec, { signed: spec.signed }), { 'font-size': 9.5, 'font-weight': 700, fill: color });
      }
    });
    canvas.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     Dona
     -------------------------------------------------------------------------- */
  function wrapCenterLabel(text, maxChars, maxLines) {
    return wrapLabel(text, maxChars, maxLines);
  }

  function donutSlicePath(cx, cy, outer, inner, start, end) {
    var large = (end - start) > Math.PI ? 1 : 0;
    var p0 = [cx + outer * Math.cos(start), cy + outer * Math.sin(start)];
    var p1 = [cx + outer * Math.cos(end), cy + outer * Math.sin(end)];
    var p2 = [cx + inner * Math.cos(end), cy + inner * Math.sin(end)];
    var p3 = [cx + inner * Math.cos(start), cy + inner * Math.sin(start)];
    return [
      'M', p0[0].toFixed(2), p0[1].toFixed(2),
      'A', outer, outer, 0, large, 1, p1[0].toFixed(2), p1[1].toFixed(2),
      'L', p2[0].toFixed(2), p2[1].toFixed(2),
      'A', inner, inner, 0, large, 0, p3[0].toFixed(2), p3[1].toFixed(2),
      'Z'
    ].join(' ');
  }

  function donutRingPath(cx, cy, outer, inner) {
    return [
      'M', cx.toFixed(2), (cy - outer).toFixed(2),
      'A', outer, outer, 0, 1, 1, cx.toFixed(2), (cy + outer).toFixed(2),
      'A', outer, outer, 0, 1, 1, cx.toFixed(2), (cy - outer).toFixed(2),
      'M', cx.toFixed(2), (cy - inner).toFixed(2),
      'A', inner, inner, 0, 1, 0, cx.toFixed(2), (cy + inner).toFixed(2),
      'A', inner, inner, 0, 1, 0, cx.toFixed(2), (cy - inner).toFixed(2),
      'Z'
    ].join(' ');
  }

  function drawDonut(canvas, legend, spec, view, width, isMobile) {
    var segments = (view.segments || []).map(function (seg, i) {
      return {
        label: seg.label,
        value: Number(seg.value) || 0,
        color: seg.color || PALETTE[i % PALETTE.length]
      };
    });
    var total = segments.reduce(function (sum, seg) { return sum + seg.value; }, 0);
    if (!segments.length || total <= 0) { drawNoData(canvas); return; }
    var h = isMobile ? 260 : 280;
    var size = Math.min(width, h);
    var svg = svgEl('svg', { viewBox: '0 0 ' + width + ' ' + h, width: width, height: h, role: 'img', 'aria-label': spec.title || 'Gráfico circular' });
    var cx = width / 2;
    var cy = h / 2;
    var outer = Math.min(isMobile ? 82 : 94, size * 0.38);
    var inner = outer * 0.62;
    var start = -Math.PI / 2;
    var slices = [];
    segments.forEach(function (seg, i) {
      var end = start + (seg.value / total) * Math.PI * 2;
      var pathD = (end - start) >= Math.PI * 2 - 1e-6 ? donutRingPath(cx, cy, outer, inner) : donutSlicePath(cx, cy, outer, inner, start, end);
      var slice = svgEl('path', {
        d: pathD,
        fill: seg.color,
        stroke: '#ffffff',
        'stroke-width': 2,
        class: 'viz-mark viz-slice',
        'data-tip-title': seg.label,
        'data-tip-value': fmtVal(seg.value, spec, { signed: false })
      });
      svg.appendChild(slice);
      slices.push(slice);
      start = end;
    });
    var bigText = svgEl('text', { x: cx, y: cy - 3, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': isMobile ? 23 : 25, 'font-weight': 700, fill: '#0b1b2e', 'font-family': 'Hanken Grotesk, Segoe UI, sans-serif' });
    svg.appendChild(bigText);
    var labelText = svgEl('text', { x: cx, y: cy + 21, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#64748b', 'font-family': 'Hanken Grotesk, Segoe UI, sans-serif' });
    svg.appendChild(labelText);

    function setCenter(big, label) {
      bigText.textContent = big;
      labelText.textContent = '';
      var lines = wrapCenterLabel(label, 17, 2);
      lines.forEach(function (line, idx) {
        var tspan = svgEl('tspan', { x: cx, dy: idx === 0 ? 0 : 12 }, line);
        labelText.appendChild(tspan);
      });
      labelText.setAttribute('y', cy + (lines.length > 1 ? 16 : 21));
    }

    function defaultCenter() {
      var big = view.centerBig || fmtVal(total, spec, { signed: false });
      var label = view.centerLabel || view.name || 'Total';
      setCenter(big, label);
    }

    function activate(index) {
      slices.forEach(function (slice, i) { slice.classList.toggle('is-dim', index !== null && i !== index); });
      if (index === null) defaultCenter();
      else setCenter(fmtVal(segments[index].value, spec, { signed: false }), segments[index].label);
    }
    defaultCenter();
    canvas.appendChild(svg);

    // Legend
    legend.innerHTML = '';
    legend.hidden = false;
    segments.forEach(function (seg, i) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'viz-legend-item';
      item.setAttribute('aria-label', seg.label + ': ' + fmtVal(seg.value, spec, { signed: false }));
      var swatch = document.createElement('span');
      swatch.className = 'viz-swatch';
      swatch.style.backgroundColor = seg.color;
      var label = document.createElement('span');
      label.className = 'viz-legend-label';
      label.textContent = seg.label;
      var value = document.createElement('span');
      value.className = 'viz-legend-value';
      value.textContent = fmtVal(seg.value, spec, { signed: false });
      item.appendChild(swatch);
      item.appendChild(label);
      item.appendChild(value);
      item.addEventListener('pointerenter', function () { activate(i); });
      item.addEventListener('pointerleave', function () { activate(null); });
      item.addEventListener('focus', function () { activate(i); });
      item.addEventListener('blur', function () { activate(null); });
      item.addEventListener('click', function () {
        var isActive = slices[i].classList.contains('is-hot-legend');
        slices.forEach(function (sl) { sl.classList.remove('is-hot-legend'); });
        item.classList.toggle('is-active', !isActive);
        activate(isActive ? null : i);
        if (!isActive) slices[i].classList.add('is-hot-legend');
      });
      legend.appendChild(item);
    });
    slices.forEach(function (slice, i) {
      slice.addEventListener('pointerenter', function () { activate(i); });
      slice.addEventListener('pointerleave', function () { activate(null); });
    });
  }

  /* --------------------------------------------------------------------------
     Ciclo de vida de un gráfico
     -------------------------------------------------------------------------- */
  function initChart(root) {
    var spec;
    try {
      spec = JSON.parse(root.getAttribute('data-viz'));
    } catch (err) {
      root.textContent = 'No se pudo cargar este gráfico.';
      return;
    }
    if (!spec || !spec.views || !spec.views.length) return;
    root.classList.add('viz-card', 'viz-card--' + spec.type);
    if (spec.wide) root.classList.add('viz-card--wide');
    root.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'viz-head';
    var titles = document.createElement('div');
    titles.className = 'viz-titles';
    if (spec.kicker) {
      var kicker = document.createElement('span');
      kicker.className = 'viz-kicker';
      kicker.textContent = spec.kicker;
      titles.appendChild(kicker);
    }
    var title = document.createElement('h3');
    title.className = 'viz-title';
    title.textContent = spec.title || '';
    titles.appendChild(title);
    if (spec.subtitle) {
      var subtitle = document.createElement('p');
      subtitle.className = 'viz-subtitle';
      subtitle.textContent = spec.subtitle;
      titles.appendChild(subtitle);
    }
    head.appendChild(titles);
    var tabs = document.createElement('div');
    tabs.className = 'viz-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Vistas del gráfico');
    head.appendChild(tabs);
    root.appendChild(head);

    var body = document.createElement('div');
    body.className = 'viz-body';
    var plot = document.createElement('div');
    plot.className = 'viz-plot';
    var chips = document.createElement('div');
    chips.className = 'viz-legend viz-legend--chips';
    chips.hidden = true;
    plot.appendChild(chips);
    var canvas = document.createElement('div');
    canvas.className = 'viz-canvas';
    plot.appendChild(canvas);
    body.appendChild(plot);
    var legend = document.createElement('div');
    legend.className = 'viz-legend viz-legend--list';
    legend.hidden = true;
    body.appendChild(legend);
    root.appendChild(body);
    if (spec.note) {
      var note = document.createElement('div');
      note.className = 'viz-note';
      note.textContent = spec.note;
      root.appendChild(note);
    }

    var state = { view: 0, hidden: {}, width: 0, raf: 0 };

    function makeView() {
      var view = Object.assign({}, spec.views[state.view] || spec.views[0]);
      view.hiddenNames = {};
      Object.keys(state.hidden).forEach(function (name) { if (state.hidden[name]) view.hiddenNames[name] = true; });
      return view;
    }

    function buildLegend(view) {
      chips.innerHTML = '';
      chips.hidden = true;
      legend.innerHTML = '';
      legend.hidden = true;
      if (spec.type === 'donut') return;
      var series = view.series || [];
      if (series.length < 2) return;
      chips.hidden = false;
      series.forEach(function (s, si) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'viz-chip' + (state.hidden[s.name] ? ' is-off' : '');
        btn.setAttribute('aria-pressed', state.hidden[s.name] ? 'false' : 'true');
        var swatch = document.createElement('span');
        swatch.className = 'viz-swatch';
        swatch.style.backgroundColor = s.color || PALETTE[si % PALETTE.length];
        var label = document.createElement('span');
        label.textContent = s.name;
        btn.appendChild(swatch);
        btn.appendChild(label);
        btn.addEventListener('click', function () {
          var currentlyHidden = !!state.hidden[s.name];
          if (!currentlyHidden) {
            var visibleCount = series.filter(function (item) { return !state.hidden[item.name]; }).length;
            if (visibleCount <= 1) return;
          }
          state.hidden[s.name] = !currentlyHidden;
          buildLegend(makeView());
          render();
        });
        chips.appendChild(btn);
      });
    }

    function buildTabs() {
      tabs.innerHTML = '';
      if (spec.views.length < 2) { tabs.hidden = true; return; }
      tabs.hidden = false;
      spec.views.forEach(function (view, index) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'viz-tab' + (index === state.view ? ' active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', index === state.view ? 'true' : 'false');
        btn.textContent = view.name || ('Vista ' + (index + 1));
        btn.addEventListener('click', function () {
          if (state.view === index) return;
          state.view = index;
          state.hidden = {};
          buildTabs();
          buildLegend(makeView());
          render();
        });
        tabs.appendChild(btn);
      });
    }

    function render() {
      var view = makeView();
      var width = Math.max(260, Math.floor(canvas.clientWidth || 360));
      state.width = width;
      var isMobile = width < 520;
      canvas.innerHTML = '';
      canvas.classList.remove('has-hot');
      canvas.classList.toggle('is-mobile', isMobile);
      buildLegend(view);
      if (spec.type === 'donut') {
        drawDonut(canvas, legend, spec, view, width, isMobile);
        if (!canvas.querySelector('.viz-empty')) {
          var tip = document.createElement('div');
          tip.className = 'viz-tooltip';
          canvas.appendChild(tip);
          bindMarks(canvas, tip);
        }
      } else if (spec.type === 'line') {
        drawLines(canvas, spec, view, width, isMobile);
      } else {
        drawBars(canvas, spec, view, width, isMobile);
      }
      if (spec.type !== 'donut' && !canvas.querySelector('.viz-empty') && !canvas.querySelector('.viz-tooltip')) {
        var tip2 = document.createElement('div');
        tip2.className = 'viz-tooltip';
        canvas.appendChild(tip2);
        bindMarks(canvas, tip2);
      }
    }

    buildTabs();
    buildLegend(makeView());
    render();
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        var nextWidth = Math.floor(canvas.clientWidth || 0);
        if (!nextWidth) return;
        if (Math.abs(nextWidth - state.width) > 2) {
          cancelAnimationFrame(state.raf);
          state.raf = requestAnimationFrame(render);
        }
      });
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', function () {
        var nextWidth = Math.floor(canvas.clientWidth || 0);
        if (nextWidth && Math.abs(nextWidth - state.width) > 2) render();
      });
    }
  }

  /* --------------------------------------------------------------------------
     Tablas: búsqueda, orden y filas plegables
     -------------------------------------------------------------------------- */
  function numericSortValue(text) {
    var raw = String(text || '').replace(/\u2212/g, '-').replace(/%/g, '').trim();
    var match = raw.match(/^[-+]?\d[\d.,]*/);
    if (!match) return null;
    var token = match[0];
    if (token.indexOf(',') !== -1) token = token.replace(/\./g, '').replace(',', '.');
    else if ((token.match(/\./g) || []).length > 1) token = token.replace(/\./g, '');
    else if (/\.\d{3}$/.test(token)) token = token.replace(/\./g, '');
    var n = parseFloat(token);
    return isNaN(n) ? null : n;
  }

  function initTables() {
    document.querySelectorAll('table[data-table]').forEach(function (table) {
      var block = table.closest('.report-table-block');
      var tbody = table.tBodies[0];
      if (!tbody) return;
      var search = block ? block.querySelector('[data-table-search]') : null;
      var count = block ? block.querySelector('[data-table-count]') : null;
      var more = block ? block.querySelector('[data-table-more]') : null;
      var limit = parseInt(table.getAttribute('data-collapse-after') || '0', 10) || 0;
      var expanded = false;

      var initialRows = Array.prototype.slice.call(tbody.rows);
      initialRows.forEach(function (row, idx) {
        var cells = Array.prototype.slice.call(row.cells);
        row.setAttribute('data-orig-index', idx);
        cells.forEach(function (cell) { cell.setAttribute('data-orig-text', cell.textContent || ''); });
      });

      if (table.tHead && table.tHead.rows.length) {
        Array.prototype.slice.call(table.tHead.rows[0].cells).forEach(function (th, idx) {
          th.classList.add('is-sortable');
          th.setAttribute('tabindex', '0');
          th.setAttribute('title', 'Ordenar por esta columna');
          function sortBy() {
            var current = Array.prototype.slice.call(tbody.rows);
            var dir = th.classList.contains('is-sorted-asc') ? -1 : 1;
            Array.prototype.slice.call(table.tHead.rows[0].cells).forEach(function (other) {
              other.classList.remove('is-sorted-asc', 'is-sorted-desc', 'is-sorted');
              other.setAttribute('aria-sort', 'none');
            });
            th.classList.add(dir === 1 ? 'is-sorted-asc' : 'is-sorted-desc', 'is-sorted');
            th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');
            current.sort(function (a, b) {
              var ac = a.cells[idx] ? a.cells[idx].textContent.trim() : '';
              var bc = b.cells[idx] ? b.cells[idx].textContent.trim() : '';
              var an = numericSortValue(ac);
              var bn = numericSortValue(bc);
              if (an !== null && bn !== null) return (an - bn) * dir;
              return ac.localeCompare(bc, 'es', { sensitivity: 'base' }) * dir;
            });
            current.forEach(function (row) { tbody.appendChild(row); });
            apply();
          }
          th.addEventListener('click', sortBy);
          th.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              sortBy();
            }
          });
        });
      }

      function apply() {
        var query = search ? search.value.trim().toLowerCase() : '';
        var rows = Array.prototype.slice.call(tbody.rows);
        var matching = 0;
        rows.forEach(function (row) {
          var text = row.textContent.toLowerCase();
          var matches = !query || text.indexOf(query) !== -1;
          if (matches) matching++;
        });
        var visibleIndex = 0;
        rows.forEach(function (row) {
          var text = row.textContent.toLowerCase();
          var matches = !query || text.indexOf(query) !== -1;
          var collapse = limit && !expanded && !query && visibleIndex >= limit;
          if (matches) visibleIndex++;
          var show = matches && !collapse;
          row.style.display = show ? '' : 'none';
          row.classList.toggle('is-extra', !!(limit && !expanded && !query && visibleIndex > limit && matches));
        });
        if (count) {
          if (query) count.textContent = matching + ' coincidencia' + (matching === 1 ? '' : 's');
          else if (limit) count.textContent = Math.min(rows.length, expanded ? rows.length : limit) + ' de ' + rows.length + ' filas';
          else count.textContent = rows.length + ' filas';
        }
        if (more) {
          more.hidden = !limit || !!query || rows.length <= limit;
          more.textContent = expanded ? 'Mostrar menos' : 'Ver tabla completa (' + rows.length + ' filas)';
          more.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        }
      }

      if (search) search.addEventListener('input', apply);
      if (more) more.addEventListener('click', function () {
        expanded = !expanded;
        apply();
      });
      apply();
    });
  }

  /* --------------------------------------------------------------------------
     Radar de empresas 2027
     -------------------------------------------------------------------------- */
  function initCompanyRadar() {
    document.querySelectorAll('[data-company-radar]').forEach(function (radar) {
      var filters = Array.prototype.slice.call(radar.querySelectorAll('[data-company-filter]'));
      var cards = Array.prototype.slice.call(radar.querySelectorAll('[data-company-card]'));
      var groups = Array.prototype.slice.call(radar.querySelectorAll('[data-company-group]'));
      var search = radar.querySelector('[data-company-search]');
      var result = radar.querySelector('[data-company-result]');
      var expand = radar.querySelector('[data-company-expand]');
      var collapse = radar.querySelector('[data-company-collapse]');
      var activeGroup = 'all';

      function apply() {
        var query = search ? search.value.trim().toLowerCase() : '';
        var shown = 0;
        groups.forEach(function (group) {
          var groupShown = 0;
          Array.prototype.slice.call(group.querySelectorAll('[data-company-card]')).forEach(function (card) {
            var inGroup = activeGroup === 'all' || card.getAttribute('data-group') === activeGroup;
            var textMatch = !query || card.textContent.toLowerCase().indexOf(query) !== -1;
            var show = inGroup && textMatch;
            card.hidden = !show;
            if (show) { shown++; groupShown++; }
          });
          group.hidden = groupShown === 0;
          var notes = group.querySelector('.company-group-notes');
          if (notes) notes.hidden = groupShown === 0;
        });
        if (result) {
          result.textContent = 'Mostrando ' + shown + ' de ' + cards.length + ' empresas';
        }
      }

      filters.forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeGroup = btn.getAttribute('data-company-filter') || 'all';
          filters.forEach(function (other) { other.classList.toggle('active', other === btn); });
          apply();
        });
      });
      if (search) search.addEventListener('input', apply);
      if (expand) expand.addEventListener('click', function () {
        cards.forEach(function (card) { card.open = true; });
      });
      if (collapse) collapse.addEventListener('click', function () {
        cards.forEach(function (card) { card.open = false; });
      });
      apply();
    });
  }

  /* --------------------------------------------------------------------------
     Navegación, progreso y atajos
     -------------------------------------------------------------------------- */
  function initReportChrome() {
    var chips = Array.prototype.slice.call(document.querySelectorAll('.subnav-chip[data-sec]'));
    var links = Array.prototype.slice.call(document.querySelectorAll('.toc-link[data-sec]'));
    var sections = Array.prototype.slice.call(document.querySelectorAll('.report-section'));
    var dashboard = document.getElementById('panel-datos');
    var exec = document.getElementById('resumen-ejecutivo');
    var backTop = document.getElementById('backTop');
    var progress = document.getElementById('reportProgress');
    var targets = [dashboard, exec].concat(sections).filter(Boolean);

    function setActive(id) {
      chips.concat(links).forEach(function (el) {
        var on = el.getAttribute('data-sec') === id;
        el.classList.toggle('active', on);
        if (on) el.setAttribute('aria-current', 'true');
        else el.removeAttribute('aria-current');
      });
    }

    function update() {
      var current = 'top';
      targets.forEach(function (el) {
        if (el.getBoundingClientRect().top <= 190) current = el.id;
      });
      setActive(current);
      if (backTop) backTop.classList.toggle('visible', window.scrollY > 600);
      if (progress) {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
        progress.style.width = pct.toFixed(2) + '%';
      }
    }

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        update();
        ticking = false;
      });
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function initPrintHelpers() {
    window.addEventListener('beforeprint', function () {
      document.querySelectorAll('details').forEach(function (detail) { detail.open = true; });
      document.querySelectorAll('[data-table-more]').forEach(function (btn) {
        if (btn.textContent && btn.textContent.indexOf('completa') !== -1) btn.click();
      });
    });
  }

  function init() {
    Array.prototype.slice.call(document.querySelectorAll('[data-viz]')).forEach(initChart);
    initTables();
    initCompanyRadar();
    initReportChrome();
    initPrintHelpers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
