(function () {
"use strict";

/* ================= storage ================= */
var KEY = "bg.v2";
var state = load();
function blank() {
  return { sessions: {}, alt: {}, experimentStart: "2026-10-21", seeded: false };
}
function load() {
  var s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
  if (!s || typeof s !== "object") s = blank();
  s.sessions = s.sessions || {}; s.alt = s.alt || {};
  if (!s.experimentStart) s.experimentStart = "2026-10-21";
  if (!s.seeded) {
    SEED.forEach(function (x) { if (!s.sessions[x.id]) s.sessions[x.id] = JSON.parse(JSON.stringify(x)); });
    s.seeded = true;
  }
  return s;
}
var saveOk = true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveOk = true; setStatus(sync.repo ? "Gespeichert · Sicherung folgt" : "Gespeichert"); scheduleSync(); }
  catch (e) { saveOk = false; setStatus("Nicht gespeichert"); toast("Speichern fehlgeschlagen. Exportiere deine Daten unter Verlauf."); }
}
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

/* ================= helpers ================= */
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function today() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function parseDate(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
function fmtDate(s) { return parseDate(s).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }); }
function fmtShort(s) { return parseDate(s).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); }
function num(n) { return n == null ? "–" : String(Math.round(n * 10) / 10).replace(".", ","); }
function filled(x) { return x && (x.kg != null || x.r != null); }
function round05(n) { return Math.round(n * 2) / 2; }

var EX = {}, ORDER = DAYS.map(function (d) { return d.id; });
DAYS.forEach(function (d) { d.ex.forEach(function (e) { if (!EX[e.id]) EX[e.id] = e; }); });
(typeof RETIRED !== "undefined" ? RETIRED : []).forEach(function (e) { if (!EX[e.id]) { e.retired = true; EX[e.id] = e; } });
function dayOfEx(id) { var d = DAYS.find(function (x) { return x.ex.some(function (e) { return e.id === id; }); }); return d ? d.id : null; }

/* one-time data migrations after plan changes */
function migrate() {
  state.migrations = state.migrations || [];
  if (state.migrations.indexOf("2026-10-23") < 0) {
    var ss = state.sessions;
    Object.keys(ss).forEach(function (k) {
      var s = ss[k], L = s.log || {}, X = s.extra || {};
      function move(from, to) { if (L[from]) { if (!L[to]) L[to] = L[from]; delete L[from]; } if (X[from] != null) { X[to] = X[from]; delete X[from]; } }
      if (s.date < "2026-10-23") {
        // exercises that gained a warm-up set: shift old entries one slot back
        ["dbr", "dbr~alt", "rdm", "hyp", "cco", "cco~alt", "bc", "bc~alt", "sld", "sld~alt", "slc", "scs"].forEach(function (key) { if (L[key]) L[key].unshift({}); });
      }
      if (s.date === "2026-10-23") { move("ibp~alt", "ibp"); move("bc~alt", "bc"); }
      move("cp", "dbb~alt");
    });
    // back extensions logged under a separate "Tag 2" entry on 23.10. belong to that day's training
    var a = ss["2026-10-23_2"], b = ss["2026-10-23_4"];
    if (a && b && a.log && a.log.hyp && !b.log.hyp) { b.log.hyp = a.log.hyp; b.added = (b.added || []).concat(["hyp"]); delete ss["2026-10-23_2"]; }
    state.alt.ibp = false; state.alt.bc = false;
    // extra counters: whatever does not fit into the regular slots is an extra set
    Object.keys(ss).forEach(function (k) {
      var s = ss[k]; s.extra = {};
      Object.keys(s.log || {}).forEach(function (key) {
        var e = EX[key.replace("~alt", "")]; if (!e) return;
        var over = (s.log[key] || []).length - slots(e).length; if (over > 0) s.extra[key] = over;
      });
    });
    state.migrations.push("2026-10-23");
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
}
migrate();

function slots(e) {
  var s = e.warm.map(function (r, i) { return { kind: "warm", label: "Aufw. " + (i + 1), target: r + " Wdh." }; });
  var rng = (e.lo === e.hi ? e.hi : e.lo + "–" + e.hi) + " Wdh." + (e.side ? " / Seite" : "");
  s.push({ kind: "work", label: "Arbeitssatz", target: rng });
  if (e.back) s.push({ kind: "back", label: "2. Satz", target: "−20 %" });
  return s;
}
function workIdx(e) { return e.warm.length; }
function variantKey(e, alt) { return alt ? e.id + "~alt" : e.id; }
function variantOf(key) { var alt = key.slice(-4) === "~alt"; var e = EX[key.replace("~alt", "")]; return e ? { e: e, alt: alt, v: alt ? e.alt : e.main } : null; }
function isAlt(e) { return !!(e.alt && state.alt[e.id]); }
function e1rm(x) { return x && x.kg != null && x.r ? x.kg * (1 + x.r / 30) : null; }

function sessionList() {
  return Object.keys(state.sessions).map(function (k) { return state.sessions[k]; })
    .filter(function (s) { return Object.keys(s.log || {}).some(function (k) { return (s.log[k] || []).some(filled); }) || (s.cardio && (s.cardio.min != null || s.cardio.km != null)); })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : ORDER.indexOf(b.day) - ORDER.indexOf(a.day); });
}
function history(key, beforeId) {
  return sessionList().filter(function (s) { return s.id !== beforeId && s.log && (s.log[key] || []).some(filled); })
    .map(function (s) { return { date: s.date, sets: s.log[key] }; });
}
function dueDay(list) {
  // the day whose last training is longest ago (never trained counts as longest), ties in plan order
  var last = {}, due = null;
  ORDER.forEach(function (id) {
    var s = list.find(function (x) { return x.day === id; }); // list is newest first
    last[id] = s ? s.date : "";
    if (due === null || last[id] < last[due]) due = id;
  });
  return { day: due, last: last };
}
function nextDay() {
  var t = today(), list = sessionList();
  var todays = list.filter(function (s) { return s.date === t; });
  if (todays.length) return todays[0].day;
  return dueDay(list).day;
}
function cycleDone() {
  // current round = days trained since the due day was last trained (today's training not counted)
  var t = today(), due = dueDay(sessionList().filter(function (s) { return s.date < t; }));
  return ORDER.filter(function (id) { return due.last[id] > due.last[due.day]; });
}

/* ================= feedback ================= */
function judge(e, x) {
  if (!x || x.r == null) return null;
  var up = x.kg != null && e.hi && x.r >= e.hi ? " ca. " + num(nextKg(e, x).kg) + " kg" : " schwerer";
  if (e.hi && x.r > e.hi) return { cls: "warn", text: x.r + " Wdh. liegt über dem Ziel. Nächstes Mal" + up + ", sonst ist es kein echtes Versagen." };
  if (e.hi && x.r === e.hi) return { cls: "good", text: "Obergrenze geschafft. Nächstes Mal" + up + "." };
  if (x.r >= e.lo) return { cls: "good", text: "Im Zielbereich. Gewicht halten, bis du " + e.hi + " schaffst." };
  return { cls: "bad", text: "Unter dem Ziel. Nächstes Mal ca. " + num(nextKg(e, x).kg) + " kg für " + e.lo + "–" + e.hi + " Wdh." };
}

/* ================= view state ================= */
var view = "train", day = nextDay(), histKey = null;

/* ================= render: training ================= */
function render() {
  $("#v-train").setAttribute("aria-pressed", view === "train");
  $("#v-hist").setAttribute("aria-pressed", view === "hist");
  if (view === "hist") return renderHistory();
  var d = DAYS.find(function (x) { return x.id === day; });
  var sug = nextDay();
  var sid = today() + "_" + day;
  var cur = state.sessions[sid];
  var count = cur ? d.ex.filter(function (e) { return (cur.log[e.id] || []).some(filled) || (cur.log[e.id + "~alt"] || []).some(filled); }).length : 0;
  var h = '<div class="days" role="group" aria-label="Trainingstag">' + DAYS.map(function (x) {
    return '<button type="button" data-day="' + x.id + '" aria-pressed="' + (x.id === day) + '">' + x.label + '<small>' + (x.id === sug ? "heute dran" : (cycleDone().indexOf(x.id) >= 0 && !(cur && cur.day === x.id) ? "✓ " : "") + x.short) + '</small></button>';
  }).join("") + '</div>';
  if (!sync.repo) h += '<p class="note">Deine Daten liegen nur auf diesem Handy. Richte unter <b>Verlauf → Sicherung</b> die automatische Sicherung ein.</p>';
  h += '<div class="daymeta"><span>' + esc(d.focus) + '</span><span>' + count + ' von ' + d.ex.length + ' Übungen erledigt</span></div>';
  var cd = cur && cur.cardio || {}, lastC = history_cardio(cur && cur.id)[0];
  h += '<article class="card" id="cardio"><div class="ex-head"><div><h3>Rad zum Aufwärmen</h3><p class="muscle">5–10 Minuten, locker</p></div></div>' +
    (lastC ? '<p class="last">Letztes Mal: ' + esc(cardioText(lastC.c)) + '</p>' : '') +
    '<div class="set" style="grid-template-columns:1fr 1fr 1fr">' +
    cfield("min", "Min.", cd.min, lastC && lastC.c.min, "numeric") + cfield("km", "km", cd.km, lastC && lastC.c.km, "decimal") + cfield("hr", "Puls", cd.hr, lastC && lastC.c.hr, "numeric") +
    '</div>' + (cd.min && cd.km ? '<p class="hint">Ø ' + num(cd.km / cd.min * 60) + ' km/h</p>' : '') + '</article>';
  h += '<div class="list" style="margin-top:12px">' + d.ex.map(function (e) { return exHtml(e, cur); }).join("") + '</div>';
  var added = (cur && cur.added) || [];
  if (added.length) h += '<h2 style="margin-top:16px">Zusätzlich</h2><div class="list" style="margin-top:8px">' + added.map(function (id) { return EX[id] ? exHtml(EX[id], cur) : ""; }).join("") + '</div>';
  var others = [];
  DAYS.forEach(function (o) { if (o.id === day) return; o.ex.forEach(function (e) { if (added.indexOf(e.id) < 0 && d.ex.indexOf(e) < 0 && !others.some(function (x) { return x.e.id === e.id; })) others.push({ d: o, e: e }); }); });
  h += '<div class="card" style="margin-top:12px"><label class="hint" for="addex">Übung aus einem anderen Tag hinzufügen</label><select id="addex"><option value="">Übung wählen …</option>' +
    DAYS.filter(function (o) { return o.id !== day; }).map(function (o) { return '<optgroup label="' + esc(o.label + " · " + o.short) + '">' + others.filter(function (x) { return x.d === o; }).map(function (x) { return '<option value="' + x.e.id + '">' + esc(x.e.main.name) + '</option>'; }).join("") + '</optgroup>'; }).join("") + '</select></div>';
  h += '<p class="hint">Alles wird sofort beim Tippen gespeichert. Ein Abschließen gibt es nicht: Was du heute an diesem Tag einträgst, landet in einem Training.</p>';
  $("#main").innerHTML = h;
}
function cfield(f, unit, val, ph, mode) {
  return '<label class="field"><input id="cardio-' + f + '" data-cardio="' + f + '" inputmode="' + mode + '" autocomplete="off" aria-label="Cardio ' + unit + '" placeholder="' + (ph != null ? esc(num(ph)) : "") + '" value="' + (val != null ? esc(num(val)) : "") + '"><em>' + unit + '</em></label>';
}
function cardioText(c) {
  var p = [];
  if (c.min != null) p.push(num(c.min) + " Min.");
  if (c.km != null) p.push(num(c.km) + " km");
  if (c.min && c.km) p.push(num(c.km / c.min * 60) + " km/h");
  if (c.hr != null) p.push("Puls " + num(c.hr));
  return p.join(" · ");
}
function history_cardio(beforeId) {
  return Object.keys(state.sessions).map(function (k) { return state.sessions[k]; })
    .filter(function (s) { return s.id !== beforeId && s.cardio && (s.cardio.min != null || s.cardio.km != null); })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (s) { return { date: s.date, c: s.cardio }; });
}
function exHtml(e, cur) {
  var alt = isAlt(e), v = alt ? e.alt : e.main, key = variantKey(e, alt);
  var entry = cur && cur.log[key] || [];
  var hist = history(key, cur && cur.id), last = hist[0];
  var ss = slots(e), wi = workIdx(e);
  var extra = cur && cur.extra && cur.extra[key] || 0;
  for (var xi = 0; xi < extra; xi++) ss.push({ kind: "extra", label: "Extra " + (xi + 1), target: "freiwillig" });
  var h = '<article class="card" id="ex-' + e.id + '"><div class="ex-head"><div><h3>' + esc(v.name) + '</h3><p class="muscle">' + esc(e.m) + '</p></div>';
  if (e.alt) h += '<button type="button" class="alt-btn" data-alt="' + e.id + '" aria-pressed="' + alt + '">' + (alt ? "Zur Maschine" : "Alternative") + '</button>';
  h += '</div><div class="chips">';
  h += (v.reserve ? '<span class="chip bad">1–2 Wdh. Reserve</span>' : '<span class="chip plate">bis Versagen</span>');
  if (e.perHand.indexOf(alt ? "alt" : "main") >= 0) h += '<span class="chip">kg pro Hantel</span>';
  if (e.side) h += '<span class="chip">pro Seite</span>';
  h += '</div>';
  h += '<p class="last">' + (last ? "Letztes Mal (" + esc(fmtDate(last.date)) + "): " + esc(setsText(e, last.sets)) : "Noch kein Eintrag für diese Variante") + '</p>';
  var sg = suggest(e, last);
  if (sg) h += '<p class="chip plate" style="align-self:flex-start;font-size:.86rem;padding:5px 10px">' + esc(sg.text) + '</p>';
  h += '<div class="sets">' + ss.map(function (s, i) {
    var val = entry[i] || {}, p = (last && last.sets[i]) || {};
    var kgPh = p.kg != null ? num(p.kg) : "", rPh = p.r != null ? p.r : "";
    if (sg && sg.kg != null) {
      if (s.kind === "work") kgPh = num(sg.kg);
      if (s.kind === "warm") { var nW = e.warm.length; kgPh = num(Math.round(sg.kg * (nW === 1 ? 0.5 : (i === 0 ? 0.5 : 0.75)) / 2.5) * 2.5); rPh = e.warm[i]; }
      if (s.kind === "back") kgPh = num(round05(sg.kg * 0.8));
    }
    if (s.kind === "back" && entry[wi] && entry[wi].kg != null) kgPh = num(round05(entry[wi].kg * 0.8));
    return '<div class="set' + (s.kind === "warm" ? "" : " work") + '"><div class="lbl">' + s.label + '<span>' + esc(s.target) + '</span></div>' +
      '<label class="field"><input id="in-' + e.id + '-' + i + '-kg" data-ex="' + e.id + '" data-i="' + i + '" data-f="kg" inputmode="decimal" autocomplete="off" enterkeyhint="next" aria-label="' + esc(v.name + " " + s.label) + ' Gewicht" placeholder="' + esc(kgPh) + '" value="' + (val.kg != null ? esc(num(val.kg)) : "") + '"><em>kg</em></label>' +
      '<label class="field"><input id="in-' + e.id + '-' + i + '-r" data-ex="' + e.id + '" data-i="' + i + '" data-f="r" inputmode="numeric" autocomplete="off" enterkeyhint="next" aria-label="' + esc(v.name + " " + s.label) + ' Wiederholungen" placeholder="' + esc(rPh) + '" value="' + (val.r != null ? esc(val.r) : "") + '"><em>Wdh.</em></label></div>';
  }).join("") + '</div>';
  h += '<div class="btnrow"><button type="button" class="alt-btn" data-addset="' + e.id + '">+ Satz hinzufügen</button>' + (extra ? '<button type="button" class="alt-btn" data-delset="' + e.id + '">Letzten Extra-Satz entfernen</button>' : '') + '</div>';
  h += '<div id="fb-' + e.id + '">' + fbHtml(e, entry) + '</div>';
  h += '<details><summary>Technik</summary><div class="tech">';
  if (v.img) h += '<div class="pics"><img loading="lazy" src="img/' + v.img + '_0.jpg" alt="Startposition"><img loading="lazy" src="img/' + v.img + '_1.jpg" alt="Endposition"></div>';
  h += '<p>' + esc(v.tip) + '</p>';
  if (e.alt) { var o = alt ? e.main : e.alt; h += '<p class="hint">' + (alt ? "Maschinenvariante: " : "Alternative: ") + esc(o.name) + '</p>'; }
  h += '</div></details></article>';
  return h;
}
function fbHtml(e, entry) {
  var j = judge(e, topSet(e, entry) || entry[workIdx(e)]);
  return j ? '<p class="feedback ' + j.cls + '">' + esc(j.text) + '</p>' : "";
}
function setsText(e, sets) {
  var wi = workIdx(e), out = [];
  for (var i = wi; i < sets.length; i++) if (filled(sets[i])) out.push(fmtSet(sets[i]));
  if (out.length) return out.join(" · ");
  var w = (sets || []).filter(filled);
  return w.length ? w.map(fmtSet).join(" · ") + " (nur Aufwärmen)" : "–";
}
function nextKg(e, x) {
  // weight to aim for next time, derived from a single set
  if (x.r >= e.hi) {
    // at or above the top of the range: weight for the bottom of the range from the estimated 1RM,
    // in whole equipment steps above the old weight, at least one step
    var odd = Math.abs(x.kg / 2.5 - Math.round(x.kg / 2.5)) > 0.01; // cable stacks with uneven steps
    var step = odd || x.kg < 40 ? 2.5 : 5;
    var n = Math.max(1, Math.floor((e1rm(x) / (1 + e.lo / 30) - x.kg) / step + 1e-9));
    return { kg: round05(x.kg + n * step), why: "up" };
  }
  if (x.r >= e.lo) return { kg: x.kg, why: "hold" };
  // below the target range: convert the estimated 1RM to a weight for the upper rep target
  var w = Math.floor(e1rm(x) / (1 + e.hi / 30) / 2.5) * 2.5;
  return { kg: Math.max(0, Math.min(w, x.kg - 2.5)), why: "calc" };
}
function topSet(e, sets) {
  // reference set = the set (work slot on, 2. Satz and extras included) that allows the highest weight next time
  var wi = workIdx(e), best = null;
  for (var i = wi; i < (sets || []).length; i++) {
    var x = sets[i]; if (!x || x.kg == null || x.r == null) continue;
    var n = nextKg(e, x);
    if (!best || n.kg > best.n.kg || (n.kg === best.n.kg && e1rm(x) > e1rm(best.x))) best = { x: x, n: n };
  }
  return best ? best.x : null;
}
function suggest(e, last) {
  var t = last && topSet(e, last.sets); if (!t) return null;
  if (t.kg === 0 && t.r >= e.hi) return { kg: null, text: "Mit Zusatzgewicht arbeiten, z. B. eine 5-kg-Scheibe." };
  var n = nextKg(e, t), ref = num(t.kg) + " × " + t.r;
  if (n.why === "up") return { kg: n.kg, text: "Heute " + num(n.kg) + " kg anpeilen (letztes Mal " + ref + ")." };
  if (n.why === "hold") return { kg: n.kg, text: "Heute " + num(n.kg) + " kg halten und auf " + Math.min(e.hi, t.r + 1) + " Wdh. kommen." };
  return { kg: n.kg, text: "Heute " + num(n.kg) + " kg anpeilen, umgerechnet aus " + ref + " auf " + e.lo + "–" + e.hi + " Wdh." };
}
function fmtSet(x) { return (x.kg != null ? num(x.kg) + " kg" : "–") + (x.r != null ? " × " + x.r : ""); }

/* ================= render: history ================= */
function renderHistory() {
  var list = sessionList();
  var h = "";
  // experiment
  var start = parseDate(state.experimentStart), now = parseDate(today());
  var daysIn = Math.floor((now - start) / 864e5);
  var week = Math.min(4, Math.max(1, Math.floor(daysIn / 7) + 1));
  var last7 = list.filter(function (s) { return (now - parseDate(s.date)) / 864e5 < 7; }).length;
  var cycle = cycleDays(list);
  h += '<section class="card"><div class="bar"><h2>Experiment</h2><span class="hint">' + (daysIn >= 28 ? "abgeschlossen, Zeit für die Auswertung" : "Woche " + week + " von 4") + '</span></div>';
  h += '<div class="progress" aria-hidden="true"><i style="width:' + Math.min(100, Math.max(2, daysIn / 28 * 100)) + '%"></i></div>';
  h += '<div class="stats"><div class="stat"><b>' + list.length + '</b><span>Trainings gesamt</span></div>' +
       '<div class="stat"><b>' + last7 + '<small style="font-size:.9rem;color:var(--muted)">/4</small></b><span>letzte 7 Tage</span></div>' +
       '<div class="stat"><b>' + (cycle ? num(cycle) : "–") + '</b><span>Ø Tage zwischen Trainings</span></div></div>';
  h += '<p class="hint">Ziel: höchstens 2 Tage zwischen zwei Trainings, also alle vier Tage in etwa acht Tagen. Sonst trainierst du jeden Muskel zu selten.</p></section>';

  // weekly frequency
  h += '<section class="card"><h2>Trainings pro Woche</h2>' + weekChart(list) + '</section>';

  // exercise progress
  var keys = {};
  list.forEach(function (s) { Object.keys(s.log).forEach(function (k) { if ((s.log[k] || []).some(filled) && variantOf(k)) keys[k] = 1; }); });
  var keyList = [];
  DAYS.concat([{ id: "x", label: "Nicht mehr im Plan", short: "", ex: RETIRED }]).forEach(function (d) { d.ex.forEach(function (e) { [e.id, e.id + "~alt"].forEach(function (k) { if (keys[k] && keyList.indexOf(k) < 0) keyList.push(k); }); }); });
  h += '<section class="card"><h2>Fortschritt pro Übung</h2>';
  if (!keyList.length) h += '<p class="empty">Noch keine Einträge.</p>';
  else {
    if (!histKey || keyList.indexOf(histKey) < 0) histKey = keyList[0];
    h += '<label class="hint" for="exsel">Übung</label><select id="exsel">' + DAYS.concat([{ id: "x", label: "Nicht mehr im Plan", short: "", ex: RETIRED }]).map(function (d) {
      var opts = keyList.filter(function (k) { return d.ex.some(function (e) { return e.id === k.replace("~alt", ""); }); });
      return opts.length ? '<optgroup label="' + esc(d.short ? d.label + " · " + d.short : d.label) + '">' + opts.map(function (k) { return '<option value="' + k + '"' + (k === histKey ? " selected" : "") + '>' + esc(variantOf(k).v.name) + '</option>'; }).join("") + '</optgroup>' : "";
    }).join("") + '</select>';
    h += exProgress(histKey);
  }
  h += '</section>';

  // overview table
  if (keyList.length) {
    h += '<section class="card"><h2>Alle Übungen im Vergleich</h2><p class="hint">Geschätzte Maximalkraft (1RM) aus dem besten Arbeitssatz. Δ = Veränderung seit dem ersten Eintrag.</p><div class="tablewrap"><table><thead><tr><th>Übung</th><th class="num">Aktuell</th><th class="num">Δ</th></tr></thead><tbody>';
    keyList.forEach(function (k) {
      var pts = points(k); if (!pts.length) return;
      var f = pts[0], l = pts[pts.length - 1], d = (l.y - f.y) / f.y * 100;
      h += '<tr><td>' + esc(variantOf(k).v.name) + '</td><td class="num">' + num(l.y) + '</td><td class="num ' + (pts.length < 2 ? "" : d > 0.5 ? "up" : d < -0.5 ? "down" : "") + '">' + (pts.length < 2 ? "neu" : (d > 0 ? "+" : "") + num(d) + " %") + '</td></tr>';
    });
    h += '</tbody></table></div></section>';
  }

  var hc = history_cardio();
  if (hc.length) {
    h += '<section class="card"><h2>Rad</h2><div class="tablewrap"><table><thead><tr><th>Datum</th><th class="num">Min.</th><th class="num">km</th><th class="num">km/h</th><th class="num">Puls</th></tr></thead><tbody>' +
      hc.map(function (x) { var c = x.c; return '<tr><td>' + esc(fmtDate(x.date)) + '</td><td class="num">' + num(c.min) + '</td><td class="num">' + num(c.km) + '</td><td class="num">' + (c.min && c.km ? num(c.km / c.min * 60) : "–") + '</td><td class="num">' + num(c.hr) + '</td></tr>'; }).join("") +
      '</tbody></table></div><p class="hint">Bei gleicher Dauer: mehr km bei gleichem oder niedrigerem Puls heißt, deine Ausdauer wird besser.</p></section>';
  }
  // sessions
  h += '<section class="card"><h2>Alle Trainings</h2>' + (list.length ? list.map(function (s) {
    var d = DAYS.find(function (x) { return x.id === s.day; }) || { label: "Tag " + s.day, short: "" };
    var items = Object.keys(s.log).filter(function (k) { return (s.log[k] || []).some(filled) && variantOf(k); }).map(function (k) {
      var vo = variantOf(k); return '<li><b>' + esc(vo.v.name) + ':</b> ' + esc(setsText(vo.e, s.log[k])) + '</li>';
    }).join("");
    return '<details><summary>' + esc(fmtDate(s.date)) + ' · ' + esc(d.label + " " + d.short) + '</summary><ul style="margin:6px 0 4px;padding-left:1.1em;font-size:.9rem;display:flex;flex-direction:column;gap:3px">' + items + '</ul></details>';
  }).join("") : '<p class="empty">Noch keine Trainings.</p>') + '</section>';

  // backup
  h += '<section class="card"><h2>Sicherung</h2>' + syncHtml() + '<p class="hint">Zusätzlich oder ohne GitHub: Datei exportieren, zum Beispiel nach iCloud Drive. Beim Import werden Trainings vom selben Tag zusammengeführt.</p>' +
       '<div class="btnrow"><button type="button" class="btn primary" id="export">Daten exportieren</button><label class="btn" for="import">Daten importieren</label>' +
       '<input type="file" id="import" accept="application/json,.json" hidden></div>' +
       '<label class="hint" for="expstart">Start des Experiments</label><input type="date" id="expstart" value="' + esc(state.experimentStart) + '" style="font:600 1rem var(--font);padding:9px 10px;border:1px solid var(--line);border-radius:8px;background:var(--field);color:var(--fg)"></section>';
  $("#main").innerHTML = h;
}
function cycleDays(list) {
  // average gap between the last up to 8 trainings
  var n = Math.min(8, list.length);
  if (n < 2) return null;
  return (parseDate(list[0].date) - parseDate(list[n - 1].date)) / 864e5 / (n - 1);
}
function points(key) {
  var vo = variantOf(key); if (!vo) return [];
  var wi = workIdx(vo.e);
  return history(key).slice().reverse().map(function (h) {
    var best = null, bestSet = null;
    for (var i = wi; i < h.sets.length; i++) { var v = e1rm(h.sets[i]); if (v != null && (best == null || v > best)) { best = v; bestSet = h.sets[i]; } }
    if (best == null) { h.sets.forEach(function (x) { var v = e1rm(x); if (v != null && (best == null || v > best)) { best = v; bestSet = x; } }); }
    return best == null ? null : { date: h.date, y: best, set: bestSet, sets: h.sets };
  }).filter(Boolean);
}
function exProgress(key) {
  var vo = variantOf(key), pts = points(key), wi = workIdx(vo.e);
  var h = "";
  if (pts.length >= 2) {
    var d = (pts[pts.length - 1].y - pts[0].y) / pts[0].y * 100;
    h += '<p style="font-size:1.05rem"><b class="' + (d > 0.5 ? "up" : d < -0.5 ? "down" : "") + '">' + (d > 0 ? "+" : "") + num(d) + ' %</b> geschätzte Maximalkraft seit ' + esc(fmtDate(pts[0].date)) + '</p>';
  }
  h += lineChart(pts);
  h += '<div class="tablewrap"><table><thead><tr><th>Datum</th><th>Arbeitssatz</th>' + (vo.e.back ? '<th>2. Satz</th>' : '') + '<th class="num">1RM ca.</th><th class="num">Δ</th></tr></thead><tbody>';
  var rows = history(key);
  rows.forEach(function (r, i) {
    var w = topSet(vo.e, r.sets) || r.sets[wi], b = vo.e.back ? (w === r.sets[wi + 1] ? r.sets[wi] : r.sets[wi + 1]) : null, p = pts.find(function (x) { return x.date === r.date; });
    var prev = rows[i + 1] ? pts.find(function (x) { return x.date === rows[i + 1].date; }) : null;
    var dd = p && prev ? p.y - prev.y : null;
    h += '<tr><td>' + esc(fmtDate(r.date)) + '</td><td>' + (filled(w) ? esc(fmtSet(w)) : '<span class="hint">' + esc(setsText(vo.e, r.sets)) + '</span>') + '</td>' + (vo.e.back ? '<td>' + (filled(b) ? esc(fmtSet(b)) : "–") + '</td>' : '') +
      '<td class="num">' + (p ? num(p.y) : "–") + '</td><td class="num ' + (dd == null ? "" : dd > 0.05 ? "up" : dd < -0.05 ? "down" : "") + '">' + (dd == null ? "–" : (dd > 0 ? "+" : "") + num(dd)) + '</td></tr>';
  });
  h += '</tbody></table></div><p class="hint">1RM ca. = Gewicht × (1 + Wiederholungen ÷ 30). Damit sind Sätze mit unterschiedlichen Wiederholungen vergleichbar.</p>';
  return h;
}

/* ================= charts (inline SVG) ================= */
function niceTicks(min, max, n) {
  if (min === max) { min -= 5; max += 5; }
  var span = max - min, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
  if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
  var lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (var v = lo; v <= hi + 1e-9; v += step) t.push(Math.round(v * 100) / 100);
  return t;
}
var chartPts = [];
function lineChart(pts) {
  if (!pts.length) return '<p class="empty">Noch keine Arbeitssätze mit Gewicht und Wiederholungen.</p>';
  var W = 340, H = 170, L = 38, R = 14, T = 12, B = 26;
  var ys = pts.map(function (p) { return p.y; });
  var ticks = niceTicks(Math.min.apply(null, ys) * 0.97, Math.max.apply(null, ys) * 1.03, 4);
  var y0 = ticks[0], y1 = ticks[ticks.length - 1];
  var t0 = parseDate(pts[0].date).getTime(), t1 = parseDate(pts[pts.length - 1].date).getTime();
  var X = function (d) { var t = parseDate(d).getTime(); return t1 === t0 ? L + (W - L - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R); };
  var Y = function (v) { return T + (1 - (v - y0) / (y1 - y0)) * (H - T - B); };
  var s = '<div class="chart" id="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Verlauf der geschätzten Maximalkraft">';
  ticks.forEach(function (t) { s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" stroke="var(--grid)" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + num(t) + '</text>'; });
  var labels = pts.length <= 6 ? pts : [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]];
  labels.forEach(function (p) { s += '<text x="' + X(p.date) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + fmtShort(p.date) + '</text>'; });
  if (pts.length > 1) {
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + X(p.date).toFixed(1) + " " + Y(p.y).toFixed(1); }).join(" ");
    s += '<path d="' + d + " L" + X(pts[pts.length - 1].date).toFixed(1) + " " + (H - B) + " L" + X(pts[0].date).toFixed(1) + " " + (H - B) + ' Z" fill="var(--plate)" opacity=".1"/>';
    s += '<path d="' + d + '" fill="none" stroke="var(--plate)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  chartPts = pts.map(function (p, i) {
    var last = i === pts.length - 1;
    s += '<circle cx="' + X(p.date) + '" cy="' + Y(p.y) + '" r="' + (last ? 5 : 4) + '" fill="' + (last ? "var(--plate)" : "var(--paper)") + '" stroke="var(--plate)" stroke-width="2"/>';
    return { x: X(p.date) / W, y: Y(p.y) / H, p: p };
  });
  var lp = pts[pts.length - 1];
  s += '<text x="' + Math.min(W - R, X(lp.date)) + '" y="' + (Y(lp.y) - 10) + '" text-anchor="end" font-size="11" font-weight="700" fill="var(--fg)">' + num(lp.y) + '</text>';
  s += '</svg><div class="tip" id="tip" hidden></div></div>';
  return s;
}
function weekChart(list) {
  var W = 340, H = 120, L = 22, R = 6, T = 10, B = 24, N = 8;
  var now = parseDate(today()), dow = (now.getDay() + 6) % 7, monday = new Date(now.getTime() - dow * 864e5);
  var weeks = [];
  for (var i = N - 1; i >= 0; i--) {
    var st = new Date(monday.getTime() - i * 7 * 864e5), en = new Date(st.getTime() + 7 * 864e5);
    weeks.push({ st: st, n: list.filter(function (s) { var d = parseDate(s.date); return d >= st && d < en; }).length });
  }
  var max = Math.max(5, Math.max.apply(null, weeks.map(function (w) { return w.n; })));
  var Y = function (v) { return T + (1 - v / max) * (H - T - B); };
  var bw = (W - L - R) / N, s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Trainings pro Woche, letzte 8 Wochen">';
  [0, 2, 4].forEach(function (t) { s += '<text x="' + (L - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end" font-size="10" fill="var(--muted)">' + t + '</text>'; });
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(4) + '" y2="' + Y(4) + '" stroke="var(--good)" stroke-width="1" stroke-dasharray="4 3"/>';
  s += '<text x="' + (W - R) + '" y="' + (Y(4) - 4) + '" text-anchor="end" font-size="10" fill="var(--good)">Ziel 4</text>';
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="var(--line)" stroke-width="1"/>';
  weeks.forEach(function (w, i) {
    var x = L + i * bw + 4, bwid = bw - 8, cur = i === N - 1;
    if (w.n > 0) { var y = Y(w.n), hh = Y(0) - y; s += '<path d="M' + x + ' ' + Y(0) + ' V' + (y + 4) + ' Q' + x + ' ' + y + ' ' + (x + 4) + ' ' + y + ' H' + (x + bwid - 4) + ' Q' + (x + bwid) + ' ' + y + ' ' + (x + bwid) + ' ' + (y + 4) + ' V' + Y(0) + ' Z" fill="var(--plate)" opacity="' + (cur ? 1 : .75) + '"><title>' + w.n + ' Trainings</title></path>'; s += '<text x="' + (x + bwid / 2) + '" y="' + (y - 3) + '" text-anchor="middle" font-size="10" font-weight="700" fill="var(--fg)">' + w.n + '</text>'; }
    if (i % 2 === 1 || cur) s += '<text x="' + (x + bwid / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + (cur ? "diese" : w.st.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })) + '</text>';
  });
  return s + '</svg>';
}
function showTip(clientX) {
  var c = $("#chart"); if (!c || !chartPts.length) return;
  var r = c.getBoundingClientRect(), fx = (clientX - r.left) / r.width, best = chartPts[0];
  chartPts.forEach(function (p) { if (Math.abs(p.x - fx) < Math.abs(best.x - fx)) best = p; });
  var tip = $("#tip");
  tip.innerHTML = esc(fmtDate(best.p.date)) + "<br>" + esc(fmtSet(best.p.set)) + " · 1RM ca. " + num(best.p.y);
  tip.style.left = Math.min(Math.max(best.x * r.width, 70), r.width - 70) + "px";
  tip.style.top = best.y * r.height + "px";
  tip.hidden = false;
}

/* ================= events ================= */
document.addEventListener("click", function (ev) {
  var b = ev.target.closest("button"); if (!b) return;
  if (b.id === "v-train") { view = "train"; render(); window.scrollTo(0, 0); return; }
  if (b.id === "v-hist") { view = "hist"; render(); window.scrollTo(0, 0); return; }
  if (b.dataset.day) { day = b.dataset.day; render(); window.scrollTo(0, 0); return; }
  if (b.dataset.alt) {
    var id = b.dataset.alt; state.alt[id] = !state.alt[id]; save(); render();
    var el = document.getElementById("ex-" + id); if (el) el.scrollIntoView({ block: "nearest" });
    return;
  }
  if (b.dataset.addset || b.dataset.delset) {
    var ex = EX[b.dataset.addset || b.dataset.delset], sid = today() + "_" + day;
    var cs = state.sessions[sid] || (state.sessions[sid] = { id: sid, date: today(), day: day, log: {} });
    var k = variantKey(ex, isAlt(ex)); cs.extra = cs.extra || {};
    if (b.dataset.addset) cs.extra[k] = (cs.extra[k] || 0) + 1;
    else {
      cs.extra[k] = Math.max(0, (cs.extra[k] || 0) - 1);
      var arr = cs.log[k]; var base = slots(ex).length + cs.extra[k];
      if (arr && arr.length > base) arr.length = base;
    }
    save(); render();
    var card = document.getElementById("ex-" + ex.id); if (card) card.scrollIntoView({ block: "nearest" });
    if (b.dataset.addset) { var ins = card && card.querySelectorAll('input[data-f="kg"]'); if (ins && ins.length) ins[ins.length - 1].focus(); }
    return;
  }
  if (b.id === "export") return exportData();
  if (b.id === "sync-connect") return syncConnect();
  if (b.id === "sync-now") return syncRun(true);
  if (b.id === "sync-off") { if (b.dataset.confirm) { sync = {}; saveSync(); render(); toast("Automatische Sicherung getrennt. Die Daten auf GitHub bleiben erhalten."); } else { b.dataset.confirm = "1"; b.textContent = "Wirklich trennen?"; } return; }
  if (b.id === "t90") return startTimer(90);
  if (b.id === "t150") return startTimer(150);
  if (b.id === "tstop") return stopTimer();
});
document.addEventListener("input", function (ev) {
  var t = ev.target;
  if (t.id === "expstart") { if (t.value) { state.experimentStart = t.value; save(); } return; }
  if (t.dataset && t.dataset.cardio) {
    var sidc = today() + "_" + day;
    var cc = state.sessions[sidc] || (state.sessions[sidc] = { id: sidc, date: today(), day: day, log: {} });
    cc.cardio = cc.cardio || {};
    var rv = t.value.trim().replace(",", "."), nv = rv === "" ? null : Number(rv);
    cc.cardio[t.dataset.cardio] = (nv == null || isNaN(nv)) ? null : nv;
    save(); return;
  }
  if (!t.dataset || !t.dataset.ex) return;
  var e = EX[t.dataset.ex], i = +t.dataset.i, f = t.dataset.f;
  var sid = today() + "_" + day;
  var cur = state.sessions[sid] || (state.sessions[sid] = { id: sid, date: today(), day: day, log: {} });
  var key = variantKey(e, isAlt(e));
  var sets = cur.log[key] || (cur.log[key] = []);
  while (sets.length <= i) sets.push({});
  var raw = t.value.trim().replace(",", "."), n = raw === "" ? null : Number(raw);
  sets[i][f] = (n == null || isNaN(n)) ? null : n;
  save();
  // targeted refresh: feedback + back-off suggestion
  var fb = document.getElementById("fb-" + e.id); if (fb) fb.innerHTML = fbHtml(e, sets);
  if (e.back && i === workIdx(e) && f === "kg") {
    var bi = document.getElementById("in-" + e.id + "-" + (i + 1) + "-kg");
    if (bi && sets[i].kg != null) bi.placeholder = num(round05(sets[i].kg * 0.8));
  }
});
document.addEventListener("change", function (ev) {
  if (ev.target.id === "exsel") { histKey = ev.target.value; render(); var c = document.getElementById("exsel"); if (c) c.scrollIntoView({ block: "start" }); }
  if (ev.target.id === "import") importData(ev.target.files && ev.target.files[0]);
  if (ev.target.id === "addex" && ev.target.value) {
    var id = ev.target.value, sid = today() + "_" + day;
    var cs = state.sessions[sid] || (state.sessions[sid] = { id: sid, date: today(), day: day, log: {} });
    cs.added = (cs.added || []).concat([id]); save(); render();
    var card = document.getElementById("ex-" + id); if (card) card.scrollIntoView({ block: "start" });
  }
});
document.addEventListener("keydown", function (ev) {
  if (ev.key !== "Enter" || !ev.target.dataset || !ev.target.dataset.ex) return;
  ev.preventDefault();
  var all = Array.prototype.slice.call(document.querySelectorAll("input[data-ex]")), i = all.indexOf(ev.target);
  if (all[i + 1]) all[i + 1].focus(); else ev.target.blur();
});
document.addEventListener("pointerdown", function (ev) { if (ev.target.closest && ev.target.closest("#chart")) showTip(ev.clientX); else { var t = $("#tip"); if (t) t.hidden = true; } });
document.addEventListener("pointermove", function (ev) { if (ev.target.closest && ev.target.closest("#chart") && ev.pointerType === "mouse") showTip(ev.clientX); });

/* ================= backup ================= */
function exportData() {
  var blob = new Blob([JSON.stringify({ app: "blood-and-guts", version: 2, exported: new Date().toISOString(), data: state }, null, 1)], { type: "application/json" });
  var name = "training-" + today() + ".json";
  try {
    var file = new File([blob], name, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: "Trainingsdaten" }).catch(function () {}); return; }
  } catch (e) {}
  var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function importData(file) {
  if (!file) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      var j = JSON.parse(r.result), d = j.data || j;
      if (!d.sessions) throw new Error("x");
      var n = mergeInto(d);
      save(); render(); toast(n + " Trainings importiert.");
    } catch (e) { toast("Die Datei ist keine Trainingssicherung dieser App."); }
  };
  r.readAsText(file);
}

function mergeInto(d) {
  var n = 0;
  Object.keys(d.sessions || {}).forEach(function (k) {
    var inc = d.sessions[k], cur = state.sessions[k];
    if (!cur) { state.sessions[k] = inc; n++; return; }
    Object.keys(inc.log || {}).forEach(function (key) {
      var a = cur.log[key] || [], b = inc.log[key] || [];
      if (b.filter(filled).length > a.filter(filled).length) cur.log[key] = b;
    });
    n++;
  });
  if (d.alt) Object.keys(d.alt).forEach(function (k) { if (!(k in state.alt)) state.alt[k] = d.alt[k]; });
  return n;
}

/* ================= automatic backup to a private GitHub repository ================= */
// Config lives under its own key so the token never ends up in an exported file.
var SYNC_KEY = "bg.sync", FILE = "training-data.json";
var sync = (function () { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || "{}") || {}; } catch (e) { return {}; } })();
function saveSync() { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch (e) {} }
var syncTimer = null, syncing = false, syncDirty = false, syncErr = "";
function b64enc(str) { return btoa(unescape(encodeURIComponent(str))); }
function b64dec(str) { return decodeURIComponent(escape(atob(str.replace(/\s/g, "")))); }
function gh(path, opt) {
  opt = opt || {};
  var headers = { "Authorization": "Bearer " + sync.token, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (opt.body) headers["Content-Type"] = "application/json";
  return fetch("https://api.github.com/repos/" + sync.repo + path, { method: opt.method || "GET", headers: headers, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: "no-store", keepalive: !!opt.keepalive });
}
function ghError(status) {
  if (status === 401) return "Token ungültig oder abgelaufen. Neuen Token erstellen und erneut verbinden.";
  if (status === 403) return "Der Token darf nicht schreiben. Beim Token „Contents: Read and write“ erlauben.";
  if (status === 404) return "Repository nicht gefunden, oder der Token hat keinen Zugriff darauf.";
  return "GitHub antwortet mit Fehler " + status + ".";
}
function pull() {
  return gh("/contents/" + FILE).then(function (r) {
    if (r.status === 404) return { sha: null, data: null };
    if (!r.ok) throw { status: r.status };
    return r.json().then(function (j) { var parsed = JSON.parse(b64dec(j.content || "")); return { sha: j.sha, data: parsed.data || parsed }; });
  });
}
function push(retry, keepalive) {
  var payload = JSON.stringify({ app: "blood-and-guts", version: 2, exported: new Date().toISOString(), data: state });
  var body = { message: "Sicherung " + new Date().toLocaleString("de-DE"), content: b64enc(payload) };
  if (sync.sha) body.sha = sync.sha;
  return gh("/contents/" + FILE, { method: "PUT", body: body, keepalive: keepalive }).then(function (r) {
    if ((r.status === 409 || r.status === 422) && !retry) {
      // someone else (another device) wrote in between: merge and try again
      return pull().then(function (rem) { if (rem.data) { mergeInto(rem.data); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} } sync.sha = rem.sha; return push(true); });
    }
    if (!r.ok) throw { status: r.status };
    return r.json().then(function (j) { sync.sha = j.content && j.content.sha; sync.last = Date.now(); saveSync(); });
  });
}
function scheduleSync() {
  if (!sync.repo || !sync.token) return;
  syncDirty = true; clearTimeout(syncTimer);
  syncTimer = setTimeout(function () { syncRun(false); }, 20000);
}
function syncRun(manual, keepalive) {
  if (!sync.repo || !sync.token) return Promise.resolve();
  if (syncing) { syncDirty = true; return Promise.resolve(); }
  clearTimeout(syncTimer); syncing = true; syncDirty = false; setStatus("Sichert …");
  return push(false, keepalive).then(function () {
    syncErr = ""; setStatus("Gesichert " + new Date(sync.last).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }));
    if (manual) toast("Auf GitHub gesichert.");
  }, function (e) {
    syncDirty = true;
    syncErr = e && e.status ? ghError(e.status) : "Kein Netz. Wird automatisch nachgeholt.";
    setStatus(e && e.status ? "Sicherung fehlgeschlagen" : "Offline, Sicherung offen");
    if (manual) toast(syncErr);
  }).then(function () {
    syncing = false;
    if (view === "hist" && !(document.activeElement && /^sync-/.test(document.activeElement.id || ""))) { var c = document.getElementById("sync-box"); if (c) c.outerHTML = syncHtml(); }
    if (syncDirty && !syncErr) scheduleSync();
  });
}
function syncConnect() {
  var repo = ($("#sync-repo").value || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
  var token = ($("#sync-token").value || "").trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return toast("Repository bitte als name/repo angeben, z. B. tobzwil89/training-daten.");
  if (!token) return toast("Bitte den Token einfügen.");
  var prev = sync; sync = { repo: repo, token: token };
  setStatus("Verbinde …");
  gh("").then(function (r) {
    if (!r.ok) throw { status: r.status };
    return r.json();
  }).then(function (info) {
    if (!info.private) throw { msg: "Das Repository ist öffentlich. Für deine Trainingsdaten bitte ein privates Repository nehmen." };
    return pull();
  }).then(function (rem) {
    sync.sha = rem.sha;
    var n = rem.data ? mergeInto(rem.data) : 0;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    saveSync();
    return push(false).then(function () { return n; });
  }).then(function (n) {
    syncErr = ""; render();
    setStatus("Gesichert " + new Date(sync.last).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }));
    toast(n ? "Verbunden. " + n + " Trainings von GitHub übernommen." : "Verbunden. Ab jetzt wird automatisch gesichert.");
  }).catch(function (e) {
    sync = prev; saveSync();
    toast(e && e.msg ? e.msg : e && e.status ? ghError(e.status) : "Keine Verbindung zu GitHub. Bist du online?");
    setStatus("Gespeichert");
  });
}
function syncHtml() {
  var inputStyle = 'style="width:100%;font:500 .95rem var(--font);padding:10px 11px;border:1px solid var(--line);border-radius:8px;background:var(--field);color:var(--fg)"';
  if (sync.repo) {
    var when = sync.last ? new Date(sync.last).toLocaleString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "noch nie";
    return '<div id="sync-box" style="display:flex;flex-direction:column;gap:8px">' +
      '<p class="feedback ' + (syncErr ? "bad" : "good") + '">' + (syncErr ? esc(syncErr) : "Automatische Sicherung aktiv. Letzte Sicherung: " + esc(when)) + '</p>' +
      '<p class="hint">Repository: ' + esc(sync.repo) + '. Gesichert wird 20 Sekunden nach deiner letzten Eingabe und beim Schließen der App.</p>' +
      '<div class="btnrow"><button type="button" class="btn" id="sync-now">Jetzt sichern</button><button type="button" class="btn" id="sync-off">Trennen</button></div></div>';
  }
  return '<div id="sync-box" style="display:flex;flex-direction:column;gap:8px">' +
    '<p><b>Automatisch auf GitHub sichern</b></p>' +
    '<p class="hint">Einmal einrichten, danach läuft es von selbst. Die Daten landen in einem privaten Repository, das nur du sehen kannst. Auf einem neuen Handy verbindest du einfach wieder und alles ist zurück.</p>' +
    '<label class="hint" for="sync-repo">Privates Repository (name/repo)</label><input id="sync-repo" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="tobzwil89/training-daten" ' + inputStyle + '>' +
    '<label class="hint" for="sync-token">Zugangstoken</label><input id="sync-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" ' + inputStyle + '>' +
    '<div class="btnrow"><button type="button" class="btn primary" id="sync-connect">Verbinden</button></div></div>';
}
document.addEventListener("visibilitychange", function () { if (document.hidden && syncDirty) syncRun(false, true); });
window.addEventListener("online", function () { if (syncDirty) syncRun(false); });

/* ================= timer ================= */
var tEnd = 0, tInt = null, wake = null;
function startTimer(sec) {
  tEnd = Date.now() + sec * 1000; $("#timer").classList.remove("ding"); $("#tstop").hidden = false;
  clearInterval(tInt); tick(); tInt = setInterval(tick, 250);
  try { if (navigator.wakeLock && !wake) navigator.wakeLock.request("screen").then(function (w) { wake = w; w.addEventListener("release", function () { wake = null; }); }).catch(function () {}); } catch (e) {}
}
function tick() {
  var left = Math.max(0, Math.round((tEnd - Date.now()) / 1000));
  $("#clock").textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
  if (left === 0) { clearInterval(tInt); $("#timer").classList.add("ding"); $("#clock").textContent = "Los!"; try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} }
}
function stopTimer() { clearInterval(tInt); $("#clock").textContent = "Pause"; $("#tstop").hidden = true; $("#timer").classList.remove("ding"); }
document.addEventListener("visibilitychange", function () { if (!document.hidden && tEnd > Date.now()) tick(); });

/* ================= misc ================= */
function setStatus(t) { var s = $("#status"); if (s) s.textContent = t; }
var toastT = null;
function toast(t) { var el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 2800); }

// day rollover while the app stays open
var lastDay = today();
setInterval(function () { if (today() !== lastDay) { lastDay = today(); if (view === "train" && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ex)) { day = nextDay(); render(); } } }, 60000);

save(); render();
if (sync.repo && sync.token) {
  pull().then(function (rem) {
    if (!rem.data) return syncRun(false);
    var before = JSON.stringify(state.sessions);
    mergeInto(rem.data); sync.sha = rem.sha; saveSync();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    if (JSON.stringify(state.sessions) !== before && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ex)) render();
    if (JSON.stringify(rem.data.sessions) !== JSON.stringify(state.sessions)) return syncRun(false);
    setStatus("Gesichert");
  }).catch(function () { setStatus("Offline, Sicherung offen"); syncDirty = true; });
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});
})();
