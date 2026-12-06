/* Interactive profile plot for the DNS data pages.
   Reads the ASCII data files in data/ directly (no server, no library).
   Usage: <div data-profile-plot='{"cases":[{"label":"180","prefix":"data/channel/Re0180/LM_Channel_0180_"}], ...}'></div> */
(function (root) {
  "use strict";

  var KINDS = [
    { key: "mean_prof", label: "Mean velocity & pressure", def: "U" },
    { key: "vel_fluc_prof", label: "Velocity (co)variances", def: "u'u'" },
    { key: "vor_pres_fluc_prof", label: "Vorticity & pressure variances", def: "p'p'" },
    { key: "vp_prof", label: "Velocity–pressure correlations", def: "v'p'" },
    { key: "RSTE_uu_prof", label: "Budget of u'u' (RSTE)", def: "Production" },
    { key: "RSTE_vv_prof", label: "Budget of v'v' (RSTE)", def: "Pressure_Strain" },
    { key: "RSTE_ww_prof", label: "Budget of w'w' (RSTE)", def: "Pressure_Strain" },
    { key: "RSTE_uv_prof", label: "Budget of u'v' (RSTE)", def: "Production" },
    { key: "RSTE_k_prof", label: "Budget of k (RSTE)", def: "Production" }
  ];
  var LOGMIN = { "y^+": 0.1, "y/delta": 1e-4 };
  var COLORS = ["#7896BB", "#557BAA", "#3A5F93", "#24477A", "#0F2440", "#0A1628"];

  // ---------- parsing ----------
  function parse(text) {
    var cols = null, rows = [];
    text.split(/\r?\n/).forEach(function (line) {
      if (line.charAt(0) === "%") {
        var t = line.slice(1).trim();
        if (!rows.length && t && !/^-+$/.test(t)) cols = t.split(/\s+/);
      } else if (line.trim()) {
        var v = line.trim().split(/\s+/).map(Number);
        if (v.every(isFinite)) rows.push(v);
      }
    });
    if (!cols) throw new Error("no column header");
    var out = {};
    cols.forEach(function (c, j) { out[c] = rows.map(function (r) { return r[j]; }); });
    return { columns: cols, data: out };
  }

  // ---------- axes ----------
  function niceTicks(lo, hi, n) {
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n)));
    var err = (span / n) / step;
    if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
    var t = [], v = Math.ceil(lo / step) * step;
    for (; v <= hi + step * 1e-9; v += step) t.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return t;
  }
  function fmt(v) {
    var a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 1e4 || a < 1e-3) return v.toExponential(0).replace("e+", "e");
    return String(+v.toPrecision(3));
  }
  var SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  function pow10(e) { return e === 0 ? "1" : e === 1 ? "10" : "10" + String(e).split("").map(function (c) { return SUP[c]; }).join(""); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  // series: [{label, color, x:[], y:[]}]; opts: {width, height, logx, xlabel, ylabel}
  function render(series, opts) {
    var W = opts.width || 720, H = opts.height || 420;
    var m = { l: 64, r: opts.legendWidth || 96, t: 16, b: 48 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    var xs = [], ys = [];
    series.forEach(function (s) {
      for (var i = 0; i < s.x.length; i++) {
        if (opts.logx && !(s.x[i] >= (opts.logMin || 1e-300))) continue;
        xs.push(s.x[i]); ys.push(s.y[i]);
        if (s.band) { ys.push(s.band.lo[i]); ys.push(s.band.hi[i]); }
      }
    });
    if (!xs.length) return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '"></svg>' };
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    if (y0 === y1) { y0 -= 1; y1 += 1; }
    var pad = (y1 - y0) * 0.05; y0 -= pad; y1 += pad;
    var lx0, lx1, X;
    if (opts.logx) {
      lx0 = Math.floor(Math.log10(x0)); lx1 = Math.ceil(Math.log10(x1));
      X = function (v) { return m.l + (Math.log10(v) - lx0) / (lx1 - lx0) * pw; };
    } else {
      X = function (v) { return m.l + (v - x0) / (x1 - x0) * pw; };
    }
    var Y = function (v) { return m.t + (1 - (v - y0) / (y1 - y0)) * ph; };
    var g = [];
    g.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" style="display: block; width: 100%; height: auto" font-family="Inter, system-ui, sans-serif" font-size="12" role="img" aria-label="' + esc(opts.ylabel + " versus " + opts.xlabel) + '">');
    // y grid + ticks
    niceTicks(y0, y1, 6).forEach(function (t) {
      var y = Y(t).toFixed(1);
      g.push('<line x1="' + m.l + '" x2="' + (m.l + pw) + '" y1="' + y + '" y2="' + y + '" stroke="' + (t === 0 ? "#9A958D" : "#ECEAE6") + '"/>');
      g.push('<text x="' + (m.l - 8) + '" y="' + y + '" dy="0.32em" text-anchor="end" fill="#5B616B">' + fmt(t) + "</text>");
    });
    // x ticks
    if (opts.logx) {
      for (var e = lx0; e <= lx1; e++) {
        var x = X(Math.pow(10, e)).toFixed(1);
        g.push('<line x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + (m.t + ph) + '" stroke="#ECEAE6"/>');
        g.push('<text x="' + x + '" y="' + (m.t + ph + 18) + '" text-anchor="middle" fill="#5B616B">' + pow10(e) + "</text>");
        if (e < lx1) for (var k = 2; k < 10; k++) {
          var xm = X(k * Math.pow(10, e)).toFixed(1);
          g.push('<line x1="' + xm + '" x2="' + xm + '" y1="' + (m.t + ph) + '" y2="' + (m.t + ph + 4) + '" stroke="#9A958D"/>');
        }
      }
    } else {
      niceTicks(x0, x1, 6).forEach(function (t) {
        var x = X(t).toFixed(1);
        g.push('<line x1="' + x + '" x2="' + x + '" y1="' + m.t + '" y2="' + (m.t + ph) + '" stroke="#ECEAE6"/>');
        g.push('<text x="' + x + '" y="' + (m.t + ph + 18) + '" text-anchor="middle" fill="#5B616B">' + fmt(t) + "</text>");
      });
    }
    g.push('<line x1="' + m.l + '" x2="' + (m.l + pw) + '" y1="' + (m.t + ph) + '" y2="' + (m.t + ph) + '" stroke="#5B616B"/>');
    g.push('<line x1="' + m.l + '" x2="' + m.l + '" y1="' + m.t + '" y2="' + (m.t + ph) + '" stroke="#5B616B"/>');
    g.push('<text x="' + (m.l + pw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" fill="#111827" font-size="13">' + esc(opts.xlabel) + "</text>");
    g.push('<text transform="translate(16 ' + (m.t + ph / 2) + ') rotate(-90)" text-anchor="middle" fill="#111827" font-size="13">' + esc(opts.ylabel) + "</text>");
    // lines + end labels
    var labels = [];
    series.forEach(function (s) {
      if (!s.band) return;
      var up = "", dn = [];
      for (var i = 0; i < s.x.length; i++) {
        if (opts.logx && !(s.x[i] >= (opts.logMin || 1e-300))) continue;
        up += (up ? "L" : "M") + X(s.x[i]).toFixed(1) + " " + Y(s.band.hi[i]).toFixed(1);
        dn.push(X(s.x[i]).toFixed(1) + " " + Y(s.band.lo[i]).toFixed(1));
      }
      if (up) g.push('<path d="' + up + "L" + dn.reverse().join("L") + 'Z" fill="' + s.color + '" fill-opacity="0.22" stroke="none"/>');
    });
    series.forEach(function (s) {
      var d = "", last = null;
      for (var i = 0; i < s.x.length; i++) {
        if (opts.logx && !(s.x[i] >= (opts.logMin || 1e-300))) continue;
        d += (d ? "L" : "M") + X(s.x[i]).toFixed(1) + " " + Y(s.y[i]).toFixed(1);
        last = i;
      }
      g.push('<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + "/>");
      if (last !== null) labels.push({ y: Y(s.y[last]), x: X(s.x[last]), text: s.label, color: s.color, dash: s.dash });
    });
    // legend in case order, top of the right margin (end-of-line labels collide when curves end close together)
    labels.forEach(function (l, k) {
      var ly = m.t + 10 + k * 18;
      g.push('<line x1="' + (m.l + pw + 12) + '" x2="' + (m.l + pw + 30) + '" y1="' + ly + '" y2="' + ly + '" stroke="' + l.color + '" stroke-width="2.5"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : "") + "/>");
      g.push('<text x="' + (m.l + pw + 36) + '" y="' + ly + '" dy="0.32em" fill="#111827">' + esc(l.text) + "</text>");
    });
    g.push('<g class="pp-hover"></g></svg>');
    return { svg: g.join(""), X: X, Y: Y, box: { l: m.l, t: m.t, w: pw, h: ph, W: W, H: H } };
  }

  // ---------- widget ----------
  function mount(el) {
    var cfg = JSON.parse(el.getAttribute("data-profile-plot"));
    var cache = {};
    var kinds = cfg.kinds || KINDS;
    var xvars = cfg.xvars || [{ key: "y^+", label: "y⁺", logMin: 0.1 }, { key: "y/delta", label: "y/δ", logMin: 1e-4 }];
    var pre = cfg.premult || { key: "y^+", label: "y⁺" };
    var units = cfg.units || "wall units";
    var xinfo = function () { return xvars.filter(function (x) { return x.key === state.xvar; })[0]; };
    var state = { kind: kinds[0].key, col: null, cases: cfg.cases.map(function (_, i) { return cfg.initial ? cfg.initial.indexOf(i) >= 0 : (i === 0 || i === cfg.cases.length - 1); }), logx: true, xvar: xvars[0].key, premult: false, unc: 0 };
    var CTRL = "font: 14px Inter, system-ui, sans-serif; color: #111827";
    el.innerHTML =
      '<div style="display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; margin-bottom: 12px; ' + CTRL + '">' +
      '<label>Quantity <select data-k style="' + CTRL + '; margin-left: 6px; padding: 6px 8px; border: 1px solid #D6D3CD; border-radius: 6px; background: #fff"></select></label>' +
      '<label><select data-c style="' + CTRL + '; padding: 6px 8px; border: 1px solid #D6D3CD; border-radius: 6px; background: #fff"></select></label>' +
      '<label>x-axis <select data-x style="' + CTRL + '; margin-left: 6px; padding: 6px 8px; border: 1px solid #D6D3CD; border-radius: 6px; background: #fff">' + xvars.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(x.label) + "</option>"; }).join("") + '</select></label>' +
      '<label style="display: inline-flex; gap: 6px; align-items: center"><input type="checkbox" data-l checked> log x</label>' +
      '<label style="display: inline-flex; gap: 6px; align-items: center"><input type="checkbox" data-p> premultiply by ' + esc(pre.label) + '</label>' +
      '<label>Uncertainty <select data-u style="' + CTRL + '; margin-left: 6px; padding: 6px 8px; border: 1px solid #D6D3CD; border-radius: 6px; background: #fff"><option value="0">off</option><option value="1">±1σ</option><option value="2">±2σ</option><option value="10">±10σ (exaggerated)</option></select></label>' +
      "</div>" +
      '<fieldset style="border: 0; margin: 0 0 8px; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 16px; ' + CTRL + '"><legend style="padding: 0; margin-bottom: 6px; font-weight: 600">' + esc(cfg.caseLabel || "Cases") + "</legend>" +
      cfg.cases.map(function (c, i) {
        return '<label style="display: inline-flex; gap: 6px; align-items: center"><input type="checkbox" data-case="' + i + '"' + (state.cases[i] ? " checked" : "") + '><svg width="18" height="6" aria-hidden="true"><line x1="0" x2="18" y1="3" y2="3" stroke="' + (c.color || COLORS[i % COLORS.length]) + '" stroke-width="3"' + (c.dash ? ' stroke-dasharray="' + c.dash + '"' : "") + '/></svg>' + esc(c.label) + "</label>";
      }).join("") + "</fieldset>" +
      '<div data-plot style="position: relative; background: #fff; border: 1px solid #E7E4DF; border-radius: 6px; padding: 8px"></div>' +
      '<p data-msg style="margin: 8px 0 0; font: 13px Inter, system-ui, sans-serif; color: #5B616B" aria-live="polite"></p>';
    var $ = function (s) { return el.querySelector(s); };
    var kSel = $("[data-k]"), cSel = $("[data-c]"), xSel = $("[data-x]"), lChk = $("[data-l]"), pChk = $("[data-p]"), uSel = $("[data-u]"), plot = $("[data-plot]"), msg = $("[data-msg]");
    kinds.forEach(function (k) { kSel.insertAdjacentHTML("beforeend", '<option value="' + k.key + '">' + esc(k.label) + "</option>"); });

    function load(i, kind) {
      var url = cfg.cases[i].prefix + (kind || state.kind) + ".txt";
      if (!cache[url]) cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status + " " + url); return r.text(); }).then(parse);
      return cache[url];
    }
    function draw() {
      var idx = state.cases.map(function (on, i) { return on ? i : -1; }).filter(function (i) { return i >= 0; });
      if (!idx.length) { plot.innerHTML = ""; msg.textContent = "Select at least one case."; return; }
      msg.textContent = "Loading…";
      var sdKind = state.kind.replace(/_prof$/, "_stdev");
      var jobs = idx.map(function (i) { return load(i); });
      var sdJobs = state.unc ? idx.map(function (i) { return load(i, sdKind).catch(function () { return null; }); }) : [];
      Promise.all(jobs.concat(sdJobs)).then(function (all) {
        var files = all.slice(0, idx.length), sds = all.slice(idx.length);
        var cols = files[0].columns.slice(2);
        if (cSel.dataset.kind !== state.kind) {
          cSel.innerHTML = cols.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c.replace(/_/g, " ")) + "</option>"; }).join("");
          var def = kinds.filter(function (k) { return k.key === state.kind; })[0].def;
          state.col = cols.indexOf(state.col) >= 0 ? state.col : (cols.indexOf(def) >= 0 ? def : cols[0]);
          cSel.value = state.col; cSel.dataset.kind = state.kind;
        }
        var series = files.map(function (f, j) {
          var i = idx[j];
          var yv = f.data[state.col], yp = f.data[pre.key];
          var band = null, sd = sds[j] && sds[j].data[state.col];
          if (state.unc && sd && sd.length === yv.length) {
            var k = state.unc, mult = state.premult ? yp : null;
            band = { lo: yv.map(function (v, n) { return (v - k * sd[n]) * (mult ? mult[n] : 1); }),
                     hi: yv.map(function (v, n) { return (v + k * sd[n]) * (mult ? mult[n] : 1); }) };
          }
          if (state.premult) yv = yv.map(function (v, n) { return v * yp[n]; });
          return { band: band, label: cfg.cases[i].label, color: cfg.cases[i].color || COLORS[i % COLORS.length], dash: cfg.cases[i].dash, x: f.data[state.xvar], y: yv };
        });
        var w = Math.max(280, Math.min(900, plot.clientWidth - 16));
        var r = render(series, { width: w, height: Math.round(w * 0.58), legendWidth: cfg.legendWidth, logx: state.logx, logMin: xinfo().logMin || 1e-300, xlabel: xinfo().label, ylabel: (state.premult ? pre.label + " × " : "") + state.col.replace(/_/g, " ") + "  (" + units + ")" });
        plot.innerHTML = r.svg;
        var nb = series.filter(function (q) { return q.band; }).length;
        msg.textContent = "Showing " + (state.premult ? pre.label + " × " : "") + state.col.replace(/_/g, " ") + " for " + series.length + " case" + (series.length > 1 ? "s" : "") +
          (state.unc && !nb ? "; no uncertainty file for this quantity" : "") +
          (state.unc && nb ? "; shaded band = ±" + state.unc + "σ statistical uncertainty" + (state.unc === 10 ? " (exaggerated 10×; the true ±1σ band is often thinner than the line)" : "") : "") + ". Data are read from the files listed below.";
        hover(plot.querySelector("svg"), r, series);
      }).catch(function (e) {
        msg.textContent = location.protocol === "file:"
          ? "The plot cannot read data files when the page is opened from disk (file://). View it on the website, or run  python3 -m http.server  in the site folder and open http://localhost:8000/dns-channel.html."
          : "Could not load data (" + e.message + ").";
      });
    }
    function hover(svg, r, series) {
      var layer = svg.querySelector(".pp-hover");
      svg.addEventListener("mousemove", function (ev) {
        var pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        var p = pt.matrixTransform(svg.getScreenCTM().inverse());
        if (p.x < r.box.l || p.x > r.box.l + r.box.w) { layer.innerHTML = ""; return; }
        var best = null;
        series.forEach(function (s) {
          for (var i = 0; i < s.x.length; i++) {
            if (state.logx && !(s.x[i] >= (xinfo().logMin || 1e-300))) continue;
            var dx = r.X(s.x[i]) - p.x, dy = r.Y(s.y[i]) - p.y, d = dx * dx + dy * dy;
            if (!best || d < best.d) best = { d: d, s: s, i: i };
          }
        });
        if (!best) return;
        var cx = r.X(best.s.x[best.i]), cy = r.Y(best.s.y[best.i]);
        var txt = best.s.label + ":  " + xinfo().label + " = " + fmt(best.s.x[best.i]) + ",  " + fmt(best.s.y[best.i]);
        if (best.s.band) txt += " ± " + fmt((best.s.band.hi[best.i] - best.s.band.lo[best.i]) / 2);
        var tx = Math.min(cx + 10, r.box.W - 8 - txt.length * 6.6);
        layer.innerHTML = '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="' + best.s.color + '" stroke="#fff" stroke-width="1.5"/>' +
          '<rect x="' + (tx - 6) + '" y="' + (cy - 30) + '" width="' + (txt.length * 6.6 + 12) + '" height="22" rx="4" fill="#111827" opacity="0.88"/>' +
          '<text x="' + tx + '" y="' + (cy - 15) + '" fill="#fff" font-size="12">' + esc(txt) + "</text>";
      });
      svg.addEventListener("mouseleave", function () { layer.innerHTML = ""; });
    }
    kSel.addEventListener("change", function () { state.kind = kSel.value; draw(); });
    cSel.addEventListener("change", function () { state.col = cSel.value; draw(); });
    xSel.addEventListener("change", function () { state.xvar = xSel.value; draw(); });
    lChk.addEventListener("change", function () { state.logx = lChk.checked; draw(); });
    pChk.addEventListener("change", function () { state.premult = pChk.checked; draw(); });
    uSel.addEventListener("change", function () { state.unc = +uSel.value; draw(); });
    el.querySelectorAll("[data-case]").forEach(function (c) { c.addEventListener("change", function () { state.cases[+c.dataset.case] = c.checked; draw(); }); });
    var t; root.addEventListener && root.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(draw, 200); });
    draw();
  }

  var api = { parse: parse, render: render, mount: mount, KINDS: KINDS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.ProfilePlot = api;
    var go = function () { document.querySelectorAll("[data-profile-plot]").forEach(mount); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  }
})(typeof window !== "undefined" ? window : this);
