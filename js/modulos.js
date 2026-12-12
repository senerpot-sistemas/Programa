/**
 * SENERPOT — proyectos.js v1.0
 * Gestión de órdenes de servicio y proyectos.
 * Módulo nuevo — conecta Ofertas con Contabilidad.
 */

const PROYECTOS = {

  DB: { proyectos: [], historial: [], clientes: [] },

  ESTADOS: ['POR_INICIAR','EN_PROGRESO','PAUSADO','TERMINADO','FACTURADO','COBRADO'],
  ESTADO_COLORS: {
    POR_INICIAR:'badge-gray', EN_PROGRESO:'badge-blue', PAUSADO:'badge-orange',
    TERMINADO:'badge-green', FACTURADO:'badge-blue', COBRADO:'badge-green'
  },

  // ── INIT ────────────────────────────────────
  async init() {
    try {
      const data = await DatosERP.obtener();
      this.DB = data;
      this.render();
      this.cargarObjetos();   // el objeto de cada oferta llega aparte (liviano) y se pinta debajo del nombre
    } catch(e) { UI.toast('Error cargando proyectos: ' + e.message, 'err'); return false; }
  },

  _objetos: null,
  async cargarObjetos() {
    try {
      this._objetos = await API.call('obtenerObjetosProyectos');
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
    } catch (e) { /* sin objeto: la lista funciona igual */ }
  },

  render() {
    this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
    this.poblarSelectOfertas();
    this.poblarSelectClientes();
  },

  // ── TABS ────────────────────────────────────
  tab(id) {
    if (id === 'nuevo') this.poblarResponsableNuevo();
    document.querySelectorAll('#view-proyectos .subtab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('#view-proyectos .subview').forEach(v => v.classList.remove('active'));
    document.getElementById('pryt-' + id)?.classList.add('active');
    document.getElementById('pryv-' + id)?.classList.add('active');
  },

  // ── RENDER TABLA ────────────────────────────
  renderTabla(filtroEstado = '') {
    const tbody = document.getElementById('pry-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    this.renderRevisiones();
    let lista = [...(this.DB.proyectos || [])].reverse();
    // Filtro por cliente: se combina con el de estado; no distingue mayúsculas ni tildes y basta una parte del nombre.
    const plano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const opciones = document.getElementById('pry-clientes-filtro');
    if (opciones) {
      const nombres = new Map(); lista.forEach(p => { if (plano(p.CLIENTE)) nombres.set(plano(p.CLIENTE), String(p.CLIENTE).trim()); });
      opciones.innerHTML = '';
      [...nombres.values()].sort((a, b) => a.localeCompare(b, 'es')).forEach(n => { const o = document.createElement('option'); o.value = n; opciones.appendChild(o); });
    }
    const cliente = plano(document.getElementById('pry-filtro-cliente')?.value);
    if (cliente) lista = lista.filter(p => plano(p.CLIENTE).includes(cliente));
    // Vista por defecto «ACTIVOS»: lo facturado y lo cobrado ya no estorba; se ve con el filtro «Facturados y cobrados» o «Todos los estados».
    const FUERA = ['FACTURADO', 'COBRADO'];
    const nFuera = lista.filter(p => FUERA.includes(p.ESTADO)).length;
    if (filtroEstado === 'ACTIVOS') lista = lista.filter(p => !FUERA.includes(p.ESTADO));
    else if (filtroEstado === 'FACTURADOS_COBRADOS') lista = lista.filter(p => FUERA.includes(p.ESTADO));
    else if (filtroEstado) lista = lista.filter(p => p.ESTADO === filtroEstado);
    const resumen = document.getElementById('pry-resumen-vista');
    if (resumen) {
      resumen.innerHTML = filtroEstado === 'ACTIVOS'
        ? '<b>' + lista.length + '</b> activos' + (nFuera ? ' · ' + nFuera + ' facturados o cobrados fuera de la vista — <a href="#" onclick="PROYECTOS.verFacturados();return false;">verlos</a>' : '')
        : (filtroEstado === 'FACTURADOS_COBRADOS' ? '<b>' + lista.length + '</b> facturados o cobrados — <a href="#" onclick="PROYECTOS.verActivos();return false;">volver a los activos</a>' : '<b>' + lista.length + '</b> proyectos');
    }
    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#888;">' + (cliente ? 'No hay proyectos de ese cliente con este filtro de estado.' : filtroEstado === 'ACTIVOS' ? 'No hay proyectos activos.' : filtroEstado === 'FACTURADOS_COBRADOS' ? 'No hay proyectos facturados ni cobrados.' : 'No hay proyectos. Crea uno nuevo.') + '</td></tr>';
      return;
    }
    // Números repetidos: se marcan y se corrigen aquí; «Ver» y «Cambiar estado» actuarían sobre el otro.
    const veces = {}; (this.DB.proyectos || []).forEach(x => veces[x.ID_PROYECTO] = (veces[x.ID_PROYECTO] || 0) + 1);
    const admin = typeof AUTH === 'undefined' || AUTH.rol === 'ADMINISTRADOR';
    lista.forEach(p => {
      const badgeClass = this.ESTADO_COLORS[p.ESTADO] || 'badge-gray';
      const repetido = veces[p.ID_PROYECTO] > 1;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><b>${p.ID_PROYECTO}</b>${repetido ? '<div style="color:#DC2626;font-size:11px;font-weight:700;">Número repetido</div><div style="color:#64748B;font-size:11px;">' + (p.ID_OFERTA || 'sin oferta') + '<br>creado ' + String(p.FECHA_CREACION || '').slice(0, 10) + '</div>' : ''}</td>
        <td>${p.NOMBRE || '-'}${(this._objetos && this._objetos[p.ID_PROYECTO]) ? '<div style="font-size:11.5px;color:#64748B;font-weight:400;margin-top:2px;line-height:1.3;max-width:420px;">' + String(this._objetos[p.ID_PROYECTO]).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>' : ''}</td>
        <td>${p.CLIENTE || '-'}</td>
        <td>${UI.moneda(p.VALOR || 0)}</td>
        <td><span class="badge ${badgeClass}">${p.ESTADO || '-'}</span></td>
        <td>${p.REF_FACTURA_SIGO || '<span style="color:#ccc">—</span>'}</td>
        <td style="text-align:center;white-space:${repetido ? 'normal' : 'nowrap'};">
          ${!repetido ? `<button class="btn-row-action" onclick="PROYECTOS.abrirDetalle('${p.ID_PROYECTO}',this)">Ver</button>
          <button class="btn-row-more" onclick="PROYECTOS.cambiarEstado('${p.ID_PROYECTO}',this)">Cambiar estado</button>`
            : admin ? `<button class="btn-row-action" onclick="PROYECTOS.corregirRepetido(${Number(p._rowIndex)},'renumerar',this)">Dar número nuevo</button>
          <button class="btn-danger-sm" onclick="PROYECTOS.corregirRepetido(${Number(p._rowIndex)},'eliminar',this)">Eliminar este</button>`
            : '<span style="font-size:11px;color:#64748B;">Pídale al administrador que lo corrija</span>'}
        </td>`;
      tbody.appendChild(tr);
    });
  },

  filtrar() {
    const estado = document.getElementById('pry-filtro-estado')?.value || '';
    this.renderTabla(estado);
  },
  verFacturados() { const s = document.getElementById('pry-filtro-estado'); if (s) s.value = 'FACTURADOS_COBRADOS'; this.filtrar(); },
  verActivos() { const s = document.getElementById('pry-filtro-estado'); if (s) s.value = 'ACTIVOS'; this.filtrar(); },

  // ── NUEVO PROYECTO ──────────────────────────
  poblarSelectOfertas() {
    const sel = document.getElementById('pry-sel-oferta');
    if (!sel) return;
    sel.innerHTML = '<option value="">— Sin oferta relacionada —</option>';
    (this.DB.historial || []).forEach(h => {
      const opt = document.createElement('option');
      opt.value = h.ID_OFERTA;
      opt.text  = h.ID_OFERTA + ' — ' + h.CLIENTE + ' (' + h.TOTAL + ')';
      sel.add(opt);
    });
  },

  poblarSelectClientes() {
    const sel = document.getElementById('pry-sel-cliente');
    if (!sel) return;
    sel.innerHTML = '<option value="">— Seleccionar cliente —</option>';
    (this.DB.clientes || []).forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.EMPRESA_NOMBRE || c.EMPRESA;
      opt.text  = c.EMPRESA_NOMBRE || c.EMPRESA;
      sel.add(opt);
    });
  },

  async autoLlenarCliente() {
    const idOferta = document.getElementById('pry-sel-oferta')?.value;
    if (!idOferta) return;
    const oferta = (this.DB.historial || []).find(h => h.ID_OFERTA === idOferta);
    if (!oferta) return;
    const selCli = document.getElementById('pry-sel-cliente');
    if (selCli) selCli.value = oferta.CLIENTE;
    const valInput = document.getElementById('pry-valor');
    if (valInput && oferta.TOTAL) {
      const num = parseFloat(String(oferta.TOTAL).replace(/[^0-9]/g, ''));
      if (!isNaN(num)) valInput.value = num;
    }
    // El objeto de la oferta (qué es el trabajo, no solo quién es el
    // cliente) es lo que de verdad distingue un proyecto de otro cuando un
    // mismo cliente tiene varias ofertas — antes el nombre sugerido era
    // siempre "Proyecto <Cliente>", igual para las tres, sin forma de
    // saber cuál proyecto correspondía a cuál oferta. Se saca del
    // DATA_JSON de la oferta (el mismo campo que se ve en "Ver resumen"
    // del historial de Ofertas) — DATA_JSON ya no viene en el listado
    // masivo (ver obtenerDatosCompletos en Datos.gs), así que se pide
    // puntual si hace falta.
    let dataJsonStr = oferta.DATA_JSON;
    if (!dataJsonStr && oferta.TIENE_DATA_JSON) {
      try {
        const res = await API.call('obtenerDetalleOferta', { idOferta: oferta.ID_OFERTA });
        if (res.exito) dataJsonStr = res.dataJson;
      } catch(e) {}
    }
    let objeto = '';
    if (dataJsonStr) {
      try { objeto = JSON.parse(dataJsonStr)?.textos?.objeto || ''; } catch(e) {}
    }
    const objetoCorto = objeto.length > 50 ? objeto.slice(0, 47) + '...' : objeto;

    const nomInput = document.getElementById('pry-nombre');
    if (nomInput && !nomInput.value) {
      nomInput.value = 'Proyecto ' + oferta.CLIENTE + (objetoCorto ? ' — ' + objetoCorto : '');
    }
    // El objeto completo (sin truncar) queda también en Notas, para que no
    // se pierda aunque el nombre del proyecto se recorte o se edite luego.
    const notasInput = document.getElementById('pry-notas');
    if (notasInput && !notasInput.value && objeto) {
      notasInput.value = 'Objeto de la oferta ' + idOferta + ': ' + objeto;
    }
  },

  // ── RESPONSABLE: se elige de la lista de usuarios activos (técnico, ingeniería, administrador); se guarda el NOMBRE DE USUARIO ──
  // (NODIA Campo asigna los proyectos comparando este campo con el usuario de la persona.)
  _responsables: null,
  async cargarResponsables(forzar) {
    if (this._responsables && !forzar) return this._responsables;
    try { this._responsables = await API.call('listarResponsables'); } catch (e) { this._responsables = this._responsables || []; }
    return this._responsables;
  },
  _opcionesResponsable(actual) {
    const lista = this._responsables || [];
    const act = String(actual || '').trim();
    const hay = lista.some(u => String(u.usuario).toLowerCase() === act.toLowerCase());
    const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const NOMBRES = { ADMINISTRADOR: 'Administrador', GERENTE_ADMINISTRATIVO: 'Gerente administrativo', TECNICO: 'Técnico', INGENIERIA: 'Ingeniería' };
    return '<option value="">Sin asignar</option>'
      + (act && !hay ? '<option value="' + esc(act) + '" selected>' + esc(act) + ' (texto antiguo: elija un usuario)</option>' : '')
      + lista.map(u => '<option value="' + esc(u.usuario) + '"' + (hay && String(u.usuario).toLowerCase() === act.toLowerCase() ? ' selected' : '') + '>' + esc(u.nombre || u.usuario) + ' — ' + esc(NOMBRES[u.rol] || u.rol) + ' (' + esc(u.usuario) + ')</option>').join('');
  },
  async poblarResponsableNuevo() {
    const sel = document.getElementById('pry-tecnico');
    if (!sel) return;
    await this.cargarResponsables();
    sel.innerHTML = this._opcionesResponsable('');
  },

  async crearProyecto() {
    const nombre   = document.getElementById('pry-nombre')?.value?.trim();
    const cliente  = document.getElementById('pry-sel-cliente')?.value;
    const idOferta = document.getElementById('pry-sel-oferta')?.value;
    const valor    = document.getElementById('pry-valor')?.value;
    const tecnico  = document.getElementById('pry-tecnico')?.value?.trim();
    const notas    = document.getElementById('pry-notas')?.value?.trim();

    if (!nombre || !cliente) { UI.toast('Nombre y cliente son requeridos', 'warn'); return; }

    const btn = document.getElementById('pry-btn-crear');
    UI.spin(btn, true);
    try {
      // Fase 3: antes eran DOS round-trips (crearProyecto + obtenerDatos
      // completo). El backend ya devuelve el proyecto nuevo directamente
      // — se agrega en memoria y se refresca solo la tabla de proyectos.
      // No hace falta poblarSelectOfertas()/poblarSelectClientes(): esta
      // acción no toca DB.historial ni DB.clientes.
      const res = await API.call('crearProyecto', { nombre, cliente, idOferta, valor, tecnico, notas });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      DatosERP.invalidar();
      Store.upsert(this.DB.proyectos, res.data);
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      // Limpiar formulario
      ['pry-nombre','pry-valor','pry-tecnico','pry-notas'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      document.getElementById('pry-sel-oferta').value = '';
      document.getElementById('pry-sel-cliente').value = '';
      UI.toast('Proyecto ' + res.idProyecto + ' creado', 'ok');
      this.tab('lista');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { UI.spin(btn, false); }
  },

  // ── DETALLE / CAMBIAR ESTADO ─────────────────
  async abrirDetalle(id, btn) {
    if (this._abriendoDetalle) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id);
    if (!p) return;
    const panel = document.getElementById('pry-detalle');
    if (!panel) return;
    this._abriendoDetalle = true;
    if (btn) UI.spinIcon(btn, true);
    await this.cargarResponsables();   // lista de usuarios para el selector de Responsable
    // Objeto de la oferta vinculada — se busca en vivo aquí (no depende de
    // que el proyecto ya tenga NOTAS con el objeto guardado), así que esto
    // también sirve para proyectos creados antes de este cambio, donde el
    // nombre no bastaba para distinguir cuál oferta era cuál. DATA_JSON ya
    // no viene en el listado masivo (ver obtenerDatosCompletos en
    // Datos.gs), así que se pide puntual si hace falta.
    let objetoOferta = '';
    if (p.ID_OFERTA) {
      const ofertaLigada = (this.DB.historial || []).find(h => h.ID_OFERTA === p.ID_OFERTA);
      let dataJsonStr = ofertaLigada?.DATA_JSON;
      if (!dataJsonStr && ofertaLigada?.TIENE_DATA_JSON) {
        try {
          const res = await API.call('obtenerDetalleOferta', { idOferta: ofertaLigada.ID_OFERTA });
          if (res.exito) dataJsonStr = res.dataJson;
        } catch(e) {}
      }
      if (dataJsonStr) {
        try { objetoOferta = JSON.parse(dataJsonStr)?.textos?.objeto || ''; } catch(e) {}
      }
    }
    panel.innerHTML = `
      <div class="field-grid-2" style="margin-bottom:14px;">
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Proyecto</div><div style="font-weight:500">${p.ID_PROYECTO}</div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Estado</div><div><span class="badge ${this.ESTADO_COLORS[p.ESTADO]||'badge-gray'}">${p.ESTADO}</span></div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Nombre</div><div>${p.NOMBRE||'-'}</div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Cliente</div><div>${p.CLIENTE||'-'}</div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Valor</div><div style="font-weight:700;color:var(--primary)">${UI.moneda(p.VALOR||0)}</div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Oferta</div><div>${p.ID_OFERTA||'—'}${objetoOferta ? `<div style="font-size:11.5px;color:#64748B;font-weight:400;margin-top:2px;">${objetoOferta}</div>` : ''}</div></div>
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Ref. Factura SIGO</div><div>${p.REF_FACTURA_SIGO||'—'}</div></div>
        <div>
          <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Responsable</div>
          <div style="display:flex;gap:6px;">
            <select id="pry-responsable-input" style="flex:1;min-width:0;padding:4px 6px;border:1px solid #ccc;border-radius:4px;font-size:13px;">${PROYECTOS._opcionesResponsable(p.TECNICO)}</select>
            <button class="btn-icon" style="color:var(--primary)" onclick="PROYECTOS.guardarResponsable('${id}',this)" title="Guardar responsable">✓</button>
          </div>
        </div>
      </div>
      ${this.bloqueFactura(p, id)}
      ${this.bloqueFechas(p, id)}
      ${p.NOTAS ? `<div style="background:#f9fafb;padding:10px;border-radius:6px;font-size:13px;margin-bottom:14px;"><b>Notas:</b> ${p.NOTAS}</div>` : ''}
      <div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Presupuesto del proyecto</div>
          ${p.ID_OFERTA ? `<button class="btn-icon" style="color:var(--primary)" onclick="PROYECTOS.copiarDeOferta('${id}',this)" title="Copiar ítems de la oferta ${p.ID_OFERTA}">📋</button>` : ''}
        </div>
        <div id="pry-presupuesto-lista" style="font-size:12.5px;">Cargando…</div>
        <div class="pry-pres-form" style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;">
          <input type="text" id="pry-pres-desc" class="pry-pres-desc-input" list="pry-pres-dl" placeholder="Descripción (busca en compras ya hechas)" style="flex:2;min-width:160px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:12px;" oninput="PROYECTOS.sugerirDesdeCompra(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();PROYECTOS.agregarLineaLocal('${id}');}">
          <datalist id="pry-pres-dl"></datalist>
          <input type="number" id="pry-pres-cant" class="pry-pres-num-input" placeholder="Cant." value="1" style="width:55px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:12px;" onkeydown="if(event.key==='Enter'){event.preventDefault();PROYECTOS.agregarLineaLocal('${id}');}">
          <input type="text" id="pry-pres-unidad" class="pry-pres-num-input" placeholder="UN" value="UN" style="width:45px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:12px;">
          <input type="number" id="pry-pres-costo" class="pry-pres-num-input" placeholder="Costo unit." style="width:90px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:12px;" onkeydown="if(event.key==='Enter'){event.preventDefault();PROYECTOS.agregarLineaLocal('${id}');}">
          <button class="btn-primary-sm pry-pres-btn" onclick="PROYECTOS.agregarLineaLocal('${id}')">+ Agregar a la lista</button>
        </div>
        <div id="pry-pres-hint" style="font-size:11px;color:#888;margin-top:4px;"></div>
        <div id="pry-pres-guardar-wrap" style="display:none;margin-top:10px;">
          <button class="btn-generate" id="pry-pres-btn-guardar" onclick="PROYECTOS.guardarPresupuestoLote('${id}', this)" style="width:100%;background:#F59E0B;">
            Guardar presupuesto (<span id="pry-pres-count">0</span> líneas sin guardar)
          </button>
        </div>
        <div id="pry-presupuesto-resumen" style="text-align:right;font-size:13px;margin-top:8px;"></div>
      </div>
      ${this.bloqueComprasProyecto(id)}
      ${this.bloqueGastosCampo()}
      <div style="border-top:1px solid var(--border);padding-top:14px;">
        <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:8px;">Bitácora — avances, materiales, novedades</div>
        <div id="pry-comentarios-lista" style="max-height:200px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">Cargando…</div>
        <div style="display:flex;gap:6px;">
          <input type="text" id="pry-comentario-nuevo" placeholder="Ej: se visitó el sitio, falta el material X..." style="flex:1;padding:8px;border:1px solid #ccc;border-radius:4px;font-size:13px;" onkeydown="if(event.key==='Enter')PROYECTOS.agregarComentario('${id}')">
          <button class="btn-primary-sm" onclick="PROYECTOS.agregarComentario('${id}',this)">Agregar</button>
        </div>
      </div>`;
    document.getElementById('pry-modal-detalle')?.classList.add('open');
    document.getElementById('pry-detalle-id').value = id;
    this._presupuestoPendiente = []; // limpio al abrir — no arrastrar líneas sin guardar de otro proyecto
    this.poblarDatalistCompras();
    this._gastoCampo = null;   // limpio al abrir — no arrastrar el total de campo de otro proyecto
    this.cargarPresupuesto(id);
    this.cargarGastosCampo(id);
    // El botón de eliminar solo se muestra a ADMINISTRADOR — esto es solo
    // para que la interfaz tenga sentido, la restricción real ya la aplica
    // el servidor (ver eliminarProyecto en PERMISOS, Auth.gs).
    const btnEliminar = document.getElementById('pry-btn-eliminar');
    if (btnEliminar) btnEliminar.style.display = (typeof AUTH !== 'undefined' && (AUTH.rol === 'ADMINISTRADOR' || AUTH.rol === 'GERENTE_ADMINISTRATIVO')) ? '' : 'none';
    this.cargarComentarios(id);
    this._abriendoDetalle = false;
    if (btn) UI.spinIcon(btn, false);
  },

  // Fechas reales: un proyecto puede registrarse o actualizarse semanas después de aprobado, iniciado o terminado.
  _isoDeFecha(v) {
    const s = String(v || '').trim(); let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    m = /^\d{4}-\d{2}-\d{2}/.exec(s); return m ? m[0] : '';
  },
  bloqueFactura(p, id) {
    const puede = typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'TECNICO', 'INGENIERIA'].includes(AUTH.rol);
    if (!puede || !['TERMINADO', 'FACTURADO', 'COBRADO'].includes(p.ESTADO)) return '';
    const v = String(p.REF_FACTURA_SIGO || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:14px;"><label style="flex:1;min-width:180px;font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Número de factura' +
      '<input type="text" id="pry-f-factura" maxlength="40" value="' + v + '" placeholder="Ej: FES 24" style="display:block;width:100%;margin-top:4px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:13px;"></label>' +
      '<button class="btn-primary-sm" onclick="PROYECTOS.guardarFactura(\'' + id + '\',this)">Guardar factura</button></div>';
  },

  async guardarFactura(id, btn) {
    if (this._guardandoFactura) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id);
    const ref = (document.getElementById('pry-f-factura')?.value || '').trim();
    if (!p) return;
    if (!ref) { UI.toast('Escriba el número de la factura', 'warn'); return; }
    this._guardandoFactura = true;
    if (btn) btn.disabled = true;
    try {
      const res = await API.call('actualizarEstadoProyecto', { id, estado: p.ESTADO, refFacturaSigo: ref });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      Store.upsert(this.DB.proyectos, res.data);
      DatosERP.invalidar();
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      UI.toast('Factura guardada', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoFactura = false; if (btn) btn.disabled = false; }
  },

  // ── DATOS POR REVISAR (solo administrador): lo que descuadra el Panel ──
  revisiones() {
    const pry = this.DB.proyectos || [], ofs = this.DB.historial || [];
    const k = v => String(v || '').trim().toUpperCase(), num = v => parseFloat(String(v || '0').replace(/[^0-9]/g, '')) || 0;
    const porOferta = {}, veces = {};
    pry.forEach(p => { veces[p.ID_PROYECTO] = (veces[p.ID_PROYECTO] || 0) + 1; if (k(p.ID_OFERTA)) (porOferta[k(p.ID_OFERTA)] = porOferta[k(p.ID_OFERTA)] || []).push(p); });
    const r = [], agrega = (titulo, lista) => { if (lista.length) r.push({ titulo, lista }); };
    agrega('Números de proyecto repetidos', Object.keys(veces).filter(i => veces[i] > 1));
    agrega('Ofertas con más de un proyecto', Object.values(porOferta).filter(l => l.length > 1).map(l => l[0].ID_OFERTA + ': ' + l.map(p => p.ID_PROYECTO).join(' y ')));
    agrega('Ofertas aprobadas sin proyecto', ofs.filter(o => o.ESTADO === 'APROBADA' && !porOferta[k(o.ID_OFERTA)]).map(o => o.ID_OFERTA + ' · ' + o.CLIENTE + ' · ' + UI.moneda(num(o.TOTAL))));
    const dif = [];
    ofs.forEach(o => (porOferta[k(o.ID_OFERTA)] || []).forEach(p => { const v = Math.round(Number(p.VALOR) || 0); if (num(o.TOTAL) && v !== num(o.TOTAL)) dif.push(p.ID_PROYECTO + ': ' + UI.moneda(v) + ' / oferta ' + o.ID_OFERTA + ': ' + UI.moneda(num(o.TOTAL))); }));
    agrega('Valor distinto al de su oferta (confirme si son adicionales)', dif);
    agrega('Facturados sin número de factura', pry.filter(p => ['FACTURADO', 'COBRADO'].includes(p.ESTADO) && !String(p.REF_FACTURA_SIGO || '').trim()).map(p => p.ID_PROYECTO + ' · ' + p.CLIENTE));
    const term = pry.filter(p => p.ESTADO === 'TERMINADO');
    agrega('Terminados sin facturar (' + UI.moneda(term.reduce((s, p) => s + (Number(p.VALOR) || 0), 0)) + ')', term.map(p => p.ID_PROYECTO + ' · ' + p.CLIENTE + ' · ' + UI.moneda(Number(p.VALOR) || 0)));
    return r;
  },

  renderRevisiones() {
    const caja = document.getElementById('pry-revisar');
    if (!caja) return;
    const admin = typeof AUTH === 'undefined' || AUTH.rol === 'ADMINISTRADOR';
    const r = admin ? this.revisiones() : [];
    const total = r.reduce((s, x) => s + x.lista.length, 0);
    const abierto = !!caja.querySelector('details[open]');
    caja.innerHTML = '';
    if (!total) return;
    const d = document.createElement('details');
    d.open = abierto;
    d.style.cssText = 'margin:0 0 12px;padding:10px 14px;border:1px solid #F59E0B;border-radius:8px;background:#FFFBEB;font-size:13px;';
    const s = document.createElement('summary');
    s.style.cssText = 'cursor:pointer;font-weight:700;color:#92400E;';
    s.textContent = 'Datos por revisar: ' + total;
    d.appendChild(s);
    r.forEach(x => {
      const h = document.createElement('div'); h.style.cssText = 'margin-top:10px;font-weight:700;color:#334155;'; h.textContent = x.titulo + ' (' + x.lista.length + ')'; d.appendChild(h);
      const ul = document.createElement('ul'); ul.style.cssText = 'margin:4px 0 0;padding-left:18px;color:#475569;';
      x.lista.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
      d.appendChild(ul);
    });
    caja.appendChild(d);
  },

  bloqueFechas(p, id) {
    const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
    const campo = (inputId, rotulo, valor) => '<label style="flex:1;min-width:140px;font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">' + rotulo +
      '<input type="date" id="' + inputId + '" max="' + hoy + '" value="' + this._isoDeFecha(valor) + '" data-antes="' + this._isoDeFecha(valor) + '" style="display:block;width:100%;margin-top:4px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:13px;"></label>';
    const puede = typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'TECNICO', 'INGENIERIA'].includes(AUTH.rol);
    return '<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">' +
      campo('pry-f-creacion', 'Aprobado / creado', p.FECHA_CREACION) + campo('pry-f-inicio', 'Inicio', p.FECHA_INICIO) + campo('pry-f-fin', 'Fin', p.FECHA_FIN) +
      (puede ? '<button class="btn-primary-sm" onclick="PROYECTOS.guardarFechas(\'' + id + '\',this)">Guardar fechas</button>' : '') +
      '</div><div style="font-size:11px;color:#888;margin-top:4px;">Si se aprobó, inició o terminó antes, ponga la fecha real.</div></div>';
  },

  async guardarFechas(id, btn) {
    if (this._guardandoFechas) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id);
    if (!p) return;
    const datos = {};   // solo se envía lo que cambió
    [['fechaCreacion', 'pry-f-creacion'], ['fechaInicio', 'pry-f-inicio'], ['fechaFin', 'pry-f-fin']].forEach(([k, el]) => {
      const i = document.getElementById(el); if (i && i.value && i.value !== i.dataset.antes) datos[k] = i.value;
    });
    if (!Object.keys(datos).length) { UI.toast('No ha cambiado ninguna fecha', 'warn'); return; }
    const ini = document.getElementById('pry-f-inicio').value, fin = document.getElementById('pry-f-fin').value;
    if (ini && fin && fin < ini) { UI.toast('La fecha de fin no puede ser anterior a la de inicio', 'warn'); return; }
    this._guardandoFechas = true;
    if (btn) btn.disabled = true;
    try {
      const res = await API.call('actualizarEstadoProyecto', Object.assign({ id, estado: p.ESTADO }, datos));
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      Store.upsert(this.DB.proyectos, res.data);
      DatosERP.invalidar();
      ['pry-f-creacion', 'pry-f-inicio', 'pry-f-fin'].forEach(el => { const i = document.getElementById(el); if (i) i.dataset.antes = i.value; });
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      UI.toast('Fechas guardadas', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoFechas = false; if (btn) btn.disabled = false; }
  },

  // Costo real del proyecto — suma en memoria de las compras del módulo
  // Compras (BD_ALMACEN) que quedaron marcadas con este ID_PROYECTO. No es
  // una llamada nueva a la API: this.DB.almacen ya viene incluido en el
  // mismo obtenerDatos() que cargó los proyectos (ver DatosERP en api.js).
  bloqueComprasProyecto(id) {
    const compras = (this.DB.almacen || []).filter(c => c.ID_PROYECTO === id);
    const total = compras.reduce((sum, c) => sum + (parseFloat(c.PRECIO_COMPRA)||0) * (parseFloat(c.CANTIDAD)||1), 0);
    if (!compras.length) {
      return `<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
        <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:8px;">Compras cargadas a este proyecto</div>
        <div style="font-size:12px;color:#888;">Sin compras registradas todavía. Se cargan desde el módulo Compras, eligiendo este proyecto.</div>
      </div>`;
    }
    const filas = compras.map(c => `
      <tr>
        <td>${c.DESCRIPCION||''}</td>
        <td style="text-align:right;">${c.CANTIDAD||1} ${c.UNIDAD||'UN'}</td>
        <td>${c.PROVEEDOR||'—'}</td>
        <td style="text-align:right;">${UI.moneda((parseFloat(c.PRECIO_COMPRA)||0) * (parseFloat(c.CANTIDAD)||1))}</td>
      </tr>`).join('');
    return `<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
      <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:8px;">Compras cargadas a este proyecto</div>
      <table style="width:100%;font-size:12.5px;border-collapse:collapse;">
        <tbody>${filas}</tbody>
      </table>
      <div style="text-align:right;font-weight:700;margin-top:6px;font-size:13px;">Total comprado: ${UI.moneda(total)}</div>
    </div>`;
  },

  // Gastos de campo — lo que los ingenieros registran en la app NODIA Campo (se compran/gastan al momento, sin aprobación).
  // El servidor de Campo manda los totales a NODIA (hoja BD_CAMPO_RESUMEN); aquí solo se leen. Valor mostrado = aprobado + pendiente
  // (lo anulado no cuenta). Roles que ven Compras: los demás ni piden este dato (el servidor igual responde 403 a COMERCIAL).
  ROLES_GASTOS_CAMPO: ['ADMINISTRADOR', 'GERENTE_ADMINISTRATIVO', 'ADMINISTRATIVO', 'TECNICO', 'INGENIERIA'],
  _puedeVerGastosCampo() { return typeof AUTH === 'undefined' || this.ROLES_GASTOS_CAMPO.includes(AUTH.rol); },

  bloqueGastosCampo() {
    if (!this._puedeVerGastosCampo()) return '';
    return `<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
      <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:8px;">Gastos de campo (registrados desde NODIA Campo)</div>
      <div id="pry-gastos-campo" style="font-size:12.5px;">Cargando…</div>
    </div>`;
  },

  async cargarGastosCampo(id) {
    const el = document.getElementById('pry-gastos-campo');
    if (!el) return;
    try {
      const filas = await API.call('obtenerResumenCampo');
      if (document.getElementById('pry-detalle-id')?.value !== id) return;   // ya se abrió otro proyecto
      const f = (filas || []).find(x => String(x.ID_PROYECTO) === String(id));
      this._gastoCampo = f ? { total: (Number(f.APROBADO) || 0) + (Number(f.PENDIENTE) || 0), pendiente: Number(f.PENDIENTE) || 0, anulado: Number(f.ANULADO) || 0, ultimo: f.ULTIMO_REGISTRO || '', actualizado: f.ACTUALIZADO || '' } : { total: 0, pendiente: 0, anulado: 0, ultimo: '', actualizado: '' };
      const g = this._gastoCampo;
      el.innerHTML = !f
        ? '<div style="color:#888;">Sin gastos de campo registrados todavía. Los registran los ingenieros desde la app NODIA Campo.</div>'
        : `<div style="font-weight:700;">Total gastos de campo: ${UI.moneda(g.total)}</div>
           ${g.pendiente ? `<div style="color:#F59E0B;">Incluye ${UI.moneda(g.pendiente)} por aprobar en Campo.</div>` : ''}
           ${g.anulado ? `<div style="color:#888;">Anulados (no cuentan): ${UI.moneda(g.anulado)}</div>` : ''}
           <div style="color:#888;font-size:11.5px;margin-top:2px;">${g.ultimo ? 'Último registro: ' + g.ultimo + ' · ' : ''}Actualizado: ${g.actualizado || '—'}</div>`;
    } catch (e) {
      this._gastoCampo = null;
      el.innerHTML = '<div style="color:#D32F2F;">No se pudieron cargar los gastos de campo.</div>';
    }
    this.renderPresupuesto(id);   // el resumen «Presupuestado | Compras | Gastos de campo | Real | Diferencia» los incluye
  },

  totalComprasProyecto(id) {
    return (this.DB.almacen || [])
      .filter(c => c.ID_PROYECTO === id)
      .reduce((sum, c) => sum + (parseFloat(c.PRECIO_COMPRA)||0) * (parseFloat(c.CANTIDAD)||1), 0);
  },

  // dd/MM/yyyy — new Date(str) lo interpreta mal (lo lee como MM/dd/yyyy)
  _parseFechaDMY(s) {
    const p = String(s||'').split(' ')[0].split('/');
    if (p.length !== 3) return new Date(0);
    return new Date(+p[2], +p[1]-1, +p[0]);
  },

  // Autocompletado del campo Descripción en Presupuesto, a partir de las
  // compras ya registradas en el módulo Compras (BD_ALMACEN) — así, si ya
  // compraron algo parecido antes, se puede elegir en vez de escribir de
  // cero y de paso se sugiere el costo real más reciente.
  poblarDatalistCompras() {
    const dl = document.getElementById('pry-pres-dl');
    if (!dl) return;
    const vistos = new Set();
    dl.innerHTML = (this.DB.almacen || [])
      .filter(c => { if (vistos.has(c.DESCRIPCION)) return false; vistos.add(c.DESCRIPCION); return true; })
      .map(c => `<option value="${c.DESCRIPCION}">`)
      .join('');
  },

  // Al escribir/elegir una descripción que coincide con una compra ya
  // hecha, sugiere unidad y costo unitario (el de la compra más reciente
  // con esa descripción) — la persona los puede corregir igual, esto solo
  // ahorra tener que ir a mirar cuánto costó la última vez.
  sugerirDesdeCompra(texto) {
    const hint = document.getElementById('pry-pres-hint');
    const t = String(texto||'').trim().toUpperCase();
    if (!t) { if (hint) hint.textContent = ''; return; }
    const coincidencias = (this.DB.almacen || []).filter(c => c.DESCRIPCION === t);
    if (!coincidencias.length) { if (hint) hint.textContent = ''; return; }
    const mejor = coincidencias.sort((a,b) => this._parseFechaDMY(b.FECHA_ULTIMO_PRECIO) - this._parseFechaDMY(a.FECHA_ULTIMO_PRECIO))[0];
    const inputUnidad = document.getElementById('pry-pres-unidad');
    const inputCosto  = document.getElementById('pry-pres-costo');
    if (inputUnidad) inputUnidad.value = mejor.UNIDAD || 'UN';
    if (inputCosto)  inputCosto.value  = mejor.PRECIO_COMPRA || 0;
    if (hint) hint.textContent = `Última compra: ${UI.moneda(mejor.PRECIO_COMPRA||0)} (${mejor.PROVEEDOR||'—'}, ${mejor.FECHA_ULTIMO_PRECIO||''})` + (coincidencias.length > 1 ? ` — ${coincidencias.length} compras registradas con esta descripción` : '');
  },

  // ── PRESUPUESTO ──────────────────────────────
  // Se carga aparte (no viene en el obtenerDatos() compartido con Ofertas)
  // porque, igual que la bitácora, es un detalle que solo hace falta al
  // abrir un proyecto puntual — cargarlo siempre en el payload grande
  // sería peso muerto para todos los que solo ven la lista.
  async cargarPresupuesto(id) {
    const lista = document.getElementById('pry-presupuesto-lista');
    if (!lista) return;
    try {
      this._presupuestoActual = await API.call('obtenerPresupuestoProyecto', { idProyecto: id });
      this.renderPresupuesto(id);
    } catch(e) {
      lista.innerHTML = '<div style="font-size:12px;color:#D32F2F;">No se pudo cargar el presupuesto.</div>';
    }
  },

  renderPresupuesto(id) {
    const lista   = document.getElementById('pry-presupuesto-lista');
    const resumen = document.getElementById('pry-presupuesto-resumen');
    if (!lista) return;
    const lineas     = this._presupuestoActual || [];
    const pendientes = this._presupuestoPendiente || [];
    const totalGuardado  = lineas.reduce((s,l) => s + (parseFloat(l.COSTO_UNITARIO)||0) * (parseFloat(l.CANTIDAD)||1), 0);
    const totalPendiente = pendientes.reduce((s,l) => s + (parseFloat(l.costoUnitario)||0) * (parseFloat(l.cantidad)||1), 0);
    const totalPresupuestado = totalGuardado + totalPendiente;

    if (!lineas.length && !pendientes.length) {
      lista.innerHTML = '<div style="font-size:12px;color:#888;">Sin líneas presupuestadas todavía.</div>';
    } else {
      const filasGuardadas = lineas.map(l => `
        <tr>
          <td>${l.DESCRIPCION||''}</td>
          <td style="text-align:right;">${l.CANTIDAD||1} ${l.UNIDAD||'UN'}</td>
          <td style="text-align:right;">${UI.moneda((parseFloat(l.COSTO_UNITARIO)||0) * (parseFloat(l.CANTIDAD)||1))}</td>
          <td style="text-align:center;"><button class="btn-icon btn-icon-del" onclick="PROYECTOS.eliminarLineaPresupuestoUI('${l.ID}','${id}',this)" title="Eliminar">🗑️</button></td>
        </tr>`).join('');
      // Las líneas "sin guardar" viven solo en memoria (this._presupuestoPendiente)
      // hasta que se aprieta "Guardar presupuesto" — se ven marcadas en naranja
      // para que quede claro que todavía no están en la base de datos.
      const filasPendientes = pendientes.map(l => `
        <tr style="background:#FFF8E1;">
          <td>${l.descripcion} <span class="badge badge-orange" style="font-size:9px;">sin guardar</span></td>
          <td style="text-align:right;">${l.cantidad} ${l.unidad}</td>
          <td style="text-align:right;">${UI.moneda((l.costoUnitario||0) * (l.cantidad||1))}</td>
          <td style="text-align:center;"><button class="btn-icon btn-icon-del" onclick="PROYECTOS.quitarLineaPendiente('${id}','${l._tempId}')" title="Quitar de la lista">✕</button></td>
        </tr>`).join('');
      lista.innerHTML = `<table style="width:100%;font-size:12.5px;border-collapse:collapse;"><tbody>${filasGuardadas}${filasPendientes}</tbody></table>`;
    }

    const wrapGuardar = document.getElementById('pry-pres-guardar-wrap');
    const countEl     = document.getElementById('pry-pres-count');
    if (wrapGuardar) wrapGuardar.style.display = pendientes.length ? 'block' : 'none';
    if (countEl) countEl.textContent = pendientes.length;

    if (!resumen) return;
    const totalCompras = this.totalComprasProyecto(id);
    const veCampo = this._puedeVerGastosCampo();
    const totalCampo = (this._gastoCampo && this._gastoCampo.total) || 0;
    const totalReal = totalCompras + totalCampo;   // real = compras + gastos de campo
    const diferencia = totalPresupuestado - totalReal;
    const colorDif = diferencia >= 0 ? '#4C9F2E' : '#D32F2F';
    const fila = (txt, val, extra) => `<tr${extra || ''}><td style="padding:1px 10px 1px 0;text-align:right;">${txt}</td><td style="text-align:right;">${val}</td></tr>`;
    resumen.innerHTML = `
      <table style="margin-left:auto;font-size:13px;border-collapse:collapse;"><tbody>
        ${fila('Presupuestado', `<b>${UI.moneda(totalPresupuestado)}</b>${pendientes.length ? ` <span style="color:#F59E0B;font-weight:400;">(incluye ${pendientes.length} sin guardar)</span>` : ''}`)}
        ${fila('Compras', UI.moneda(totalCompras))}
        ${veCampo ? fila('Gastos de campo', this._gastoCampo ? UI.moneda(totalCampo) : '…') : ''}
        ${fila('Real total', `<b>${UI.moneda(totalReal)}</b>`, ' style="border-top:1px solid var(--border);"')}
        ${fila(diferencia >= 0 ? 'Disponible' : 'Excedido', `<b>${UI.moneda(Math.abs(diferencia))}</b>`, ` style="color:${colorDif};font-weight:700;"`)}
      </tbody></table>`;
  },

  // Agregar a la lista NO llama al servidor — solo mete la línea en un
  // arreglo en memoria y vuelve a pintar. Por eso se siente instantáneo
  // aunque se agreguen 20 ítems seguidos; antes cada "Agregar" era un
  // viaje de red a Apps Script (que puede tardar varios segundos), así
  // que cargar muchos ítems uno por uno se sentía lentísimo.
  agregarLineaLocal(id) {
    const descripcion   = document.getElementById('pry-pres-desc')?.value?.trim();
    const cantidad      = document.getElementById('pry-pres-cant')?.value || 1;
    const unidad        = document.getElementById('pry-pres-unidad')?.value || 'UN';
    const costoUnitario = document.getElementById('pry-pres-costo')?.value || 0;
    if (!descripcion) { UI.toast('Escribe una descripción', 'warn'); return; }

    this._presupuestoPendiente = this._presupuestoPendiente || [];
    this._presupuestoPendiente.push({
      _tempId: 'tmp-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      descripcion, unidad, cantidad: parseFloat(cantidad)||1, costoUnitario: parseFloat(costoUnitario)||0
    });
    this.renderPresupuesto(id);

    ['pry-pres-desc','pry-pres-costo'].forEach(elId => { const el = document.getElementById(elId); if (el) el.value = ''; });
    document.getElementById('pry-pres-cant').value = 1;
    const hint = document.getElementById('pry-pres-hint');
    if (hint) hint.textContent = '';
    document.getElementById('pry-pres-desc')?.focus(); // listo para seguir escribiendo el siguiente ítem sin tocar el mouse
  },

  quitarLineaPendiente(id, tempId) {
    this._presupuestoPendiente = (this._presupuestoPendiente || []).filter(l => l._tempId !== tempId);
    this.renderPresupuesto(id);
  },

  // El único viaje al servidor: manda todas las líneas acumuladas de una
  // sola vez (agregarLineasPresupuestoLote hace una sola escritura en la
  // hoja para todas), en vez de una llamada por línea.
  async guardarPresupuestoLote(id, btn) {
    const pendientes = this._presupuestoPendiente || [];
    if (!pendientes.length) return;
    if (this._guardandoLote) return;
    this._guardandoLote = true;
    UI.spin(btn, true);
    try {
      const res = await API.call('agregarLineasPresupuestoLote', { idProyecto: id, items: pendientes });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      this._presupuestoActual = (this._presupuestoActual || []).concat(res.data);
      this._presupuestoPendiente = [];
      this.renderPresupuesto(id);
      UI.toast(res.data.length + ' línea' + (res.data.length === 1 ? '' : 's') + ' guardada' + (res.data.length === 1 ? '' : 's'), 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoLote = false; UI.spin(btn, false); }
  },

  async eliminarLineaPresupuestoUI(lineaId, id, btn) {
    if (this._eliminandoLineaPresupuesto) return;
    if (!UI.confirmar('¿Eliminar esta línea del presupuesto?')) return;
    if (this._eliminandoLineaPresupuesto) return;
    this._eliminandoLineaPresupuesto = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('eliminarLineaPresupuesto', { id: lineaId });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      this._presupuestoActual = (this._presupuestoActual || []).filter(l => l.ID !== lineaId);
      this.renderPresupuesto(id);
      UI.toast('Línea eliminada', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._eliminandoLineaPresupuesto = false; if (btn) UI.spinIcon(btn, false); }
  },

  // El costo unitario queda en 0 (ver copiarItemsOfertaAPresupuesto en
  // Proyectos.gs) — el precio de la oferta es lo que se le cobra al
  // cliente, no lo que cuesta comprar, así que hay que completarlo a mano.
  async copiarDeOferta(id, btn) {
    if (this._copiandoDeOferta) return;
    if (!UI.confirmar('¿Copiar los ítems de la oferta al presupuesto? Las cantidades se copian, el costo queda en 0 para que lo completes.')) return;
    if (this._copiandoDeOferta) return;
    this._copiandoDeOferta = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('copiarItemsOfertaAPresupuesto', { idProyecto: id });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      await this.cargarPresupuesto(id);
      UI.toast(res.cantidad + ' ítems copiados al presupuesto', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._copiandoDeOferta = false; if (btn) UI.spinIcon(btn, false); }
  },

  async cargarComentarios(id) {
    const lista = document.getElementById('pry-comentarios-lista');
    if (!lista) return;
    try {
      const comentarios = await API.call('obtenerComentariosProyecto', { idProyecto: id });
      if (!comentarios || !comentarios.length) {
        lista.innerHTML = '<div style="font-size:12px;color:#888;">Sin comentarios todavía.</div>';
        return;
      }
      lista.innerHTML = comentarios.map(c => `
        <div style="background:#f9fafb;padding:8px 10px;border-radius:6px;font-size:12.5px;">
          <div style="font-weight:700;color:var(--primary-dark);">${c.USUARIO} <span style="font-weight:400;color:#94A3B8;font-size:11px;">${c.FECHA}</span></div>
          <div>${c.COMENTARIO}</div>
        </div>`).join('');
    } catch(e) {
      lista.innerHTML = '<div style="font-size:12px;color:#D32F2F;">No se pudieron cargar los comentarios.</div>';
    }
  },

  // El autor del comentario lo pone el servidor a partir de la sesión
  // (ver params._sesion en Api.gs) — nunca se envía "quién soy" desde
  // aquí, para que la bitácora no se pueda falsificar.
  async agregarComentario(id, btn) {
    if (this._agregandoComentario) return;
    const input = document.getElementById('pry-comentario-nuevo');
    const comentario = input?.value?.trim();
    if (!comentario) return;
    this._agregandoComentario = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('agregarComentarioProyecto', { idProyecto: id, comentario });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      input.value = '';
      this.cargarComentarios(id);
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._agregandoComentario = false; if (btn) UI.spinIcon(btn, false); }
  },

  // Reutiliza actualizarEstadoProyecto mandando el mismo estado actual —
  // el backend ya acepta "tecnico" junto con el cambio de estado (ver
  // Proyectos.gs), así que no hace falta un endpoint nuevo solo para
  // esto.
  async guardarResponsable(id, btn) {
    if (this._guardandoResponsable) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id);
    if (!p) return;
    const input = document.getElementById('pry-responsable-input');
    const tecnico = input?.value?.trim();
    if (!tecnico) { UI.toast('Elija una persona de la lista como responsable', 'warn'); return; }
    this._guardandoResponsable = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('actualizarEstadoProyecto', { id, estado: p.ESTADO, tecnico });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      Store.upsert(this.DB.proyectos, res.data);
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      UI.toast('Responsable asignado', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoResponsable = false; if (btn) UI.spinIcon(btn, false); }
  },

  async cambiarEstado(id, btn) {
    if (this._cambiandoEstadoProyecto) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id);
    if (!p) return;
    const opciones = this.ESTADOS.map((e,i) => `${i+1}. ${e}`).join('\n');
    const input    = prompt(`Estado actual: ${p.ESTADO}\n\nNuevo estado:\n${opciones}\n\nIngrese número:`);
    if (!input) return;
    const idx = parseInt(input) - 1;
    if (!(idx >= 0 && idx < this.ESTADOS.length)) { UI.toast('Opción inválida: escriba el número de la lista', 'warn'); return; }
    const nuevoEstado    = this.ESTADOS[idx];
    const facturado = ['FACTURADO','COBRADO'].includes(nuevoEstado);
    const faltaRef = facturado && !String(p.REF_FACTURA_SIGO || '').trim();
    const refFacturaSigo = facturado ? (prompt(faltaRef ? 'Número de la factura (obligatorio):' : 'Número de la factura (deje vacío para conservar ' + p.REF_FACTURA_SIGO + '):') || '').trim() : '';
    if (faltaRef && !refFacturaSigo) { UI.toast('Para marcarlo como ' + nuevoEstado.toLowerCase() + ' escriba el número de la factura', 'warn'); return; }
    this._cambiandoEstadoProyecto = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('actualizarEstadoProyecto', { id, estado: nuevoEstado, refFacturaSigo });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      DatosERP.invalidar(); // el conteo de "Proyectos activos" del Panel depende del estado
      Store.upsert(this.DB.proyectos, res.data);
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      UI.toast('Estado actualizado: ' + nuevoEstado, 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._cambiandoEstadoProyecto = false; if (btn) UI.spinIcon(btn, false); }
  },

  async eliminarProyecto(btn) {
    if (this._eliminandoProyecto) return;
    const id = document.getElementById('pry-detalle-id')?.value;
    if (!id) return;
    if (!UI.confirmar(`¿Eliminar el proyecto "${id}"? Esta acción no se puede deshacer.`)) return;
    if (this._eliminandoProyecto) return;
    this._eliminandoProyecto = true;
    if (btn) UI.spin(btn, true);
    try {
      const res = await API.call('eliminarProyecto', { idProyecto: id });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      DatosERP.invalidar();
      Store.remove(this.DB.proyectos, res.rowIndex);
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      this.cerrarModal('pry-modal-detalle');
      UI.toast('Proyecto eliminado', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._eliminandoProyecto = false; if (btn) UI.spin(btn, false); }
  },

  /** Actúa sobre la fila exacta de un número repetido (no sobre «el primero» con ese número). */
  async corregirRepetido(fila, accion, btn) {
    if (this._corrigiendoRepetido) return;
    const p = (this.DB.proyectos || []).find(x => Number(x._rowIndex) === Number(fila));
    if (!p) return;
    const cual = p.ID_PROYECTO + ' — ' + p.CLIENTE + ' (' + (p.ID_OFERTA || 'sin oferta') + ', creado ' + String(p.FECHA_CREACION || '').slice(0, 10) + ', ' + UI.moneda(p.VALOR || 0) + ', ' + p.ESTADO + ')';
    if (!UI.confirmar(accion === 'eliminar' ? '¿Eliminar ESTE proyecto?\n\n' + cual + '\n\nNo se puede deshacer.'
      : '¿Dar un número nuevo a este proyecto?\n\n' + cual + '\n\nLos comentarios, presupuesto y compras ya guardados se quedan con el número ' + p.ID_PROYECTO + '.')) return;
    this._corrigiendoRepetido = true;
    if (btn) btn.disabled = true;
    try {
      const res = await API.call('corregirProyectoRepetido', { idProyecto: p.ID_PROYECTO, accion, fila: p._rowIndex, cliente: p.CLIENTE, nombre: p.NOMBRE, idOferta: p.ID_OFERTA });
      if (!res.exito) { UI.toast(res.error, 'err'); }
      else UI.toast(accion === 'eliminar' ? 'Proyecto repetido eliminado' : 'Ahora es el ' + res.idNuevo, 'ok');
      DatosERP.invalidar();
      await this.init();
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._corrigiendoRepetido = false; if (btn) btn.disabled = false; }
  },

  cerrarModal(id) {
    // Las líneas de presupuesto "sin guardar" solo viven en memoria — si
    // se cierra el modal sin apretar "Guardar presupuesto", se pierden.
    // Avisar antes en vez de descartarlas en silencio.
    if (id === 'pry-modal-detalle' && (this._presupuestoPendiente || []).length) {
      if (!UI.confirmar(`Tienes ${this._presupuestoPendiente.length} línea(s) de presupuesto sin guardar. ¿Cerrar de todos modos y perderlas?`)) return;
      this._presupuestoPendiente = [];
    }
    document.getElementById(id)?.classList.remove('open');
  }
};


/* ═══════════════════════════════════════════════
   ALMACEN (mostrado como "Compras" en la interfaz) — registro de compras
   reales por proyecto: cada fila es una compra (proveedor, cantidad,
   precio y a qué proyecto se cargó), no un catálogo de inventario físico
   — SENERPOT no maneja bodega.
═══════════════════════════════════════════════ */
const ALMACEN = {

  DB: [],
  _proyectos: [],
  CATEGORIAS: ['MATERIALES','EQUIPOS','HERRAMIENTAS','SERVICIOS','REPUESTOS','OTROS'],

  async init() {
    try {
      const data = await DatosERP.obtener();
      this.DB = data.almacen || [];
      this._proyectos = data.proyectos || [];
      this.render();
    } catch(e) { UI.toast('Error cargando compras', 'err'); return false; }
  },

  render() {
    this.renderTabla();
    this.poblarFiltros();
  },

  nombreProyecto(idProyecto) {
    if (!idProyecto) return '<span style="color:#ccc">— General —</span>';
    const p = this._proyectos.find(x => x.ID_PROYECTO === idProyecto);
    return p ? `${p.ID_PROYECTO} — ${p.CLIENTE||''}` : idProyecto;
  },

  renderTabla(filtro = '') {
    const tbody = document.getElementById('alm-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    let lista = this.DB || [];
    if (filtro) lista = lista.filter(i => String(i.CATEGORIA||'').toUpperCase() === filtro.toUpperCase());
    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#888">Sin compras registradas todavía.</td></tr>';
      return;
    }
    lista.forEach(i => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="badge badge-blue" style="font-size:10px">${i.CATEGORIA||''}</span></td>
        <td>${i.DESCRIPCION||''}</td>
        <td>${i.UNIDAD||'UN'}</td>
        <td class="text-right">${i.CANTIDAD||1}</td>
        <td>${i.PROVEEDOR||'—'}</td>
        <td class="text-right">${UI.moneda(i.PRECIO_COMPRA||0)}</td>
        <td style="font-size:12px;">${this.nombreProyecto(i.ID_PROYECTO)}</td>
        <td style="text-align:center;white-space:nowrap;">
          <button class="btn-icon btn-icon-edit" onclick='ALMACEN.editarUI(${JSON.stringify(i).replace(/'/g,"&#39;")})' title="Editar">✏️ Editar</button>
          <button class="btn-icon btn-icon-del" onclick='ALMACEN.eliminar(${JSON.stringify(i).replace(/'/g,"&#39;")},this)' title="Eliminar">🗑️ Eliminar</button>
        </td>`;
      tbody.appendChild(tr);
    });
  },

  filtrar() {
    const cat = document.getElementById('alm-filtro-cat')?.value || '';
    this.renderTabla(cat);
  },

  poblarFiltros() {
    const sel = document.getElementById('alm-filtro-cat');
    if (!sel) return;
    const actual = sel.value;
    sel.innerHTML = '<option value="">Todas las categorías</option>';
    this.CATEGORIAS.forEach(c => { const o = document.createElement('option'); o.value = c; o.text = c; sel.add(o); });
    sel.value = actual;
    // Selector del modal
    const selMod = document.getElementById('alm-cat-modal');
    if (selMod) { selMod.innerHTML = ''; this.CATEGORIAS.forEach(c => { const o = document.createElement('option'); o.value = c; o.text = c; selMod.add(o); }); }
  },

  poblarSelectProyectos(actual = '') {
    const sel = document.getElementById('alm-sel-proyecto');
    if (!sel) return;
    sel.innerHTML = '<option value="">— Compra general (sin proyecto) —</option>';
    this._proyectos.forEach(p => {
      const o = document.createElement('option');
      o.value = p.ID_PROYECTO;
      o.text  = `${p.ID_PROYECTO} — ${p.CLIENTE||''}`;
      sel.add(o);
    });
    sel.value = actual;
  },

  abrirModal(i = null) {
    document.getElementById('alm-modal-title').textContent = i ? 'Editar Compra' : 'Nueva Compra';
    document.getElementById('alm-edit-idx').value = i ? i._rowIndex : '';
    // ID_ITEM es el ID inmutable asignado al crear el ítem (ver Proyectos.gs)
    // — se reenvía en guardar()/eliminar() para el bloqueo optimista.
    this._editId = i ? i.ID_ITEM : null;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('alm-cat-modal',   i?.CATEGORIA || 'MATERIALES');
    set('alm-desc',         i?.DESCRIPCION);
    set('alm-unidad',       i?.UNIDAD || 'UN');
    set('alm-cantidad',     i?.CANTIDAD || 1);
    set('alm-proveedor',    i?.PROVEEDOR);
    set('alm-precio-c',     i?.PRECIO_COMPRA || 0);
    set('alm-precio-v',     i?.PRECIO_VENTA  || 0);
    set('alm-referencia',   i?.REFERENCIA);
    set('alm-notas-modal',  i?.NOTAS);
    this.poblarSelectProyectos(i?.ID_PROYECTO || '');
    document.getElementById('alm-modal').classList.add('open');
  },

  editarUI(i) { this.abrirModal(i); },

  cerrarModal() { document.getElementById('alm-modal')?.classList.remove('open'); },

  async guardar(btn) {
    // Sin esto, un clic mientras Apps Script todavía está respondiendo
    // (puede tardar varios segundos) parece no hacer nada, y el impulso
    // natural es volver a hacer clic — eso duplica la compra. Deshabilitar
    // el botón apenas se hace clic evita que un segundo clic dispare una
    // segunda escritura antes de que vuelva la respuesta de la primera.
    if (this._guardando) return;
    this._guardando = true;
    UI.spin(btn, true);

    const obj = {
      _rowIndex:    document.getElementById('alm-edit-idx')?.value,
      id:           this._editId || undefined,
      categoria:    document.getElementById('alm-cat-modal')?.value,
      descripcion:  document.getElementById('alm-desc')?.value,
      unidad:       document.getElementById('alm-unidad')?.value || 'UN',
      cantidad:     document.getElementById('alm-cantidad')?.value || 1,
      proveedor:    document.getElementById('alm-proveedor')?.value,
      precioCompra: document.getElementById('alm-precio-c')?.value || 0,
      precioVenta:  document.getElementById('alm-precio-v')?.value || 0,
      idProyecto:   document.getElementById('alm-sel-proyecto')?.value || '',
      referencia:   document.getElementById('alm-referencia')?.value,
      notas:        document.getElementById('alm-notas-modal')?.value
    };
    if (!obj.descripcion) { UI.toast('Falta descripción', 'warn'); this._guardando = false; UI.spin(btn, false); return; }
    const accion = obj._rowIndex ? 'editarItemAlmacen' : 'guardarItemAlmacen';
    try {
      const res = await API.call(accion, obj);
      // this.DB es el arreglo mismo (no un objeto con sub-clave) — se
      // parchea in situ. No hace falta poblarFiltros() (this.render()
      // completo): las categorías del filtro son una lista fija, no
      // dependen de DB, así que re-renderizar solo la tabla basta.
      Store.upsert(this.DB, res.data);
      this.renderTabla(document.getElementById('alm-filtro-cat')?.value || '');
      this.cerrarModal();
      UI.toast('Compra guardada', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardando = false; UI.spin(btn, false); }
  },

  async eliminar(i, btn) {
    if (this._eliminando) return;
    if (!UI.confirmar('¿Eliminar este ítem?')) return;
    if (this._eliminando) return;
    this._eliminando = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('eliminarItemAlmacen', { rowIndex: i._rowIndex, id: i.ID_ITEM });
      Store.remove(this.DB, res.rowIndex);
      this.renderTabla(document.getElementById('alm-filtro-cat')?.value || '');
      UI.toast('Ítem eliminado', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._eliminando = false; if (btn) UI.spinIcon(btn, false); }
  },

  filtrarBusqueda(txt) {
    const rows = document.getElementById('alm-tbody')?.getElementsByTagName('tr') || [];
    for (const row of rows) {
      row.style.display = row.innerText.toLowerCase().includes(txt.toLowerCase()) ? '' : 'none';
    }
  }
};


/* ═══════════════════════════════════════════════
   PANEL / DASHBOARD
═══════════════════════════════════════════════ */
const PANEL = {

  charts: {},

  // null = mes actual (default al entrar); 0-11 = ese mes del año en curso;
  // 'ANIO' = todo el año. Se guarda aquí (no solo en el <select>) para que
  // recargar los datos y volver a pintar no dependa de leer el DOM primero.
  periodo: null,

  ESTADO_HEX: { POR_INICIAR:'#64748B', EN_PROGRESO:'#0077B6', PAUSADO:'#F59E0B', TERMINADO:'#4C9F2E', FACTURADO:'#0B3D62', COBRADO:'#00593E' },

  async init() {
    const el = document.getElementById('panel-loader');
    if (el) {
      // Si un intento anterior falló, el cargador quedó con el texto del error:
      // se restaura su contenido original (indicador de carga) antes de reintentar.
      if (el._htmlOriginal === undefined) el._htmlOriginal = el.innerHTML; else el.innerHTML = el._htmlOriginal;
      el.style.display = 'flex';
    }
    try {
      // getDashboard (Contabilidad) y DatosERP (Ofertas/Proyectos) son
      // fuentes independientes — se piden en paralelo, no una tras otra.
      // DatosERP ya está cacheada si Ofertas/Proyectos se visitaron antes
      // en esta sesión (ver DatosERP en api.js), así que esto puede no
      // costar ninguna llamada nueva de red.
      const [data, erp] = await Promise.all([API.callCached('getDashboard', {}, 180), DatosERP.obtener()]);
      if (el) el.style.display = 'none';
      document.getElementById('panel-content').style.display = 'block';
      this.renderKPIs(data.kpis);
      this.renderCharts(data.charts);
      const sel = document.getElementById('panel-periodo');
      if (sel) sel.value = String(new Date().getMonth()); // arranca en el mes actual
      this._erp = erp;
      this.renderHero(erp);
      this.renderResumen();
      this.renderTendenciaOfertas(erp.historial || []);
      this.renderProyectosPorEstado(erp.proyectos || []);
    } catch(e) {
      if (el) el.innerHTML = '<div style="color:#D32F2F">Error: ' + e.message + '</div>';
      return false;
    }
  },

  cambiarPeriodo() {
    const sel = document.getElementById('panel-periodo');
    this.periodo = sel.value === 'ANIO' ? 'ANIO' : parseInt(sel.value, 10);
    this.renderResumen();
  },

  // ── Utilidades de fecha/animación ──────────────
  // BD_OFERTAS.FECHA / BD_PROYECTOS.FECHA_CREACION llegan como "dd/MM/yyyy"
  // o "dd/MM/yyyy HH:mm" (Sheets autoconvierte fechas al escribir) —
  // new Date(str) con ese formato la interpretaría como MM/dd/yyyy y daría
  // el mes equivocado, así que se parsea a mano. Todos los datos actuales
  // son de 2026 — cuando exista un segundo año, esto se extiende con un
  // selector de año además del de mes.
  _partesFecha(fechaStr) {
    const p = String(fechaStr||'').split(' ')[0].split('/');
    if (p.length !== 3) return null;
    return { dia: parseInt(p[0],10), mes: parseInt(p[1],10)-1, anio: parseInt(p[2],10) };
  },

  _coincideConPeriodo(fechaStr) {
    const f = this._partesFecha(fechaStr);
    if (!f || f.anio !== new Date().getFullYear()) return false;
    if (this.periodo === 'ANIO') return true;
    const mesObjetivo = this.periodo === null ? new Date().getMonth() : this.periodo;
    return f.mes === mesObjetivo;
  },

  // Conteo animado (ease-out) para que los números del panel se sientan
  // vivos al cargar — respeta prefers-reduced-motion en vez de forzar la
  // animación a quien la desactivó por accesibilidad.
  _animar(el, valorFinal, formateador) {
    if (!el) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !isFinite(valorFinal)) { el.textContent = formateador(valorFinal); return; }
    const t0 = performance.now(), duracion = 650;
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / duracion);
      const ease = 1 - Math.pow(1 - p, 3);
      el.textContent = formateador(valorFinal * ease);
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  },

  // Compara el valor del período elegido contra el mes inmediatamente
  // anterior — solo tiene sentido cuando se está viendo un mes puntual
  // (comparar "todo el año" contra "el mes anterior" no significa nada),
  // así que en "ANIO" simplemente no se muestra badge.
  _trendHTML(actual, anterior) {
    if (this.periodo === 'ANIO' || anterior === null) return '';
    if (anterior === 0) return actual > 0 ? `<div class="metric-trend up">▲ nuevo</div>` : '';
    const delta = ((actual - anterior) / anterior) * 100;
    if (Math.abs(delta) < 1) return `<div class="metric-trend flat">– igual que antes</div>`;
    const cls = delta > 0 ? 'up' : 'down';
    const icon = delta > 0 ? '▲' : '▼';
    return `<div class="metric-trend ${cls}">${icon} ${Math.abs(delta).toFixed(0)}% vs. mes anterior</div>`;
  },

  renderResumen() {
    if (!this._erp) return;
    const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const label = document.getElementById('panel-periodo-label');
    if (label) {
      const nombrePeriodo = this.periodo === 'ANIO' ? ('Todo ' + new Date().getFullYear())
        : MESES[this.periodo === null ? new Date().getMonth() : this.periodo] + ' ' + new Date().getFullYear();
      label.textContent = 'Ofertas y Proyectos — ' + nombrePeriodo;
    }
    this.renderResumenOfertas(this._erp.historial || []);
    this.renderResumenProyectos(this._erp.proyectos || []);
  },

  renderResumenOfertas(historial) {
    const delPeriodo = historial.filter(h => this._coincideConPeriodo(h.FECHA));
    const generadas  = delPeriodo.filter(h => h.ESTADO === 'GENERADA').length;
    const aprobadas  = delPeriodo.filter(h => h.ESTADO === 'APROBADA').length;
    const rechazadas = delPeriodo.filter(h => h.ESTADO === 'RECHAZADA').length;
    const valor = delPeriodo.reduce((s,h) => s + OFERTAS.parseTotalOferta(h.TOTAL), 0);

    // Mes anterior, para las flechitas de tendencia — solo se calcula si
    // hay un mes puntual seleccionado (ver _trendHTML).
    let deltaTotal = null, deltaAprobadas = null, deltaValor = null;
    if (this.periodo !== 'ANIO') {
      const mesActual = this.periodo === null ? new Date().getMonth() : this.periodo;
      const mesAnterior = (mesActual + 11) % 12;
      const delMesAnterior = historial.filter(h => {
        const f = this._partesFecha(h.FECHA);
        return f && f.anio === new Date().getFullYear() && f.mes === mesAnterior;
      });
      deltaTotal = delMesAnterior.length;
      deltaAprobadas = delMesAnterior.filter(h => h.ESTADO === 'APROBADA').length;
      deltaValor = delMesAnterior.reduce((s,h) => s + OFERTAS.parseTotalOferta(h.TOTAL), 0);
    }

    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    this._animar(document.getElementById('panel-of-total'), delPeriodo.length, v => Math.round(v));
    set('panel-of-generadas',  generadas);
    this._animar(document.getElementById('panel-of-aprobadas'), aprobadas, v => Math.round(v));
    set('panel-of-rechazadas', rechazadas);
    this._animar(document.getElementById('panel-of-valor'), valor, v => UI.moneda(v));

    const trendEl = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
    trendEl('panel-of-total-trend',     this._trendHTML(delPeriodo.length, deltaTotal));
    trendEl('panel-of-aprobadas-trend', this._trendHTML(aprobadas, deltaAprobadas));
    trendEl('panel-of-valor-trend',     this._trendHTML(valor, deltaValor));
  },

  renderResumenProyectos(proyectos) {
    const delPeriodo = proyectos.filter(p => this._coincideConPeriodo(p.FECHA_CREACION));
    const activos = delPeriodo.filter(p => !['TERMINADO','FACTURADO','COBRADO'].includes(p.ESTADO));
    const porIniciar = delPeriodo.filter(p => p.ESTADO === 'POR_INICIAR').length;
    const enProgreso = delPeriodo.filter(p => p.ESTADO === 'EN_PROGRESO').length;
    const valor = delPeriodo.reduce((s,p) => s + (parseFloat(p.VALOR)||0), 0);

    this._animar(document.getElementById('panel-pry-activos'), activos.length, v => Math.round(v));
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('panel-pry-porIniciar', porIniciar);
    set('panel-pry-enProgreso', enProgreso);
    this._animar(document.getElementById('panel-pry-valor'), valor, v => UI.moneda(v));
  },

  // El número que abre la conversación con la junta — deliberadamente
  // histórico completo (no depende del selector de período), porque
  // responde a "¿cómo va el negocio en general?", no "¿cómo va este mes?".
  renderHero(erp) {
    const hist = erp.historial || [], proy = erp.proyectos || [], cli = erp.clientes || [];
    // "Cotizado" excluye BORRADOR (nunca se le mostró al cliente, no es
    // actividad comercial real — mismo criterio que ya usa el dashboard
    // de Ofertas) y ERROR_GENERACION (quedó marcado así justamente porque
    // el documento nunca se llegó a generar — no hay nada real detrás de
    // ese número). Sin este filtro, el número grande que ve la junta
    // quedaba inflado con borradores sueltos y generaciones fallidas.
    const histCotizado = hist.filter(h => ['GENERADA','APROBADA','RECHAZADA'].includes(h.ESTADO));
    const pipelineTotal = histCotizado.reduce((s,h) => s + OFERTAS.parseTotalOferta(h.TOTAL), 0);
    const aprobadas  = hist.filter(h => h.ESTADO === 'APROBADA').length;
    const rechazadas = hist.filter(h => h.ESTADO === 'RECHAZADA').length;
    const decididas  = aprobadas + rechazadas;
    const winRate = decididas > 0 ? (aprobadas / decididas * 100) : 0;
    const proyectosActivos = proy.filter(p => !['TERMINADO','FACTURADO','COBRADO'].includes(p.ESTADO)).length;

    this._animar(document.getElementById('panel-hero-pipeline'), pipelineTotal, v => UI.moneda(v));
    const sub = document.getElementById('panel-hero-sub');
    if (sub) sub.textContent = `${histCotizado.length} oferta${histCotizado.length===1?'':'s'} registrada${histCotizado.length===1?'':'s'} desde el inicio`;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('panel-hero-winrate', decididas > 0 ? winRate.toFixed(0) + '%' : '—');
    set('panel-hero-proyectos', proyectosActivos);
    set('panel-hero-clientes', cli.length);
  },

  renderKPIs(kpis) {
    if (!kpis) return;
    this._animar(document.getElementById('panel-ventas'),   kpis.ventas   || 0, v => UI.moneda(v));
    this._animar(document.getElementById('panel-gastos'),   kpis.gastos   || 0, v => UI.moneda(v));
    this._animar(document.getElementById('panel-utilidad'), kpis.utilidad || 0, v => UI.moneda(v));
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('panel-margen',   (kpis.margen || 0).toFixed(1) + '%');
    this._animar(document.getElementById('panel-cartera'), kpis.cartera || 0, v => UI.moneda(v));
  },

  // Evolución del año completo (independiente del selector de período) —
  // cotizado vs. aprobado, mes a mes, para ver la tendencia real del
  // negocio de un vistazo en vez de un solo número puntual.
  renderTendenciaOfertas(historial) {
    if (typeof Chart === 'undefined') return;
    const ctx = document.getElementById('panel-chart-tendencia-ofertas');
    if (!ctx) return;
    const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const anio = new Date().getFullYear();
    const cotizado = new Array(12).fill(0), aprobado = new Array(12).fill(0);
    historial.forEach(h => {
      const f = this._partesFecha(h.FECHA);
      if (!f || f.anio !== anio) return;
      cotizado[f.mes] += OFERTAS.parseTotalOferta(h.TOTAL);
      if (h.ESTADO === 'APROBADA') aprobado[f.mes] += OFERTAS.parseTotalOferta(h.TOTAL);
    });

    if (this.charts.tendenciaOfertas) { try { this.charts.tendenciaOfertas.destroy(); } catch(e) {} }
    const gCotizado = ctx.getContext('2d').createLinearGradient(0,0,0,260);
    gCotizado.addColorStop(0, 'rgba(139,92,246,.28)'); gCotizado.addColorStop(1, 'rgba(139,92,246,0)');
    const gAprobado = ctx.getContext('2d').createLinearGradient(0,0,0,260);
    gAprobado.addColorStop(0, 'rgba(76,159,46,.32)'); gAprobado.addColorStop(1, 'rgba(76,159,46,0)');

    this.charts.tendenciaOfertas = new Chart(ctx, {
      type: 'line',
      data: {
        labels: MESES,
        datasets: [
          { label: 'Cotizado', data: cotizado, borderColor: '#8B5CF6', backgroundColor: gCotizado, tension: .4, fill: true, pointRadius: 2, pointHoverRadius: 5 },
          { label: 'Aprobado', data: aprobado, borderColor: '#4C9F2E', backgroundColor: gAprobado, tension: .4, fill: true, pointRadius: 2, pointHoverRadius: 5 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#64748B', boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + UI.moneda(c.parsed.y) } } },
        scales: { y: { ticks: { color: '#94A3B8', callback: (v) => UI.moneda(v) }, grid: { color: '#E2E8F0' } }, x: { ticks: { color: '#94A3B8' }, grid: { display: false } } }
      }
    });
  },

  // Dona de proyectos por estado — mismos colores que las badges del
  // módulo Proyectos, para que un mismo estado se vea siempre igual en
  // toda la app.
  renderProyectosPorEstado(proyectos) {
    if (typeof Chart === 'undefined') return;
    const ctx = document.getElementById('panel-chart-proyectos-estado');
    if (!ctx) return;
    const ESTADOS = ['POR_INICIAR','EN_PROGRESO','PAUSADO','TERMINADO','FACTURADO','COBRADO'];
    const conteo = ESTADOS.map(e => proyectos.filter(p => p.ESTADO === e).length);
    const labels = ESTADOS.filter((e,i) => conteo[i] > 0);
    const data   = conteo.filter(c => c > 0);
    const colores = labels.map(e => this.ESTADO_HEX[e]);

    if (this.charts.proyectosEstado) { try { this.charts.proyectosEstado.destroy(); } catch(e) {} }
    if (!data.length) return;
    this.charts.proyectosEstado = new Chart(ctx, {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: colores, borderWidth: 2, borderColor: '#fff' }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { position: 'right', labels: { color: '#64748B', boxWidth: 10, font: { size: 11 } } } }
      }
    });
  },

  renderCharts(charts) {
    if (!charts || typeof Chart === 'undefined') return;

    // Destruir anteriores si existen (solo las de Contabilidad — las de
    // Ofertas/Proyectos se manejan en sus propias funciones)
    ['linea','clientes','servicios'].forEach(k => { if (this.charts[k]) { try { this.charts[k].destroy(); } catch(e) {} } });

    const defaults = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#64748B', boxWidth: 10, font: { size: 11 } } } },
      scales: { y: { ticks: { color: '#94A3B8' }, grid: { color: '#E2E8F0' } }, x: { ticks: { color: '#94A3B8' } } }
    };

    // Línea: Tendencia
    const ctxLine = document.getElementById('panel-chart-linea');
    if (ctxLine && charts.linea) {
      this.charts.linea = new Chart(ctxLine, {
        type: 'line',
        data: {
          labels: charts.linea.labels,
          datasets: [
            { label: 'Ventas',  data: charts.linea.ventas, borderColor: '#4C9F2E', backgroundColor: 'rgba(76,159,46,0.08)', tension: 0.4, fill: true },
            { label: 'Gastos',  data: charts.linea.gastos, borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,0.08)', tension: 0.4, fill: true }
          ]
        },
        options: defaults
      });
    }

    // Dona: Top clientes
    const ctxBar = document.getElementById('panel-chart-clientes');
    if (ctxBar && charts.barras) {
      this.charts.clientes = new Chart(ctxBar, {
        type: 'doughnut',
        data: {
          labels: charts.barras.labels,
          datasets: [{ data: charts.barras.valores, backgroundColor: ['#4C9F2E','#0077B6','#8B5CF6','#F59E0B','#EF4444'], borderWidth: 0 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: '#64748B', boxWidth: 10 } } } }
      });
    }

    // Barras horizontales: Top servicios
    const ctxSrv = document.getElementById('panel-chart-servicios');
    if (ctxSrv && charts.servicios) {
      this.charts.servicios = new Chart(ctxSrv, {
        type: 'bar',
        data: {
          labels: charts.servicios.labels,
          datasets: [{ label: 'Ventas', data: charts.servicios.valores, backgroundColor: '#F59E0B', borderRadius: 4 }]
        },
        options: { ...defaults, indexAxis: 'y', plugins: { legend: { display: false } } }
      });
    }
  }
};
