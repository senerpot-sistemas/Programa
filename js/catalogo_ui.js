// Catálogo maestro de precios (pestaña de Ofertas): mantenimientos en sitio y materiales con costo real. Edita solo el ADMINISTRADOR (el servidor lo vuelve a exigir).
const CATALOGO = {
  S: null, vista: 'sitio', fSitio: '', fMat: '', fCat: '', verRetirados: false, cambios: null,
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  puede() { return typeof AUTH !== 'undefined' && AUTH.rol === 'ADMINISTRADOR'; },
  num(v) { return Math.round(parseFloat(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0); },
  m(n) { return n == null ? '—' : UI.moneda(n); },

  async abrir() { if (!this.S) await this.cargar(); else this.pintar(); },
  async cargar() {
    const caja = document.getElementById('cat-caja'); if (!caja) return;
    if (!this.S) caja.innerHTML = '<p class="panel-nota">Cargando el catálogo…</p>';
    try {
      const r = await API.call('catalogoListar');
      if (!r || r.exito === false) { caja.innerHTML = '<p class="panel-nota">' + this.esc((r && r.error) || 'No se pudo cargar el catálogo') + '</p>'; return; }
      this.S = r; this.pintar();
    } catch (e) { caja.innerHTML = '<p class="panel-nota">No se pudo cargar el catálogo: ' + this.esc(e.message) + ' <button class="btn-secondary-sm" onclick="CATALOGO.cargar()">Reintentar</button></p>'; }
  },
  ir(v) { this.vista = v; this.pintar(); if (v === 'ajustes') this.cargarCambios(); },

  pintar() {
    const caja = document.getElementById('cat-caja'); if (!caja || !this.S) return;
    const S = this.S, adm = this.puede();
    if (S.vacio) {
      caja.innerHTML = '<div class="panel-card" style="max-width:640px"><h3 style="margin:0 0 8px">Catálogo maestro de precios</h3>' +
        '<p style="font-size:13.5px;line-height:1.5">Aquí quedan los precios de <b>mantenimiento en sitio</b> (el de taller más movilización y personal en campo) y los <b>materiales con su costo real de compra</b> (empaques, tornillería, pintura, aceite dieléctrico, etc.) para armar ofertas con números verdaderos.</p>' +
        (adm ? '<p style="font-size:13px;color:#64748B">La carga inicial toma 72 materiales del inventario del taller, el margen del 30 % y un precio en sitio por cada mantenimiento de la lista de servicios. Después todo se edita desde esta pantalla.</p><button class="btn-primary-sm" onclick="CATALOGO.sembrar(this)">Cargar catálogo inicial</button>' : '<p class="panel-nota">Todavía no se ha cargado. Lo carga el Administrador.</p>') + '</div>';
      return;
    }
    const pill = (k, t) => '<button class="btn-secondary-sm" style="' + (this.vista === k ? 'background:var(--primary);color:#fff;border-color:var(--primary)' : '') + '" onclick="CATALOGO.ir(\'' + k + '\')">' + t + '</button>';
    const nSit = S.sitio.filter(x => x.activo).length, nMat = S.materiales.filter(x => x.activo).length;
    caja.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + pill('sitio', 'Mantenimiento en sitio (' + nSit + ')') + pill('mat', 'Materiales (' + nMat + ')') + pill('ajustes', 'Margen y cambios') + '</div>' +
      '<div id="cat-cuerpo"></div>';
    const c = document.getElementById('cat-cuerpo');
    c.innerHTML = this.vista === 'sitio' ? this.htmlSitio() : (this.vista === 'mat' ? this.htmlMat() : this.htmlAjustes());
  },

  // ── En sitio ──
  htmlSitio() {
    const adm = this.puede(), q = this.fSitio.toLowerCase();
    const filas = this.S.sitio.filter(x => (this.verRetirados || x.activo) && (!q || (x.codigoSitio + ' ' + x.descripcion).toLowerCase().includes(q)));
    return '<p style="font-size:13px;color:#475569;margin:0 0 10px">Precio en sitio = <b>precio de taller</b> (de la lista de Servicios) + <b>movilización y personal en campo</b>. Si cambia el precio de taller, el de sitio lo sigue solo. El aceite dieléctrico y los materiales se suman aparte en la oferta, por cantidad real.</p>' +
      '<div class="module-toolbar" style="flex-wrap:wrap;gap:8px"><input type="search" class="search-bar" placeholder="Buscar transformador…" value="' + this.esc(this.fSitio) + '" oninput="CATALOGO.fSitio=this.value;CATALOGO.repintarSitio()">' +
      '<label style="font-size:12px"><input type="checkbox" ' + (this.verRetirados ? 'checked' : '') + ' onchange="CATALOGO.verRetirados=this.checked;CATALOGO.pintar()"> Ver retirados</label>' +
      (adm ? '<button class="btn-primary-sm" onclick="CATALOGO.modalSitio()">+ Agregar transformador</button>' : '') + '</div>' +
      '<div class="table-scroll" id="cat-sitio-tabla">' + this.tablaSitio(filas, adm) + '</div>';
  },
  repintarSitio() {
    const q = this.fSitio.toLowerCase(), adm = this.puede();
    const filas = this.S.sitio.filter(x => (this.verRetirados || x.activo) && (!q || (x.codigoSitio + ' ' + x.descripcion).toLowerCase().includes(q)));
    document.getElementById('cat-sitio-tabla').innerHTML = this.tablaSitio(filas, adm);
  },
  tablaSitio(filas, adm) {
    return '<table class="data-tbl" style="min-width:900px"><thead><tr><th style="width:110px">Código</th><th>Descripción</th><th style="width:120px;text-align:right">Taller</th><th style="width:130px;text-align:right">Movilización y personal</th><th style="width:130px;text-align:right">Precio en sitio</th>' + (adm ? '<th style="width:170px"></th>' : '') + '</tr></thead><tbody>' +
      (filas.length ? filas.map(x => '<tr' + (x.activo ? '' : ' style="opacity:.55"') + '><td>' + this.esc(x.codigoSitio) + '</td><td>' + this.esc(x.descripcion) + (x.nota ? '<div style="font-size:11.5px;color:#64748B">' + this.esc(x.nota) + '</div>' : '') + (x.activo ? '' : ' <span class="badge badge-gray">Retirado</span>') + '</td>' +
        '<td style="text-align:right">' + (x.tallerOk ? this.m(x.precioTaller) : '<span style="color:#B91C1C;font-size:12px">no está en Servicios</span>') + '</td><td style="text-align:right">' + this.m(x.movilizacion) + '</td>' +
        '<td style="text-align:right"><b>' + this.m(x.precioSitio) + '</b>' + (x.precioFijo > 0 ? '<div style="font-size:11px;color:#64748B">precio fijo</div>' : '') + '</td>' +
        (adm ? '<td><button class="btn-icon btn-icon-edit" onclick="CATALOGO.modalSitio(\'' + x.id + '\')">✏️ Editar</button> <button class="btn-icon btn-icon-del" onclick="CATALOGO.retirar(\'sitio\',\'' + x.id + '\',' + (x.activo ? 'false' : 'true') + ')">' + (x.activo ? 'Retirar' : 'Reactivar') + '</button></td>' : '') + '</tr>').join('') : '<tr><td colspan="6">No hay registros.</td></tr>') + '</tbody></table>';
  },

  // ── Materiales ──
  filtrarMat() {
    const q = this.fMat.toLowerCase();
    return this.S.materiales.filter(x => (this.verRetirados || x.activo) && (!this.fCat || x.categoria === this.fCat) && (!q || (x.codigo + ' ' + x.nombre + ' ' + x.proveedor).toLowerCase().includes(q)));
  },
  htmlMat() {
    const adm = this.puede(), cats = [...new Set(this.S.materiales.map(x => x.categoria))].sort();
    return '<p style="font-size:13px;color:#475569;margin:0 0 10px">Costo = último precio real de compra del taller. <b>Precio de venta = costo + ' + this.S.config.margenPct + ' %</b> (redondeado a $' + this.S.config.redondeo + '), salvo los que tienen precio fijo. Estos materiales aparecen en «Nueva oferta» para agregarlos con su cantidad.</p>' +
      '<div class="module-toolbar" style="flex-wrap:wrap;gap:8px"><input type="search" class="search-bar" placeholder="Buscar material o proveedor…" value="' + this.esc(this.fMat) + '" oninput="CATALOGO.fMat=this.value;CATALOGO.repintarMat()">' +
      '<select onchange="CATALOGO.fCat=this.value;CATALOGO.repintarMat()"><option value="">Todas las categorías</option>' + cats.map(c => '<option' + (c === this.fCat ? ' selected' : '') + '>' + this.esc(c) + '</option>').join('') + '</select>' +
      '<label style="font-size:12px"><input type="checkbox" ' + (this.verRetirados ? 'checked' : '') + ' onchange="CATALOGO.verRetirados=this.checked;CATALOGO.pintar()"> Ver retirados</label>' +
      (adm ? '<button class="btn-primary-sm" onclick="CATALOGO.modalMat()">+ Nuevo material</button>' : '') + '</div>' +
      '<div class="table-scroll" id="cat-mat-tabla">' + this.tablaMat(this.filtrarMat(), adm) + '</div>';
  },
  repintarMat() { document.getElementById('cat-mat-tabla').innerHTML = this.tablaMat(this.filtrarMat(), this.puede()); },
  tablaMat(filas, adm) {
    return '<table class="data-tbl" style="min-width:1040px"><thead><tr><th style="width:80px">Código</th><th style="width:120px">Categoría</th><th>Material</th><th style="width:52px">Unid.</th><th style="width:90px;text-align:right">Costo</th><th style="width:100px;text-align:right">Precio de venta</th><th style="width:110px">Proveedor</th><th style="width:80px">Precio al</th>' + (adm ? '<th style="width:170px"></th>' : '') + '</tr></thead><tbody>' +
      (filas.length ? filas.map(x => '<tr' + (x.activo ? '' : ' style="opacity:.55"') + '><td>' + this.esc(x.codigo) + '</td><td style="font-size:12px">' + this.esc(x.categoria) + '</td><td>' + this.esc(x.nombre) + (x.nota ? '<div style="font-size:11.5px;color:#64748B">' + this.esc(x.nota) + '</div>' : '') + (x.activo ? '' : ' <span class="badge badge-gray">Retirado</span>') + '</td><td>' + this.esc(x.unidad) + '</td>' +
        '<td style="text-align:right">' + (x.costo > 0 ? this.m(x.costo) : '—') + '</td><td style="text-align:right"><b>' + this.m(x.precioVenta) + '</b>' + (x.precioFijo > 0 ? '<div style="font-size:11px;color:#64748B">precio fijo</div>' : '') + '</td><td style="font-size:12px">' + this.esc(x.proveedor) + '</td><td style="font-size:12px">' + this.esc(x.fecha) + '</td>' +
        (adm ? '<td><button class="btn-icon btn-icon-edit" onclick="CATALOGO.modalMat(\'' + x.id + '\')">✏️ Editar</button> <button class="btn-icon btn-icon-del" onclick="CATALOGO.retirar(\'mat\',\'' + x.id + '\',' + (x.activo ? 'false' : 'true') + ')">' + (x.activo ? 'Retirar' : 'Reactivar') + '</button></td>' : '') + '</tr>').join('') : '<tr><td colspan="9">No hay materiales con ese filtro.</td></tr>') + '</tbody></table>';
  },

  // ── Margen y cambios ──
  htmlAjustes() {
    const adm = this.puede();
    return '<div class="panel-card" style="max-width:560px;margin-bottom:16px"><h3 style="margin:0 0 6px">Margen sobre materiales</h3>' +
      '<p style="font-size:13px;color:#475569;margin:0 0 10px">Se suma al costo de compra de cada material (no aplica a los de precio fijo, como el aceite dieléctrico). Al cambiarlo se recalculan todos los precios de venta.</p>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="text" id="cat-margen" inputmode="decimal" value="' + this.S.config.margenPct + '" style="width:90px" ' + (adm ? '' : 'disabled') + '> %' +
      (adm ? '<input type="text" id="cat-margen-motivo" placeholder="Nota del cambio (opcional)" style="flex:1;min-width:180px"><button class="btn-primary-sm" onclick="CATALOGO.guardarMargen(this)">Guardar margen</button>' : '') + '</div></div>' +
      (adm ? '<h3 style="margin:0 0 6px">Últimos cambios del catálogo</h3><div id="cat-cambios"><p class="panel-nota">Cargando…</p></div>' : '');
  },
  async cargarCambios() {
    if (!this.puede()) return;
    if (!document.getElementById('cat-cambios')) return;
    let t = null;
    try {
      const r = await API.call('bitacoraListar', { texto: 'CATALOGO', limite: 25 });
      t = document.getElementById('cat-cambios'); if (!t) return;   // la pantalla pudo repintarse mientras llegaba la respuesta
      if (!r || r.exito === false) { t.innerHTML = '<p class="panel-nota">' + this.esc((r && r.error) || 'No se pudo leer') + '</p>'; return; }
      t.innerHTML = '<div class="table-scroll"><table class="data-tbl"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Código</th><th>Detalle</th></tr></thead><tbody>' +
        (r.filas.length ? r.filas.map(f => '<tr><td style="white-space:nowrap">' + this.esc(f.fecha) + '</td><td>' + this.esc(f.usuario) + '</td><td><b>' + this.esc(f.accion.replace('CATALOGO_', '')) + '</b></td><td>' + this.esc(f.id) + '</td><td style="font-size:12.5px">' + this.esc(f.detalle) + '</td></tr>').join('') : '<tr><td colspan="5">Todavía no hay cambios.</td></tr>') + '</tbody></table></div>' +
        '<p class="panel-nota">Cada cambio queda también en la bitácora general (Usuarios → Bitácora de cambios).</p>';
    } catch (e) { t = document.getElementById('cat-cambios'); if (t) t.innerHTML = '<p class="panel-nota">No se pudieron cargar los cambios: ' + this.esc(e.message) + ' <button class="btn-secondary-sm" onclick="CATALOGO.cargarCambios()">Reintentar</button></p>'; }
  },

  // ── Ventana de edición ──
  _modal(titulo, cuerpo, pie) {
    let m = document.getElementById('cat-modal');
    if (!m) { m = document.createElement('div'); m.id = 'cat-modal'; m.className = 'modal-overlay'; m.style.zIndex = 1200; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m) this.cerrar(); }); }
    m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" style="width:520px;max-width:94vw;max-height:92vh;overflow:auto"><div class="modal-header"><span>' + titulo + '</span><button class="modal-close" onclick="CATALOGO.cerrar()" aria-label="Cerrar">×</button></div>' + cuerpo +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn-secondary-sm" onclick="CATALOGO.cerrar()">Cancelar</button>' + pie + '</div></div>';
    m.classList.add('open'); return m;
  },
  cerrar() { const m = document.getElementById('cat-modal'); if (m) m.classList.remove('open'); },
  _campo(id, etq, val, extra) { return '<div class="field-group mb10"><label for="' + id + '">' + etq + '</label><input type="text" id="' + id + '" value="' + this.esc(val) + '" ' + (extra || '') + '></div>'; },

  modalMat(id) {
    if (!this.puede()) return;
    const x = id ? this.S.materiales.find(y => y.id === id) : { nombre: '', categoria: '', unidad: 'UN', costo: 0, precioFijo: 0, proveedor: '', nota: '' };
    if (!x) return;
    const cats = [...new Set(this.S.materiales.map(y => y.categoria))].sort();
    const m = this._modal(id ? 'Editar material ' + this.esc(x.codigo) : 'Nuevo material',
      this._campo('cat-f-nombre', 'Material *', x.nombre) +
      '<div style="display:grid;grid-template-columns:1fr 110px;gap:10px"><div class="field-group mb10"><label for="cat-f-cat">Categoría</label><input type="text" id="cat-f-cat" list="cat-f-cats" value="' + this.esc(x.categoria) + '"><datalist id="cat-f-cats">' + cats.map(c => '<option value="' + this.esc(c) + '">').join('') + '</datalist></div>' + this._campo('cat-f-und', 'Unidad', x.unidad) + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + this._campo('cat-f-costo', 'Costo de compra ($)', x.costo || '', 'inputmode="numeric" oninput="CATALOGO.vistaMat()"') + this._campo('cat-f-fijo', 'Precio de venta fijo ($, opcional)', x.precioFijo || '', 'inputmode="numeric" oninput="CATALOGO.vistaMat()"') + '</div>' +
      '<div id="cat-f-vista" style="font-size:12.5px;color:#475569;margin:-2px 0 10px"></div>' +
      this._campo('cat-f-prov', 'Proveedor', x.proveedor) + this._campo('cat-f-nota', 'Nota', x.nota) +
      (id ? this._campo('cat-f-motivo', 'Nota del cambio (opcional, queda en la bitácora)', '') : ''),
      '<button class="btn-primary-sm" onclick="CATALOGO.guardarMat(this)">Guardar</button>');
    m._id = id || ''; this.vistaMat();
    setTimeout(() => { const i = document.getElementById('cat-f-nombre'); if (i) i.focus(); }, 50);
  },
  vistaMat() {
    const costo = this.num(document.getElementById('cat-f-costo').value), fijo = this.num(document.getElementById('cat-f-fijo').value), c = this.S.config;
    const venta = fijo > 0 ? fijo : Math.round(costo * (1 + c.margenPct / 100) / c.redondeo) * c.redondeo;
    document.getElementById('cat-f-vista').innerHTML = venta ? 'Precio de venta: <b>' + UI.moneda(venta) + '</b>' + (fijo > 0 ? ' (precio fijo)' : ' (costo + ' + c.margenPct + ' %)') : '';
  },
  async guardarMat(btn) {
    const m = document.getElementById('cat-modal'), g = i => { const e = document.getElementById(i); return e ? e.value : ''; };
    const p = { id: m._id || undefined, nombre: g('cat-f-nombre').trim(), categoria: g('cat-f-cat').trim(), unidad: g('cat-f-und').trim(), costo: this.num(g('cat-f-costo')), precioFijo: this.num(g('cat-f-fijo')), proveedor: g('cat-f-prov').trim(), nota: g('cat-f-nota').trim(), motivo: g('cat-f-motivo').trim() };
    if (!p.nombre) { UI.toast('Escriba el nombre del material', 'warn'); return; }
    if (p.costo <= 0 && p.precioFijo <= 0) { UI.toast('Escriba el costo de compra o un precio fijo', 'warn'); return; }
    await this._enviar('catalogoGuardarMaterial', p, btn, 'Material guardado');
  },

  modalSitio(id) {
    if (!this.puede()) return;
    const x = id ? this.S.sitio.find(y => y.id === id) : null;
    if (id && !x) return;
    const sel = id ? '<div style="font-size:13px;margin-bottom:10px"><b>' + this.esc(x.codigoSitio) + '</b> — ' + this.esc(x.descripcion) + '<br>Precio de taller: <b>' + this.m(x.precioTaller) + '</b></div>' :
      '<div class="field-group mb10"><label for="cat-f-taller">Transformador (de la lista de Servicios) *</label><select id="cat-f-taller" onchange="CATALOGO.vistaSitio()"><option value="">Elija…</option>' + this.S.tallerDisponibles.map(t => '<option value="' + this.esc(t.codigo) + '" data-p="' + t.precio + '">' + this.esc(t.codigo + ' — ' + t.descripcion + ' (' + UI.moneda(t.precio) + ')') + '</option>').join('') + '</select></div>';
    const m = this._modal(id ? 'Editar precio en sitio' : 'Agregar transformador en sitio', sel +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + this._campo('cat-f-mov', 'Movilización y personal en campo ($)', x ? x.movilizacion : '', 'inputmode="numeric" oninput="CATALOGO.vistaSitio()"') + this._campo('cat-f-fijo', 'Precio fijo en sitio ($, opcional)', x && x.precioFijo ? x.precioFijo : '', 'inputmode="numeric" oninput="CATALOGO.vistaSitio()"') + '</div>' +
      '<div id="cat-f-vista" style="font-size:12.5px;color:#475569;margin:-2px 0 10px"></div>' + this._campo('cat-f-nota', 'Nota', x ? x.nota : '') +
      (id ? this._campo('cat-f-motivo', 'Nota del cambio (opcional, queda en la bitácora)', '') : ''),
      '<button class="btn-primary-sm" onclick="CATALOGO.guardarSitio(this)">Guardar</button>');
    m._id = id || ''; m._taller = x ? x.precioTaller : null; this.vistaSitio();
  },
  vistaSitio() {
    const m = document.getElementById('cat-modal'), mov = this.num(document.getElementById('cat-f-mov').value), fijo = this.num(document.getElementById('cat-f-fijo').value);
    let taller = m._taller; const s = document.getElementById('cat-f-taller');
    if (s) { const o = s.options[s.selectedIndex]; taller = o && o.dataset.p ? Number(o.dataset.p) : null; }
    const v = document.getElementById('cat-f-vista');
    if (fijo > 0) v.innerHTML = 'Precio en sitio: <b>' + UI.moneda(fijo) + '</b> (precio fijo)';
    else v.innerHTML = taller != null ? 'Precio en sitio: <b>' + UI.moneda(taller + mov) + '</b> (taller ' + UI.moneda(taller) + ' + movilización ' + UI.moneda(mov) + ')' : '';
  },
  async guardarSitio(btn) {
    const m = document.getElementById('cat-modal'), g = i => { const e = document.getElementById(i); return e ? e.value : ''; };
    const p = { id: m._id || undefined, codigoTaller: g('cat-f-taller'), movilizacion: this.num(g('cat-f-mov')), precioFijo: this.num(g('cat-f-fijo')), nota: g('cat-f-nota').trim(), motivo: g('cat-f-motivo').trim() };
    if (!p.id && !p.codigoTaller) { UI.toast('Elija el transformador', 'warn'); return; }
    await this._enviar('catalogoGuardarSitio', p, btn, 'Precio en sitio guardado');
  },

  async retirar(tipo, id, activo) {
    if (!this.puede()) return;
    const lista = tipo === 'mat' ? this.S.materiales : this.S.sitio, x = lista.find(y => y.id === id); if (!x) return;
    const n = tipo === 'mat' ? x.nombre : x.descripcion;
    if (!UI.confirmar((activo ? '¿Reactivar «' : '¿Retirar «') + n + '»?' + (activo ? '' : ' Deja de aparecer en las ofertas nuevas; se puede reactivar cuando quiera.'))) return;
    await this._enviar('catalogoRetirar', { tipo: tipo === 'mat' ? 'material' : 'sitio', id, activo }, null, activo ? 'Reactivado' : 'Retirado');
  },
  async guardarMargen(btn) {
    const pct = parseFloat(String(document.getElementById('cat-margen').value).replace(',', '.'));
    if (!isFinite(pct) || pct < 0 || pct > 300) { UI.toast('El margen debe estar entre 0 y 300', 'warn'); return; }
    if (pct === this.S.config.margenPct) { UI.toast('El margen ya es ese', 'warn'); return; }
    if (!UI.confirmar('¿Cambiar el margen de ' + this.S.config.margenPct + ' % a ' + pct + ' %? Se recalculan todos los precios de venta de materiales.')) return;
    await this._enviar('catalogoGuardarConfig', { margenPct: pct, motivo: (document.getElementById('cat-margen-motivo') || {}).value || '' }, btn, 'Margen actualizado');
  },
  async sembrar(btn) {
    if (!UI.confirmar('¿Cargar el catálogo inicial (72 materiales del inventario del taller y los mantenimientos en sitio)?')) return;
    await this._enviar('catalogoSembrar', {}, btn, 'Catálogo inicial cargado');
  },
  async _enviar(accion, p, btn, okMsg) {
    if (this._ocupado) return; this._ocupado = true; const txt = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
    try {
      const r = await API.call(accion, p);
      if (!r || r.exito === false) { UI.toast((r && r.error) || 'No se pudo guardar', 'err'); return; }
      this.S = r; this.cerrar(); this.pintar(); UI.toast(okMsg, 'ok');
      if (this.vista === 'ajustes') this.cargarCambios();
      // las ofertas toman los precios de la lista de Servicios: se refresca para que «Nueva oferta» ya vea el cambio
      try {
        DatosERP.invalidar(); const d = await DatosERP.obtener();
        if (typeof OFERTAS !== 'undefined' && OFERTAS.DB && d && d.items) { OFERTAS.DB.items = d.items; OFERTAS.renderTablaServicios(); OFERTAS.poblarCatalogo(); }
      } catch (e) { /* el catálogo ya quedó guardado; si falla el refresco, basta recargar la página */ }
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._ocupado = false; if (btn) { btn.disabled = false; if (txt) btn.textContent = txt; } }
  }
};
