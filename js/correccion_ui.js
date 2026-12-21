// «Corregir valor» de una oferta (y del proyecto ligado) + visor de la Bitácora general. Solo ADMINISTRADOR (el servidor lo vuelve a exigir).
const CORRECCION = {
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  puede() { return typeof AUTH !== 'undefined' && AUTH.rol === 'ADMINISTRADOR'; },
  _num(v) { return Math.round(parseFloat(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0); },
  // idOferta: número de la oferta; valorActual: lo que muestra la pantalla desde la que se abrió (se compara con el de la oferta).
  abrir(idOferta, valorActual) {
    if (!this.puede()) { UI.toast('Solo el Administrador puede corregir valores', 'warn'); return; }
    const of = ((typeof OFERTAS !== 'undefined' && OFERTAS.DB && OFERTAS.DB.historial) || []).find(h => String(h.ID_OFERTA) === String(idOferta));
    const total = of ? this._num(of.TOTAL) : this._num(valorActual);
    const pry = ((typeof PROYECTOS !== 'undefined' && PROYECTOS.DB && PROYECTOS.DB.proyectos) || []).filter(p => String(p.ID_OFERTA) === String(idOferta));
    let m = document.getElementById('corr-modal');
    if (!m) { m = document.createElement('div'); m.id = 'corr-modal'; m.className = 'modal-overlay'; m.style.zIndex = 1200; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m) this.cerrar(); }); }
    m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" style="width:460px;max-width:94vw">' +
      '<div class="modal-header"><span>Corregir valor — oferta ' + this.esc(idOferta) + '</span><button class="modal-close" onclick="CORRECCION.cerrar()" aria-label="Cerrar">×</button></div>' +
      '<div style="font-size:13px;margin-bottom:10px">Valor actual de la oferta: <b>' + UI.moneda(total) + '</b>' +
      (pry.length ? '<br>Proyecto' + (pry.length > 1 ? 's' : '') + ' ligado' + (pry.length > 1 ? 's' : '') + ': ' + pry.map(p => '<b>' + this.esc(p.ID_PROYECTO) + '</b> (' + this.esc(p.ESTADO) + ', ' + UI.moneda(p.VALOR || 0) + ')').join('; ') : '<br>No tiene proyecto ligado.') + '</div>' +
      '<div class="field-group mb10"><label for="corr-valor">Valor nuevo (con IVA, en pesos) *</label><input type="text" id="corr-valor" inputmode="numeric" autocomplete="off" oninput="CORRECCION.vista()"></div>' +
      '<div id="corr-vista" style="font-size:12.5px;color:#64748B;margin:-4px 0 10px"></div>' +
      '<div class="field-group mb10"><label for="corr-motivo">Motivo (obligatorio) *</label><textarea id="corr-motivo" rows="3" placeholder="Ej.: valor real facturado en Siigo FES-30"></textarea></div>' +
      '<div style="font-size:12px;color:#64748B;margin-bottom:12px">Si el proyecto ligado no está facturado y tiene el valor anterior, toma el valor nuevo. Queda registrado en la bitácora general, en la de la oferta y en la del proyecto, con su nombre y la fecha.</div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn-secondary-sm" onclick="CORRECCION.cerrar()">Cancelar</button><button class="btn-primary-sm" id="corr-guardar" onclick="CORRECCION.guardar(this)">Guardar corrección</button></div></div>';
    m._id = idOferta; m._total = total; m.classList.add('open');
    setTimeout(() => { const i = document.getElementById('corr-valor'); if (i) i.focus(); }, 50);
  },
  cerrar() { const m = document.getElementById('corr-modal'); if (m) m.classList.remove('open'); },
  vista() {
    const m = document.getElementById('corr-modal'), v = this._num(document.getElementById('corr-valor').value), c = document.getElementById('corr-vista');
    if (!v) { c.textContent = ''; return; }
    const d = v - m._total; c.innerHTML = 'Quedaría en <b>' + UI.moneda(v) + '</b> (' + (d === 0 ? 'sin cambio' : (d > 0 ? '+' : '−') + UI.moneda(Math.abs(d))) + ')';
  },
  async guardar(btn) {
    const m = document.getElementById('corr-modal'), valor = this._num(document.getElementById('corr-valor').value), motivo = document.getElementById('corr-motivo').value.trim();
    if (!valor) { UI.toast('Escriba el valor nuevo', 'warn'); return; }
    if (!motivo) { UI.toast('El motivo es obligatorio', 'warn'); return; }
    if (valor === m._total) { UI.toast('El valor nuevo es igual al actual', 'warn'); return; }
    if (!UI.confirmar('¿Cambiar la oferta ' + m._id + ' de ' + UI.moneda(m._total) + ' a ' + UI.moneda(valor) + '?')) return;
    btn.disabled = true; btn.textContent = 'Guardando…';
    try {
      const r = await API.call('corregirTotalOferta', { id: m._id, total: valor, motivo });
      if (!r || r.exito === false) { UI.toast((r && r.error) || 'No se pudo corregir', 'err'); btn.disabled = false; btn.textContent = 'Guardar corrección'; return; }
      this.cerrar();
      UI.toast('Valor corregido a ' + UI.moneda(r.total) + (r.avisoProyecto ? '. ' + r.avisoProyecto : '') + (r.fallosRegistro && r.fallosRegistro.length ? ' ⚠ No se pudo escribir en: ' + r.fallosRegistro.join('; ') : ''), r.fallosRegistro && r.fallosRegistro.length ? 'warn' : 'ok');
      await this.refrescar(m._id);
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Guardar corrección'; }
  },
  async refrescar(idOferta) {
    try {
      DatosERP.invalidar(); API.clearCache('panelEstadoOfertas', {});
      if (typeof OFERTAS !== 'undefined' && OFERTAS.recargar) await OFERTAS.recargar();
      if (typeof HX !== 'undefined' && HX.cargar) { try { HX.cargar(false); HX.cerrar && HX.cerrar(); } catch (e) {} }
      if (typeof PROYECTOS !== 'undefined' && PROYECTOS.DB) {
        const lista = await API.call('obtenerProyectos');
        PROYECTOS.DB.proyectos = Array.isArray(lista) ? lista : (lista.data || lista.proyectos || PROYECTOS.DB.proyectos);
        if (PROYECTOS.renderTabla) PROYECTOS.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
        const abierto = document.getElementById('pry-detalle-id')?.value;
        if (abierto && document.getElementById('pry-modal-detalle')?.classList.contains('open')) await PROYECTOS.abrirDetalle(abierto);
      }
      if (typeof BITACORA_UI !== 'undefined') BITACORA_UI.cargar();
    } catch (e) { /* la corrección ya quedó guardada; si falla el refresco, basta recargar la página */ }
  }
};

// Visor de la bitácora general (dentro de Usuarios, solo Administrador).
const BITACORA_UI = {
  esc: CORRECCION.esc, filtro: { texto: '', accion: '', desde: '', hasta: '' }, limite: 200,
  init() {
    const caja = document.getElementById('bit-caja'); if (!caja) return;
    caja.innerHTML = '<div class="module-toolbar" style="flex-wrap:wrap;gap:8px">' +
      '<input type="search" id="bit-texto" placeholder="Buscar (oferta, factura, usuario, motivo…)" style="flex:1;min-width:200px" onkeydown="if(event.key===\'Enter\')BITACORA_UI.buscar()">' +
      '<select id="bit-accion"><option value="">Todas las acciones</option></select>' +
      '<label style="font-size:12px">Desde <input type="date" id="bit-desde"></label><label style="font-size:12px">Hasta <input type="date" id="bit-hasta"></label>' +
      '<button class="btn-secondary-sm" onclick="BITACORA_UI.buscar()">Buscar</button></div>' +
      '<div id="bit-tabla"><p class="panel-nota">Cargando…</p></div>';
    this.cargar();
  },
  buscar() {
    this.filtro = { texto: document.getElementById('bit-texto').value, accion: document.getElementById('bit-accion').value, desde: document.getElementById('bit-desde').value, hasta: document.getElementById('bit-hasta').value };
    this.limite = 200; this.cargar();
  },
  async cargar() {
    const t = document.getElementById('bit-tabla'); if (!t) return;
    try {
      const r = await API.call('bitacoraListar', Object.assign({ limite: this.limite }, this.filtro));
      if (!r || r.exito === false) { t.innerHTML = '<p class="panel-nota">' + this.esc((r && r.error) || 'No se pudo leer la bitácora') + '</p>'; return; }
      const sel = document.getElementById('bit-accion'), actual = this.filtro.accion;
      if (sel && sel.options.length <= 1) sel.innerHTML = '<option value="">Todas las acciones</option>' + (r.acciones || []).map(a => '<option' + (a === actual ? ' selected' : '') + '>' + this.esc(a) + '</option>').join('');
      t.innerHTML = (r.aviso ? '<p class="panel-nota">' + this.esc(r.aviso) + '</p>' : '') +
        '<div class="table-scroll"><table class="data-tbl"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Documento</th><th>Detalle</th></tr></thead><tbody>' +
        (r.filas.length ? r.filas.map(f => '<tr><td style="white-space:nowrap">' + this.esc(f.fecha) + '</td><td>' + this.esc(f.usuario) + '</td><td><b>' + this.esc(f.accion) + '</b></td><td>' + this.esc(f.id) + '</td><td style="font-size:12.5px">' + this.esc(f.detalle) + '</td></tr>').join('') : '<tr><td colspan="5">No hay registros con ese filtro.</td></tr>') +
        '</tbody></table></div><p class="panel-nota">Mostrando ' + r.filas.length + ' de ' + r.total + ' (los más recientes primero). Solo lectura.' +
        (r.total > r.filas.length ? ' <button class="btn-secondary-sm" onclick="BITACORA_UI.mas()">Ver más</button>' : '') + '</p>';
    } catch (e) { t.innerHTML = '<p class="panel-nota">No se pudo cargar la bitácora: ' + this.esc(e.message) + '</p>'; }
  },
  mas() { this.limite = Math.min(1000, this.limite + 300); this.cargar(); }
};
