/* Archief voor competities — gedeeld door Beverbende, Regenwormen en Bananas.
 *
 * Verwacht in de pagina (globals, zoals in die spellen): sbClient, comps, activeCompId,
 * laadComps(), laadGames(id), renderTabs(), renderAll(id, games), calcStandings(games, players),
 * deleteComp(id) en showToast(msg).
 *
 * Gebruik:
 *   1. <script src="archief.js?v=…"></script> vóór het spel-script.
 *   2. In laadComps:  comps = Archief.zet(res.data.map(... arch:!!r.gearchiveerd, archOp:r.gearchiveerd_op ...));
 *   3. Aan het eind van het spel-script:  Archief.init({compsTabel:'x_comps', waarde:'total', eenheid:'pts'});
 *      waarde = veld in calcStandings waarop gerangschikt wordt ('total' of 'punten').
 */
(function () {
  var cfg = {}, alle = [], archId = null, keuzeId = null, echtVerwijderen = null;
  // Gezamenlijk archief: spelletjes/archief.html. ?archief=<id> opent een bewaarde competitie direct.
  var ARCHIEF_URL = 'archief.html';
  var vanUrl = (new URLSearchParams(location.search)).get('archief');
  function naarArchief() { var spel = location.pathname.split('/').pop().replace('.html', ''); var m = location.search.match(/v=[^&]*/); location.href = ARCHIEF_URL + '?spel=' + spel + (m ? '&' + m[0] : ''); }
  function urlOpschonen() { if (vanUrl) { vanUrl = null; var u = new URL(location.href); u.searchParams.delete('archief'); history.replaceState(null, '', u.pathname + u.search); } }

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function datumNL(iso) { if (!iso) return ''; var p = iso.split('-'); return p[2] + '-' + p[1] + '-' + p[0]; }
  function vandaag() { var t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }
  function $(id) { return document.getElementById(id); }
  function toast(m) { if (typeof showToast === 'function') showToast(m); }

  var CSS = [
    '.arch-btn{margin-left:auto;flex-shrink:0;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.3);color:inherit;border-radius:8px;padding:5px 9px;font-size:13px;cursor:pointer;font-family:inherit;white-space:nowrap}',
    '.arch-btn+.conn-dot{margin-left:8px}',
    'body.arch-modus .arch-btn{display:none}',
    '.keuze-btn{display:block;width:100%;text-align:left;padding:12px 14px;margin-bottom:8px;border-radius:10px;border:1px solid var(--sand-dark);background:var(--sand-light);color:var(--text);cursor:pointer;font-family:inherit}',
    '.keuze-btn b{display:block;font-size:14px;margin-bottom:2px}.keuze-btn span{font-size:12px;color:var(--text-muted)}.keuze-btn.rood b{color:var(--red)}',
    '.arch-terug{background:none;border:none;color:var(--accent,var(--game-accent));font-weight:600;font-size:14px;padding:12px 0;cursor:pointer;font-family:inherit}',
    '.arch-item{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--sand-dark);cursor:pointer}.arch-item:last-child{border-bottom:none}.arch-item:hover{background:var(--sand-light)}',
    '.arch-naam{font-weight:600;font-size:15px}.arch-sub{font-size:12px;color:var(--text-muted);margin-top:2px}',
    '.arch-acties{display:flex;gap:8px;padding:14px 16px;flex-wrap:wrap}.arch-acties button{flex:1;min-width:140px}',
    '.pod-wrap{padding:18px 12px 6px}.pod-titel{text-align:center;font-family:"Playfair Display",Georgia,serif;font-size:20px;font-weight:700;color:var(--accent,var(--game-accent))}',
    '.pod-datum{text-align:center;font-size:12px;color:var(--text-muted);margin:2px 0 16px}',
    '.podium{display:flex;align-items:flex-end;justify-content:center;gap:6px;margin:0 auto;max-width:340px}',
    '.pod-kol{flex:1;display:flex;flex-direction:column;align-items:center;min-width:0}',
    '.pod-fig{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:6px;box-shadow:0 3px 8px rgba(0,0,0,.18)}',
    '.pod-kol.p1 .pod-fig{width:58px;height:58px;font-size:30px;animation:arch-spring 1.6s ease-in-out infinite}',
    '@keyframes arch-spring{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}',
    '.pod-naam{font-size:14px;font-weight:700;text-align:center;line-height:1.2;word-break:break-word}',
    '.pod-score{font-size:11px;color:var(--text-muted);margin-bottom:6px;text-align:center}',
    '.pod-blok{width:100%;border-radius:8px 8px 0 0;display:flex;align-items:flex-start;justify-content:center;padding-top:8px;font-family:"Playfair Display",Georgia,serif;font-size:30px;font-weight:700;color:rgba(0,0,0,.55)}',
    '.p1 .pod-fig,.p1 .pod-blok{background:linear-gradient(180deg,#f4d66a,#d4a82a)}.p2 .pod-fig,.p2 .pod-blok{background:linear-gradient(180deg,#e6e8ec,#aeb3bb)}.p3 .pod-fig,.p3 .pod-blok{background:linear-gradient(180deg,#e7a86a,#b87333)}',
    '.p1 .pod-blok{height:120px}.p2 .pod-blok{height:88px}.p3 .pod-blok{height:62px}',
    '.pod-vloer{height:6px;max-width:340px;margin:0 auto 8px;border-radius:3px;background:var(--sand-dark)}'
  ].join('\n');

  function bouwUI() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var dot = document.querySelector('header .conn-dot');
    var b = document.createElement('button');
    b.className = 'arch-btn'; b.type = 'button'; b.title = 'Bewaarde competities'; b.textContent = '🗄️ Archief';
    b.onclick = naarArchief;
    if (dot) dot.parentNode.insertBefore(b, dot); else document.querySelector('header').appendChild(b);

    var m = document.createElement('div');
    m.className = 'modal-bg'; m.id = 'archKeuzeBg';
    m.onclick = function (e) { if (e.target === m) sluitKeuze(); };
    m.innerHTML = '<div class="modal"><h2>Competitie afsluiten</h2>' +
      '<p style="font-size:13px;color:var(--text-muted);margin:-4px 0 14px" id="archKeuzeInfo"></p>' +
      '<button class="keuze-btn" id="archBewaar"><b>🗄️ Bewaren in het archief</b><span>De competitie verdwijnt uit de tabbladen, maar blijft met stand, podium en alle potjes terug te kijken via Archief rechtsboven.</span></button>' +
      '<button class="keuze-btn rood" id="archWeg"><b>🗑️ Definitief verwijderen</b><span>De competitie en alle potjes zijn daarna helemaal weg.</span></button>' +
      '<div class="modal-actions"><button class="btn-cancel" id="archAnnuleer">Annuleren</button></div></div>';
    document.body.appendChild(m);
    $('archBewaar').onclick = archiveer;
    $('archWeg').onclick = function () { var id = keuzeId; sluitKeuze(); echtVerwijderen(id); };
    $('archAnnuleer').onclick = sluitKeuze;
  }

  function vind(id) { return alle.find(function (c) { return c.id === id; }); }

  function keuze(id) {
    keuzeId = id; var c = vind(id);
    $('archKeuzeInfo').textContent = c ? '"' + c.label + '" · ' + c.players.join(', ') : '';
    $('archKeuzeBg').classList.add('open');
  }
  function sluitKeuze() { $('archKeuzeBg').classList.remove('open'); keuzeId = null; }

  async function archiveer() {
    var id = keuzeId;
    var r = await sbClient.from(cfg.compsTabel).update({ gearchiveerd: true, gearchiveerd_op: vandaag() }).eq('id', id);
    if (r.error) { console.error(r.error); toast('Fout bij bewaren'); return; }
    sluitKeuze(); toast('Competitie bewaard in het archief 🗄️');
    if (activeCompId === id) activeCompId = null;
    laadComps();
  }

  async function terugzetten(id) {
    var r = await sbClient.from(cfg.compsTabel).update({ gearchiveerd: false, gearchiveerd_op: null }).eq('id', id);
    if (r.error) { console.error(r.error); toast('Fout bij terugzetten'); return; }
    toast('Competitie staat weer bij de tabbladen ✓');
    verlaat(id);
  }

  function toonLijst() {
    archId = null; document.body.classList.add('arch-modus');
    $('tabBar').innerHTML = '<button class="arch-terug" onclick="Archief.verlaat()">‹ Terug naar competities</button>';
    var lijst = alle.filter(function (c) { return c.arch; });
    $('mainContent').innerHTML = '<div class="card"><div class="card-head"><span class="card-title">🗄️ Bewaarde competities</span>' +
      '<span style="font-size:12px;color:var(--text-muted)">' + lijst.length + '</span></div>' +
      (lijst.length ? lijst.map(function (c) {
        return '<div class="arch-item" onclick="Archief.open(\'' + c.id + '\')"><div style="font-size:22px">🏆</div>' +
          '<div style="flex:1;min-width:0"><div class="arch-naam">' + esc(c.label) + '</div>' +
          '<div class="arch-sub">' + c.players.map(esc).join(', ') + (c.archOp ? ' · bewaard op ' + datumNL(c.archOp) : '') + '</div></div>' +
          '<div style="color:var(--text-muted)">›</div></div>';
      }).join('') : '<div class="empty">Nog geen bewaarde competities.<br>Kies bij "Verwijder competitie" voor Bewaren.</div>') + '</div>';
    window.scrollTo(0, 0);
  }

  function open(id) {
    var c = vind(id); if (!c) return;
    archId = id; document.body.classList.add('arch-modus');
    if (!comps.find(function (x) { return x.id === id; })) comps.push(c); // renderAll zoekt de competitie in comps
    activeCompId = id;
    terugBalk();
    laadGames(id);
  }
  function terugBalk() { $('tabBar').innerHTML = '<button class="arch-terug" onclick="Archief.naarArchief()">‹ Terug naar archief</button>'; }

  function verlaat(nieuwActief) {
    urlOpschonen(); archId = null; document.body.classList.remove('arch-modus');
    if (nieuwActief) activeCompId = nieuwActief;
    else if (activeCompId && vind(activeCompId) && vind(activeCompId).arch) activeCompId = null;
    laadComps();
  }

  function podiumHTML(st) {
    var veld = cfg.waarde || 'total';
    var w = st.map(function (s) { return s[veld]; });
    var uniek = w.filter(function (v, i) { return w.indexOf(v) === i; }); // st is al gesorteerd (beste eerst)
    var plek = uniek.map(function (v) { return st.filter(function (s) { return s[veld] === v; }); });
    var fig = ['🏆', '🥈', '🥉'];
    function kol(i) {
      var pl = plek[i]; if (!pl) return '<div class="pod-kol"></div>';
      return '<div class="pod-kol p' + (i + 1) + '"><div class="pod-fig">' + fig[i] + '</div>' +
        '<div class="pod-naam">' + pl.map(function (s) { return esc(s.name); }).join(' &amp; ') + '</div>' +
        '<div class="pod-score">' + pl[0][veld] + ' ' + (cfg.eenheid || 'pts') + ' · ' + pl.map(function (s) { return s.wins; }).join('/') + ' gewonnen</div>' +
        '<div class="pod-blok">' + (i + 1) + '</div></div>';
    }
    return '<div class="podium">' + kol(1) + kol(0) + kol(2) + '</div><div class="pod-vloer"></div>';
  }

  function naRender(id, games) {
    if (!archId || id !== archId) return;
    var c = vind(id), main = $('mainContent');
    terugBalk();
    // alleen bekijken: invulformulier en knoppen weghalen
    main.querySelectorAll('.card').forEach(function (k) { if (k.querySelector('input,select')) k.remove(); });
    main.querySelectorAll('.del-btn,.edit-btn,.del-comp-btn').forEach(function (b) { b.remove(); });
    var st = calcStandings(games, c.players);
    var periode = games.length ? ' · ' + games[0].d + ' t/m ' + games[games.length - 1].d : '';
    var pod = document.createElement('div'); pod.className = 'card';
    pod.innerHTML = '<div class="pod-wrap"><div class="pod-titel">' + esc(c.label) + '</div>' +
      '<div class="pod-datum">' + games.length + ' potjes' + periode + '</div>' +
      (games.length ? podiumHTML(st) : '<div class="empty">Geen potjes gespeeld</div>') + '</div>';
    main.insertBefore(pod, main.firstChild);
    var act = document.createElement('div'); act.className = 'card';
    act.innerHTML = '<div class="arch-acties"><button class="btn-cancel" onclick="Archief.terugzetten(\'' + id + '\')">↩︎ Terugzetten bij tabbladen</button>' +
      '<button class="btn-cancel" style="color:var(--red)" onclick="Archief.keuzeWeg(\'' + id + '\')">🗑️ Definitief verwijderen</button></div>';
    main.appendChild(act);
    window.scrollTo(0, 0);
  }

  window.Archief = {
    /* Alle competities (met arch-vlag) binnen; geeft de actieve terug voor de tabbladen. */
    zet: function (lijst) {
      alle = lijst;
      var actief = lijst.filter(function (c) { return !c.arch; });
      var c = vanUrl && !archId ? vind(vanUrl) : null;
      if (c && c.arch) {             // direct openen vanuit het gezamenlijke archief
        archId = c.id; document.body.classList.add('arch-modus');
        activeCompId = c.id; actief.push(c);
      } else if (archId && vind(archId)) { actief.push(vind(archId)); }
      return actief;
    },
    init: function (o) {
      cfg = o || {};
      echtVerwijderen = window.deleteComp;
      window.deleteComp = keuze;
      var r = window.renderAll;
      window.renderAll = function (id, g) { r(id, g); naRender(id, g); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bouwUI); else bouwUI();
    },
    lijst: toonLijst, open: open, naarArchief: naarArchief, verlaat: function () { verlaat(); }, terugzetten: terugzetten,
    keuzeWeg: async function (id) {
      await echtVerwijderen(id);
      var r = await sbClient.from(cfg.compsTabel).select('id').eq('id', id);
      if (!r.error && r.data && !r.data.length) naarArchief();   // echt weg: terug naar het archief
    }
  };
})();
