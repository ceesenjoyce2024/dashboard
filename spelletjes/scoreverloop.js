/* Eikenlaan \u2014 scoreverloop-grafiek voor alle spelletjes.
   Gebruik per spel:
     ScoreVerloop.init({ titel: fn(), punten: fn(potje, speler) -> getal, lagerIsBeter: bool });
     ScoreVerloop.zet(spelers, potjes);   // bij elke renderAll
     <button onclick="ScoreVerloop.toon()">…</button>
   potjes = [{d:'dd-mm-jjjj', s:{...}}] in chronologische volgorde.
   In de grafiek is hoger altijd beter (bij lagerIsBeter staat de as omgekeerd). */
(function () {
  "use strict";
  if (window.ScoreVerloop) return;

  var KLEUREN = ["#3B6D11", "#c0562b", "#2f6fa8", "#b8892a", "#7a4fa0", "#2a8f8a", "#b0436f", "#707070"];
  var cfg = { titel: function () { return ""; }, punten: function () { return 0; }, lagerIsBeter: false };
  var spelers = [], potjes = [];
  var modus = "totaal";
  var gekozen = null;
  var els = null;

  var CSS =
    ".verloop-btn{padding:4px 10px;border-radius:999px;border:1px solid var(--sand-dark);background:var(--sand-light);color:var(--text);font-size:12px;font-weight:500;cursor:pointer;font-family:var(--sans);margin-right:8px}" +
    ".verloop-btn:hover{background:var(--game-accent-light,var(--sand))}" +
    ".sv-bg{display:none;position:fixed;inset:0;background:rgba(60,58,30,.45);z-index:200;align-items:center;justify-content:center;padding:1rem}" +
    ".sv-bg.open{display:flex}" +
    ".sv-box{background:var(--card-bg);border:1px solid var(--sand-dark);border-radius:16px;width:100%;max-width:680px;max-height:94vh;overflow:auto;padding:16px;color:var(--text);font-family:var(--sans)}" +
    ".sv-top{display:flex;align-items:center;gap:10px;margin-bottom:10px}" +
    ".sv-top h2{font-size:16px;font-weight:600;flex:1;margin:0}" +
    ".sv-x{border:none;background:none;color:var(--text-muted);font-size:22px;line-height:1;cursor:pointer}" +
    ".sv-tabs{display:flex;gap:6px;margin-bottom:10px}" +
    ".sv-tab{padding:6px 12px;border-radius:8px;border:1px solid var(--sand-dark);background:var(--sand-light);color:var(--text-muted);font-size:13px;cursor:pointer;font-family:var(--sans)}" +
    ".sv-tab.on{background:var(--game-accent,#3B6D11);color:var(--header-text,#fff);border-color:var(--game-accent,#3B6D11)}" +
    ".sv-svg{width:100%;height:auto;display:block;touch-action:pan-y;user-select:none}" +
    ".sv-svg text{font-family:var(--sans);fill:var(--text-muted);font-size:11px}" +
    ".sv-read{margin-top:10px;font-size:13px}" +
    ".sv-read .kop{color:var(--text-muted);font-size:12px;margin-bottom:6px}" +
    ".sv-rij{display:flex;align-items:center;gap:8px;padding:4px 0}" +
    ".sv-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}" +
    ".sv-naam{flex:1}" +
    ".sv-waarde{font-weight:600;font-variant-numeric:tabular-nums}" +
    ".sv-leeg{padding:30px 0;text-align:center;color:var(--text-muted);font-size:14px}" +
    ".sv-hint{font-size:11px;color:var(--text-muted);margin-top:6px}";

  function bouw() {
    if (els) return;
    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    var bg = document.createElement("div");
    bg.className = "sv-bg";
    bg.innerHTML =
      '<div class="sv-box" role="dialog" aria-modal="true">' +
      '<div class="sv-top"><h2 id="svTitel">Scoreverloop</h2><button class="sv-x" id="svX" aria-label="Sluiten">\u00d7</button></div>' +
      '<div class="sv-tabs"><button class="sv-tab on" data-m="totaal">Totaalscore</button>' +
      '<button class="sv-tab" data-m="verschil">Verschil met koploper</button></div>' +
      '<div id="svChart"></div><div class="sv-read" id="svRead"></div>' +
      '<div class="sv-hint" id="svHint"></div></div>';
    document.body.appendChild(bg);
    els = { bg: bg, titel: bg.querySelector("#svTitel"), chart: bg.querySelector("#svChart"), read: bg.querySelector("#svRead"), hint: bg.querySelector("#svHint") };
    bg.addEventListener("click", function (e) { if (e.target === bg) sluit(); });
    bg.querySelector("#svX").addEventListener("click", sluit);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") sluit(); });
    Array.prototype.forEach.call(bg.querySelectorAll(".sv-tab"), function (b) {
      b.addEventListener("click", function () {
        modus = b.getAttribute("data-m");
        Array.prototype.forEach.call(bg.querySelectorAll(".sv-tab"), function (x) { x.classList.toggle("on", x === b); });
        teken();
      });
    });
  }

  function sluit() { if (els) els.bg.classList.remove("open"); }

  // Cumulatieve reeksen: reeks[speler][i] = totaal na i potjes (i = 0..n)
  function reeksen() {
    var r = {};
    spelers.forEach(function (p) {
      var tot = 0, a = [0];
      potjes.forEach(function (g) {
        var v = Number(cfg.punten(g, p));
        if (isFinite(v)) tot += v;
        a.push(tot);
      });
      r[p] = a;
    });
    return r;
  }

  function nice(min, max, n) {
    if (max === min) { max = min + 1; }
    var span = max - min, stap = Math.pow(10, Math.floor(Math.log(span / n) / Math.LN10));
    var f = span / n / stap;
    stap *= f >= 5 ? 5 : f >= 2 ? 2 : 1;
    var lo = Math.floor(min / stap) * stap, hi = Math.ceil(max / stap) * stap, t = [];
    for (var v = lo; v <= hi + stap / 2; v += stap) t.push(Math.round(v * 1000) / 1000);
    return t;
  }

  function teken() {
    var n = potjes.length;
    els.titel.textContent = "Scoreverloop" + (cfg.titel() ? " \u2014 " + cfg.titel() : "");
    if (n < 1 || spelers.length < 1) {
      els.chart.innerHTML = '<div class="sv-leeg">Nog geen potjes gespeeld \u2014 er valt nog niets te tekenen.</div>';
      els.read.innerHTML = ""; els.hint.textContent = "";
      return;
    }
    var ser = reeksen();
    var teken_ = cfg.lagerIsBeter ? -1 : 1;           // gedraaide as: hoger = beter
    var plot = {};                                      // geplotte waarden
    spelers.forEach(function (p) { plot[p] = ser[p].map(function (v) { return v * teken_; }); });
    if (modus === "verschil") {
      var top = [];
      for (var i = 0; i <= n; i++) {
        var m = -Infinity;
        spelers.forEach(function (p) { if (plot[p][i] > m) m = plot[p][i]; });
        top.push(m);
      }
      spelers.forEach(function (p) { plot[p] = plot[p].map(function (v, i) { return v - top[i]; }); });
    }
    var mn = Infinity, mx = -Infinity;
    spelers.forEach(function (p) { plot[p].forEach(function (v) { if (v < mn) mn = v; if (v > mx) mx = v; }); });
    var ticks = nice(mn, mx, 5);
    var lo = ticks[0], hi = ticks[ticks.length - 1];

    var W = 600, H = 300, L = 44, R = 14, T = 12, B = 28, pw = W - L - R, ph = H - T - B;
    function X(i) { return L + (n === 0 ? 0 : (i / n) * pw); }
    function Y(v) { return T + ph - ((v - lo) / (hi - lo)) * ph; }
    function lab(t) {
      var v = modus === "verschil" ? t : t * teken_;
      return (v > 0 && modus === "verschil" ? "+" : "") + (Math.round(v * 100) / 100);
    }

    var s = '<svg class="sv-svg" viewBox="0 0 ' + W + " " + H + '" id="svSvg">';
    ticks.forEach(function (t) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" stroke="var(--sand-dark)" stroke-width="' + (t === 0 ? 1.4 : 0.6) + '"/>';
      s += '<text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + lab(t) + "</text>";
    });
    var stapX = Math.max(1, Math.ceil(n / 8));
    for (var k = 0; k <= n; k += stapX) {
      s += '<text x="' + X(k) + '" y="' + (H - 8) + '" text-anchor="middle">' + (k === 0 ? "start" : k) + "</text>";
    }
    s += '<line id="svGuide" y1="' + T + '" y2="' + (T + ph) + '" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3"/>';
    spelers.forEach(function (p, idx) {
      var pts = plot[p].map(function (v, i) { return X(i) + "," + Y(v); }).join(" ");
      s += '<polyline fill="none" stroke="' + KLEUREN[idx % KLEUREN.length] + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + pts + '"/>';
      s += '<circle class="sv-pt" data-p="' + idx + '" r="4" fill="' + KLEUREN[idx % KLEUREN.length] + '" stroke="var(--card-bg)" stroke-width="1.5"/>';
    });
    s += '<rect id="svHit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/></svg>';
    els.chart.innerHTML = s;
    els.hint.textContent = modus === "verschil"
      ? "Koploper = 0. Hoe verder onder de lijn, hoe groter de achterstand. Tik of sleep over de grafiek voor de stand per potje."
      : (cfg.lagerIsBeter ? "Laagste score wint: de as staat omgekeerd, hoger in de grafiek = beter. " : "") + "Tik of sleep over de grafiek voor de stand per potje.";

    var svg = els.chart.querySelector("#svSvg"), guide = els.chart.querySelector("#svGuide");
    var pts = els.chart.querySelectorAll(".sv-pt");

    function kies(i) {
      gekozen = i;
      guide.setAttribute("x1", X(i)); guide.setAttribute("x2", X(i));
      Array.prototype.forEach.call(pts, function (c) {
        var idx = +c.getAttribute("data-p");
        c.setAttribute("cx", X(i)); c.setAttribute("cy", Y(plot[spelers[idx]][i]));
      });
      var rijen = spelers.map(function (p, idx) { return { p: p, c: KLEUREN[idx % KLEUREN.length], tot: ser[p][i], pl: plot[p][i] }; })
        .sort(function (a, b) { return b.pl - a.pl; });
      var kop = i === 0 ? "Start" : "Na potje " + i + " \u00b7 " + potjes[i - 1].d;
      var h = '<div class="kop">' + kop + "</div>";
      rijen.forEach(function (r) {
        var extra = "";
        if (modus === "verschil") {
          extra = r.pl === 0 ? "koploper" : (Math.round(r.pl * 100) / 100) + " t.o.v. koploper";
        }
        h += '<div class="sv-rij"><span class="sv-dot" style="background:' + r.c + '"></span><span class="sv-naam">' + r.p +
          '</span><span class="sv-waarde">' + (Math.round(r.tot * 100) / 100) + '</span>' +
          (extra ? '<span style="color:var(--text-muted);font-size:12px;min-width:110px;text-align:right">' + extra + "</span>" : "") + "</div>";
      });
      els.read.innerHTML = h;
    }
    function opPunt(e) {
      var r = svg.getBoundingClientRect();
      var x = (e.clientX - r.left) * (W / r.width);
      var i = Math.round(((x - L) / pw) * n);
      kies(Math.max(0, Math.min(n, i)));
    }
    var hit = els.chart.querySelector("#svHit");
    hit.addEventListener("pointerdown", opPunt);
    hit.addEventListener("pointermove", function (e) { if (e.buttons || e.pointerType === "mouse") opPunt(e); });
    kies(gekozen !== null && gekozen <= n ? gekozen : n);
  }

  window.ScoreVerloop = {
    init: function (c) { for (var k in c) cfg[k] = c[k]; },
    zet: function (sp, pt) { spelers = sp.slice(); potjes = pt.slice(); gekozen = null; if (els && els.bg.classList.contains("open")) teken(); },
    toon: function () { bouw(); gekozen = null; els.bg.classList.add("open"); teken(); }
  };
})();
