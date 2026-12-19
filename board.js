// ===== Mural de investigação (quadro de cortiça) — tudo editável =====
// Usa funções do app.js: $, $$, LS, esc, readImage, roster, uiConfirm, uiAlert
(() => {
  const board = $("#board"), layer = $("#bdItems"), svg = $("#bdSvg"), panel = $("#bdPanel");
  const uid = () => "i" + Math.random().toString(36).slice(2, 8);
  const editing = () => $("#quadro").classList.contains("edit");
  const setEdit = v => {
    $("#quadro").classList.toggle("edit", v); $("#bdEdit").textContent = v ? "✔ Concluir" : "✎ Decoração";
    if (!v && B) { linking = null; select(null); renderItems(); }
  };
  $("#bdEdit").onclick = () => setEdit(!editing());
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  let B = null, sel = null, linking = null, raf = 0;

  // ---------- padrão ----------
  function seed() {
    const I = (t, o) => Object.assign({ id: uid(), t, x: 50, y: 50, w: 12, r: 0, z: 1, txt: "", title: "", src: "", ficha: "", c: "" }, o);
    const ph = (src, x, y, w, r, txt, ficha = "") => I("photo", { src, x, y, w, r, txt, ficha });
    const morgana = ph("img/p8.png", 14, 24, 12, -6, "Morgana", "morgana");
    const noah = ph("img/p2.png", 9, 49, 12, 8, "Noah", "noah");
    const levia = ph("img/p1.png", 22, 63, 12, -5, "Lévia", "levia");
    const gary = ph("img/p6.png", 67, 22, 10, 5, "Gary", "gary");
    const jason = ph("img/p9.png", 57, 17, 9, -4, "Jason", "jason");
    const star = ph("img/star.png", 85, 24, 13, 10, "");
    const centro = ph("img/p3.png", 50, 46, 20, 3, "???");
    const ring = I("ring", { x: 50, y: 42, w: 26, z: 5 });
    const s1 = ph("img/p7.png", 80, 53, 10, -3, ""), s2 = ph("img/p7.png", 92, 67, 9, 4, ""), s3 = ph("img/p7.png", 69, 78, 10, 5, "");
    const mer = I("note", { x: 88, y: 43, w: 15, r: 14, txt: "Mercenários?" });
    const viva = I("note", { x: 7, y: 72, w: 8, r: -10, txt: "Viva?" });
    const aqui = I("note", { x: 34, y: 86, w: 11, r: 3, txt: "O que tem aqui?" });
    const doc = I("doc", { x: 13, y: 83, w: 15, r: 2, title: "DESAPARECIDA", txt: "Secretaria de Segurança Pública\nVista pela última vez em 22/04.\nQualquer informação: (00) 0000-0000" });
    const items = [morgana, noah, levia, gary, jason, star, centro, ring, s1, s2, s3, mer, viva, aqui, doc].map((o, i) => Object.assign(o, { z: o.t === "ring" ? 50 : i + 1 }));
    const L = (a, b, k = 0.2) => ({ id: uid(), a: a.id, b: b.id, c: "", k });
    const links = [L(noah, levia, -0.25), L(levia, centro), L(noah, morgana, .3), L(morgana, centro, -.15), L(centro, gary), L(centro, jason, .15),
      L(centro, star, -.1), L(centro, s1), L(s1, s2, -.2), L(s2, s3, .25), L(doc, centro, -.2), L(aqui, centro, .1)];
    return { fio: "#c8102e", sigil: true, bg: "", items, links };
  }
  function load() {
    try { const j = JSON.parse(LS.getItem("board") || "null"); if (j && j.items) return Object.assign(seed(), { items: [], links: [] }, j); } catch { }
    return seed();
  }
  let warned = false;
  function saveB() {
    try { LS.setItem("board", JSON.stringify(B)); }
    catch { if (!warned) { warned = true; uiAlert("Armazenamento cheio: use imagens menores ou remova alguma."); } }
  }
  const item = id => B.items.find(o => o.id === id);

  // ---------- renderização ----------
  const RING = `<svg viewBox="0 0 100 100"><path d="M50 7 C 84 4, 97 38, 91 62 C 85 90, 44 98, 20 84 C 1 72, 3 30, 30 13 C 56 -1, 93 14, 95 48 C 97 80, 62 99, 28 90" fill="none" stroke="#ff2a2a" stroke-width="5.5" stroke-linecap="round"/></svg>`;
  function elFor(o) {
    const el = document.createElement("div");
    el.className = "bi " + o.t; el.dataset.id = o.id;
    el.style.cssText = `left:${o.x}%;top:${o.y}%;width:${o.w}%;z-index:${o.z};transform:translate(-50%,-50%) rotate(${o.r}deg)`;
    if (o.t === "photo") {
      el.style.fontSize = (o.w * .1) + "cqw";
      el.innerHTML = `<div class="ph">${o.src ? `<img src="${esc(o.src)}" alt="" draggable="false">` : ""}</div><div class="cap">${esc(o.txt)}</div>`;
    } else if (o.t === "note") {
      el.style.fontSize = (o.w * .13) + "cqw";
      el.innerHTML = `<div class="nt"${o.c ? ` style="background:${esc(o.c)}"` : ""}>${esc(o.txt)}</div>`;
    } else if (o.t === "doc") {
      el.style.fontSize = (o.w * .07) + "cqw";
      el.innerHTML = `<div class="dc"${o.c ? ` style="background:${esc(o.c)}"` : ""}><h4>${esc(o.title)}</h4><p>${esc(o.txt)}</p></div>`;
    } else el.innerHTML = RING;
    if (sel && sel.k === "item" && sel.id === o.id) el.classList.add("sel");
    if (linking === o.id) el.classList.add("linking");
    $$("img", el).forEach(i => i.onload = schedule);
    return el;
  }
  function renderItems() {
    layer.innerHTML = "";
    B.items.forEach(o => layer.appendChild(elFor(o)));
    schedule();
  }
  function pinOf(o) {
    const el = layer.querySelector(`[data-id="${o.id}"]`); if (!el) return null;
    const W = board.clientWidth, H = board.clientHeight;
    const dy = -el.offsetHeight / 2 + W * 0.014, a = o.r * Math.PI / 180;
    return { x: o.x / 100 * W - dy * Math.sin(a), y: o.y / 100 * H + dy * Math.cos(a) };
  }
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawStrings); };
  function drawStrings() {
    const W = board.clientWidth, H = board.clientHeight; if (!W) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    let out = "";
    B.links.forEach(l => {
      const a = item(l.a), b = item(l.b); if (!a || !b) return;
      const pa = pinOf(a), pb = pinOf(b); if (!pa || !pb) return;
      const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1, off = (l.k ?? .2) * len;
      const cx = (pa.x + pb.x) / 2 - dy / len * off, cy = (pa.y + pb.y) / 2 + dx / len * off;
      const d = `M${pa.x},${pa.y} Q${cx},${cy} ${pb.x},${pb.y}`;
      const on = sel && sel.k === "link" && sel.id === l.id;
      out += `<path class="lk" data-id="${l.id}" d="${d}" fill="none" stroke="transparent" stroke-width="16"/>` +
        `<path d="${d}" fill="none" stroke="${l.c || B.fio}" stroke-width="${W * (on ? .0045 : .0026)}" stroke-linecap="round"${on ? ' stroke-dasharray="8 5"' : ""} style="pointer-events:none;filter:drop-shadow(1px 2px 1px rgba(0,0,0,.4))"/>`;
    });
    B.items.forEach(o => {
      if (o.t === "ring") return; const p = pinOf(o); if (!p) return;
      const r = W * .0085;
      out += `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#d0021b" stroke="rgba(0,0,0,.45)" stroke-width="1.2" style="filter:drop-shadow(1px 2px 1.5px rgba(0,0,0,.5))"/><circle cx="${p.x - r * .3}" cy="${p.y - r * .3}" r="${r * .3}" fill="#ff8a8a"/>`;
    });
    svg.innerHTML = out;
    $$(".lk", svg).forEach(p => p.onpointerdown = e => { if (!editing()) return; e.stopPropagation(); select({ k: "link", id: p.dataset.id }); });
  }

  // ---------- seleção ----------
  function select(s) {
    sel = s;
    $$(".bi", layer).forEach(e => e.classList.toggle("sel", !!s && s.k === "item" && e.dataset.id === s.id));
    renderPanel(); schedule();
  }

  // ---------- arrastar ----------
  layer.addEventListener("pointerdown", e => {
    if (!editing()) return;
    const el = e.target.closest(".bi"); if (!el) return;
    const o = item(el.dataset.id); if (!o) return;
    if (linking && linking !== o.id) { addLink(linking, o.id); linking = null; select({ k: "item", id: o.id }); return; }
    e.preventDefault();
    if (!(sel && sel.k === "item" && sel.id === o.id)) select({ k: "item", id: o.id });
    const r = board.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = o.x, oy = o.y; let moved = false;
    const mv = m => {
      if (Math.abs(m.clientX - sx) + Math.abs(m.clientY - sy) > 3) moved = true;
      o.x = clamp(ox + (m.clientX - sx) / r.width * 100); o.y = clamp(oy + (m.clientY - sy) / r.height * 100);
      el.style.left = o.x + "%"; el.style.top = o.y + "%"; schedule();
    };
    const up = () => { window.removeEventListener("pointermove", mv); if (moved) saveB(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up, { once: true });
  });
  layer.addEventListener("dblclick", e => {
    const el = e.target.closest(".bi"), o = el && item(el.dataset.id);
    if (o && o.ficha) location.hash = "#ficha-" + o.ficha;
  });
  board.addEventListener("pointerdown", e => {
    if (e.target.closest(".bi") || e.target.closest(".lk")) return;
    linking = null; select(null);
  });
  document.addEventListener("keydown", e => {
    if (!$("#quadro").classList.contains("active") || !editing()) return;
    if (e.key === "Escape") { linking = null; select(null); renderItems(); }
    if ((e.key === "Delete" || e.key === "Backspace") && sel && !/input|textarea|select/i.test(e.target.tagName)) del();
  });
  new ResizeObserver(schedule).observe(board);

  // ---------- operações ----------
  const maxZ = () => Math.max(1, ...B.items.filter(o => o.t !== "ring").map(o => o.z));
  function addItem(t, o = {}) {
    const n = Object.assign({ id: uid(), t, x: 50, y: 50, w: t === "ring" ? 28 : t === "doc" ? 15 : t === "note" ? 14 : 12, r: Math.round(Math.random() * 12 - 6), z: t === "ring" ? 50 : maxZ() + 1, txt: "", title: "", src: "", ficha: "", c: "" }, o);
    B.items.push(n); saveB(); renderItems(); select({ k: "item", id: n.id }); return n;
  }
  function addLink(a, b) {
    if (a === b || B.links.some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return;
    const l = { id: uid(), a, b, c: "", k: 0.2 }; B.links.push(l); saveB();
  }
  function del() {
    if (!sel) return;
    if (sel.k === "item") { B.items = B.items.filter(o => o.id !== sel.id); B.links = B.links.filter(l => l.a !== sel.id && l.b !== sel.id); }
    else B.links = B.links.filter(l => l.id !== sel.id);
    sel = null; saveB(); renderItems(); renderPanel();
  }

  // ---------- painel ----------
  function renderPanel() {
    const o = sel && sel.k === "item" ? item(sel.id) : null, l = sel && sel.k === "link" ? B.links.find(x => x.id === sel.id) : null;
    if (linking) { panel.innerHTML = `<div class="pg"><b>Ligar com fio</b> Clique no outro item para ligar. <button id="pCancelL">Cancelar</button></div>`; $("#pCancelL").onclick = () => { linking = null; select(null); renderItems(); }; return; }
    if (o) return itemPanel(o);
    if (l) return linkPanel(l);
    generalPanel();
  }
  function generalPanel() {
    const ags = roster();
    panel.innerHTML = `
      <div class="pg"><b>Adicionar</b>
        <label class="pb">+ Foto<input type="file" accept="image/*" multiple hidden id="pFoto"></label>
        <button id="pNote">+ Nota</button><button id="pDoc">+ Documento</button><button id="pRing">+ Círculo vermelho</button>
        <select id="pAg"><option value="">+ Agente…</option>${ags.map(a => `<option value="${esc(a.id)}">${esc(a.nome)}</option>`).join("")}</select></div>
      <div class="pg"><b>Mural</b>
        <label class="pl">Cor dos fios <input type="color" id="pFio" value="${B.fio}"></label>
        <label class="pl"><input type="checkbox" id="pSig" ${B.sigil ? "checked" : ""}> Símbolo de fundo</label>
        <label class="pb">Fundo (imagem)<input type="file" accept="image/*" hidden id="pBg"></label>
        <button id="pBgX">Cortiça</button><button id="pReset">Restaurar mural</button></div>
      <div class="hint">Clique num item ou fio para editar · arraste para mover · duplo clique numa foto de agente abre a ficha.</div>`;
    $("#pFoto").onchange = async e => {
      const fs = [...e.target.files]; for (let i = 0; i < fs.length; i++) addItem("photo", { src: await readImage(fs[i], 500), x: 40 + i * 6, y: 40 + i * 6, txt: "" });
      e.target.value = "";
    };
    $("#pNote").onclick = () => addItem("note", { txt: "Nova nota" });
    $("#pDoc").onclick = () => addItem("doc", { title: "DOCUMENTO", txt: "Escreva aqui..." });
    $("#pRing").onclick = () => addItem("ring");
    $("#pAg").onchange = e => { const a = ags.find(x => x.id === e.target.value); if (a) addItem("photo", { src: a.img, txt: (savedOf(a.id) && savedOf(a.id).nome) || a.nome, ficha: a.id }); };
    $("#pFio").oninput = e => { B.fio = e.target.value; saveB(); schedule(); };
    $("#pSig").onchange = e => { B.sigil = e.target.checked; saveB(); applyBg(); };
    $("#pBg").onchange = async e => { if (!e.target.files[0]) return; B.bg = await readImage(e.target.files[0], 1600, .75); saveB(); applyBg(); e.target.value = ""; };
    $("#pBgX").onclick = () => { B.bg = ""; saveB(); applyBg(); };
    $("#pReset").onclick = async () => { if (!await uiConfirm("Restaurar o mural ao padrão? Suas mudanças nele serão perdidas.")) return; B = seed(); saveB(); sel = null; applyBg(); renderItems(); renderPanel(); };
  }
  const slider = (id, label, v, a, b, st = 1) => `<label class="pl">${label}<input type="range" id="${id}" min="${a}" max="${b}" step="${st}" value="${v}"></label>`;
  function itemPanel(o) {
    const ags = roster(), tipo = { photo: "Foto", note: "Nota", doc: "Documento", ring: "Círculo" }[o.t];
    panel.innerHTML = `
      <div class="pg"><b>${tipo}</b>
        ${o.t === "doc" ? `<label class="pl">Título<input id="pTit" value="${esc(o.title)}"></label>` : ""}
        ${o.t !== "ring" ? `<label class="pl wide">${o.t === "photo" ? "Legenda" : "Texto"}<textarea id="pTxt" rows="${o.t === "photo" ? 1 : 3}">${esc(o.txt)}</textarea></label>` : ""}
        ${o.t === "photo" ? `<label class="pb">Trocar imagem<input type="file" accept="image/*" hidden id="pImg"></label>` : ""}
        ${o.t === "note" || o.t === "doc" ? `<label class="pl">Cor do papel <input type="color" id="pCor" value="${o.c || (o.t === "note" ? "#eadfbe" : "#f8f6f0")}"></label>` : ""}
      </div>
      <div class="pg">${slider("pRot", "Girar", o.r, -45, 45)}${slider("pW", "Tamanho", o.w, 5, o.t === "ring" ? 70 : 50, .5)}
        ${o.t !== "ring" ? `<button id="pLink">Ligar com fio</button>` : ""}
        <button id="pFront">Trazer p/ frente</button><button id="pDup">Duplicar</button><button id="pDel" class="dng">Excluir</button><button id="pOff">Fechar</button></div>
      ${o.t !== "ring" ? `<div class="pg"><label class="pl">Abre a ficha de
        <select id="pFic"><option value="">— nenhuma —</option>${ags.map(a => `<option value="${esc(a.id)}"${a.id === o.ficha ? " selected" : ""}>${esc(a.nome)}</option>`).join("")}</select></label>
        ${o.ficha ? `<button id="pOpen">Abrir ficha</button>` : ""}</div>` : ""}`;
    const upd = () => { saveB(); renderItems(); };
    const bind = (id, fn) => { const e = $("#" + id); if (e) e.oninput = fn; };
    bind("pTit", e => { o.title = e.target.value; upd(); });
    bind("pTxt", e => { o.txt = e.target.value; upd(); });
    bind("pCor", e => { o.c = e.target.value; upd(); });
    bind("pRot", e => { o.r = +e.target.value; upd(); });
    bind("pW", e => { o.w = +e.target.value; upd(); });
    if ($("#pImg")) $("#pImg").onchange = async e => { if (!e.target.files[0]) return; o.src = await readImage(e.target.files[0], 500); upd(); e.target.value = ""; };
    if ($("#pFic")) $("#pFic").onchange = e => { o.ficha = e.target.value; saveB(); renderPanel(); };
    if ($("#pOpen")) $("#pOpen").onclick = () => location.hash = "#ficha-" + o.ficha;
    if ($("#pLink")) $("#pLink").onclick = () => { linking = o.id; renderItems(); renderPanel(); };
    $("#pFront").onclick = () => { o.z = o.t === "ring" ? 60 : maxZ() + 1; upd(); };
    $("#pDup").onclick = () => { const c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.x = clamp(o.x + 4); c.y = clamp(o.y + 4); c.z = maxZ() + 1; B.items.push(c); saveB(); renderItems(); select({ k: "item", id: c.id }); };
    $("#pDel").onclick = del;
    $("#pOff").onclick = () => select(null);
  }
  function linkPanel(l) {
    panel.innerHTML = `<div class="pg"><b>Fio</b>
      <label class="pl">Cor <input type="color" id="lCor" value="${l.c || B.fio}"></label>
      ${slider("lK", "Curvatura", l.k ?? .2, -.6, .6, .05)}
      <button id="lStd">Cor padrão</button><button id="lDel" class="dng">Excluir fio</button><button id="lOff">Fechar</button></div>`;
    $("#lCor").oninput = e => { l.c = e.target.value; saveB(); schedule(); };
    $("#lK").oninput = e => { l.k = +e.target.value; saveB(); schedule(); };
    $("#lStd").onclick = () => { l.c = ""; saveB(); schedule(); renderPanel(); };
    $("#lDel").onclick = del; $("#lOff").onclick = () => select(null);
  }

  // ---------- fundo ----------
  function applyBg() {
    board.style.backgroundImage = B.bg ? `url("${B.bg}")` : "";
    board.classList.toggle("custom", !!B.bg);
    const s = $("#bdSigil");
    s.style.display = B.sigil ? "" : "none";
  }
  $("#bdSigil").innerHTML = `<svg viewBox="0 0 400 400"><defs><path id="bdc" d="M200,200 m-176,0 a176,176 0 1,1 352,0 a176,176 0 1,1 -352,0"/></defs>
    <g fill="none" stroke="#6e5240" stroke-width="3"><circle cx="200" cy="200" r="196"/><circle cx="200" cy="200" r="150"/><circle cx="200" cy="200" r="62"/>
    <polygon points="200,18 372,330 28,330"/><polygon points="200,92 312,288 88,288" stroke-width="2"/></g>
    <text fill="#6e5240" font-size="21"><textPath href="#bdc" textLength="1090" lengthAdjust="spacing">${typeof RUNAS_PADRAO === "string" ? RUNAS_PADRAO : ""}</textPath></text></svg>`;

  window.renderBoard = () => { setEdit(false); B = load(); sel = null; linking = null; applyBg(); renderItems(); renderPanel(); };
  if (location.hash === "#quadro") renderBoard();
})();



