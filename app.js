// ---- Armazenamento seguro (cai para memória se o navegador bloquear) ----
function safeStore(name) {
  try { const s = window[name]; s.setItem("__t", "1"); s.removeItem("__t");
    return { getItem: k => s.getItem(k), setItem: (k, v) => s.setItem(k, v), removeItem: k => s.removeItem(k), keys: () => Object.keys(s) };
  } catch { const m = {};
    return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, keys: () => Object.keys(m) }; }
}
const LS = safeStore("localStorage"), SS = safeStore("sessionStorage");
const lsKeys = () => LS.keys();

// ---- Janelas próprias (alert/confirm/download são bloqueados na hospedagem) ----
let dlgDone = null;
function openDlg({ title = "", msg = "", text = "", ro = false, file = false, copy = false, ok = "OK", cancel = false }) {
  const q = id => document.getElementById(id);
  q("dlgTitle").textContent = title; q("dlgMsg").textContent = msg;
  const ta = q("dlgText"); ta.hidden = !(ro || file || text); ta.value = text; ta.readOnly = ro; ta.placeholder = "Cole aqui...";
  q("dlgFileWrap").hidden = !file; q("dlgCopy").hidden = !copy; q("dlgCancel").hidden = !cancel;
  q("dlgOk").textContent = ok; q("dlg").hidden = false;
  if (!ta.hidden) { ta.focus(); if (ro) ta.select(); }
  return new Promise(res => { dlgDone = ok2 => { q("dlg").hidden = true; res({ ok: ok2, text: ta.value }); }; });
}
const uiConfirm = msg => openDlg({ title: "Confirmar", msg, ok: "Sim", cancel: true }).then(r => r.ok);
const uiAlert = msg => openDlg({ title: "Aviso", msg });
document.getElementById("dlgOk").onclick = () => dlgDone && dlgDone(true);
document.getElementById("dlgCancel").onclick = () => dlgDone && dlgDone(false);
document.getElementById("dlgCopy").onclick = async () => {
  const ta = document.getElementById("dlgText"); ta.select();
  try { await navigator.clipboard.writeText(ta.value); document.getElementById("dlgCopy").textContent = "Copiado ✓"; }
  catch { document.getElementById("dlgCopy").textContent = "Selecione e copie (Ctrl+C)"; }
};
document.getElementById("dlgFile").onchange = async e => {
  const f = e.target.files[0]; if (f) document.getElementById("dlgText").value = await f.text(); e.target.value = "";
};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const KEY = id => "ficha:" + id;
let current = null, state = null, timer, hist = [];

// ---- Dados de Ordem Paranormal ----
const ATTR = { agi: "AGI", for: "FOR", int: "INT", pre: "PRE", vig: "VIG" };
const ATTR_NOME = { agi: "Agilidade", for: "Força", int: "Intelecto", pre: "Presença", vig: "Vigor" };
const PERICIAS = [ // [nome, atributo, somente treinada]
  ["Acrobacia","agi"],["Adestramento","pre",1],["Artes","pre",1],["Atletismo","for"],["Atualidades","int"],
  ["Ciências","int",1],["Crime","agi",1],["Diplomacia","pre"],["Enganação","pre"],["Fortitude","vig"],
  ["Furtividade","agi"],["Iniciativa","agi"],["Intimidação","pre"],["Intuição","pre"],["Investigação","int"],
  ["Luta","for"],["Medicina","int",1],["Ocultismo","int",1],["Percepção","pre"],["Pilotagem","agi",1],
  ["Pontaria","agi"],["Profissão","int",1],["Reflexos","agi"],["Religião","pre",1],["Sobrevivência","int"],
  ["Tática","int",1],["Tecnologia","int",1],["Vontade","pre"]
];
const TREINOS = [0, 5, 10, 15];
// Tabela de classes: [valor inicial (NEX 5%), ganho por novo NEX]. PV soma Vigor e PE soma Presença em cada parcela.
const CLASSES = {
  Combatente:   { pv: [20, 4], pe: [2, 2], san: [12, 3] },
  Especialista: { pv: [16, 3], pe: [3, 3], san: [16, 4] },
  Ocultista:    { pv: [12, 2], pe: [4, 4], san: [20, 5] }
};
// NEX 5% = 0 avanços; 10% = 1 ... 95% = 18; 99% = 19
const nexAvancos = nex => nex >= 99 ? 19 : Math.max(0, Math.floor(((nex || 0) - 5) / 5));
const TREINO_NOME = ["Destreinado", "Treinado (+5)", "Veterano (+10)", "Expert (+15)"];
// Cartões de texto livre: [campo, placeholder, tipo]
const LISTAS = {
  itens: [["n", "Nome do item"], ["e", "Espaços", "narrow"], ["d", "Descrição, quantidade, anotações...", "area"]],
  habs: [["n", "Nome da habilidade / ritual"], ["c", "Custo (PE, SAN...)", "narrow"], ["d", "Efeito, alcance, duração, descrição...", "area"]]
};
const RUNAS_PADRAO = "ᛟ ᛉ ☉ ᛞ ☽ ᚦ ✶ ᛇ ♄ ᚨ ᛜ ☿ ᛃ ♆ ᚱ ⛧ ᛗ ☍ ᛊ ᚲ ♃ ᛒ";
const defaultObjs = () => [
  { t: "img", src: "img/star.png", x: 12, y: 80, w: 24 },
  { t: "txt", txt: "♠♥\n♣♦", x: 86, y: 80, w: 17 }
];
// converte fichas antigas (listas em formato de linha) para cartões
function migrate(s) {
  s.itens = (s.itens || []).map(r => Array.isArray(r) ? { n: r[0] || "", e: r[1] || "", d: "" } : r);
  s.habs = (s.habs || []).map(r => Array.isArray(r) ? { n: r[0] || "", c: "", d: r[1] || "" } : r);
  return s;
}
const defaultSkills = () => [
  ...PERICIAS.map(([n, at, tr]) => ({ n, at, t: 0, o: 0, tr })),
  { n: "Sorte", at: "", t: 0, o: 0, c: 1 }
];

// ---- Configuração geral (personalização) ----
const DEF_COR = "#a3121f";
let cfg = Object.assign({ cor: "", dim: 45, bg: {}, txt: {}, star: "", agentes: null },
  JSON.parse(LS.getItem("config") || "{}"));
const roster = () => cfg.agentes || AGENTES;
const corGeral = () => cfg.cor || DEF_COR;
let cfgWarned = false;
function saveCfg() {
  try { LS.setItem("config", JSON.stringify(cfg)); }
  catch { if (!cfgWarned) { cfgWarned = true; uiAlert("Armazenamento cheio: use imagens menores ou remova alguma."); } }
}
// Lê uma imagem, reduz e devolve dataURL (webp mantém a transparência)
function readImage(file, max = 900, q = .85) {
  return new Promise(res => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        let u = c.toDataURL("image/webp", q);
        if (!u.startsWith("data:image/webp")) u = c.toDataURL("image/png");
        res(u);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

// ---- Mural ----
function buildMural() {
  const grid = $("#hexgrid"); grid.innerHTML = "";
  const list = roster(), sizes = list.length <= 8 ? [2, 3] : [3, 4];
  for (let i = 0, r = 0; i < list.length; r++) {
    const n = sizes[r % 2], row = document.createElement("div");
    row.className = "hexrow";
    list.slice(i, i + n).forEach(a => {
      const el = document.createElement("a");
      el.className = "hex"; el.href = "#ficha-" + a.id;
      el.innerHTML = `<img src="${a.img}" alt=""><span></span>`;
      row.appendChild(el);
    });
    grid.appendChild(row); i += n;
  }
  refreshNames();
}

function savedOf(id) { return JSON.parse(LS.getItem(KEY(id)) || "null"); }
function refreshNames() {
  const list = roster();
  $$(".hex").forEach((el, i) => {
    const a = list[i], s = savedOf(a.id);
    const n = (s && s.nome) || (a.base && a.base.nome) || a.nome;
    el.title = n; $("span", el).textContent = n; $("img", el).alt = n;
  });
}

// ---- Senha das fichas (a senha é o nome do personagem) ----
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const unlockedIds = () => JSON.parse(SS.getItem("unlocked") || "[]");
function senhasDe(a) {
  const s = savedOf(a.id);
  const nomes = [a.nome, a.base && a.base.nome, s && s.nome].filter(Boolean).map(norm);
  return [...new Set(nomes.flatMap(n => [n, n.split(/\s+/)[0]]))];
}
let gateAgent = null;
function showGate(a) {
  gateAgent = a;
  $("#gateName").textContent = a.nome;
  $("#gateErr").textContent = ""; $("#gatePass").value = "";
  $("#gate").hidden = false; setTimeout(() => $("#gatePass").focus(), 50);
}
$("#gateForm").onsubmit = e => {
  e.preventDefault();
  if (!senhasDe(gateAgent).includes(norm($("#gatePass").value))) {
    $("#gateErr").textContent = "Senha incorreta."; $("#gatePass").select(); return;
  }
  SS.setItem("unlocked", JSON.stringify([...unlockedIds(), gateAgent.id]));
  route();
};
$("#gateCancel").onclick = () => { $("#gate").hidden = true; location.hash = "#mural"; };

// ---- Rotas ----
function route() {
  const h = location.hash.slice(1) || "home";
  const page = h.startsWith("ficha-") ? "ficha" : h, arg = h.startsWith("ficha-") ? h.slice(6) : "";
  let id = document.getElementById(page) && document.getElementById(page).classList.contains("screen") ? page : "home";
  $("#gate").hidden = true;
  if (id === "ficha") {
    const a = roster().find(x => x.id === arg);
    if (a && !unlockedIds().includes(a.id)) { showGate(a); id = "mural"; }
  }
  $$(".screen").forEach(s => s.classList.toggle("active", s.id === id));
  if (id === "ficha") openSheet(arg);
  if (id === "quadro" && window.renderBoard) renderBoard();
  if (id === "documentos") $("#docsText").value = LS.getItem("docs") || "";
  if (id === "mural") refreshNames();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---- Ficha ----
const blank = a => Object.assign({
  nome: a.nome, jogador: "", origem: "", classe: "", trilha: "", nex: 5,
  agi: 1, for: 1, int: 1, pre: 1, vig: 1,
  pv: 10, pvMax: 10, san: 10, sanMax: 10, pe: 5, peMax: 5,
  defesa: null, dt: 10, peTurno: null, auto: true, pvExtra: 0, peExtra: 0, sanExtra: 0, protecao: "", resist: "", cargaMax: 5,
  aparencia: "", personalidade: "", objetivo: "", historico: "", notas: "",
  cor: null, img: "", runas: RUNAS_PADRAO, anel: true, gira: true, objs: defaultObjs(),
  skills: defaultSkills(), armas: [], habs: [], itens: []
}, JSON.parse(JSON.stringify(a.base || {})));

function openSheet(id) {
  const a = roster().find(x => x.id === id);
  if (!a) { location.hash = "#mural"; return; }
  current = a;
  state = migrate(Object.assign(blank(a), savedOf(id) || {}));
  if (!state.moldura) state.moldura = a.corpo ? "livre" : "hex";
  applyAuto();
  fill();
}
const corAtual = () => (state && state.cor) || corGeral();
function fill() {
  $$("[data-k]", $("#sheet")).forEach(i => {
    if (i.type === "checkbox") i.checked = !!state[i.dataset.k]; else i.value = state[i.dataset.k] ?? "";
  });
  $('[data-k="cor"]').value = corAtual();
  Object.keys(LISTAS).forEach(renderList);
  renderSkills(); renderArmas(); renderPortrait(); renderDecor(); renderDerived();
}

let warned = false;
function save() {
  try { LS.setItem(KEY(current.id), JSON.stringify(state)); }
  catch { if (!warned) { warned = true; uiAlert("Não foi possível salvar (armazenamento cheio). Use uma imagem menor."); } return; }
  const s = $("#saved"); s.textContent = "Salvo ✓";
  clearTimeout(timer); timer = setTimeout(() => s.textContent = "", 1500);
}

const autoDef = () => 10 + (state.agi || 0);
const autoPeT = () => Math.floor((state.nex || 0) / 5);

$("#sheet").addEventListener("input", e => {
  const k = e.target.dataset.k;
  if (!k) return;
  const v = e.target.value;
  if (k === "defesa" || k === "peTurno") state[k] = v === "" ? null : Number(v);
  else if (e.target.type === "checkbox") state[k] = e.target.checked;
  else state[k] = e.target.type === "number" ? Number(v) : v;
  if (k === "runas" || k === "anel" || k === "gira") renderRing();
  if (["nex", "classe", "vig", "pre", "auto", "pvExtra", "peExtra", "sanExtra"].includes(k)) { applyAuto(); syncBars(); }
  if (k === "agi" || k === "for" || k === "int" || k === "pre" || k === "vig") renderSkills();
  renderDerived(k); save();
});
$$("[data-auto]").forEach(b => b.onclick = () => { state[b.dataset.auto] = null; renderDerived(); save(); });

// Calcula PV/PE/SAN máximos pela classe e NEX; o valor atual acompanha o ganho
function calcMax() {
  const c = CLASSES[state.classe]; if (!c) return null;
  const n = nexAvancos(state.nex), vig = state.vig || 0, pre = state.pre || 0;
  return {
    pv: c.pv[0] + vig + n * (c.pv[1] + vig) + (state.pvExtra || 0),
    pe: c.pe[0] + pre + n * (c.pe[1] + pre) + (state.peExtra || 0),
    san: c.san[0] + n * c.san[1] + (state.sanExtra || 0)
  };
}
function applyAuto() {
  if (state.auto === false) return;
  const m = calcMax(); if (!m) return;
  ["pv", "pe", "san"].forEach(k => {
    const old = state[k + "Max"] || 0, novo = m[k]; if (old === novo) return;
    state[k + "Max"] = novo;
    state[k] = Math.max(0, Math.min(novo, novo > old ? (state[k] || 0) + (novo - old) : (state[k] || 0)));
  });
}
function syncBars() {
  ["pv", "pvMax", "pe", "peMax", "san", "sanMax"].forEach(k => { const el = $(`[data-k="${k}"]`); if (el) el.value = state[k]; });
}
function renderDerived(editing) {
  const travado = state.auto !== false && !!CLASSES[state.classe];
  ["pvMax", "peMax", "sanMax"].forEach(k => { const el = $(`[data-k="${k}"]`); el.readOnly = travado; el.title = travado ? "Automático (classe + NEX). Desmarque o cálculo para editar." : ""; });
  $("#autoHint").textContent = !CLASSES[state.classe] ? "Escolha uma classe para calcular PV, PE e SAN automaticamente."
    : travado ? `${state.classe}, NEX ${state.nex || 0}% (${nexAvancos(state.nex)} avanços): o máximo sobe sozinho com o NEX, o Vigor e a Presença.` : "Cálculo automático desligado: edite os máximos à mão.";
  if (state.defesa == null && editing !== "defesa") $('[data-k="defesa"]').value = autoDef();
  if (state.peTurno == null && editing !== "peTurno") $('[data-k="peTurno"]').value = autoPeT();
  $$(".auto").forEach(b => b.classList.toggle("manual", state[b.dataset.auto] != null));
  const uso = state.itens.reduce((t, r) => t + (parseFloat(String(r.e ?? "").replace(",", ".")) || 0), 0);
  const el = $("#cargaUso"); el.textContent = uso;
  el.parentElement.classList.toggle("over", uso > state.cargaMax);
  renderRes();
  $("#ficha").style.setProperty("--acc", corAtual());
}

// ---- PV / PE / SAN em blocos ----
function renderRes() {
  ["pv", "pe", "san"].forEach(k => {
    const box = $(`.res[data-res="${k}"] .blocks`);
    const max = Math.max(0, Math.min(300, state[k + "Max"] || 0));
    box.innerHTML = "";
    for (let i = 0; i < max; i++) {
      const b = document.createElement("i");
      if (i < state[k]) b.className = "on";
      b.onclick = () => { state[k] = state[k] === i + 1 ? i : i + 1; $(`[data-k="${k}"]`).value = state[k]; renderRes(); save(); };
      box.appendChild(b);
    }
  });
}
$$(".res .rh button").forEach(btn => btn.addEventListener("click", () => {
  const k = btn.closest(".res").dataset.res;
  state[k] = (state[k] || 0) + Number(btn.dataset.d);
  $(`[data-k="${k}"]`).value = state[k]; renderRes(); save();
}));

// ---- Perícias ----
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function renderSkills() {
  const box = $("#skills"); box.innerHTML = "";
  state.skills.forEach((p, i) => {
    const d = document.createElement("div");
    const lvl = Math.max(0, TREINOS.indexOf(p.t));
    d.className = "sk t" + lvl;
    d.innerHTML = `${p.c ? `<input class="sn" value="${esc(p.n)}" placeholder="Nome">` : `<button class="sn" title="${TREINO_NOME[lvl]}${p.tr ? " · só treinada" : ""}">${esc(p.n)}</button>`}
      <input class="so" type="number" title="Outros bônus" value="${p.o || 0}">
      <b class="sb">+${p.t + (p.o || 0)}</b>
      <button class="dice" title="Rolar">🎲</button>
      <select class="sa" title="Atributo"><option value="">—</option>${Object.keys(ATTR).map(k => `<option value="${k}"${k === p.at ? " selected" : ""}>${ATTR[k]}</option>`).join("")}</select>
      ${p.c ? `<button class="mini x" title="Remover">✕</button>` : ""}`;
    const sn = $(".sn", d);
    if (p.c) sn.oninput = () => { p.n = sn.value; save(); };
    else sn.onclick = () => { p.t = TREINOS[(lvl + 1) % 4]; renderSkills(); save(); };
    $(".so", d).oninput = e => { p.o = Number(e.target.value); $(".sb", d).textContent = "+" + (p.t + (p.o || 0)); save(); };
    $(".sa", d).onchange = e => { p.at = e.target.value; save(); };
    $(".dice", d).onclick = () => roll(p.n, p.at ? (state[p.at] || 0) : 1, p.t + (p.o || 0));
    if (p.c) $(".x", d).onclick = () => { state.skills.splice(i, 1); renderSkills(); save(); };
    box.appendChild(d);
  });
}
$("#addSkill").onclick = () => { state.skills.push({ n: "", at: "", t: 0, o: 0, c: 1 }); renderSkills(); save(); };
$$("[data-roll]").forEach(b => b.onclick = () => roll(ATTR_NOME[b.dataset.roll], state[b.dataset.roll] || 0, 0));

// Rolagem: atributo = nº de d20 (pega o maior); atributo 0 = 2d20 (pega o menor)
function roll(nome, attr, bonus) {
  const n = attr <= 0 ? 2 : attr;
  const dice = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 20));
  const pick = attr <= 0 ? Math.min(...dice) : Math.max(...dice);
  const total = pick + bonus;
  const cls = pick === 20 ? "crit" : pick === 1 ? "fail" : "";
  const html = `<b>${esc(nome)}</b> [${dice.join(", ")}] → ${pick}${bonus ? (bonus > 0 ? " + " : " − ") + Math.abs(bonus) : ""} = <span class="total ${cls}">${total}</span>`;
  $("#rollOut").innerHTML = html;
  hist.unshift(`${nome}: ${total}`); diceLog(nome, total); hist = hist.slice(0, 6);
  $("#rollHist").textContent = hist.slice(1).join("  ·  ");
}

// ---- Armas ----
const ARMA_CAMPOS = [["d", "Dano"], ["c", "Crít."], ["a", "Alc."], ["e", "Esp."]];
function renderArmas() {
  const box = $("#armas"); box.innerHTML = "";
  state.armas.forEach((w, i) => {
    const d = document.createElement("div"); d.className = "arma";
    d.innerHTML = `<div class="ah"><input class="an" placeholder="Arma" value="${esc(w.n)}"><span class="ab"><input type="number" value="${w.b ?? ""}" title="Bônus de ataque">b</span><button class="dice" title="Rolar ataque">🎲</button><button class="mini x" title="Remover">✕</button></div>
      <div class="af">${ARMA_CAMPOS.map(([k, l]) => `<label>${l}<input data-w="${k}" value="${esc(w[k])}"></label>`).join("")}</div>`;
    $(".an", d).oninput = e => { w.n = e.target.value; save(); };
    $(".ab input", d).oninput = e => { w.b = e.target.value === "" ? "" : Number(e.target.value); save(); };
    $$("[data-w]", d).forEach(inp => inp.oninput = () => { w[inp.dataset.w] = inp.value; save(); });
    $(".dice", d).onclick = () => {
      const sk = state.skills.find(s => s.n === "Pontaria");
      roll("Ataque: " + (w.n || "arma"), sk && sk.at ? (state[sk.at] || 0) : 1, Number(w.b) || 0);
    };
    $(".x", d).onclick = () => { state.armas.splice(i, 1); renderArmas(); save(); };
    box.appendChild(d);
  });
}
$("#addArma").onclick = () => { state.armas.push({ n: "", b: "", d: "", c: "", a: "", e: "" }); renderArmas(); save(); };

// ---- Cartões de texto livre (itens / habilidades) ----
function renderList(type) {
  const box = $("#" + type); box.innerHTML = "";
  const cols = LISTAS[type];
  state[type].forEach((row, i) => {
    const d = document.createElement("div"); d.className = "citem" + (row.o ? " closed" : "");
    const head = document.createElement("div"); head.className = "ch";
    const tog = document.createElement("button"); tog.className = "mini tog"; tog.title = "Recolher / expandir"; tog.textContent = row.o ? "▸" : "▾";
    tog.onclick = () => { row.o = !row.o; d.classList.toggle("closed", row.o); tog.textContent = row.o ? "▸" : "▾"; save(); };
    head.appendChild(tog);
    cols.forEach(([k, ph, kind]) => {
      if (kind === "area") return;
      const inp = document.createElement("input");
      inp.placeholder = ph; inp.value = row[k] ?? ""; inp.className = kind || "grow";
      inp.oninput = () => { row[k] = inp.value; renderDerived(); save(); };
      head.appendChild(inp);
    });
    const rm = document.createElement("button"); rm.className = "mini"; rm.textContent = "✕"; rm.title = "Remover";
    rm.onclick = () => { state[type].splice(i, 1); renderList(type); renderDerived(); save(); };
    head.appendChild(rm); d.appendChild(head);
    cols.filter(c => c[2] === "area").forEach(([k, ph]) => {
      const ta = document.createElement("textarea");
      ta.placeholder = ph; ta.value = row[k] ?? "";
      const fit = () => { ta.style.height = "auto"; ta.style.height = Math.max(64, ta.scrollHeight + 2) + "px"; };
      ta.oninput = () => { row[k] = ta.value; fit(); save(); };
      d.appendChild(ta); requestAnimationFrame(fit);
    });
    box.appendChild(d);
  });
}
$$("[data-add]").forEach(b => b.onclick = () => {
  const t = b.dataset.add; state[t].push({});
  renderList(t); save();
  const last = $("#" + t).lastElementChild; if (last) $("input", last).focus();
});

// ---- Decoração: runas e objetos ----
function renderRing() {
  $("#runePath").textContent = state.runas || "";
  const ring = $(".ring");
  ring.style.display = state.anel === false ? "none" : "";
  ring.style.animationPlayState = state.gira === false ? "paused" : "running";
}
function renderDecor() {
  renderRing();
  $("#ficha").classList.toggle("deco-on", $(".deco-ed").open);
  const box = $("#objs"), list = $("#objList"); box.innerHTML = ""; list.innerHTML = "";
  state.objs.forEach((o, i) => {
    const el = document.createElement("div");
    el.className = "obj " + o.t; el.style.left = o.x + "%"; el.style.top = o.y + "%";
    if (o.t === "img") { el.style.width = o.w + "%"; el.innerHTML = `<img src="${esc(o.src)}" alt="" draggable="false">`; }
    else { el.style.fontSize = (o.w * .43) + "cqw"; el.textContent = o.txt; }
    // arrastar
    el.onpointerdown = ev => {
      if (!$(".deco-ed").open) return;
      ev.preventDefault(); el.setPointerCapture(ev.pointerId); el.classList.add("drag");
      const r = $(".sigil").getBoundingClientRect();
      el.onpointermove = m => {
        o.x = Math.max(0, Math.min(100, ((m.clientX - r.left) / r.width) * 100));
        o.y = Math.max(0, Math.min(100, ((m.clientY - r.top) / r.height) * 100));
        el.style.left = o.x + "%"; el.style.top = o.y + "%";
      };
      el.onpointerup = () => { el.onpointermove = el.onpointerup = null; el.classList.remove("drag"); save(); };
    };
    box.appendChild(el);
    // linha de edição
    const row = document.createElement("div"); row.className = "orow";
    row.innerHTML = `${o.t === "img" ? `<img src="${esc(o.src)}" alt="">` : `<input class="otxt" value="${esc(o.txt).replace(/\n/g, " ")}" title="Texto (use ⏎ para quebrar a linha)">`}
      <input type="range" min="6" max="60" value="${o.w}" title="Tamanho"><button class="mini" title="Remover">✕</button>`;
    const tx = $(".otxt", row);
    if (tx) tx.oninput = () => { o.txt = tx.value; el.textContent = o.txt; save(); };
    $("input[type=range]", row).oninput = e => {
      o.w = Number(e.target.value);
      if (o.t === "img") el.style.width = o.w + "%"; else el.style.fontSize = (o.w * .43) + "cqw"; save();
    };
    $("button", row).onclick = () => { state.objs.splice(i, 1); renderDecor(); save(); };
    list.appendChild(row);
  });
}
$(".deco-ed").addEventListener("toggle", () => $("#ficha").classList.toggle("deco-on", $(".deco-ed").open));
$("#addObjTxt").onclick = () => { state.objs.push({ t: "txt", txt: "✶", x: 50, y: 50, w: 12 }); renderDecor(); save(); };
async function addObjImages(files, x = 50, y = 50) {
  const imgs = [...files].filter(f => f.type.startsWith("image/"));
  for (let i = 0; i < imgs.length; i++)
    state.objs.push({ t: "img", src: await readImage(imgs[i], 500), x: Math.min(95, x + i * 6), y: Math.min(95, y + i * 6), w: 22 });
  renderDecor(); save();
}
$("#objFile").onchange = async e => { await addObjImages(e.target.files); e.target.value = ""; };
// arrastar arquivos de imagem direto para cima da arte
const sig = $(".sigil");
sig.addEventListener("dragover", e => { if ($(".deco-ed").open && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); sig.classList.add("dropping"); } });
sig.addEventListener("dragleave", () => sig.classList.remove("dropping"));
sig.addEventListener("drop", e => {
  e.preventDefault(); sig.classList.remove("dropping");
  if (!$(".deco-ed").open) return;
  const r = sig.getBoundingClientRect();
  addObjImages(e.dataTransfer.files, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
});
$("#objReset").onclick = async () => {
  if (!await uiConfirm("Restaurar runas e objetos decorativos ao padrão?")) return;
  Object.assign(state, { runas: RUNAS_PADRAO, anel: true, gira: true, objs: defaultObjs() });
  $$("[data-k=runas],[data-k=anel],[data-k=gira]").forEach(i => i.type === "checkbox" ? i.checked = true : i.value = state[i.dataset.k]);
  renderDecor(); save();
};
// ---- Retrato ----
function renderPortrait() {
  $("#fPortrait").src = state.img || (state.moldura === "livre" && current.corpo) || current.img;
  $("#figure").dataset.mode = state.moldura;
}
$('[data-k="moldura"]').addEventListener("change", renderPortrait);
$("#imgFile").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  state.img = await readImage(f, 900);
  e.target.value = ""; renderPortrait(); save();
};
$("#imgReset").onclick = () => { state.img = ""; renderPortrait(); save(); };
$("#corGeral").onclick = () => { state.cor = null; $('[data-k="cor"]').value = corAtual(); renderDerived(); save(); };

// ---- Exportar / importar / limpar ----
$("#exportBtn").onclick = () => openDlg({ title: "Exportar ficha", msg: "Copie o texto abaixo e guarde onde quiser. Para restaurar, use Importar ficha e cole de volta.", text: JSON.stringify(state), ro: true, copy: true, ok: "Fechar" });
$("#importBtn").onclick = async () => {
  const r = await openDlg({ title: "Importar ficha", msg: "Cole o texto exportado (ou escolha o arquivo). Isto substitui a ficha atual.", text: "", file: true, ok: "Importar", cancel: true });
  if (!r.ok) return;
  try { state = migrate(Object.assign(blank(current), JSON.parse(r.text))); save(); fill(); }
  catch { uiAlert("Texto inválido."); }
};
$("#resetBtn").onclick = async () => {
  if (!await uiConfirm("Apagar todos os dados desta ficha?")) return;
  LS.removeItem(KEY(current.id)); openSheet(current.id);
};
// Documentos
$("#docsText").addEventListener("input", e => LS.setItem("docs", e.target.value));

// ======== Personalização (botão Editar) ========
const BG_TELAS = [["home", "Tela inicial", "#home"], ["mural", "Mural dos agentes", "#mural"],
  ["documentos", "Documentos", "#documentos"], ["ficha", "Fichas", "#ficha"]];
const TXT_PADRAO = { iniciar: "Iniciar", documentos: "Documentos", mural: "Mural dos Agentes" };

function applyConfig() {
  const root = document.documentElement.style;
  cfg.cor ? root.setProperty("--red", cfg.cor) : root.removeProperty("--red");
  // fundos
  let css = "";
  BG_TELAS.forEach(([k, , sel]) => {
    const u = cfg.bg[k]; if (!u) return;
    const o = k === "home" ? 0 : k === "ficha" ? cfg.dim / 100 : .4;
    css += `${sel}{background:linear-gradient(rgba(0,0,0,${o}),rgba(0,0,0,${o})),url("${u}") center/cover ${k === "ficha" ? "fixed" : "no-repeat"}!important}`;
  });
  let st = $("#userStyle"); if (!st) { st = document.createElement("style"); st.id = "userStyle"; document.head.appendChild(st); }
  st.textContent = css;
  // textos e símbolo
  $$("[data-txt]").forEach(el => el.textContent = cfg.txt[el.dataset.txt] || TXT_PADRAO[el.dataset.txt]);
  document.title = cfg.txt.mural || TXT_PADRAO.mural;
  $("#starImg").src = cfg.star || "img/star.png";
  if (state) $("#ficha").style.setProperty("--acc", corAtual());
}

const ed = $("#editor");
function openEditor(v) { ed.hidden = !v; document.body.classList.toggle("editing", v); if (v) renderEditor(); if (window.onEditChange) window.onEditChange(v); }
$("#editBtn").onclick = () => openEditor(ed.hidden);
$("#edClose").onclick = () => openEditor(false);

function ensureRoster() { if (!cfg.agentes) cfg.agentes = JSON.parse(JSON.stringify(AGENTES)); return cfg.agentes; }
function agentsChanged() { saveCfg(); buildMural(); renderEditor(); }

function renderEditor() {
  $("#edCor").value = corGeral();
  $("#edDim").value = cfg.dim;
  $("#edT1").value = cfg.txt.iniciar || TXT_PADRAO.iniciar;
  $("#edT2").value = cfg.txt.documentos || TXT_PADRAO.documentos;
  $("#edT3").value = cfg.txt.mural || TXT_PADRAO.mural;
  // fundos
  const bg = $("#edBgs"); bg.innerHTML = "";
  BG_TELAS.forEach(([k, nome]) => {
    const d = document.createElement("div"); d.className = "ed-row";
    d.innerHTML = `<span>${nome}</span><label class="ed-btn">Escolher<input type="file" accept="image/*" hidden></label><button class="ed-btn">Padrão</button>`;
    $("input", d).onchange = async e => { if (!e.target.files[0]) return; cfg.bg[k] = await readImage(e.target.files[0], 1600, .75); saveCfg(); applyConfig(); renderEditor(); };
    $("button", d).onclick = () => { delete cfg.bg[k]; saveCfg(); applyConfig(); renderEditor(); };
    if (cfg.bg[k]) d.classList.add("has");
    bg.appendChild(d);
  });
  // agentes
  const box = $("#edAgents"); box.innerHTML = "";
  const list = roster();
  list.forEach((a, i) => {
    const s = savedOf(a.id), nome = (s && s.nome) || (a.base && a.base.nome) || a.nome;
    const d = document.createElement("div"); d.className = "ed-agent";
    d.innerHTML = `<img src="${a.img}" alt=""><div class="ed-ag-main"><input value="${esc(nome)}" placeholder="Nome">
      <div class="ed-row"><label class="ed-btn">Retrato<input type="file" accept="image/*" hidden data-f="img"></label>
      <label class="ed-btn">Corpo<input type="file" accept="image/*" hidden data-f="corpo"></label>
      ${a.corpo ? `<button class="ed-btn" data-a="nocorpo">Sem corpo</button>` : ""}</div></div>
      <div class="ed-ag-side"><button class="ed-btn" data-a="up">▲</button><button class="ed-btn" data-a="down">▼</button><button class="ed-btn danger" data-a="del">🗑</button></div>`;
    $("input[type=text],input:not([type])", d).oninput = e => {
      const r = ensureRoster()[i]; r.nome = e.target.value; r.base = Object.assign({}, r.base, { nome: e.target.value });
      const sv = savedOf(r.id); if (sv) { sv.nome = e.target.value; LS.setItem(KEY(r.id), JSON.stringify(sv)); }
      saveCfg(); refreshNames();
    };
    $$("[data-f]", d).forEach(inp => inp.onchange = async e => {
      if (!e.target.files[0]) return;
      const k = inp.dataset.f, r = ensureRoster()[i];
      r[k] = await readImage(e.target.files[0], k === "img" ? 420 : 900);
      if (k === "corpo") { const sv = savedOf(r.id); if (sv) { delete sv.img; sv.moldura = "livre"; LS.setItem(KEY(r.id), JSON.stringify(sv)); } }
      agentsChanged();
    });
    $$("[data-a]", d).forEach(b => b.onclick = async () => {
      const r = ensureRoster(), act = b.dataset.a;
      if (act === "nocorpo") delete r[i].corpo;
      if (act === "up" && i > 0) [r[i - 1], r[i]] = [r[i], r[i - 1]];
      if (act === "down" && i < r.length - 1) [r[i + 1], r[i]] = [r[i], r[i + 1]];
      if (act === "del") { if (!await uiConfirm(`Remover ${nome} e a ficha dele(a)?`)) return; LS.removeItem(KEY(r[i].id)); r.splice(i, 1); }
      agentsChanged();
    });
    box.appendChild(d);
  });
}

$("#edCor").oninput = e => { cfg.cor = e.target.value; saveCfg(); applyConfig(); };
$("#edDim").oninput = e => { cfg.dim = Number(e.target.value); saveCfg(); applyConfig(); };
["edT1:iniciar", "edT2:documentos", "edT3:mural"].forEach(p => {
  const [id, k] = p.split(":");
  $("#" + id).oninput = e => { cfg.txt[k] = e.target.value; saveCfg(); applyConfig(); };
});
$("#edStar").onchange = async e => { if (!e.target.files[0]) return; cfg.star = await readImage(e.target.files[0], 700); saveCfg(); applyConfig(); };
$("#edStarX").onclick = () => { cfg.star = ""; saveCfg(); applyConfig(); };
$("#edAddAgent").onclick = () => {
  ensureRoster().push({ id: "x" + Date.now().toString(36), nome: "Novo agente", img: "img/p7.png", base: { nome: "Novo agente" } });
  agentsChanged();
};
$("#edReset").onclick = async () => {
  if (!await uiConfirm("Voltar fundos, cores, textos e agentes ao padrão? (As fichas preenchidas dos agentes padrão são mantidas.)")) return;
  cfg = { cor: "", dim: 45, bg: {}, txt: {}, star: "", agentes: null };
  saveCfg(); applyConfig(); buildMural(); renderEditor();
};
$("#edExport").onclick = () => {
  const data = { config: cfg, docs: LS.getItem("docs") || "", board: LS.getItem("board") || "", fichas: {} };
  lsKeys().filter(k => k.startsWith("ficha:")).forEach(k => data.fichas[k] = JSON.parse(LS.getItem(k)));
  openDlg({ title: "Exportar tudo", msg: "Copie o texto abaixo (personalização e todas as fichas deste navegador) e guarde.", text: JSON.stringify(data), ro: true, copy: true, ok: "Fechar" });
};
$("#edImportBtn").onclick = async () => {
  const r = await openDlg({ title: "Importar tudo", msg: "Cole o texto exportado (ou escolha o arquivo). Isto substitui a personalização e as fichas deste navegador.", text: "", file: true, ok: "Importar", cancel: true });
  if (!r.ok) return;
  try {
    const data = JSON.parse(r.text);
    if (!data.config || !data.fichas) throw 0;
    lsKeys().filter(k => k.startsWith("ficha:")).forEach(k => LS.removeItem(k));
    Object.entries(data.fichas).forEach(([k, v]) => LS.setItem(k, JSON.stringify(v)));
    LS.setItem("docs", data.docs || ""); data.board ? LS.setItem("board", data.board) : LS.removeItem("board");
    cfg = Object.assign({ cor: "", dim: 45, bg: {}, txt: {}, star: "", agentes: null }, data.config);
    saveCfg(); applyConfig(); buildMural(); renderEditor(); route();
  } catch { uiAlert("Texto inválido."); }
};
// ======== Dados ========
const DADOS = [4, 6, 8, 10, 12, 20, 100];
const dEl = $("#dExpr"), dPanel = $("#dicePanel");
let dHist = [];

// Avalia uma expressão com dados e + − × ÷ ( ). Devolve { v, s } (valor e texto detalhado).
function rollExpr(src) {
  const txt = src.toLowerCase().replace(/×|\*|(?<=[\d)\s])x(?=[\d(\s])/g, "*").replace(/÷|:/g, "/").replace(/−|–/g, "-").replace(/,/g, ".").replace(/\s+/g, "");
  if (!txt) throw new Error("Digite uma expressão, ex.: 1d20 + 5");
  const re = /(\d*)d(\d+)|(\d+\.?\d*)|([+\-*/()])/gy; const tk = []; let m, pos = 0;
  while (pos < txt.length) {
    re.lastIndex = pos; m = re.exec(txt);
    if (!m) throw new Error(`Não entendi "${txt.slice(pos, pos + 6)}"`);
    pos = re.lastIndex;
    if (m[2] !== undefined) tk.push({ k: "d", n: m[1] === "" ? 1 : +m[1], f: +m[2] });
    else if (m[3] !== undefined) tk.push({ k: "n", v: parseFloat(m[3]) });
    else tk.push({ k: m[4] });
  }
  let i = 0;
  const peek = () => tk[i] && tk[i].k;
  function expr() { let a = term(); while (peek() === "+" || peek() === "-") { const o = tk[i++].k, b = term(); a = { v: o === "+" ? a.v + b.v : a.v - b.v, s: `${a.s} ${o === "+" ? "+" : "−"} ${b.s}` }; } return a; }
  function term() {
    let a = fac();
    while (peek() === "*" || peek() === "/") {
      const o = tk[i++].k, b = fac();
      if (o === "/" && b.v === 0) throw new Error("Divisão por zero");
      a = { v: o === "*" ? a.v * b.v : a.v / b.v, s: `${a.s} ${o === "*" ? "×" : "÷"} ${b.s}` };
    } return a;
  }
  function fac() {
    const t = tk[i++]; if (!t) throw new Error("A conta terminou antes do esperado");
    if (t.k === "n") return { v: t.v, s: String(t.v) };
    if (t.k === "d") {
      if (t.n < 1 || t.n > 100) throw new Error("Use de 1 a 100 dados por vez");
      if (t.f < 2 || t.f > 1000) throw new Error("Os dados vão de d2 a d1000");
      const r = Array.from({ length: t.n }, () => 1 + Math.floor(Math.random() * t.f));
      return { v: r.reduce((x, y) => x + y, 0), s: `${t.n}d${t.f}[${r.join(", ")}]` };
    }
    if (t.k === "-") { const a = fac(); return { v: -a.v, s: `−${a.s}` }; }
    if (t.k === "(") { const a = expr(); if (tk[i++]?.k !== ")") throw new Error("Falta fechar o parêntese"); return { v: a.v, s: `(${a.s})` }; }
    throw new Error("Expressão incompleta perto de \"" + t.k + "\"");
  }
  const r = expr(); if (i < tk.length) throw new Error("Sobrou algo no fim da conta");
  return r;
}
const fmtNum = v => Number.isInteger(v) ? String(v) : String(+v.toFixed(2)).replace(".", ",");

function doRoll() {
  const src = dEl.value.trim(), out = $("#dResult");
  try {
    const r = rollExpr(src), frac = !Number.isInteger(r.v);
    out.innerHTML = `<span class="big">${fmtNum(r.v)}</span><span class="detail">${esc(r.s)}${frac ? `<br>arredondado para baixo: <b>${Math.floor(r.v)}</b>` : ""}</span>`;
    dHist.unshift({ src, res: fmtNum(r.v), det: r.s }); dHist = dHist.slice(0, 25); renderDHist();
  } catch (e) { out.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
}
function renderDHist() {
  const h = $("#dHist"); h.innerHTML = "";
  dHist.forEach(x => {
    const d = document.createElement("div"); d.title = x.det;
    d.innerHTML = `${esc(x.src)} → <b>${esc(x.res)}</b>`;
    d.onclick = () => { dEl.value = x.src; dEl.focus(); };
    h.appendChild(d);
  });
}
// Registra rolagens da ficha no histórico dos dados
function diceLog(nome, total) { dHist.unshift({ src: nome, res: String(total), det: nome }); dHist = dHist.slice(0, 25); renderDHist(); }

// botões de dados: clicar de novo no mesmo dado aumenta a quantidade
function addDie(f) {
  const v = dEl.value.trimEnd(), m = v.match(/(\d*)d(\d+)$/);
  if (m && +m[2] === f) dEl.value = v.slice(0, m.index) + ((m[1] === "" ? 1 : +m[1]) + 1) + "d" + f;
  else dEl.value = v && !/[+\-×÷(*/]$/.test(v) ? `${v} + 1d${f}` : `${v}${v ? " " : ""}1d${f}`;
  dEl.focus();
}
DADOS.forEach(f => { const b = document.createElement("button"); b.textContent = "d" + f; b.onclick = () => addDie(f); $("#dieBtns").appendChild(b); });
const PAD = ["7", "8", "9", "÷", "⌫", "4", "5", "6", "×", "C", "1", "2", "3", "−", "(", "0", ",", "+", ")", "="];
PAD.forEach(k => {
  const b = document.createElement("button"); b.textContent = k;
  if ("÷×−+".includes(k) || "()".includes(k)) b.className = "opb";
  b.onclick = () => {
    if (k === "C") dEl.value = "";
    else if (k === "⌫") dEl.value = dEl.value.trimEnd().slice(0, -1);
    else if (k === "=") return doRoll();
    else if ("÷×−+".includes(k)) dEl.value = dEl.value.trimEnd() + ` ${k} `;
    else dEl.value += k;
    dEl.focus();
  };
  $("#dPad").appendChild(b);
});
$("#dRoll").onclick = doRoll;
dEl.addEventListener("keydown", e => { if (e.key === "Enter") doRoll(); });
$("#dClear").onclick = () => { dHist = []; renderDHist(); };
$("#diceBtn").onclick = () => { dPanel.hidden = !dPanel.hidden; if (!dPanel.hidden) dEl.focus(); };
$("#diceClose").onclick = () => dPanel.hidden = true;
applyConfig();
buildMural();
route();








