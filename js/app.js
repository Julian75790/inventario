"use strict";
/* Gestor de inventario de cannabis · lógica de la interfaz. Los datos viven en MySQL (api.php). */
const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat("es-CO", {style:"currency", currency:"COP", maximumFractionDigits:0}).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fmtDate = s => new Intl.DateTimeFormat("es-CO", {dateStyle:"short", timeStyle:"short"}).format(new Date(s.replace(" ", "T")));

/* Variedades: el nombre que escribas pinta la muestra circular */
const COLORS = {sativa:"#f2b134", indica:"#7c3aed", "híbrida":"#16a34a", hibrida:"#16a34a", cbd:"#0ea5e9"};
const colorHex = n => COLORS[(n || "").trim().toLowerCase()];
$("colors").innerHTML = ["Sativa", "Indica", "Híbrida", "CBD"].map(x => `<option value="${x}">`).join("");

/* Sesión: user = {id, name, user, role} cuando hay alguien dentro */
let user = null;
const api = async (a, body) => {
  const r = await fetch("api.php?a=" + a, body ? {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)} : {});
  const d = await r.json().catch(() => ({error:"El servidor no respondió con datos válidos."}));
  if (r.status === 401) {
    const e = new Error(d.error || "Sesión vencida."); e.auth = true;
    if (a !== "login" && a !== "me") showLogin("Tu sesión terminó. Ingresa de nuevo.");
    throw e;
  }
  if (!r.ok) throw new Error(d.error || "Error del servidor.");
  return d;
};
const isAdmin = () => user?.role === "admin";

let items = [], sortK = "name", sortDir = 1, statusF = "", editId = null, delId = null, firstPaint = true, mvItem = null, mvType = "entrada", uEdit = null, users = [];
const state = p => p.qty <= 0 ? "bad" : p.qty <= p.min ? "warn" : "ok";
const label = {ok:"En stock", warn:"Stock bajo", bad:"Agotado"};
const rank = {bad:0, warn:1, ok:2};

function toast(msg){
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2400);
}

/* Los números del resumen cuentan hasta su nuevo valor */
const shown = {};
function tween(id, to, fmt = String){
  const el = $(id), from = shown[id] ?? 0; shown[id] = to;
  if (reduceMotion || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 650;
  const step = t => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* Hojas modales con salida corta */
function openDlg(d){ d.classList.remove("closing"); d.showModal(); }
function closeDlg(d){
  if (!d.open) return;
  if (reduceMotion) { d.close(); return; }
  d.classList.add("closing");
  setTimeout(() => { d.close(); d.classList.remove("closing"); }, 160);
}
document.querySelectorAll("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) closeDlg(d); }));

/* ---------- Inicio y cierre de sesión ---------- */
function showLogin(msg){
  user = null; items = []; firstPaint = true;
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  $("app").hidden = true; $("nav-r").hidden = true; $("login").hidden = false;
  $("login-err").hidden = !msg; $("login-err").textContent = msg || "";
  $("l-user").focus();
}
function enter(){
  $("login").hidden = true; $("app").hidden = false; $("nav-r").hidden = false;
  $("who-name").textContent = user.name; $("who-role").textContent = isAdmin() ? "Administrador" : "Empleado";
  document.querySelectorAll("[data-admin]").forEach(el => el.hidden = !isAdmin());
  load();
}
async function boot(){
  try { user = await api("me"); enter(); }
  catch (e) { showLogin(e.auth ? "" : e.message); }
}
$("login-form").addEventListener("submit", async e => {
  e.preventDefault(); const b = $("login-go"); b.disabled = true;
  try {
    user = await api("login", {usuario:$("l-user").value.trim(), clave:$("l-pass").value});
    $("l-pass").value = ""; $("login-err").hidden = true; enter();
  } catch (err) { $("login-err").textContent = err.message; $("login-err").hidden = false; $("l-pass").select(); }
  finally { b.disabled = false; }
});
$("logout").onclick = async () => { try { await api("logout", {}); } catch {} showLogin(""); };

/* ---------- Inventario ---------- */
async function load(){
  try { items = await api("list"); $("err").hidden = true; }
  catch (e) { if (e.auth) return; items = []; $("err").hidden = false; $("err-text").textContent = e.message; }
  render();
}

function render(){
  const q = $("q").value.trim().toLowerCase(), c = $("cat").value;
  const cats = [...new Set(items.map(p => p.cat))].sort();
  $("cat").innerHTML = '<option value="">Todas las categorías</option>' + cats.map(x => `<option${x === c ? " selected" : ""}>${esc(x)}</option>`).join("");
  $("cats").innerHTML = cats.map(x => `<option value="${esc(x)}">`).join("");
  $("sups").innerHTML = [...new Set(items.map(p => p.supplier).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join("");

  const list = items.filter(p => (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.color.toLowerCase().includes(q) || p.size.toLowerCase().includes(q)) && (!c || p.cat === c) && (!statusF || state(p) === statusF));
  const val = p => sortK === "total" ? p.qty * p.price : sortK === "state" ? rank[state(p)] : p[sortK];
  list.sort((a, b) => { const x = val(a), y = val(b); return (typeof x === "string" ? x.localeCompare(y, "es") : x - y) * sortDir; });

  document.querySelectorAll("#head th[data-k]").forEach(th => {
    if (th.dataset.k === sortK) th.setAttribute("aria-sort", sortDir === 1 ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  });

  $("body").innerHTML = list.map((p, i) => {
    const st = state(p), cap = Math.max(p.min * 2, p.qty, 1);
    const fill = Math.min(100, p.qty / cap * 100), tick = Math.min(100, p.min / cap * 100), nm = esc(p.name);
    return `<tr class="${firstPaint ? "enter" : ""}" style="--i:${Math.min(i, 8)}">
      <th scope="row" class="c-name"><div class="pname"><span class="swatch${colorHex(p.color) ? "" : " none"}" style="--sw:${colorHex(p.color) || "transparent"}" role="img" aria-label="${p.color ? "Variedad " + esc(p.color) : "Sin variedad"}"></span><div><span class="nm">${nm}${p.size ? `<span class="chip" title="Presentación">${esc(p.size)}</span>` : ""}</span><span class="sub">${[p.color, p.sku || "Sin SKU", p.supplier].filter(Boolean).map(esc).join(" · ")}</span></div></div></th>
      <td class="c-cat">${esc(p.cat)}</td>
      <td class="c-qty"><div class="stepper">
        <button data-a="out" data-id="${p.id}" aria-label="Registrar salida de ${nm}" title="Registrar salida">${icon("minus")}</button>
        <b>${p.qty}</b>
        <button data-a="in" data-id="${p.id}" aria-label="Registrar entrada de ${nm}" title="Registrar entrada">${icon("plus")}</button></div></td>
      <td class="c-gauge"><div class="gauge" role="img" aria-label="${p.qty} en bodega, mínimo ${p.min}"><i class="${st}" style="--w:${fill}%"></i><u style="left:${tick}%"></u></div><span class="gnote">Mínimo ${p.min}</span></td>
      <td class="c-price num" data-l="Precio">${money(p.price)}</td>
      <td class="c-value num" data-l="Valor">${money(p.qty * p.price)}</td>
      <td class="c-state"><span class="badge ${st}">${label[st]}</span></td>
      <td class="c-act"><div class="acts">
        <button class="icon-btn" data-a="edit" data-id="${p.id}" aria-label="Editar ${nm}">${icon("edit")}</button>
        ${isAdmin() ? `<button class="icon-btn danger" data-a="del" data-id="${p.id}" aria-label="Eliminar ${nm}">${icon("trash")}</button>` : ""}</div></td>
    </tr>`;
  }).join("");
  $("empty").hidden = list.length > 0;
  if (items.length) firstPaint = false;

  const recs = items.filter(p => p.suggest > 0).sort((a, b) => (a.days_left ?? 1e9) - (b.days_left ?? 1e9));
  $("recs").hidden = !recs.length;
  $("recs-list").innerHTML = recs.map(p => {
    const why = p.days_left === null ? "Sin ventas en los últimos 30 días."
      : p.days_left <= 0 ? "Ya se agotó."
      : `Alcanza para unos ${p.days_left} días al ritmo de ${p.daily} por día.`;
    return `<li><div class="t"><b>${esc(p.name)}</b><span>${p.supplier ? "Proveedor: " + esc(p.supplier) + ". " : ""}${why}</span></div><span class="pill">Pedir ${p.suggest}</span></li>`;
  }).join("");

  const low = items.filter(p => state(p) !== "ok").length;
  tween("s-count", items.length);
  tween("s-units", items.reduce((a, p) => a + p.qty, 0));
  tween("s-value", items.reduce((a, p) => a + p.qty * p.price, 0), money);
  tween("s-low", low);
  $("s-low").closest(".stat").classList.toggle("alert", low > 0);
}

/* ---------- Agregar / editar producto ---------- */
function openForm(p){
  editId = p ? p.id : null;
  $("dtitle").textContent = p ? "Editar producto" : "Agregar producto";
  $("f-name").value = p?.name ?? ""; $("f-sku").value = p?.sku ?? ""; $("f-cat").value = p?.cat ?? "";
  $("f-sup").value = p?.supplier ?? ""; $("f-size").value = p?.size ?? ""; $("f-color").value = p?.color ?? ""; $("f-qty").value = p?.qty ?? 0; $("f-min").value = p?.min ?? 5; $("f-price").value = p?.price ?? 0;
  openDlg($("dlg")); $("f-name").focus();
}
$("add").onclick = () => openForm();
$("cancel").onclick = () => closeDlg($("dlg"));
$("form").addEventListener("submit", async e => {
  e.preventDefault();
  const data = {name:$("f-name").value.trim(), sku:$("f-sku").value.trim(), cat:$("f-cat").value.trim() || "General", supplier:$("f-sup").value.trim(), size:$("f-size").value.trim(), color:$("f-color").value.trim(),
    qty:Math.max(0, Math.floor(+$("f-qty").value)), min:Math.max(0, Math.floor(+$("f-min").value)), price:Math.max(0, +$("f-price").value)};
  if (!data.name) return;
  try { await api("save", {...data, id:editId}); } catch (err) { return toast(err.message); }
  toast(editId ? "Producto actualizado" : "Producto agregado"); closeDlg($("dlg")); load();
});

/* ---------- Entradas y salidas ---------- */
function openMove(p, type){
  const ent = type === "entrada";
  if (!ent && p.qty < 1) return toast(`No hay unidades de “${p.name}” para sacar`);
  mvItem = p; mvType = type;
  $("mv-title").textContent = ent ? "Registrar entrada" : "Registrar salida";
  $("mv-go").textContent = ent ? "Registrar entrada" : "Registrar salida";
  $("mv-prod").textContent = `${p.name} · ${p.qty} en bodega`;
  $("m-qty").value = 1; ent ? $("m-qty").removeAttribute("max") : $("m-qty").setAttribute("max", p.qty);
  $("m-note").value = ""; $("m-note").placeholder = ent ? "Compra a proveedor, devolución…" : "Venta, muestra, producto dañado…";
  openDlg($("mv")); $("m-qty").select();
}
$("mv-cancel").onclick = () => closeDlg($("mv"));
$("mv-form").addEventListener("submit", async e => {
  e.preventDefault();
  const q = Math.floor(+$("m-qty").value); if (!(q >= 1)) return;
  const id = mvItem.id, type = mvType;
  try { await api("move", {id, tipo:type, cantidad:q, nota:$("m-note").value.trim()}); } catch (err) { return toast(err.message); }
  toast(type === "entrada" ? `Entrada registrada: +${q}` : `Salida registrada: −${q}`);
  closeDlg($("mv")); await load();
  const again = document.querySelector(`button[data-a="${type === "entrada" ? "in" : "out"}"][data-id="${id}"]`);
  if (again) { again.focus(); again.closest(".stepper").querySelector("b").classList.add("bump"); }
});

$("body").addEventListener("click", e => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  const p = items.find(x => String(x.id) === b.dataset.id); if (!p) return;
  const a = b.dataset.a;
  if (a === "edit") return openForm(p);
  if (a === "in" || a === "out") return openMove(p, a === "in" ? "entrada" : "salida");
  if (a === "del") { delId = p.id; $("del-text").textContent = `“${p.name}” saldrá del inventario. Su historial de movimientos se conserva.`; openDlg($("del")); }
});
$("del-no").onclick = () => closeDlg($("del"));
$("del-yes").onclick = async () => {
  try { await api("delete", {id:delId}); } catch (err) { return toast(err.message); }
  closeDlg($("del")); load(); toast("Producto eliminado");
};

/* ---------- Historial de movimientos ---------- */
const mvLabel = {entrada:"Entrada", salida:"Salida", ajuste:"Ajuste"}, mvCls = {entrada:"ok", salida:"out", ajuste:"warn"};
async function loadHistory(){
  try {
    const rows = await api("history&t=" + $("h-type").value);
    $("h-list").innerHTML = rows.length ? rows.map(m => {
      const n = m.type === "salida" ? "−" + m.qty : (m.type === "ajuste" && m.qty < 0 ? "−" + Math.abs(m.qty) : "+" + Math.abs(m.qty));
      return `<li class="mv-row"><span class="badge ${mvCls[m.type]}">${mvLabel[m.type]}</span>
        <div class="t"><b>${esc(m.product)}</b><span>${[m.note, m.user].filter(Boolean).map(esc).join(" · ")}</span></div>
        <div class="mv-r"><b>${n}</b><time>${fmtDate(m.date)}</time></div></li>`;
    }).join("") : '<li class="mv-empty">Todavía no hay movimientos.</li>';
  } catch (e) { if (!e.auth) $("h-list").innerHTML = `<li class="mv-empty">${esc(e.message)}</li>`; }
}
$("hist-open").onclick = () => { openDlg($("hist")); loadHistory(); };
$("h-type").onchange = loadHistory;
$("hist-close").onclick = () => closeDlg($("hist"));

/* ---------- Usuarios (administrador) ---------- */
const paneUsers = list => { $("u-pane").hidden = !list; $("u-form").hidden = list; $("usr-title").textContent = list ? "Usuarios" : (uEdit ? "Editar usuario" : "Nuevo usuario"); };
async function loadUsers(){
  try {
    users = await api("users");
    $("u-list").innerHTML = users.map(u => `<li class="mv-row u-row"><div class="t"><b>${esc(u.name)}</b><span>@${esc(u.user)} · ${u.role === "admin" ? "Administrador" : "Empleado"}</span></div>
      <span class="badge ${u.active ? "ok" : "bad"}">${u.active ? "Activo" : "Inactivo"}</span>
      <button class="icon-btn" data-uid="${u.id}" aria-label="Editar a ${esc(u.name)}">${icon("edit")}</button></li>`).join("");
  } catch (e) { if (!e.auth) toast(e.message); }
}
function openUserForm(u){
  uEdit = u ? u.id : null; paneUsers(false);
  $("u-name").value = u?.name ?? ""; $("u-user").value = u?.user ?? ""; $("u-pass").value = ""; $("u-pass").required = !u;
  $("u-pass").placeholder = u ? "Déjala vacía para no cambiarla" : "";
  $("u-role").value = u?.role ?? "empleado"; $("u-active").checked = u ? u.active : true;
  const me = u && u.id === user.id; $("u-role").disabled = me; $("u-active").disabled = me;
  $("u-name").focus();
}
$("usr-open").onclick = () => { paneUsers(true); openDlg($("usr")); loadUsers(); };
$("usr-close").onclick = () => closeDlg($("usr"));
$("u-new").onclick = () => openUserForm();
$("u-back").onclick = () => paneUsers(true);
$("u-list").addEventListener("click", e => {
  const b = e.target.closest("button[data-uid]"); if (!b) return;
  openUserForm(users.find(u => String(u.id) === b.dataset.uid));
});
$("u-form").addEventListener("submit", async e => {
  e.preventDefault();
  const body = {id:uEdit, name:$("u-name").value.trim(), user:$("u-user").value.trim(), password:$("u-pass").value, role:$("u-role").value, active:$("u-active").checked};
  try { await api("user_save", body); } catch (err) { return toast(err.message); }
  toast(uEdit ? "Usuario actualizado" : "Usuario creado"); paneUsers(true); loadUsers();
});

/* ---------- Mi contraseña ---------- */
$("who").onclick = () => { $("pw-form").reset(); openDlg($("pw")); $("p-old").focus(); };
$("pw-cancel").onclick = () => closeDlg($("pw"));
$("pw-form").addEventListener("submit", async e => {
  e.preventDefault();
  try { await api("password", {actual:$("p-old").value, nueva:$("p-new").value}); } catch (err) { return toast(err.message); }
  toast("Contraseña actualizada"); closeDlg($("pw"));
});

/* ---------- Filtros y orden ---------- */
["q", "cat"].forEach(id => $(id).addEventListener("input", render));
$("seg").addEventListener("click", e => {
  const b = e.target.closest("button[data-s]"); if (!b) return;
  statusF = b.dataset.s;
  $("seg").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  render();
});
document.querySelectorAll("#head th[data-k] button").forEach(btn => btn.onclick = () => {
  const k = btn.parentElement.dataset.k; sortDir = sortK === k ? -sortDir : 1; sortK = k; render();
});

boot();
