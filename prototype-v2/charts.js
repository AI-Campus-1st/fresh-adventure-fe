/**
 * fresh-adventure — Concept Prototype: lightweight SVG chart helpers.
 *
 * No external libraries (TECHSTACK not approved; public repo; must run from file://).
 * Responsibilities: render display-only charts from values passed in. Charts never compute
 * analytical indicators — they only draw what mock-data.js already holds.
 *
 * Exposed API (window.FACharts):
 *   lineChart(el, { labels, series:[{name, values, color}], unit, height })
 *   barChart(el, { labels, values, colors, unit, height, valueFormat })
 *   PALETTE / PALETTE_SOFT — fixed categorical order (assigned per entity, never by rank)
 */
(function () {
  'use strict';

  // Categorical palette (DESIGN.md §8.1) — pink, sky, mint, lime cream: the supporting colour set.
  // (Green stays the key/brand colour for the shell, hero and primary actions.)
  // PALETTE: mid tones for lines/bars/marks (2.2–2.5:1 on white; charts always add value labels,
  //          a legend, a tooltip and 2.75px lines, so colour is never the only cue).
  // PALETTE_SOFT: pastels for table columns; pink is the team's #f9b2d7 at 45% on white so its
  //          lightness matches the other three.
  var PALETTE = ['#e888b8', '#58b0cf', '#5cbd74', '#9fba30'];
  var PALETTE_SOFT = ['#fcdced', '#cfecf3', '#daf9de', '#f6ffdc'];
  var NS = 'http://www.w3.org/2000/svg';

  /** Shared tooltip element, created once and positioned near the pointer. */
  var tip = null;
  function tooltip() {
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tip';
      tip.setAttribute('role', 'status');
      document.body.appendChild(tip);
    }
    return tip;
  }
  function showTip(html, evt) {
    var t = tooltip();
    t.innerHTML = html;
    t.style.display = 'block';
    var x = evt.clientX + 14, y = evt.clientY + 14;
    var w = t.offsetWidth, h = t.offsetHeight;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - 14;
    t.style.left = x + 'px';
    t.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.style.display = 'none'; }

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function fmt(v, unit) {
    if (v === null || v === undefined) return '데이터 없음';
    var s = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('ko-KR') : (Math.round(v * 10) / 10).toLocaleString('ko-KR');
    return unit ? s + ' ' + unit : s;
  }

  /** "Nice" axis ticks so gridlines land on round numbers. */
  function ticks(min, max, count) {
    if (min === max) { max = min + 1; }
    var span = max - min, step = Math.pow(10, Math.floor(Math.log10(span / count)));
    var err = (span / count) / step;
    if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
    var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (var v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }

  function legend(container, series) {
    if (series.length < 2) return;
    var lg = document.createElement('div');
    lg.className = 'chart-legend';
    series.forEach(function (s) {
      var i = document.createElement('span');
      i.className = 'legend-item';
      i.innerHTML = '<i style="background:' + s.color + '"></i>' + s.name;
      lg.appendChild(i);
    });
    container.appendChild(lg);
  }

  /**
   * Line chart over shared categorical x labels (months). Null values create gaps
   * (missing data is never drawn as zero). Hover shows a crosshair with all series values.
   */
  function lineChart(container, opts) {
    container.innerHTML = '';
    var W = 640, H = opts.height || 220, m = { t: 12, r: 16, b: 28, l: 48 };
    var labels = opts.labels, series = opts.series, unit = opts.unit || '';
    var all = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) all.push(v); }); });
    if (!all.length) { container.innerHTML = '<p class="empty">표시할 데이터가 없습니다.</p>'; return; }
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var pad = (hi - lo) * 0.1 || 1;
    var yt = ticks(opts.zero ? 0 : lo - pad, hi + pad, 4);
    var y0 = yt[0], y1 = yt[yt.length - 1];
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var X = function (i) { return m.l + (labels.length === 1 ? iw / 2 : i * iw / (labels.length - 1)); };
    var Y = function (v) { return m.t + ih - (v - y0) / (y1 - y0) * ih; };

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': opts.ariaLabel || '선 차트' }, container);
    yt.forEach(function (v) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: 'grid' }, svg);
      var t = el('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'axis' }, svg);
      t.textContent = fmt(v);
    });
    var every = Math.ceil(labels.length / 8);
    labels.forEach(function (lb, i) {
      if (i % every !== 0 && i !== labels.length - 1) return;
      var t = el('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'axis' }, svg);
      t.textContent = lb.length === 7 ? lb.slice(2).replace('-', '.') : lb;
    });

    series.forEach(function (s) {
      var d = '', pen = false;
      s.values.forEach(function (v, i) {
        if (v === null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1) + ' ';
        pen = true;
      });
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': 2.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      // isolated points (no neighbours) still need a visible mark
      s.values.forEach(function (v, i) {
        var prev = s.values[i - 1], next = s.values[i + 1];
        if (v !== null && (prev === null || prev === undefined) && (next === null || next === undefined)) {
          el('circle', { cx: X(i), cy: Y(v), r: 4, fill: s.color }, svg);
        }
      });
    });

    // Hover layer: crosshair + tooltip listing every series at the hovered month.
    var cross = el('line', { y1: m.t, y2: m.t + ih, class: 'crosshair', visibility: 'hidden' }, svg);
    var dots = series.map(function (s) { return el('circle', { r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }, svg); });
    var hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' }, svg);
    hit.addEventListener('mousemove', function (e) {
      var r = svg.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width * W;
      var i = Math.round((px - m.l) / iw * (labels.length - 1));
      i = Math.max(0, Math.min(labels.length - 1, i));
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      var html = '<b>' + labels[i] + '</b>';
      series.forEach(function (s, k) {
        var v = s.values[i];
        if (v === null) { dots[k].setAttribute('visibility', 'hidden'); }
        else { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); dots[k].setAttribute('visibility', 'visible'); }
        html += '<div><i style="background:' + s.color + '"></i>' + (series.length > 1 ? s.name + ': ' : '') + fmt(v, unit) + '</div>';
      });
      showTip(html, e);
    });
    hit.addEventListener('mouseleave', function () {
      cross.setAttribute('visibility', 'hidden');
      dots.forEach(function (d) { d.setAttribute('visibility', 'hidden'); });
      hideTip();
    });
    legend(container, series);
  }

  /**
   * Vertical bar chart. Handles negative values (baseline at zero) and nulls
   * (rendered as a "데이터 없음" label instead of a zero-height bar).
   */
  function barChart(container, opts) {
    container.innerHTML = '';
    var W = 640, H = opts.height || 220, m = { t: 16, r: 16, b: 34, l: 48 };
    var labels = opts.labels, values = opts.values, unit = opts.unit || '';
    var nums = values.filter(function (v) { return v !== null; });
    var lo = Math.min(0, Math.min.apply(null, nums.concat([0]))), hi = Math.max(0, Math.max.apply(null, nums.concat([0])));
    var yt = ticks(lo, hi === lo ? lo + 1 : hi, 4);
    var y0 = yt[0], y1 = yt[yt.length - 1];
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var Y = function (v) { return m.t + ih - (v - y0) / (y1 - y0) * ih; };
    var band = iw / labels.length, bw = Math.min(44, band * 0.6);

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': opts.ariaLabel || '막대 차트' }, container);
    yt.forEach(function (v) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'grid zero' : 'grid' }, svg);
      var t = el('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'axis' }, svg);
      t.textContent = fmt(v);
    });
    labels.forEach(function (lb, i) {
      var cx = m.l + band * i + band / 2;
      var t = el('text', { x: cx, y: H - 12, 'text-anchor': 'middle', class: 'axis' }, svg);
      t.textContent = lb;
      var v = values[i];
      if (v === null) {
        var na = el('text', { x: cx, y: Y(0) - 6, 'text-anchor': 'middle', class: 'axis na' }, svg);
        na.textContent = '데이터 없음';
        return;
      }
      var top = Math.min(Y(v), Y(0)), h = Math.max(1, Math.abs(Y(v) - Y(0)));
      var color = (opts.colors && opts.colors[i]) || PALETTE[0];
      var r = Math.min(4, h / 2), x = cx - bw / 2;
      // rounded only at the data end (away from the zero baseline)
      var d = v >= 0
        ? 'M' + x + ' ' + (top + h) + 'V' + (top + r) + 'Q' + x + ' ' + top + ' ' + (x + r) + ' ' + top + 'H' + (x + bw - r) + 'Q' + (x + bw) + ' ' + top + ' ' + (x + bw) + ' ' + (top + r) + 'V' + (top + h) + 'Z'
        : 'M' + x + ' ' + top + 'V' + (top + h - r) + 'Q' + x + ' ' + (top + h) + ' ' + (x + r) + ' ' + (top + h) + 'H' + (x + bw - r) + 'Q' + (x + bw) + ' ' + (top + h) + ' ' + (x + bw) + ' ' + (top + h - r) + 'V' + top + 'Z';
      el('path', { d: d, fill: color }, svg);
      if (opts.showValues) {
        var vt = el('text', { x: cx, y: v >= 0 ? top - 4 : top + h + 12, 'text-anchor': 'middle', class: 'axis value' }, svg);
        vt.textContent = opts.valueFormat ? opts.valueFormat(v) : fmt(v);
      }
      var hit = el('rect', { x: m.l + band * i, y: m.t, width: band, height: ih, fill: 'transparent' }, svg);
      hit.addEventListener('mousemove', function (e) { showTip('<b>' + lb + '</b><div>' + (opts.valueFormat ? opts.valueFormat(v) : fmt(v, unit)) + '</div>', e); });
      hit.addEventListener('mouseleave', hideTip);
    });
  }

  /**
   * Inline sparkline (SVG markup string) for compact trend cues in lists.
   * No axes; nulls break the line; the last value gets a dot.
   */
  function sparkline(values, color, w, h) {
    w = w || 84; h = h || 24;
    var nums = values.filter(function (v) { return v !== null; });
    if (nums.length < 2) return '<span class="small">—</span>';
    var lo = Math.min.apply(null, nums), hi = Math.max.apply(null, nums), span = hi - lo || 1;
    var X = function (i) { return 2 + i * (w - 4) / (values.length - 1); };
    var Y = function (v) { return h - 3 - (v - lo) / span * (h - 6); };
    var d = '', pen = false, last = null;
    values.forEach(function (v, i) {
      if (v === null) { pen = false; return; }
      d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1) + ' ';
      pen = true; last = i;
    });
    return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
      '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="' + X(last) + '" cy="' + Y(values[last]) + '" r="2.5" fill="' + color + '"/></svg>';
  }

  window.FACharts = { lineChart: lineChart, barChart: barChart, sparkline: sparkline, PALETTE: PALETTE, PALETTE_SOFT: PALETTE_SOFT, hideTip: hideTip, showTip: showTip };
})();
