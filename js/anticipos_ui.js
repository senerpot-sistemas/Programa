// Contabilidad: «Aplicar anticipo» (descontar lo que el cliente pagó por adelantado de sus facturas),
// «Registrar como anticipo» en el recibo de caja, y los textos guía de cada documento.
const ANTICIPOS = {
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  m(n) { return UI.moneda(Math.round((Number(n) || 0) * 100) / 100); },
  _d: null,

  // ───────────── Textos guía: qué hace cada documento ─────────────
  // [para qué sirve, qué pasa en la contabilidad]
  HINTS: {
    FV:  ['Una venta que NODIA le factura a un cliente.', 'El cliente queda debiendo (cuenta por cobrar) y se reconoce el ingreso. Las facturas de Siigo se traen con «Importar Siigo».'],
    FC:  ['Una factura que un proveedor le hace a NODIA.', 'Queda una deuda con el proveedor hasta que se pague con un Comprobante de Egreso.'],
    CE:  ['Cuando NODIA le paga a un proveedor o paga un gasto.', 'Sale plata del banco o de la caja. Si paga una factura de compra, escójala en el panel verde para que quede descontada.'],
    RC:  ['Cuando un cliente le paga a NODIA.', 'Entra plata al banco. Si paga una factura, escójala en el panel verde y se descuenta sola. Si pagó por adelantado, sin factura, use «Registrar como anticipo».'],
    CC:  ['Cuenta de cobro: una venta de quien no factura electrónicamente.', 'Es una VENTA y deja una cuenta por cobrar. No sirve para cruces ni ajustes: para eso use «Aplicar anticipo» o una Nota Contable.'],
    ND:  ['Nota débito: aumenta lo que el cliente debe en una factura.', 'Por ejemplo un mayor valor o un cargo adicional. Cuenta como venta.'],
    NCR: ['Nota crédito: baja una venta ya facturada.', 'Por una devolución o un descuento. Escoja la factura de referencia y se cargan sus ítems.'],
    NC:  ['Nota contable: ajustes internos que no mueven plata ni son una venta.', 'Para cruzar un anticipo con una factura use mejor el botón «Aplicar anticipo»: arma esta nota por usted, sin errores.']
  },
  pintarGuia(td) {
    const c = document.getElementById('ct-hint'); if (!c) return;
    const h = this.HINTS[td]; if (!h) { c.style.display = 'none'; return; }
    c.style.display = 'block';
    c.innerHTML = '<b>¿Para qué sirve?</b> ' + this.esc(h[0]) + '<br><b>Qué hace en la contabilidad:</b> ' + this.esc(h[1]);
  },

  // ───────────── Ventana «Aplicar anticipo» ─────────────
  abrir(nitPrefill) {
    let m = document.getElementById('ant-modal');
    if (!m) { m = document.createElement('div'); m.id = 'ant-modal'; m.className = 'modal-overlay'; m.style.zIndex = 1200; document.body.appendChild(m); m.addEventListener('click', e => { if (e.target === m) this.cerrar(); }); }
    this._d = null;
    m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" style="width:900px;max-width:96vw;max-height:92vh;overflow:auto">' +
      '<div class="modal-header"><span>🔗 Aplicar anticipo a una factura</span><button class="modal-close" onclick="ANTICIPOS.cerrar()" aria-label="Cerrar">×</button></div>' +
      '<div style="background:#EFF6FF;border:1px solid #BFDBFE;color:#1E3A5F;padding:10px 14px;border-radius:8px;font-size:12.5px;margin-bottom:12px">' +
      '<b>¿Qué hace esto?</b> Un cliente pagó por adelantado (anticipo) y después se le facturó. Aquí ese dinero se <b>descuenta de la factura</b>: baja lo que el cliente debe y baja el anticipo guardado a su favor. ' +
      '<b>No entra ni sale plata del banco</b>, por eso no hace falta un recibo de caja.<ol style="margin:6px 0 0 18px;padding:0">' +
      '<li>Escoja el cliente.</li><li>Escriba cuánto aplicar a cada factura (o toque «Sugerir reparto»).</li><li>Revise el resumen y aplique. La app crea sola la Nota Contable y deja registro en la bitácora.</li></ol>' +
      '<div style="margin-top:6px">Si se equivoca: en <b>Consultas</b> anule la nota que se creó y el anticipo y las facturas vuelven a quedar como estaban.</div></div>' +
      '<div class="field-group mb10"><label for="ant-cliente">Cliente</label><input type="text" id="ant-cliente" list="ct-dl-terceros" placeholder="Escriba el nombre o el NIT y escójalo de la lista" autocomplete="off" onchange="ANTICIPOS.cargar()"></div>' +
      '<div id="ant-cuerpo"><p class="panel-nota">Escoja un cliente para ver sus anticipos y sus facturas con saldo.</p></div></div>';
    m.classList.add('open');
    const inp = document.getElementById('ant-cliente');
    if (nitPrefill) {
      const t = ((typeof CONTABILIDAD !== 'undefined' && CONTABILIDAD.DB && CONTABILIDAD.DB.terceros) || []).find(x => String(x.texto || '').split(' - ')[0].replace(/[^0-9]/g, '') === String(nitPrefill).split('-')[0].replace(/[^0-9]/g, ''));
      inp.value = t ? t.texto : String(nitPrefill);
      this.cargar();
    } else setTimeout(() => inp.focus(), 50);
  },
  cerrar() { const m = document.getElementById('ant-modal'); if (m) m.classList.remove('open'); },

  async cargar() {
    const cuerpo = document.getElementById('ant-cuerpo'); if (!cuerpo) return;
    const txt = document.getElementById('ant-cliente').value || '', nit = txt.split(' - ')[0].replace(/[.\s]/g, '');
    if (!/^\d{5,15}(-\d)?$/.test(nit)) { cuerpo.innerHTML = '<p class="panel-nota">Escoja el cliente de la lista (con su NIT o cédula).</p>'; this._d = null; return; }
    cuerpo.innerHTML = '<p class="panel-nota">Buscando anticipos y facturas…</p>';
    try {
      const r = await API.call('anticiposDisponibles', { nit });
      if (!r || r.exito === false) { cuerpo.innerHTML = '<p class="panel-nota" style="color:#B91C1C">' + this.esc((r && r.error) || 'No se pudo consultar') + '</p>'; return; }
      this._d = r; this.pintar();
    } catch (e) { cuerpo.innerHTML = '<p class="panel-nota" style="color:#B91C1C">' + this.esc(e.message) + '</p>'; }
  },

  pintar() {
    const d = this._d, cuerpo = document.getElementById('ant-cuerpo'); if (!d || !cuerpo) return;
    const hoy = new Date(); const iso = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
    if (d.disponible < 1) {
      cuerpo.innerHTML = '<div style="padding:12px;border:1px solid #E5E7EB;border-radius:8px;font-size:13px">Este cliente <b>no tiene anticipos sin aplicar</b>. ' +
        (d.facturas.length ? 'Tiene ' + d.facturas.length + ' factura(s) con saldo: para abonarlas use un <b>Recibo de caja</b> cuando pague.' : 'Tampoco tiene facturas con saldo.') + '</div>';
      return;
    }
    const proy = d.porProyecto.length > 1 || (d.porProyecto.length === 1 && d.porProyecto[0].centroCosto)
      ? '<div style="font-size:12px;color:#475569;margin-top:4px">Por proyecto: ' + d.porProyecto.map(p => '<b>' + this.esc(p.centroCosto || 'sin proyecto') + '</b> ' + this.m(p.saldo)).join(' · ') + '</div>' : '';
    const lin = d.lineas.map(l => '<tr><td>' + this.esc(l.doc) + '</td><td>' + this.esc(l.fecha) + '</td><td>' + this.esc(l.detalle) + '</td><td>' + this.esc(l.centroCosto) + '</td><td style="text-align:right;color:' + (l.valor < 0 ? '#B45309' : '#166534') + '">' + this.m(l.valor) + '</td></tr>').join('');
    const fac = d.facturas.map((f, i) => '<tr><td><b>' + this.esc(f.id) + '</b></td><td>' + this.esc(f.fecha) + '</td><td>' + this.esc(f.centroCosto) + '</td><td style="text-align:right">' + this.m(f.saldo) + '</td>' +
      '<td style="text-align:right;white-space:nowrap"><input type="number" min="0" step="0.01" id="ant-v-' + i + '" style="width:110px;text-align:right" oninput="ANTICIPOS.resumen()"> ' +
      '<button class="btn-secondary-sm" type="button" onclick="ANTICIPOS.maximo(' + i + ')" title="Aplicar todo el saldo de esta factura">Todo</button></td></tr>').join('');
    cuerpo.innerHTML =
      '<div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;padding:10px 14px;margin-bottom:10px"><div style="font-size:13px">Anticipo sin aplicar de <b>' + this.esc(d.nombre) + '</b>:</div>' +
      '<div style="font-size:22px;font-weight:700;color:#064E3B">' + this.m(d.disponible) + '</div>' + proy + '</div>' +
      '<details style="margin-bottom:10px"><summary style="cursor:pointer;font-size:12.5px;color:#475569">Ver de dónde sale este anticipo (recibos recibidos y lo ya aplicado)</summary>' +
      '<div class="table-scroll"><table class="data-tbl"><thead><tr><th style="width:95px">Documento</th><th style="width:100px">Fecha</th><th>Detalle</th><th style="width:150px">Proyecto</th><th style="width:120px;text-align:right">Valor</th></tr></thead><tbody>' + lin + '</tbody></table></div></details>' +
      (d.facturas.length
        ? '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:13px">Facturas con saldo</b><button class="btn-secondary-sm" type="button" onclick="ANTICIPOS.sugerir()">Sugerir reparto (la más antigua primero)</button></div>' +
          '<div class="table-scroll"><table class="data-tbl"><thead><tr><th style="width:95px">Factura</th><th style="width:100px">Fecha</th><th>Proyecto</th><th style="width:120px;text-align:right">Saldo</th><th style="width:215px;text-align:right">Aplicar</th></tr></thead><tbody>' + fac + '</tbody></table></div>'
        : '<p class="panel-nota">Este cliente no tiene facturas con saldo. El anticipo queda guardado hasta que se le facture.</p>') +
      '<div id="ant-resumen" style="margin:10px 0;font-size:13px"></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><div class="field-group" style="flex:1;min-width:150px"><label for="ant-fecha">Fecha del cruce</label><input type="date" id="ant-fecha" value="' + iso + '"></div>' +
      '<div class="field-group" style="flex:3;min-width:220px"><label for="ant-nota">Nota (opcional)</label><input type="text" id="ant-nota" maxlength="200" placeholder="Ej.: anticipo del proyecto CSC, acta de liquidación"></div></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn-secondary-sm" onclick="ANTICIPOS.cerrar()">Cancelar</button><button class="btn-primary-sm" id="ant-aplicar" onclick="ANTICIPOS.aplicar(this)" disabled>Aplicar anticipo</button></div>';
    this.resumen();
  },

  _valores() {
    const d = this._d; if (!d) return [];
    return d.facturas.map((f, i) => { const el = document.getElementById('ant-v-' + i); const v = Math.round((parseFloat(el && el.value) || 0) * 100) / 100; return { idDoc: f.id, valor: v, saldo: f.saldo }; });
  },
  maximo(i) {
    const d = this._d, el = document.getElementById('ant-v-' + i); if (!d || !el) return;
    const otros = this._valores().reduce((s, x, k) => s + (k === i ? 0 : x.valor), 0);
    const libre = Math.max(0, Math.round((d.disponible - otros) * 100) / 100);
    el.value = Math.min(d.facturas[i].saldo, libre) || ''; this.resumen();
  },
  sugerir() {
    const d = this._d; if (!d) return; let libre = d.disponible;
    d.facturas.forEach((f, i) => { const v = Math.min(f.saldo, libre); libre = Math.round((libre - v) * 100) / 100; const el = document.getElementById('ant-v-' + i); if (el) el.value = v > 0 ? v : ''; });
    this.resumen();
  },
  resumen() {
    const d = this._d, c = document.getElementById('ant-resumen'), b = document.getElementById('ant-aplicar'); if (!d || !c) return;
    const vs = this._valores(), total = Math.round(vs.reduce((s, x) => s + x.valor, 0) * 100) / 100;
    const pasa = vs.filter(x => x.valor > x.saldo + 0.5), sobra = total > d.disponible + 0.5;
    let html = 'Va a aplicar <b>' + this.m(total) + '</b> de <b>' + this.m(d.disponible) + '</b> · quedarían <b>' + this.m(d.disponible - total) + '</b> de anticipo sin aplicar.';
    if (sobra) html += '<br><span style="color:#B91C1C">⚠ Está aplicando más de lo que el cliente tiene de anticipo.</span>';
    pasa.forEach(x => { html += '<br><span style="color:#B91C1C">⚠ ' + this.esc(x.idDoc) + ' solo debe ' + this.m(x.saldo) + '.</span>'; });
    if (total > 0 && !sobra && !pasa.length) {
      html += '<div style="margin-top:6px;padding:8px 10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;font-size:12px;color:#334155"><b>Qué se va a registrar</b> (Nota Contable, sin mover banco):<br>' +
        'Débito · 280505 Anticipos de clientes · ' + this.m(total) + '<br>' + vs.filter(x => x.valor > 0).map(x => 'Crédito · Cartera de ' + this.esc(x.idDoc) + ' · ' + this.m(x.valor)).join('<br>') + '</div>';
    }
    c.innerHTML = html; if (b) b.disabled = !(total > 0 && !sobra && !pasa.length);
  },

  async aplicar(btn) {
    const d = this._d; if (!d) return;
    const vs = this._valores().filter(x => x.valor > 0), total = Math.round(vs.reduce((s, x) => s + x.valor, 0) * 100) / 100;
    if (!vs.length) { UI.toast('Escriba cuánto aplicar a alguna factura', 'warn'); return; }
    if (!UI.confirmar('¿Aplicar ' + this.m(total) + ' del anticipo de ' + d.nombre + '?\n\n' + vs.map(x => x.idDoc + ': ' + this.m(x.valor)).join('\n') + '\n\nSe crea una Nota Contable. Si se equivoca, se puede anular en Consultas.')) return;
    btn.disabled = true; const txt = btn.textContent; btn.textContent = 'Aplicando…';
    try {
      const r = await API.call('aplicarAnticipo', { nit: d.nit, aplicaciones: vs.map(x => ({ idDoc: x.idDoc, valor: x.valor })), fecha: document.getElementById('ant-fecha').value, nota: document.getElementById('ant-nota').value });
      if (!r || r.exito === false) { UI.toast((r && r.error) || 'No se pudo aplicar', 'err'); btn.disabled = false; btn.textContent = txt; return; }
      this.cerrar();
      this.refrescarCaches();
      UI.toast('✅ Anticipo aplicado: ' + r.consecutivo + ' · ' + r.facturas.map(f => f.id + ' queda en ' + this.m(f.saldoNuevo)).join(' · '), 'ok');
      if (typeof CONTABILIDAD !== 'undefined') API.call('obtenerDatosERP').then(x => { CONTABILIDAD.DB = x; CONTABILIDAD.renderUI(); }).catch(() => {});
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; btn.textContent = txt; }
  },

  // Después de cualquier cambio contable: que el Panel y la cartera no se queden con datos de hace minutos.
  refrescarCaches() {
    try { API.clearCache('obtenerDatosERP', {}); API.clearCache('panelContabilidad', {}); API.clearCache('panelEstadoOfertas', {}); if (typeof DatosERP !== 'undefined') DatosERP.invalidar(); } catch (e) {}
  },

  // ───────────── En el Recibo de caja: anticipos del cliente + registrar este recibo como anticipo ─────────────
  async pintarPanelRC(nit, esEgreso) {
    const c = document.getElementById('ct-anticipo-caja'); if (!c) return;
    if (esEgreso || !nit) { c.innerHTML = ''; return; }
    const clave = String(nit); c._nit = clave;
    c.innerHTML = '<div style="margin-top:10px;padding-top:10px;border-top:1px dashed #A5D6A7;font-size:12.5px;color:#14532D">' +
      '<b>¿El cliente pagó por adelantado y todavía no hay factura?</b> Registre este recibo como anticipo: queda guardado a su favor y se descuenta de la factura cuando salga.' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:flex-end;margin-top:6px">' +
      '<label style="font-size:12px">Valor $ <input type="number" min="0" step="0.01" id="ant-rc-valor" style="width:130px"></label>' +
      '<label style="font-size:12px">Entró a <select id="ant-rc-medio"><option value="111005">Banco</option><option value="110505">Caja</option></select></label>' +
      '<button class="btn-primary-sm" type="button" onclick="ANTICIPOS.agregarAnticipoRC()">Registrar como anticipo</button></div>' +
      '<div id="ant-rc-estado" style="margin-top:8px;color:#475569">Consultando anticipos sin aplicar…</div></div>';
    try {
      const r = await API.call('anticiposDisponibles', { nit: clave });
      if (c._nit !== clave) return;
      const e = document.getElementById('ant-rc-estado'); if (!e) return;
      e.innerHTML = r && r.exito && r.disponible >= 1
        ? '💰 Este cliente tiene <b>' + this.m(r.disponible) + '</b> de anticipo sin aplicar. <button class="btn-primary-sm" type="button" onclick="ANTICIPOS.abrir(\'' + this.esc(clave) + '\')">Aplicar a una factura</button>'
        : 'Este cliente no tiene anticipos sin aplicar.';
    } catch (er) { const e = document.getElementById('ant-rc-estado'); if (e) e.textContent = ''; }
  },
  agregarAnticipoRC() {
    const v = Math.round((parseFloat(document.getElementById('ant-rc-valor').value) || 0) * 100) / 100;
    if (v <= 0) { UI.toast('Escriba el valor del anticipo', 'warn'); return; }
    const C = CONTABILIDAD, medio = document.getElementById('ant-rc-medio').value;
    if (C.MOVS.length && !UI.confirmar('El documento ya tiene líneas. ¿Agregar también las del anticipo?')) return;
    C.addRow(medio, 'Ingreso anticipo de cliente', v, 0);
    C.addRow('280505', 'Anticipo de cliente (aún sin factura)', 0, v);
    const cp = document.getElementById('ct-concepto'), nom = (document.getElementById('ct-tercero')?.value || '').split(' - ').slice(1).join(' - ');
    if (cp && (!cp.value || /^Pago recibido de/.test(cp.value))) cp.value = 'Anticipo de cliente' + (nom ? ' ' + nom : '');
    UI.toast('Líneas del anticipo agregadas. Revise y pulse «Procesar documento».', 'ok');
  }
};
