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
        <div><div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;">Valor</div><div style="font-weight:700;color:var(--primary)">${UI.moneda(p.VALOR||0)}${(p.ID_OFERTA && typeof CORRECCION !== 'undefined' && CORRECCION.puede()) ? ` <button class="btn-row-action" style="margin-left:6px" onclick="CORRECCION.abrir('${p.ID_OFERTA}', ${Number(p.VALOR)||0})">Corregir valor</button>` : ''}</div></div>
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
      ${this._veFacturas() ? '<div id="pry-ventas" style="margin-bottom:14px;font-size:12.5px;color:#64748B;">Leyendo facturas…</div>' : ''}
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
      ${this.bloqueLegalizacion()}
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
    this.cargarVentas(id);
    this._presupuestoPendiente = []; // limpio al abrir — no arrastrar líneas sin guardar de otro proyecto
    this.poblarDatalistCompras();
    this._gastoCampo = null;   // limpio al abrir — no arrastrar el total de campo de otro proyecto
    this.cargarPresupuesto(id);
    this.cargarGastosCampo(id);
    this._legal = null;   // idem: lo legalizado en contabilidad es de cada proyecto
    this.cargarLegalizacion(id);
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
  // ── FACTURAS DEL PROYECTO (contabilidad) ──
  _veFacturas() { return typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'GERENTE_ADMINISTRATIVO', 'COMERCIAL', 'INGENIERIA'].includes(AUTH.rol); },
  _ligaFacturas() { return typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'GERENTE_ADMINISTRATIVO'].includes(AUTH.rol); },
  async cargarVentas(id) {
    const caja = document.getElementById('pry-ventas'); if (!caja) return;
    const p = (this.DB.proyectos || []).find(x => x.ID_PROYECTO === id); if (!p) return;
    const E = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    let r; try { r = await API.call('facturasDeProyecto', { idProyecto: id }); } catch (e) { r = null; }
    if (document.getElementById('pry-detalle-id')?.value !== id) return;
    if (!r || !r.exito) { caja.innerHTML = '<div style="font-size:12.5px;color:#B45309;">No se pudieron leer las facturas.</div>'; return; }
    const valor = parseFloat(p.VALOR) || 0, edita = this._ligaFacturas();
    const palabras = String(p.CLIENTE || '').toUpperCase().split(/\W+/).filter(w => w.length > 3);
    const parecida = f => palabras.some(w => String(f.tercero).toUpperCase().includes(w));
    const libres = r.libres.slice().sort((a, b) => Number(parecida(b)) - Number(parecida(a)));
    const fila = f => '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:4px 0;border-bottom:1px solid #f1f5f9;"><span><b>' + E(f.numero || f.id) + '</b>' + (f.numero ? ' <span style="color:#94a3b8;">' + E(f.id) + '</span>' : '') + ' · ' + E(f.fecha) + ' · ' + UI.moneda(f.total) + (f.saldo > 0.5 ? ' <span style="color:#B45309;">· por cobrar ' + UI.moneda(f.saldo) + '</span>' : ' <span style="color:#0F766E;">· cobrada</span>') + '</span>' +
      (edita ? '<button class="btn-icon" title="Quitar del proyecto" onclick="PROYECTOS.quitarFactura(\'' + E(id) + '\',\'' + E(f.id) + '\',this)">✕</button>' : '') + '</div>';
    caja.innerHTML = '<div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:6px;">Facturas de contabilidad</div>' +
      (r.facturas.length ? '<div style="font-size:13px;margin-bottom:4px;"><b style="color:' + (r.facturado >= valor - 1 ? '#0F766E' : '#B45309') + ';">Facturado ' + UI.moneda(r.facturado) + ' de ' + UI.moneda(valor) + '</b></div><div style="font-size:12.5px;">' + r.facturas.map(fila).join('') + '</div>'
        : '<div style="font-size:12.5px;color:#64748B;">Todavía no tiene facturas ligadas.</div>') +
      (edita && libres.length ? '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;"><select id="pry-factura-libre" style="flex:1;min-width:180px;padding:6px;border:1px solid #ccc;border-radius:4px;font-size:12.5px;"><option value="">— Elija una factura —</option>' +
        libres.map(f => '<option value="' + E(f.id) + '">' + E((f.numero || f.id) + ' · ' + f.fecha + ' · ' + String(f.tercero).slice(0, 26) + ' · ' + UI.moneda(f.total)) + '</option>').join('') +
        '</select><button class="btn-primary-sm" onclick="PROYECTOS.ligarFactura(\'' + E(id) + '\',this)">Ligar factura</button></div>' : '');
  },
  async _cambiarFactura(id, accion, params, btn, hecho) {
    if (this._ligando) return; this._ligando = true; if (btn) btn.disabled = true;
    try {
      const r = await API.call(accion, params);
      if (!r || r.exito === false) { UI.toast((r && r.error) || 'No se pudo completar', 'err'); return; }
      DatosERP.invalidar();
      const lista = await API.call('obtenerProyectos');
      this.DB.proyectos = Array.isArray(lista) ? lista : (lista.data || lista.proyectos || this.DB.proyectos);
      this.renderTabla(document.getElementById('pry-filtro-estado')?.value || '');
      UI.toast(hecho, 'ok');
      await this.abrirDetalle(id);
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._ligando = false; if (btn) btn.disabled = false; }
  },
  ligarFactura(id, btn) {
    const d = document.getElementById('pry-factura-libre')?.value; if (!d) { UI.toast('Elija la factura', 'warn'); return; }
    return this._cambiarFactura(id, 'vincularFactura', { idDoc: d, idProyecto: id }, btn, 'Factura ligada al proyecto');
  },
  quitarFactura(id, idDoc, btn) {
    if (!UI.confirmar('¿Quitar la factura ' + idDoc + ' de este proyecto? La factura no se borra.')) return;
    return this._cambiarFactura(id, 'desvincularFactura', { idDoc }, btn, 'Factura quitada del proyecto');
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

  // Legalización — cuánto del gasto real ya está registrado en Contabilidad con este proyecto como Centro de costo (solo lectura).
  ROLES_LEGAL: ['ADMINISTRADOR', 'GERENTE_ADMINISTRATIVO', 'ADMINISTRATIVO'],
  _puedeVerLegal() { return typeof AUTH === 'undefined' || this.ROLES_LEGAL.includes(AUTH.rol); },

  bloqueLegalizacion() {
    if (!this._puedeVerLegal()) return '';
    return `<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
      <div style="font-size:11px;font-weight:700;color:#64748B;text-transform:uppercase;margin-bottom:8px;">Legalización en contabilidad</div>
      <div id="pry-legal" style="font-size:12.5px;">Cargando…</div>
    </div>`;
  },

  async cargarLegalizacion(id) {
    const el = document.getElementById('pry-legal');
    if (!el) return;
    const E = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    try {
      const r = await API.call('legalizacionProyecto', { idProyecto: id });
      if (document.getElementById('pry-detalle-id')?.value !== id) return;   // ya se abrió otro proyecto
      if (!r || !r.exito) throw new Error('sin datos');
      this._legal = { total: Number(r.legalizado) || 0 };
      const filas = (r.documentos || []).map(d => '<tr><td style="padding:2px 10px 2px 0;white-space:nowrap;">' + E(d.id) + '</td><td style="padding:2px 10px 2px 0;">' + E(d.tercero) + '</td><td style="padding:2px 10px 2px 0;white-space:nowrap;color:#888;">' + E(d.fecha) + '</td><td style="text-align:right;white-space:nowrap;">' + UI.moneda(d.valor) + '</td></tr>').join('');
      el.innerHTML = '<div style="font-weight:700;">Legalizado: ' + UI.moneda(this._legal.total) + '</div>' +
        (filas ? '<table style="width:100%;border-collapse:collapse;margin-top:6px;"><tbody>' + filas + '</tbody></table>' + (r.hayMas ? '<div style="color:#888;">Se muestran los 60 más recientes.</div>' : '')
               : '<div style="color:#888;margin-top:2px;">Todavía no hay gastos de este proyecto en Contabilidad. Al registrar una factura de compra o un egreso, escoja <b>' + E(id) + '</b> en «Centro de costo».</div>') +
        '<div style="color:#888;font-size:11.5px;margin-top:4px;">Cuenta lo registrado en Contabilidad con ese Centro de costo, en cuentas de gasto y costo, sin documentos anulados.</div>';
    } catch (e) {
      this._legal = null;
      el.innerHTML = '<div style="color:#D32F2F;">No se pudo leer la legalización.</div>';
    }
    this.renderPresupuesto(id);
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
        ${this._puedeVerLegal() && this._legal ? fila('Legalizado en contabilidad', UI.moneda(this._legal.total), ' style="border-top:1px solid var(--border);"') + (totalReal < 0.5 ? '' : totalReal - this._legal.total > 0.5 ? fila('Por legalizar', `<b>${UI.moneda(totalReal - this._legal.total)}</b>`, ' style="color:#B45309;font-weight:700;"') : fila('Todo legalizado', '✓', ' style="color:#4C9F2E;font-weight:700;"')) : ''}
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

  // Regla del Panel: cada cifra aparece una sola vez, dice qué cuenta y de qué fechas,
  // y al tocarla muestra la lista que la compone. Contabilidad se muestra cuando esté al día.

  charts: {},
  periodo: 'ANIO',     // 'ANIO' = todo el año; 0-11 = ese mes
  anio: null,
  _erp: null,
  _estado: null,       // { idOferta: {env, arch, cerr} } del Historial; null si no se pudo leer
  _docs: null,         // documentos contables; null si el rol no los ve o no se pudieron leer
  _listas: {},

  MESES: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],

  async init() {
    const el = document.getElementById('panel-loader');
    if (el) {
      if (el._htmlOriginal === undefined) el._htmlOriginal = el.innerHTML; else el.innerHTML = el._htmlOriginal;
      el.style.display = 'flex';
    }
    try {
      await this._cargar();
      if (el) el.style.display = 'none';
      document.getElementById('panel-content').style.display = 'block';
      this.pintar();
    } catch (e) {
      if (el) el.textContent = 'Error: ' + e.message;
      return false;
    }
  },

  async _cargar() {
    const [erp] = await Promise.all([DatosERP.obtener(), this.cargarEstado(), this._cargarContabilidad()]);
    this._erp = erp;
    let hora = Date.now();
    try { hora = JSON.parse(localStorage.getItem(API._clavesCache('obtenerDatos', {}))).t || hora; } catch (e) {}
    this._corte = new Date(hora);
  },

  // Envío, archivo y cierre de cada oferta. Devuelve true si cambió. Si falla, el Panel sigue sin ese detalle.
  async cargarEstado() {
    try {
      const r = await API.callCached('panelEstadoOfertas', {}, 180);
      const nuevo = r && r.exito ? r.ofertas : null;
      const cambio = JSON.stringify(nuevo) !== JSON.stringify(this._estado);
      this._estado = nuevo;
      return cambio;
    } catch (e) { return false; }
  },

  _veContabilidad() { return typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'ADMINISTRATIVO', 'GERENTE_ADMINISTRATIVO'].includes(AUTH.rol); },

  async _cargarContabilidad() {
    this._docs = null; this._resultado = null; this._sinFacturar = null;
    if (!this._veContabilidad()) return;
    try {
      const r = await API.callCached('panelContabilidad', {}, 180);
      if (r && r.exito) { this._docs = r.documentos; this._resultado = r.resultado || null; this._sinFacturar = r.sinFacturar || null; }
    } catch (e) {}
  },

  // Al volver a entrar al Panel: mismos datos que el resto de la app (no se vuelve a pedir si siguen vigentes).
  async refrescar() {
    try { await this._cargar(); this.pintar(); } catch (e) {}
  },

  async actualizar(btn) {
    if (btn) btn.disabled = true;
    DatosERP.invalidar();
    API.clearCache('panelEstadoOfertas', {});
    API.clearCache('panelContabilidad', {});
    try { await this._cargar(); this.pintar(); UI.toast('Panel actualizado', 'ok'); }
    catch (e) { UI.toast(e.message, 'err'); }
    finally { if (btn) btn.disabled = false; }
  },

  cambiarPeriodo() {
    const p = document.getElementById('panel-periodo').value;
    this.periodo = p === 'ANIO' ? 'ANIO' : parseInt(p, 10);
    this.anio = parseInt(document.getElementById('panel-anio').value, 10);
    this.pintar();
  },

  // ── Utilidades ──────────────
  // Las fechas llegan "dd/MM/yyyy" o "dd/MM/yyyy HH:mm": new Date() las leería como mes/día.
  _fecha(texto) {
    const p = String(texto || '').split(' ')[0].split('/');
    if (p.length !== 3) return null;
    const f = { d: parseInt(p[0], 10), m: parseInt(p[1], 10) - 1, a: parseInt(p[2], 10) };
    return f.a && f.m >= 0 ? f : null;
  },
  _dia(texto) { return String(texto || '').split(' ')[0] || '—'; },
  _enPeriodo(texto, mes) {
    const f = this._fecha(texto), m = mes === undefined ? this.periodo : mes;
    return !!f && f.a === this.anio && (m === 'ANIO' || f.m === m);
  },
  _dias(texto) {
    const f = this._fecha(texto); if (!f) return 0;
    const hoy = new Date();
    return Math.floor((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(f.a, f.m, f.d)) / 86400000);
  },
  _plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); },
  _valor(o) { return OFERTAS.parseTotalOferta(o.TOTAL); },
  _suma(lista, fn) { return lista.reduce((s, x) => s + fn(x), 0); },
  _esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
  _nombrePeriodo() { return this.periodo === 'ANIO' ? 'todo ' + this.anio : this.MESES[this.periodo].toLowerCase() + ' de ' + this.anio; },

  // Fecha con la que cuenta una decisión; si no se registró, la de la oferta (y se avisa).
  _fechaDecision(o) { return o.FECHA_DECISION || o.FECHA; },

  _calcular(mes) {
    const hist = (this._erp && this._erp.historial) || [];
    const est = this._estado || {}, rep = o => !!(est[o.ID_OFERTA] && est[o.ID_OFERTA].rep);   // reemplazada por una versión nueva: no cuenta
    const emitidas = hist.filter(o => ['GENERADA', 'APROBADA', 'RECHAZADA'].includes(o.ESTADO) && !rep(o));
    return {
      cotizadas:  emitidas.filter(o => this._enPeriodo(o.FECHA, mes)),
      aprobadas:  emitidas.filter(o => o.ESTADO === 'APROBADA' && this._enPeriodo(this._fechaDecision(o), mes)),
      rechazadas: emitidas.filter(o => o.ESTADO === 'RECHAZADA' && this._enPeriodo(this._fechaDecision(o), mes)),
      borradores: hist.filter(o => o.ESTADO === 'BORRADOR' && this._enPeriodo(o.FECHA, mes)),
      reemplazadas: hist.filter(o => o.ESTADO !== 'BORRADOR' && rep(o) && this._enPeriodo(o.FECHA, mes))
    };
  },

  // ── Pintado ──────────────
  pintar() {
    if (!this._erp) return;
    this._selectores();
    this._listas = {};
    this._pintarOfertas();
    this._pintarPendientes();
    this._pintarTrabajos();
    this._pintarContabilidad();
    if (this._veContabilidad()) this._pintarResultado();
    this._pintarGrafica();
    if (typeof NOMINA !== 'undefined') NOMINA.cargar();
    const c = this._corte;
    const corte = document.getElementById('panel-corte');
    if (corte && c) corte.textContent = 'Datos al ' + c.toLocaleDateString('es-CO') + ', ' + c.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  },

  _selectores() {
    const actual = new Date().getFullYear();
    const anios = new Set([actual]);
    (this._erp.historial || []).forEach(o => { const f = this._fecha(o.FECHA); if (f) anios.add(f.a); });
    if (!this.anio) this.anio = actual;
    const sa = document.getElementById('panel-anio');
    if (sa) {
      sa.innerHTML = [...anios].sort().map(a => '<option value="' + a + '">' + a + '</option>').join('');
      sa.value = String(this.anio);
    }
    const sp = document.getElementById('panel-periodo');
    if (sp) sp.value = String(this.periodo);
  },

  _tarjeta(clave, rotulo, cifra, detalle, color) {
    return '<button type="button" class="metric-card panel-kpi" style="--mc:' + color + '" onclick="PANEL.verLista(\'' + clave + '\')">' +
      '<span class="metric-label">' + rotulo + '</span><span class="metric-val">' + cifra + '</span>' +
      '<span class="panel-kpi-det">' + detalle + '</span><span class="panel-kpi-ver">Ver lista ›</span></button>';
  },

  _listaOfertas(titulo, explica, ofertas, rotuloFecha, fechaDe) {
    return {
      titulo, explica, columnas: ['Oferta', 'Cliente', rotuloFecha, 'Valor'],
      filas: [...ofertas].sort((a, b) => this._valor(b) - this._valor(a))
        .map(o => [o.ID_OFERTA, o.CLIENTE, fechaDe(o), UI.moneda(this._valor(o))]),
      total: UI.moneda(this._suma(ofertas, o => this._valor(o)))
    };
  },

  _pintarOfertas() {
    const caja = document.getElementById('panel-g-ofertas'); if (!caja) return;
    const d = this._calcular(), per = this._nombrePeriodo(), P = this._plural;
    const vC = this._suma(d.cotizadas, o => this._valor(o)), vA = this._suma(d.aprobadas, o => this._valor(o)), vR = this._suma(d.rechazadas, o => this._valor(o));
    const nA = d.aprobadas.length, nR = d.rechazadas.length, nD = nA + nR;
    const sinFecha = l => l.filter(o => !o.FECHA_DECISION).length;
    const nota = l => sinFecha(l) ? ' · ' + sinFecha(l) + ' sin fecha de decisión' : '';
    const decision = o => o.FECHA_DECISION ? this._dia(o.FECHA_DECISION) : this._dia(o.FECHA) + ' (de la oferta)';
    const estado = { GENERADA: 'pendiente', APROBADA: 'aprobada', RECHAZADA: 'rechazada' };
    const clientes = {};
    d.aprobadas.forEach(o => {
      const k = String(o.CLIENTE || '').trim().toUpperCase();
      clientes[k] = clientes[k] || { nombre: o.CLIENTE, n: 0, v: 0 };
      clientes[k].n++; clientes[k].v += this._valor(o);
    });
    const listaCli = Object.values(clientes).sort((a, b) => b.v - a.v);

    this._listas.cotizado = this._listaOfertas('Cotizado en ' + per, 'Ofertas con fecha en el período: pendientes, aprobadas y rechazadas.', d.cotizadas, 'Fecha y estado', o => this._dia(o.FECHA) + ' · ' + estado[o.ESTADO]);
    this._listas.aprobado = this._listaOfertas('Aprobado en ' + per, 'Ofertas aprobadas con fecha de aprobación en el período.', d.aprobadas, 'Aprobada', decision);
    this._listas.rechazado = this._listaOfertas('Rechazado en ' + per, 'Ofertas rechazadas con fecha de rechazo en el período.', d.rechazadas, 'Rechazada', decision);
    const decididas = this._listaOfertas('Ofertas decididas en ' + per, 'La tasa de cierre compara las aprobadas contra todas las decididas (aprobadas + rechazadas). Las pendientes no entran.', d.aprobadas.concat(d.rechazadas), 'Decisión', o => (o.ESTADO === 'APROBADA' ? 'Aprobada ' : 'Rechazada ') + decision(o));
    decididas.total = 'Aprobado ' + UI.moneda(vA) + ' de ' + UI.moneda(vA + vR);
    this._listas.tasa = decididas;
    this._listas.clientes = {
      titulo: 'Clientes con aprobación en ' + per, explica: 'Clientes con al menos una oferta aprobada en el período.',
      columnas: ['Cliente', 'Ofertas aprobadas', '', 'Valor'], filas: listaCli.map(c => [c.nombre, c.n, '', UI.moneda(c.v)]), total: UI.moneda(vA)
    };

    const t = document.getElementById('panel-t-ofertas');
    if (t) t.textContent = 'Ofertas · ' + per;
    const nBor = d.borradores.length;
    caja.innerHTML =
      this._tarjeta('cotizado', 'Cotizado', UI.moneda(vC), P(d.cotizadas.length, 'oferta', 'ofertas') + (nBor ? ' · no incluye ' + P(nBor, 'borrador', 'borradores') : '') + (d.reemplazadas.length ? (nBor ? ' y ' : ' · no incluye ') + P(d.reemplazadas.length, 'reemplazada', 'reemplazadas') : ''), '#0077B6') +
      this._tarjeta('aprobado', 'Aprobado', UI.moneda(vA), P(nA, 'oferta, por fecha de aprobación', 'ofertas, por fecha de aprobación') + nota(d.aprobadas), '#4C9F2E') +
      this._tarjeta('rechazado', 'Rechazado', UI.moneda(vR), P(nR, 'oferta, por fecha de rechazo', 'ofertas, por fecha de rechazo') + nota(d.rechazadas), '#D32F2F') +
      this._tarjeta('tasa', 'Tasa de cierre por cantidad', nD ? Math.round(nA / nD * 100) + ' %' : '—', nD ? nA + ' aprobadas de ' + nD + ' decididas' : 'Sin decisiones en el período', '#64748B') +
      this._tarjeta('tasa', 'Tasa de cierre por valor', vA + vR ? Math.round(vA / (vA + vR) * 100) + ' %' : '—', vA + vR ? 'De cada $ 100 decididos, $ ' + Math.round(vA / (vA + vR) * 100) + ' se aprobaron' : 'Sin decisiones en el período', '#64748B') +
      this._tarjeta('clientes', 'Clientes con aprobación', String(listaCli.length), 'Con al menos una oferta aprobada', '#64748B');
  },

  _pintarPendientes() {
    const caja = document.getElementById('panel-g-pendientes'); if (!caja) return;
    const est = this._estado || {}, P = this._plural;
    const generadas = ((this._erp.historial) || []).filter(o => o.ESTADO === 'GENERADA');
    const fuera = generadas.filter(o => { const e = est[o.ID_OFERTA]; return e && (e.arch || e.cerr); });
    const pend = generadas.filter(o => !fuera.includes(o));
    const info = o => this._dia(o.FECHA) + ' · ' + this._dias(o.FECHA) + ' días';
    const lista = (clave, titulo, explica, l) => {
      this._listas[clave] = this._listaOfertas(titulo, explica, l, 'Fecha y antigüedad', info);
      return [UI.moneda(this._suma(l, o => this._valor(o))), P(l.length, 'oferta', 'ofertas')];
    };
    const todas = lista('pend', 'Pendiente por decidir', 'Ofertas sin respuesta del cliente, de cualquier fecha.', pend);
    let html = this._tarjeta('pend', 'Total por decidir', todas[0], todas[1] + (fuera.length ? ' · no incluye ' + fuera.length + ' archivadas o cerradas' : ''), '#F59E0B');
    if (this._estado) {
      const sin = lista('sinEnvio', 'Sin registro de envío', 'Pendientes en las que no se ha registrado el envío al cliente.', pend.filter(o => !(est[o.ID_OFERTA] && est[o.ID_OFERTA].env)));
      const env = lista('enviadas', 'Enviadas, esperando respuesta', 'Pendientes con el envío registrado.', pend.filter(o => est[o.ID_OFERTA] && est[o.ID_OFERTA].env));
      html += this._tarjeta('enviadas', 'Enviadas, sin respuesta', env[0], env[1], '#F59E0B') +
        this._tarjeta('sinEnvio', 'Sin registro de envío', sin[0], sin[1], '#F59E0B');
    }
    const viejas = lista('viejas', 'Pendientes con más de 90 días', 'Ya están incluidas en el total por decidir.', pend.filter(o => this._dias(o.FECHA) > 90));
    html += this._tarjeta('viejas', 'Con más de 90 días', viejas[0], viejas[1] + ' · incluidas en el total', '#F59E0B');
    caja.innerHTML = html;
  },

  _pintarTrabajos() {
    const caja = document.getElementById('panel-g-trabajos'); if (!caja) return;
    const pry = (this._erp.proyectos) || [], P = this._plural;
    const valor = p => parseFloat(p.VALOR) || 0;
    const bloque = (clave, rotulo, estados, explica, color) => {
      const l = pry.filter(p => estados.includes(p.ESTADO)).sort((a, b) => valor(b) - valor(a));
      const total = UI.moneda(this._suma(l, valor));
      const conFactura = estados.includes('FACTURADO') || estados.includes('COBRADO');
      this._listas[clave] = {
        titulo: rotulo, explica,
        columnas: ['Proyecto', 'Cliente', conFactura ? 'Factura' : 'Aprobado', 'Valor'],
        filas: l.map(p => [p.ID_PROYECTO, p.CLIENTE, conFactura ? (p.REF_FACTURA_SIGO || 'Sin número') : this._dia(p.FECHA_CREACION) + (p.ESTADO === 'PAUSADO' ? ' · pausado' : ''), UI.moneda(valor(p))]),
        total
      };
      const pausados = l.filter(p => p.ESTADO === 'PAUSADO').length;
      return this._tarjeta(clave, rotulo, total, P(l.length, 'proyecto', 'proyectos') + (pausados ? ' · ' + P(pausados, 'pausado', 'pausados') : ''), color);
    };
    caja.innerHTML =
      bloque('porIniciar', 'Por iniciar', ['POR_INICIAR'], 'Aprobados que aún no empiezan.', '#64748B') +
      bloque('ejecucion', 'En ejecución', ['EN_PROGRESO', 'PAUSADO'], 'En progreso, incluidos los pausados.', '#0077B6') +
      bloque('porFacturar', 'Terminados por facturar', ['TERMINADO'], 'Trabajo entregado que todavía no se ha facturado.', '#D97706') +
      bloque('porCobrar', 'Facturados por cobrar', ['FACTURADO'], 'Facturados que no están marcados como cobrados.', '#0B3D62') +
      bloque('cobrados', 'Cobrados (acumulado)', ['COBRADO'], 'Proyectos marcados como cobrados.', '#4C9F2E');
  },

  // Lo que se ha registrado. Los pagos (egresos) no se suman a las compras: pagan esas mismas facturas.
  _pintarContabilidad() {
    const caja = document.getElementById('panel-g-contab'), bloque = document.getElementById('panel-contab');
    if (!caja || !bloque) return;
    bloque.hidden = !this._veContabilidad();
    if (bloque.hidden) return;
    if (!this._docs) { caja.innerHTML = '<p class="panel-nota">No se pudo leer la contabilidad. Toque «Actualizar».</p>'; return; }
    const per = this._nombrePeriodo(), P = this._plural;
    const t = document.getElementById('panel-t-contab');
    if (t) t.textContent = 'Contabilidad registrada · ' + per;
    const orden = f => { const x = this._fecha(f); return x ? x.a * 10000 + x.m * 100 + x.d : 0; };
    const bloqueDe = (clave, rotulo, docs, explica, color, valorDe, sinDatos) => {
      const l = [...docs].sort((a, b) => orden(b.fecha) - orden(a.fecha));
      const total = this._suma(l, valorDe);
      this._listas[clave] = { titulo: rotulo + ' · ' + per, explica, columnas: ['Documento', 'Tercero', 'Fecha', 'Valor'],
        filas: l.map(d => [d.id, d.tercero, d.fecha, UI.moneda(valorDe(d))]), total: UI.moneda(total) };
      return this._tarjeta(clave, rotulo, UI.moneda(total), l.length ? P(l.length, 'documento', 'documentos') + ' · el último del ' + l[0].fecha : sinDatos, color);
    };
    const del = tipos => this._docs.filter(d => tipos.includes(d.tipo) && this._enPeriodo(d.fecha));
    const signo = d => d.tipo === 'NCR' ? -d.total : d.total;
    const deudas = this._docs.filter(d => ['FV', 'CC', 'ND'].includes(d.tipo) && d.saldo > 0);
    const hayRecibos = this._docs.some(d => d.tipo === 'RC');
    const nada = 'Nada registrado en el período';
    caja.innerHTML =
      bloqueDe('cVentas', 'Ventas', del(['FV', 'CC', 'ND', 'NCR']), 'Facturas de venta, cuentas de cobro y notas débito, menos las notas crédito.', '#4C9F2E', signo, nada) +
      bloqueDe('cCompras', 'Compras', del(['FC']), 'Facturas de compra registradas.', '#D32F2F', d => d.total, nada) +
      bloqueDe('cPagos', 'Pagos hechos', del(['CE']), 'Comprobantes de egreso. No se suman a las compras: son su pago.', '#D97706', d => d.total, nada) +
      bloqueDe('cCobros', 'Cobros recibidos', del(['RC']), 'Recibos de caja.', '#0077B6', d => d.total, hayRecibos ? nada : 'Aún no hay recibos de caja');
    // Por cobrar es el saldo de hoy, no depende del período.
    const l = [...deudas].sort((a, b) => b.saldo - a.saldo), total = this._suma(l, d => d.saldo);
    this._listas.cCartera = { titulo: 'Por cobrar según contabilidad', explica: 'Saldo de ventas sin recibo de caja, de cualquier fecha.',
      columnas: ['Documento', 'Tercero', 'Fecha', 'Saldo'], filas: l.map(d => [d.id, d.tercero, d.fecha, UI.moneda(d.saldo)]), total: UI.moneda(total) };
    caja.innerHTML += this._tarjeta('cCartera', 'Por cobrar · hoy', UI.moneda(total), P(l.length, 'documento con saldo', 'documentos con saldo') + (hayRecibos ? '' : ' · falta registrar los cobros'), '#0B3D62');
  },

  // Utilidad según contabilidad: ingresos (clase 4) menos gastos (5) y costos (6 y 7) del período elegido.
  _pintarResultado() {
    const caja = document.getElementById('panel-g-resultado'); if (!caja) return;
    const t = document.getElementById('panel-t-resultado');
    if (t) t.textContent = 'Resultado · ' + this._nombrePeriodo();
    if (!this._resultado) { caja.innerHTML = '<p class="panel-nota">No se pudo calcular el resultado. Toque «Actualizar».</p>'; return; }
    const cuentas = {};
    this._resultado.forEach(([mes, cuenta, nombre, valor]) => {
      const a = parseInt(mes.slice(0, 4), 10), m = parseInt(mes.slice(5, 7), 10) - 1;
      if (a !== this.anio || (this.periodo !== 'ANIO' && m !== this.periodo)) return;
      cuentas[cuenta] = cuentas[cuenta] || { cuenta, nombre, valor: 0 };
      cuentas[cuenta].valor += valor;
    });
    const de = clases => Object.values(cuentas).filter(c => clases.includes(c.cuenta.charAt(0))).sort((a, b) => b.valor - a.valor);
    const ing = de(['4']), egr = de(['5', '6', '7']);
    const vI = this._suma(ing, c => c.valor), vE = this._suma(egr, c => c.valor), u = vI - vE;
    const per = this._nombrePeriodo();
    const lista = (titulo, explica, l, total) => ({ titulo: titulo + ' · ' + per, explica, columnas: ['Cuenta', 'Nombre', 'Valor'],
      filas: l.map(c => [c.cuenta, c.nombre, UI.moneda(c.valor)]), total: UI.moneda(total) });
    this._listas.rIngresos = lista('Ingresos facturados', 'Lo facturado, sin IVA, más intereses del banco.', ing, vI);
    this._listas.rEgresos = lista('Costos y gastos', 'Todo lo registrado como costo o gasto. No incluye préstamos devueltos ni pagos a proveedores de compras ya contadas.', egr, vE);
    this._listas.rUtilidad = { titulo: 'Utilidad · ' + per, explica: 'Ingresos facturados menos costos y gastos. Antes de impuesto de renta.', columnas: ['Concepto', 'Valor'],
      filas: [['Ingresos facturados', UI.moneda(vI)], ['Gastos de administración y ventas', UI.moneda(-this._suma(de(['5']), c => c.valor))], ['Costos de los trabajos', UI.moneda(-this._suma(de(['6', '7']), c => c.valor))]], total: UI.moneda(u) };
    const ant = [...(this._sinFacturar || [])].sort((a, b) => b[1] - a[1]), vA = this._suma(ant, x => x[1]);
    this._listas.rSinFacturar = { titulo: 'Recibido sin facturar · hoy', explica: 'Dinero que los clientes ya pagaron y todavía no tiene factura. No suma en la utilidad hasta que se facture.',
      columnas: ['Cliente', 'Valor'], filas: ant.map(x => [x[0], UI.moneda(x[1])]), total: UI.moneda(vA) };
    const margen = vI > 0 ? 'Margen ' + Math.round(u / vI * 100) + ' % · antes de renta' : 'Antes de impuesto de renta';
    caja.innerHTML =
      this._tarjeta('rIngresos', 'Ingresos facturados', UI.moneda(vI), 'Sin IVA', '#4C9F2E') +
      this._tarjeta('rEgresos', 'Costos y gastos', UI.moneda(vE), this._plural(egr.length, 'cuenta', 'cuentas'), '#D97706') +
      this._tarjeta('rUtilidad', u < 0 ? 'Pérdida' : 'Utilidad', UI.moneda(u), margen, u < 0 ? '#D32F2F' : '#0B3D62') +
      this._tarjeta('rSinFacturar', 'Recibido sin facturar · hoy', UI.moneda(vA), 'No suma en la utilidad', '#64748B');
  },

  _millones(v) { return '$ ' + (v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' M'; },

  _pintarGrafica() {
    const t = document.getElementById('panel-t-grafica');
    if (t) t.textContent = 'Cotizado y aprobado por mes · ' + this.anio;
    if (typeof Chart === 'undefined') return;
    const ctx = document.getElementById('panel-chart-meses'); if (!ctx) return;
    const cot = [], apr = [];
    for (let m = 0; m < 12; m++) {
      const d = this._calcular(m);
      cot.push(this._suma(d.cotizadas, o => this._valor(o)));
      apr.push(this._suma(d.aprobadas, o => this._valor(o)));
    }
    if (this.charts.meses) { try { this.charts.meses.destroy(); } catch (e) {} }
    const barra = (label, data, color) => ({ label, data, backgroundColor: color, borderRadius: 4, borderSkipped: 'bottom', categoryPercentage: .72, barPercentage: .88 });
    this.charts.meses = new Chart(ctx, {
      type: 'bar',
      data: { labels: this.MESES.map(m => m.slice(0, 3)), datasets: [barra('Cotizado', cot, '#0077B6'), barra('Aprobado', apr, '#4C9F2E')] },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        // Tocar un mes lo selecciona arriba: las tarjetas y sus listas pasan a ese mes.
        onClick: (ev, items) => { if (items.length) { this.periodo = items[0].index; this.pintar(); } },
        plugins: { legend: { labels: { color: '#64748B', boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: c => c.dataset.label + ': ' + UI.moneda(c.parsed.y) } } },
        scales: { y: { beginAtZero: true, ticks: { color: '#64748B', callback: v => this._millones(v) }, grid: { color: '#E2E8F0' } },
          x: { ticks: { color: '#64748B' }, grid: { display: false } } }
      }
    });
  },

  // ── Lista detrás de cada cifra ──────────────
  verLista(clave) {
    const l = this._listas[clave], caja = document.getElementById('panel-lista');
    if (!l || !caja) return;
    const e = t => this._esc(t);
    caja.innerHTML = '<div class="panel-lista-caja" role="dialog" aria-modal="true" aria-label="' + e(l.titulo) + '">' +
      '<div class="panel-lista-cab"><div><h3>' + e(l.titulo) + '</h3><p>' + e(l.explica) + '</p></div>' +
      '<button type="button" onclick="PANEL.cerrarLista()" aria-label="Cerrar">×</button></div>' +
      '<div class="panel-lista-cuerpo">' + (l.filas.length
        ? '<table><thead><tr>' + l.columnas.map(c => '<th>' + e(c) + '</th>').join('') + '</tr></thead><tbody>' +
          l.filas.map(f => '<tr>' + f.map((c, i) => '<td data-col="' + e(l.columnas[i]) + '">' + (c && typeof c === 'object' ? (/^https:\/\//.test(c.url) ? '<a href="' + e(c.url) + '" target="_blank" rel="noopener">' + e(c.texto) + '</a>' : e(c.texto)) : e(c)) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
        : '<p class="panel-lista-vacia">No hay registros.</p>') + '</div>' +
      '<div class="panel-lista-pie"><span>' + this._plural(l.filas.length, 'registro', 'registros') + '</span><b>' + e(l.total) + '</b></div></div>';
    caja.hidden = false;
    caja.onclick = ev => { if (ev.target === caja) this.cerrarLista(); };
    this._esc_tecla = this._esc_tecla || (ev => { if (ev.key === 'Escape') this.cerrarLista(); });
    document.addEventListener('keydown', this._esc_tecla);
    caja.querySelector('button').focus();
  },

  cerrarLista() {
    const caja = document.getElementById('panel-lista');
    if (caja) { caja.hidden = true; caja.innerHTML = ''; }
    if (this._esc_tecla) document.removeEventListener('keydown', this._esc_tecla);
  }
};
