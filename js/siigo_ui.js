/**
 * SENERPOT — Pantalla «Importar Siigo» (pestaña de Contabilidad).
 * Flujo: subir PDF → leer (QR + texto/OCR) → vista previa con verificaciones y asiento (el servidor revalida) → confirmar → importar.
 * Nada se escribe hasta pulsar «Importar». Depende de: SIIGO_LECTOR, API, UI, CONTABILIDAD.
 */
const SIIGO_UI = {
  _montado: false, _lectura: null, _res: null, _cuentas: {}, _importando: false, _archivo: null, _prev: 0,

  esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); },
  $(id) { return document.getElementById(id); },
  m(n) { return (typeof UI !== 'undefined' && UI.moneda) ? UI.moneda(n) : '$' + Number(n).toLocaleString('es-CO'); },

  montar() {
    if (this._montado) return; const raiz = this.$('siigo-root'); if (!raiz) return;
    raiz.innerHTML = `
      <div style="background:#EFF6FF;border:1px solid #BFDBFE;color:#1E3A5F;padding:10px 14px;border-radius:8px;font-size:12.5px;margin-bottom:14px;">
        📥 <b>Importar una factura de venta de Siigo.</b> Lo más exacto es subir el <b>XML</b> que descarga Siigo (<i>Más → Descargar XML</i>): trae cada línea, el IVA y la validación de la DIAN, sin adivinar nada.
        También sirve el PDF: el sistema lee el código QR de la DIAN y cruza los valores. En ambos casos arma el asiento como si se hubiera facturado aquí. <b>Usted revisa y confirma antes de que se guarde nada.</b>
        Esto no emite ni modifica nada ante la DIAN: la factura legal sigue siendo la de Siigo. Si se equivoca, el documento se corrige anulándolo (Consultas).
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px;">
        <input type="file" id="siigo-archivo" accept=".xml,text/xml,application/xml,application/pdf,image/png,image/jpeg" style="max-width:340px;">
        <button class="btn-primary-sm" id="siigo-btn-leer" onclick="SIIGO_UI.leer()">🔍 Leer factura</button>
        <span id="siigo-estado" style="font-size:12.5px;color:#64748B;"></span>
      </div>
      <div id="siigo-resultado"></div>`;
    this._montado = true;
  },

  estado(t, error) { const e = this.$('siigo-estado'); if (e) { e.textContent = t || ''; e.style.color = error ? '#D32F2F' : '#64748B'; } },

  async leer() {
    const inp = this.$('siigo-archivo'), f = inp && inp.files && inp.files[0];
    if (!f) { UI.toast('Elija primero el XML o el PDF de la factura', 'warn'); return; }
    if (f.size > 6 * 1024 * 1024) { UI.toast('El archivo supera 6 MB', 'warn'); return; }
    const btn = this.$('siigo-btn-leer'); UI.spin(btn, true);
    this.$('siigo-resultado').innerHTML = ''; this._res = null; this._lectura = null; this._cuentas = {}; this._pk = ''; this._pd = null; this._pry = '';
    try {
      this._archivo = f;
      const esXml = /\.xml$/i.test(f.name) || /xml/i.test(f.type || '');
      const lec = esXml ? await SIIGO_LECTOR.leerXML(f) : await SIIGO_LECTOR.leerArchivo(f, m => this.estado(m));
      const an = esXml ? lec.an : SIIGO_LECTOR.parsear(lec.texto, lec.qr);
      this._lectura = { lec, an };
      if (an.factura && lec.via === 'ocr') an.avisos.push('El texto se leyó por OCR (el PDF es una imagen): confirme el nombre del cliente. Los valores sí están verificados contra el QR.');
      this.estado('');
      if (!an.ok) { this.pintar(); return; }
      await this.previsualizar();
    } catch (e) { this.estado('No se pudo leer: ' + e.message, true); UI.toast(e.message, 'err'); }
    finally { UI.spin(btn, false); }
  },

  /** Pide al servidor la vista previa (revalida, duplicado, tercero, cuentas, asiento). No escribe. */
  async previsualizar() {
    const { lec, an } = this._lectura, n = ++this._prev;
    const nombreIn = this.$('siigo-nombre'); if (nombreIn && nombreIn.value.trim()) an.factura.nombreCliente = nombreIn.value.trim();
    this.estado('Verificando con el servidor…');
    const r = await API.call('siigoPrevisualizar', { factura: an.factura, cuentas: this._cuentas, hashArchivo: lec.hash });
    if (n !== this._prev) return;
    this.estado('');
    if (!r || r.exito === false) { this.estado((r && r.error) || 'El servidor no respondió', true); return; }
    this._res = r.data; this._cuentas = Object.assign({}, r.data.cuentas); await this.cargarProyectos(); if (n !== this._prev) return; this.pintar();
  },

  cuentaCambio(clave, valor) { this._cuentas[clave] = String(valor || '').split(' - ')[0].trim(); this.previsualizar().catch(e => UI.toast(e.message, 'err')); },
  nombreCambio() { this.previsualizar().catch(e => UI.toast(e.message, 'err')); },

  // ── Proyecto de la factura ──
  async cargarProyectos() {
    const f = this._lectura.an.factura, d = this._res, nombre = (d && d.tercero && d.tercero.nombre) || f.nombreCliente || '';
    const clave = (f.ofertaRef || '') + '|' + nombre;
    if (this._pk === clave && this._pd) return;
    let r = null; try { r = await API.call('proyectosParaFactura', { ofertaRef: f.ofertaRef || '', nombre }); } catch (e) {}
    this._pd = r && r.exito ? r : null; this._pk = clave;
    const o = this._pd && this._pd.oferta;
    this._pry = o && o.mismoCliente && o.idProyecto ? o.idProyecto : '';
  },
  _puedeAprobar() { return typeof AUTH === 'undefined' || ['ADMINISTRADOR', 'GERENTE_ADMINISTRATIVO', 'COMERCIAL', 'INGENIERIA'].includes(AUTH.rol); },
  tarjetaProyecto(f) {
    if (!this._pd) return '<div class="card" style="padding:14px;margin-bottom:12px;font-size:12.5px;color:#B45309;">No se pudieron leer los proyectos. Puede importar la factura y ligarla después desde el proyecto.</div>';
    const E = v => this.esc(v), M = n => this.m(n), o = this._pd.oferta;
    const opcion = p => '<option value="' + E(p.id) + '"' + (this._pry === p.id ? ' selected' : '') + '>' + E(p.id + ' · ' + p.cliente.slice(0, 28) + ' · ' + (p.objeto || 'sin objeto').slice(0, 70) + ' · ' + M(p.valor) + (p.facturado ? ' · ya facturado ' + M(p.facturado) : '')) + '</option>';
    const suyos = this._pd.proyectos.filter(p => p.mismoCliente), otros = this._pd.proyectos.filter(p => !p.mismoCliente);
    let nueva = '', aviso = '';
    if (o && !o.mismoCliente) aviso = 'La factura cita ' + o.id + ', pero esa oferta es de ' + o.cliente + '. Elija el proyecto a mano.';
    else if (o && !o.idProyecto && this._puedeAprobar()) {
      const aprobar = o.estado === 'GENERADA';
      if (aprobar || o.estado === 'APROBADA') nueva = '<option value="' + (aprobar ? 'APROBAR' : 'CREAR') + '"' + (this._pry === (aprobar ? 'APROBAR' : 'CREAR') ? ' selected' : '') + '>➕ ' + E((aprobar ? 'Aprobar la oferta ' + o.id + ' y crear su proyecto' : 'Crear el proyecto de la oferta ' + o.id) + ' · ' + M(o.total)) + '</option>';
      aviso = 'La factura cita ' + o.id + ', que ' + (aprobar ? 'todavía no está aprobada.' : 'no tiene proyecto.');
    } else if (o && !o.idProyecto) aviso = 'La factura cita ' + o.id + ', que no tiene proyecto. Pida que la aprueben y ligue la factura desde el proyecto.';
    else if (o && o.idProyecto) aviso = 'Sugerido porque la factura cita la oferta ' + o.id + '.';
    else if (f.ofertaRef) aviso = 'La factura cita ' + f.ofertaRef + ', que no está en Ofertas.';
    return '<div class="card" style="padding:14px;margin-bottom:12px;"><div style="font-weight:700;margin-bottom:6px;">¿A qué proyecto corresponde esta factura?</div>' +
      '<select id="siigo-pry" style="width:100%;" onchange="SIIGO_UI.proyectoCambio(this.value)"><option value="">— Elija —</option>' + nueva +
      (suyos.length ? '<optgroup label="Del mismo cliente">' + suyos.map(opcion).join('') + '</optgroup>' : '') +
      (otros.length ? '<optgroup label="Otros clientes">' + otros.map(opcion).join('') + '</optgroup>' : '') +
      '<option value="SIN_PROYECTO"' + (this._pry === 'SIN_PROYECTO' ? ' selected' : '') + '>Sin proyecto (venta sin oferta)</option></select>' +
      (aviso ? '<div style="margin-top:6px;font-size:12px;color:#475569;">' + E(aviso) + '</div>' : '') +
      '<div id="siigo-pry-nota" style="margin-top:6px;font-size:12.5px;">' + this.notaProyecto(f) + '</div></div>';
  },
  notaProyecto(f) {
    const p = this._pd && this._pd.proyectos.find(x => x.id === this._pry); if (!p) return '';
    const total = p.facturado + (Number(f.base) || 0) + (Number(f.iva) || 0);
    return total >= p.valor - 1 ? '<b style="color:#0F766E;">Con esta factura el proyecto queda FACTURADO</b> (' + this.m(total) + ' de ' + this.m(p.valor) + ').'
      : '<b style="color:#B45309;">Facturado ' + this.m(total) + ' de ' + this.m(p.valor) + '.</b> El proyecto pasa a «Facturado» cuando se complete.';
  },
  proyectoCambio(v) { this._pry = v; const n = this.$('siigo-pry-nota'); if (n) n.innerHTML = this.notaProyecto(this._lectura.an.factura); this.habilitar(); },
  /** Si se eligió aprobar o crear, lo hace antes de importar y devuelve el número del proyecto. null = no seguir. */
  async proyectoElegido(f) {
    if (this._pry !== 'APROBAR' && this._pry !== 'CREAR') return this._pry;
    const o = this._pd.oferta;
    const r = this._pry === 'APROBAR' ? await API.call('actualizarEstadoOferta', { id: o.id, estado: 'APROBADA', fecha: f.fecha })
      : await API.call('crearProyecto', { nombre: 'Proyecto ' + o.cliente, cliente: o.cliente, idOferta: o.id, valor: o.total, tecnico: '', notas: '' });
    if (!r || r.exito === false) { UI.toast((r && r.error) || 'No se pudo preparar el proyecto', 'err'); return null; }
    this._pk = ''; await this.cargarProyectos();
    const id = this._pd && this._pd.oferta && this._pd.oferta.idProyecto;
    if (!id) { UI.toast('No se encontró el proyecto recién creado. Revise en Proyectos antes de importar.', 'err'); return null; }
    this._pry = id; return id;
  },

  pintar() {
    const { lec, an } = this._lectura, f = an.factura, d = this._res, E = v => this.esc(v), M = n => this.m(n);
    const filaCheck = c => `<div style="font-size:12.5px;margin:2px 0;">${c.ok ? '✅' : '❌'} ${E(c.texto)}</div>`;
    let h = '';
    // Verificaciones
    h += `<div class="card" style="padding:14px;margin-bottom:12px;"><div style="font-weight:700;margin-bottom:6px;">Verificaciones (texto de la factura contra el QR de la DIAN)</div>${an.checks.map(filaCheck).join('') || '<i>—</i>'}`;
    an.errores.filter(e => !an.checks.some(c => c.texto === e)).forEach(e => { h += `<div style="font-size:12.5px;margin:2px 0;color:#B91C1C;">❌ ${E(e)}</div>`; });
    h += '</div>';
    if (!f) { this.$('siigo-resultado').innerHTML = h; return; }
    // Datos leídos
    const ter = d && d.tercero;
    h += `<div class="card" style="padding:14px;margin-bottom:12px;"><div style="font-weight:700;margin-bottom:8px;">Datos de la factura ${E(f.numero)}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 16px;font-size:13px;">
        <div><span style="color:#64748B;">Fecha</span><br><b>${E(f.fecha)}</b></div>
        <div><span style="color:#64748B;">Vence</span><br><b>${E(f.fechaVence || f.fecha)}${f.plazoDias ? ' (' + f.plazoDias + ' días)' : ''}</b></div>
        <div><span style="color:#64748B;">Forma de pago</span><br><b>${f.formaPago === 'CONTADO' ? 'Contado' : f.formaPago === 'CREDITO' ? 'Crédito' : '—'}</b></div>
        <div><span style="color:#64748B;">NIT cliente</span><br><b>${E(f.nitCliente)}${f.dvCliente ? '-' + E(f.dvCliente) : ''}</b></div>
        <div style="grid-column:span 2;"><span style="color:#64748B;">Cliente ${ter ? (ter.existe ? '(ya está en Terceros)' : '(se creará en Terceros)') : ''}</span><br>
          ${ter && ter.existe ? `<b>${E(ter.nombre)}</b>` : `<input id="siigo-nombre" type="text" value="${E((ter && ter.nombre) || f.nombreCliente)}" style="width:100%;" onchange="SIIGO_UI.nombreCambio()">`}</div>
        <div><span style="color:#64748B;">Base</span><br><b>${M(f.base)}</b></div>
        <div><span style="color:#64748B;">IVA ${f.pctIva ? f.pctIva + ' %' : ''}</span><br><b>${M(f.iva)}</b></div>
        <div><span style="color:#64748B;">Retenciones</span><br><b>${f.retenciones.length ? f.retenciones.map(r => E(({ RETEFUENTE: 'Retefuente', RETEICA: 'ReteICA', RETEIVA: 'ReteIVA' })[r.tipo] || r.tipo) + (r.pct ? ' ' + r.pct + '%' : '') + ' ' + M(r.valor)).join(' · ') : 'ninguna'}</b></div>
        <div><span style="color:#64748B;">Total a pagar (cartera)</span><br><b style="color:#0F766E;">${M(f.totalPagar)}</b></div>
        ${f.ofertaRef ? `<div><span style="color:#64748B;">Oferta citada</span><br><b>${E(f.ofertaRef)}</b></div>` : ''}
      </div>
      <div style="margin-top:10px;font-size:12.5px;"><b>Líneas</b> (la base de cada línea es la repartida sobre el Total Bruto):
        <table class="data-tbl" style="margin-top:4px;"><thead><tr><th>#</th><th>Descripción</th><th class="text-right">Cant.</th><th class="text-right">Base</th></tr></thead><tbody>
        ${f.lineas.map(l => `<tr><td>${l.n}</td><td>${E(l.descripcion)}</td><td class="text-right">${E(l.cantidad)}</td><td class="text-right">${M(l.base)}</td></tr>`).join('')}</tbody></table></div>
      ${f.observaciones ? `<div style="margin-top:8px;font-size:12px;color:#475569;"><b>Observaciones:</b> ${E(f.observaciones)}</div>` : ''}
      <div style="margin-top:8px;font-size:12px;"><a href="https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${E(f.cufe)}" target="_blank" rel="noopener">🔗 Verificar esta factura en la DIAN</a> · CUFE ${E(f.cufe.slice(0, 16))}…</div></div>`;
    // Avisos
    const avisos = [].concat(an.avisos || [], (d && d.avisos) || []);
    if (avisos.length) h += `<div style="background:#FFFBEB;border:1px solid #FDE68A;color:#78350F;padding:10px 14px;border-radius:8px;font-size:12.5px;margin-bottom:12px;">${avisos.map(a => '⚠️ ' + E(a)).join('<br>')}</div>`;
    // Errores del servidor
    const errs = d ? [].concat(d.errores || [], d.errCuentas || []) : [];
    if (errs.length) h += `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#7F1D1D;padding:10px 14px;border-radius:8px;font-size:12.5px;margin-bottom:12px;">${errs.map(a => '❌ ' + E(a)).join('<br>')}</div>`;
    if (d && !d.duplicado && !(d.errores || []).length) h += this.tarjetaProyecto(f);
    // Cuentas
    if (d) {
      const campos = [['clientes', 'Clientes (cartera)'], ['ingresos', 'Ingresos'], ['iva', 'IVA generado']].filter(c => c[0] !== 'iva' || f.iva > 0)
        .concat(f.retenciones.map(r => [r.tipo, 'Retención a favor: ' + r.tipo.replace('RETE', 'Rete ').toLowerCase()]));
      h += `<div class="card" style="padding:14px;margin-bottom:12px;"><div style="font-weight:700;margin-bottom:6px;">Cuentas contables</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px 16px;">
        ${campos.map(([k, rot]) => { const sug = d.sugeridas && d.sugeridas[k]; const val = this._cuentas[k] || ''; const nom = d.nombresPUC && d.nombresPUC[val];
          return `<div class="field-group"><label>${E(rot)}</label><input list="ct-dl-puc" value="${E(val ? val + (nom ? ' - ' + nom : '') : '')}" onchange="SIIGO_UI.cuentaCambio('${k}',this.value)" placeholder="Elija del PUC…">
            <small style="color:#64748B;">${val && sug && sug.origen && sug.cuenta === val ? 'Tomada de ' + E(sug.origen) : val ? '' : 'Elija una cuenta'}</small></div>`; }).join('')}
        </div><div style="font-size:11.5px;color:#64748B;margin-top:6px;">Las cuentas que confirme se recuerdan para la próxima factura.</div></div>`;
      // Asiento
      if (d.movimientos && d.movimientos.length) {
        h += `<div class="card" style="padding:14px;margin-bottom:12px;"><div style="font-weight:700;margin-bottom:6px;">Asiento que se registrará como <span style="color:#0F766E;">${E(d.idDoc)}</span> (Factura de Venta)</div>
          <div class="table-scroll"><table class="data-tbl"><thead><tr><th>Cuenta</th><th>Detalle</th><th class="text-right">Débito</th><th class="text-right">Crédito</th></tr></thead><tbody>
          ${d.movimientos.map(x => `<tr><td>${E(x.cuenta)} <span style="color:#888;font-size:11px;">— ${E(x.nombreCuenta)}</span></td><td>${E(x.detalle)}</td><td class="text-right">${x.debito ? M(x.debito) : '-'}</td><td class="text-right">${x.credito ? M(x.credito) : '-'}</td></tr>`).join('')}
          </tbody><tfoot><tr><td colspan="2" class="text-right"><b>Totales</b></td><td class="text-right"><b>${M(d.totalDebito)}</b></td><td class="text-right"><b>${M(d.totalDebito)}</b></td></tr></tfoot></table></div>
          <div style="font-size:12px;color:#64748B;margin-top:6px;">Quedará pendiente en cartera: <b>${M(d.saldoCartera)}</b>. Se guarda el PDF original como soporte y no se consume el consecutivo de facturas de la app.</div></div>`;
      }
    }
    const pideNombre = !!(d && d.tercero && !d.tercero.existe && lec.via === 'ocr');
    if (pideNombre) h += `<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:10px;"><input type="checkbox" id="siigo-chk-nombre" onchange="SIIGO_UI.habilitar()"> Confirmo que el nombre del cliente está bien escrito (se creará en Terceros; el OCR puede confundir símbolos como «&»).</label>`;
    h += `<div style="display:flex;gap:10px;flex-wrap:wrap;"><button class="btn-generate" id="siigo-btn-importar" ${d && d.puedeImportar && !pideNombre && (!this._pd || this._pry) ? '' : 'disabled'} onclick="SIIGO_UI.importar()">✅ Importar a contabilidad</button>
      <button class="btn-primary-sm" style="background:#64748B;" onclick="SIIGO_UI.cancelar()">Cancelar</button></div>`;
    this.$('siigo-resultado').innerHTML = h;
  },

  habilitar() { const b = this.$('siigo-btn-importar'), c = this.$('siigo-chk-nombre'); if (b) b.disabled = !(this._res && this._res.puedeImportar && (!c || c.checked) && (!this._pd || this._pry)); },

  cancelar() { this._pk = ''; this._pd = null; this._pry = ''; this._lectura = null; this._res = null; this._cuentas = {}; const i = this.$('siigo-archivo'); if (i) i.value = ''; this.$('siigo-resultado').innerHTML = ''; this.estado(''); },

  async aBase64(archivo) {
    const buf = new Uint8Array(await archivo.arrayBuffer()); let s = ''; const T = 0x8000;
    for (let i = 0; i < buf.length; i += T) s += String.fromCharCode.apply(null, buf.subarray(i, i + T));
    return btoa(s);
  },

  async importar() {
    if (this._importando || !this._res || !this._res.puedeImportar) return;
    { const c = this.$('siigo-chk-nombre'); if (c && !c.checked) { UI.toast('Confirme que el nombre del cliente está bien escrito', 'warn'); return; } }
    const { lec, an } = this._lectura, f = an.factura, d = this._res;
    if (this._pd && !this._pry) { UI.toast('Elija a qué proyecto corresponde (o «Sin proyecto»)', 'warn'); return; }
    const destino = this._pry === 'APROBAR' ? 'Se APROBARÁ la oferta ' + this._pd.oferta.id + ' y se creará su proyecto.' : this._pry === 'CREAR' ? 'Se creará el proyecto de la oferta ' + this._pd.oferta.id + '.' : this._pry === 'SIN_PROYECTO' ? 'Sin proyecto.' : this._pry ? 'Proyecto: ' + this._pry + '.' : '';
    if (!confirm('¿Importar la factura ' + f.numero + ' por ' + this.m(f.totalPagar) + ' (cartera) al cliente ' + ((d.tercero && d.tercero.nombre) || f.nombreCliente) + '?\n\nQuedará registrada como ' + d.idDoc + '.\n' + destino + '\nPara corregirla después hay que anularla.')) return;
    this._importando = true; const btn = this.$('siigo-btn-importar'); UI.spin(btn, true);
    try {
      const nombre = (d.tercero && d.tercero.nombre) || f.nombreCliente; f.nombreCliente = nombre;
      const idProyecto = await this.proyectoElegido(f); if (idProyecto === null) return;
      const r = await API.call('importarFacturaSiigo', { factura: f, cuentas: this._cuentas, hashArchivo: lec.hash, archivoBase64: await this.aBase64(this._archivo), archivoMime: this._archivo.type, archivoNombre: this._archivo.name, via: lec.via, idProyecto: idProyecto || '' });
      if (r && r.exito) {
        API.clearCache('obtenerDatosERP', {}); if (typeof DatosERP !== 'undefined') DatosERP.invalidar();
        API.clearCache('panelContabilidad', {}); API.clearCache('panelEstadoOfertas', {});
        const py = r.proyecto, lig = py ? '<br>Ligada a <b>' + this.esc(py.id) + '</b>: ' + (py.completo ? 'el proyecto quedó <b>' + this.esc(py.estado) + '</b>.' : 'facturado <b>' + this.m(py.facturado) + '</b> de ' + this.m(py.valor) + '.') : r.avisoProyecto ? '<br><b style="color:#B45309;">No se ligó al proyecto: ' + this.esc(r.avisoProyecto) + '</b>' : '';
        UI.toast('✅ ' + r.mensaje + (r.tercerosCreado ? ' (cliente creado en Terceros)' : ''), 'ok');
        this.$('siigo-resultado').innerHTML = `<div style="background:#ECFDF5;border:1px solid #A7F3D0;color:#064E3B;padding:14px;border-radius:8px;font-size:13.5px;">✅ <b>${this.esc(r.consecutivo)}</b> importada. Quedó en cartera por <b>${this.m(r.saldoCartera)}</b>.
          ${r.url ? `<br><a href="${this.esc(r.url)}" target="_blank" rel="noopener">📄 Ver el archivo original guardado</a>` : ''}${lig}<br>Puede verla en <b>Consultas</b> buscando <b>${this.esc(r.consecutivo)}</b>, y registrar su cobro con un Recibo de Caja.</div>`;
        const i = this.$('siigo-archivo'); if (i) i.value = ''; this._lectura = null; this._res = null; this._cuentas = {};
        API.call('obtenerDatosERP').then(x => { CONTABILIDAD.DB = x; CONTABILIDAD.renderUI(); }).catch(() => {});
      } else { UI.toast('No se importó: ' + ((r && r.error) || 'error desconocido'), 'err'); this.estado((r && r.error) || '', true); }
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._importando = false; UI.spin(btn, false); }
  }
};
