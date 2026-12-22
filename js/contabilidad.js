/**
 * SENERPOT — contabilidad.js v1.0
 * Módulo ERP Contable completo.
 * Adaptado de SENERPOT ERP v14.15 (App 2).
 */

const CONTABILIDAD = {

  DB:           { config:{}, puc:[], terceros:[], productos:[], cartera:[], memoria:[] },
  MOVS:         [],
  abonosTemp:   [],

  // ──────────────────────────────────────────
  //  INIT
  // ──────────────────────────────────────────
  async init() {
    this.setFechaHoy();
    this.setFechasReporte();
    try {
      const data = await API.callCached('obtenerDatosERP', {}, 180);
      this.DB = data;
      this.renderUI();
    } catch(e) { UI.toast('Error cargando datos: ' + e.message, 'err'); return false; }
  },

  renderUI() {
    // PUC + Memoria (el PUC llegó a ~2.400 cuentas tras la importación
    // masiva — armar cada <option> con createElement+appendChild, uno por
    // uno, se notaba como demora real al entrar a Contabilidad. Construir
    // el HTML como texto y asignarlo una sola vez es muchísimo más rápido
    // para listas grandes, con el mismo resultado en el DOM.
    const esc = v => String(v).replace(/"/g, '&quot;');
    const listaPUC = [...(this.DB.puc || []), ...(this.DB.memoria || [])];
    this.fillDatalist('ct-dl-puc', listaPUC);

    // Terceros
    const dlTerc = document.getElementById('ct-dl-terceros');
    if (dlTerc) dlTerc.innerHTML = (this.DB.terceros || []).map(t => `<option value="${esc(t.texto)}">`).join('');
    const dlTerc2 = document.getElementById('ct-dl-terceros-cons');
    if (dlTerc2) dlTerc2.innerHTML = dlTerc?.innerHTML || '';

    // Productos
    const dlProd = document.getElementById('ct-dl-prod');
    if (dlProd) dlProd.innerHTML = (this.DB.productos || []).map(p => `<option value="${esc(p.codigo + ' — ' + p.nombre)}">`).join('');

    // Cartera para datalist
    const dlRef = document.getElementById('ct-dl-ref');
    if (dlRef) dlRef.innerHTML = (this.DB.cartera || []).map(f => `<option value="${esc(f.id)}" label="Saldo: ${esc(UI.moneda(f.saldo))}">`).join('');

    this.cambiarContexto();
  },

  fillDatalist(id, arr) {
    const dl = document.getElementById(id);
    if (!dl) return;
    dl.innerHTML = arr.map(v => `<option value="${String(v).replace(/"/g, '&quot;')}">`).join('');
  },

  // ──────────────────────────────────────────
  //  SUBTABS
  // ──────────────────────────────────────────
  tab(id) {
    document.querySelectorAll('#view-contabilidad .subtab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('#view-contabilidad .subview').forEach(v => v.classList.remove('active'));
    document.getElementById('ctt-' + id)?.classList.add('active');
    document.getElementById('ctv-' + id)?.classList.add('active');
  },

  // ──────────────────────────────────────────
  //  TIPO DE DOCUMENTO
  // ──────────────────────────────────────────
  activarDoc(el) {
    document.querySelectorAll('.doc-card').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    el.querySelector('input').checked = true;
    this.cambiarContexto();
  },

  getTipoDoc() {
    const checked = document.querySelector('input[name="ct-td"]:checked');
    return checked ? checked.value : 'CE';
  },

  cambiarContexto() {
    const td = this.getTipoDoc();
    const lblTerc = document.getElementById('ct-lbl-tercero');
    const compOpts = document.getElementById('ct-compra-opts');
    const carteraPanel = document.getElementById('ct-cartera-panel');
    const refDiv = document.getElementById('ct-ref-div');
    const tabAuto = document.getElementById('ct-tab-auto-lbl');

    if (lblTerc) {
      const labels = { FV:'CLIENTE', CC:'CLIENTE', ND:'CLIENTE', FC:'PROVEEDOR', CE:'PROVEEDOR', NCR:'CLIENTE', RC:'RECIBIDO DE', NC:'TERCERO' };
      lblTerc.textContent = labels[td] || 'TERCERO';
    }

    if (compOpts)    compOpts.style.display    = ['FC','CE'].includes(td) ? 'flex' : 'none';
    // El panel de "facturas pendientes" sirve en los dos sentidos: en un
    // Recibo de Caja son las facturas de venta que el cliente todavía debe
    // (para cobrar), en un Comprobante de Egreso son las facturas de compra
    // que todavía se le deben al proveedor (para pagar) — mostrarCartera()
    // ya distingue cuál es cuál según el tipo de documento activo.
    if (carteraPanel) carteraPanel.style.display = ['RC','CE'].includes(td) ? 'block' : 'none';
    const carteraTitulo = document.getElementById('ct-cartera-titulo');
    if (carteraTitulo) carteraTitulo.textContent = td === 'CE' ? 'Facturas pendientes de pago a este proveedor' : 'Facturas pendientes del cliente';
    if (refDiv)      refDiv.style.display       = ['RC','NCR'].includes(td) ? 'block' : 'none';

    if (tabAuto) {
      if (['FV','CC'].includes(td)) {
        tabAuto.style.display = 'flex';
        this.toggleModo('auto');
      } else {
        tabAuto.style.display = 'none';
        this.toggleModo('manual');
      }
    }

    if (typeof ANTICIPOS !== 'undefined') ANTICIPOS.pintarGuia(td);
    this.autoCompletarConcepto();
    if (['RC','CE'].includes(td)) this.mostrarCartera();
    if (['RC','NCR'].includes(td)) this.actualizarListaRef();
  },

  // ──────────────────────────────────────────
  //  TERCERO / CONCEPTO / VENCIMIENTO
  // ──────────────────────────────────────────
  cambioTercero() {
    this.autoCompletarConcepto();
    const td = this.getTipoDoc();
    if (['RC','CE'].includes(td)) this.mostrarCartera();
    if (['RC','NCR'].includes(td)) this.actualizarListaRef();
  },

  // Centro de costo: lista de proyectos. Si se escoge uno, el gasto queda ligado a él y aparece como «legalizado» en la ficha del proyecto.
  async cargarProyectosCC() {
    if (this._pryCC || this._cargandoPryCC) return;
    this._cargandoPryCC = true;
    try {
      const r = await API.call('proyectosParaFactura', { nombre: '' });
      const dl = document.getElementById('ct-dl-cc');
      const E = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      if (r && r.exito && dl) {
        dl.innerHTML = (r.proyectos || []).map(p => '<option value="' + E(p.id) + '" label="' + E(p.cliente + (p.objeto ? ' — ' + String(p.objeto).slice(0, 60) : '')) + '"></option>').join('');
        this._pryCC = true;
      }
    } catch (e) { /* sigue siendo un campo de texto libre */ }
    finally { this._cargandoPryCC = false; }
  },

  autoCompletarConcepto() {
    const tercRaw = document.getElementById('ct-tercero')?.value || '';
    const nombre  = tercRaw.split(' - ')[1] || tercRaw;
    const td      = this.getTipoDoc();
    const campo   = document.getElementById('ct-concepto');
    if (!nombre || !campo || campo.value) return;
    const map = { FV:`Servicios prestados a ${nombre}`, FC:`Compra a ${nombre}`, CE:`Pago proveedor ${nombre}`, RC:`Pago recibido de ${nombre}`, CC:`Cuenta de cobro a ${nombre}`, ND:`Nota débito a ${nombre}`, NCR:`Nota crédito a ${nombre}`, NC:`Ajuste contable ${nombre}` };
    campo.value = map[td] || '';
  },

  calcularVencimiento() {
    const dias   = parseInt(document.getElementById('ct-plazo')?.value) || 0;
    const fechaS = document.getElementById('ct-fecha')?.value;
    const info   = document.getElementById('ct-venc-info');
    if (!fechaS || !info) return;
    const fecha = new Date(fechaS);
    fecha.setDate(fecha.getDate() + dias + 1);
    info.textContent = 'Vence: ' + fecha.toLocaleDateString('es-CO');
  },

  setFechaHoy() {
    const input = document.getElementById('ct-fecha');
    if (input) input.value = this.hoyLocal();
  },

  // valueAsDate usa la hora de Londres: después de las 7 p. m. ponía la fecha de mañana.
  hoyLocal() { return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); },

  setFechasReporte() {
    const hoy = new Date();
    const ini = document.getElementById('ct-rep-ini');
    const fin = document.getElementById('ct-rep-fin');
    if (ini) ini.valueAsDate = new Date(hoy.getFullYear(), 0, 1);
    if (fin) fin.value = this.hoyLocal();
    const selAnio = document.getElementById('ct-rep-anio');
    if (selAnio) {
      selAnio.innerHTML = '';
      for (let y = hoy.getFullYear(); y >= 2023; y--) {
        const o = document.createElement('option'); o.value = y; o.text = y; selAnio.appendChild(o);
      }
    }
  },

  // ──────────────────────────────────────────
  //  SMART PANEL — modo
  // ──────────────────────────────────────────
  toggleModo(m) {
    document.getElementById('ct-p-auto').style.display   = m === 'auto'   ? 'block' : 'none';
    document.getElementById('ct-p-manual').style.display = m === 'manual' ? 'block' : 'none';
    const rAuto   = document.querySelector('input[name="ct-mode"][value="auto"]');
    const rManual = document.querySelector('input[name="ct-mode"][value="manual"]');
    if (rAuto)   rAuto.checked   = m === 'auto';
    if (rManual) rManual.checked = m === 'manual';
  },

  toggleAIU() {
    const isAIU = document.getElementById('ct-chk-aiu')?.checked;
    const panel = document.getElementById('ct-panel-aiu');
    if (panel) panel.style.display = isAIU ? 'block' : 'none';
  },

  // ──────────────────────────────────────────
  //  AGREGAR MOVIMIENTOS
  // ──────────────────────────────────────────
  addAuto() {
    const valInput = document.getElementById('ct-sel-prod')?.value || '';
    const base     = parseFloat(document.getElementById('ct-val-base')?.value) || 0;
    const isAIU    = document.getElementById('ct-chk-aiu')?.checked;
    const chkIva   = document.getElementById('ct-chk-iva')?.checked;
    const chkRete  = document.getElementById('ct-chk-rete')?.checked;
    const destino  = document.querySelector('input[name="ct-dest"]:checked')?.value || 'inv';

    const prod     = (this.DB.productos || []).find(p => (p.codigo + ' — ' + p.nombre) === valInput);
    if (!prod) { UI.toast('Seleccione un producto del catálogo', 'warn'); return; }
    if (base <= 0) { UI.toast('Ingrese el valor base', 'warn'); return; }

    const ctaPrincipal = destino === 'inv' ? prod.ctaInventario : prod.ctaGasto;

    if (isAIU) {
      const pA = parseFloat(document.getElementById('ct-p-a')?.value) || 0;
      const pI = parseFloat(document.getElementById('ct-p-i')?.value) || 0;
      const pU = parseFloat(document.getElementById('ct-p-u')?.value) || 0;
      const ctaA = (document.getElementById('ct-cta-a')?.value || '').split(' - ')[0];
      const ctaI = (document.getElementById('ct-cta-i')?.value || '').split(' - ')[0];
      const ctaU = (document.getElementById('ct-cta-u')?.value || '').split(' - ')[0];
      if (!ctaA || !ctaI || !ctaU) { UI.toast('Complete las cuentas AIU', 'warn'); return; }
      const vA = Math.round(base * pA / 100);
      const vI = Math.round(base * pI / 100);
      const vU = Math.round(base * pU / 100);
      this.addRow(ctaPrincipal, prod.nombre + ' (Costo)', 0, base);
      this.addRow(ctaA, `AIU - Adm ${pA}%`, 0, vA);
      this.addRow(ctaI, `AIU - Imp ${pI}%`, 0, vI);
      this.addRow(ctaU, `AIU - Util ${pU}%`, 0, vU);
      if (chkIva && prod.porcIva > 0) { const vIva = Math.round(vU * prod.porcIva / 100); this.addRow(prod.ctaIva, `IVA ${prod.porcIva}% (Utilidad)`, 0, vIva); }
      if (chkRete && prod.porcRete > 0) { const vRete = Math.round((base+vA+vI+vU) * prod.porcRete / 100); this.addRow(prod.ctaRete, `Rete ${prod.porcRete}%`, vRete, 0); }
    } else {
      this.addRow(ctaPrincipal, prod.nombre, 0, base);
      if (chkIva  && prod.porcIva  > 0) { this.addRow(prod.ctaIva,  `IVA ${prod.porcIva}%`,   0, Math.round(base * prod.porcIva / 100)); }
      if (chkRete && prod.porcRete > 0) { this.addRow(prod.ctaRete, `Rete ${prod.porcRete}%`, Math.round(base * prod.porcRete / 100), 0); }
    }

    const selProd = document.getElementById('ct-sel-prod');
    const valBase = document.getElementById('ct-val-base');
    if (selProd) selProd.value = '';
    if (valBase) valBase.value = '';
    this.actualizarTabla();
  },

  addManual() {
    const cta  = (document.getElementById('ct-m-cta')?.value  || '').split(' - ')[0];
    const det  =  document.getElementById('ct-m-det')?.value  || '';
    const deb  = parseFloat(document.getElementById('ct-m-deb')?.value)  || 0;
    const cred = parseFloat(document.getElementById('ct-m-cred')?.value) || 0;
    if (cta && (deb > 0 || cred > 0)) {
      this.addRow(cta, det, deb, cred);
      ['ct-m-cta','ct-m-det'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      ['ct-m-deb','ct-m-cred'].forEach(id => { const el = document.getElementById(id); if (el) el.value = 0; });
    }
  },

  // El nombre de la cuenta nunca se recibe como parámetro — antes quedaba
  // fijo en '' sin importar de dónde viniera la fila (catálogo, AIU o
  // manual), así que Data_Movimientos nunca tuvo el nombre guardado. Ahora
  // se resuelve aquí mismo, buscando el código en el PUC (+ memoria) que ya
  // está cargado en DB — un solo lugar que cubre los tres caminos.
  addRow(c, d, db, cr) {
    this.MOVS.push({ cuenta: c, nombreCuenta: this.resolverNombreCuenta(c), detalle: d, debito: db, credito: cr });
    this.actualizarTabla();
  },

  resolverNombreCuenta(cuenta) {
    const codigo = String(cuenta || '').trim();
    if (!codigo) return '';
    const listaPUC = [...(this.DB.puc || []), ...(this.DB.memoria || [])];
    const match = listaPUC.find(entry => entry.split(' - ')[0].trim() === codigo);
    return match ? match.split(' - ').slice(1).join(' - ').trim() : '';
  },

  editarLinea(idx) {
    const m = this.MOVS[idx];
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    set('ct-m-cta',  m.cuenta);
    set('ct-m-det',  m.detalle);
    set('ct-m-deb',  m.debito);
    set('ct-m-cred', m.credito);
    this.toggleModo('manual');
    this.MOVS.splice(idx, 1);
    this.actualizarTabla();
  },

  borrarLinea(idx) { this.MOVS.splice(idx, 1); this.actualizarTabla(); },

  actualizarTabla() {
    const tbody = document.getElementById('ct-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    let sDb = 0, sCr = 0;
    this.MOVS.forEach((m, i) => {
      sDb += m.debito; sCr += m.credito;
      const tr = document.createElement('tr');
      const cuentaMostrar = m.nombreCuenta ? `${m.cuenta} <span style="color:#888;font-size:11px;">— ${m.nombreCuenta}</span>` : `${m.cuenta} <span style="color:#D32F2F;font-size:11px;" title="No se encontró ese código en el PUC — revisa que esté bien escrito o créalo con el botón +">⚠ sin nombre</span>`;
      tr.innerHTML = `
        <td>${cuentaMostrar}</td><td>${m.detalle}</td>
        <td class="text-right">${UI.moneda(m.debito)}</td>
        <td class="text-right">${UI.moneda(m.credito)}</td>
        <td style="text-align:center;white-space:nowrap;">
          <button class="btn-icon btn-icon-edit" onclick="CONTABILIDAD.editarLinea(${i})">✏️</button>
          <button class="btn-icon btn-icon-del"  onclick="CONTABILIDAD.borrarLinea(${i})">✕</button>
        </td>`;
      tbody.appendChild(tr);
    });
    const tDeb  = document.getElementById('ct-t-deb');
    const tCred = document.getElementById('ct-t-cred');
    if (tDeb)  tDeb.textContent  = UI.moneda(sDb);
    if (tCred) tCred.textContent = UI.moneda(sCr);
    this.validar(sDb, sCr);
  },

  validar(sDb, sCr) {
    const dif = Math.abs(sDb - sCr);
    const btn = document.getElementById('ct-btn-save');
    const msg = document.getElementById('ct-msg');
    if (!msg || !btn) return;
    if (dif < 1 && sDb > 0) {
      msg.style.display = 'block'; msg.className = 'balance-msg balance-ok';
      msg.textContent = '✅ Cuadrado — listo para procesar';
      btn.disabled = false;
    } else {
      msg.style.display = 'block'; msg.className = 'balance-msg balance-err';
      msg.textContent = `⚠️ Descuadre: ${UI.moneda(dif)}`;
      btn.disabled = true;
    }
  },

  // ──────────────────────────────────────────
  //  CARTERA
  // ──────────────────────────────────────────
  // El mismo panel sirve para las dos direcciones de cartera: en Recibo de
  // Caja son facturas de venta por cobrar (botón PAGAR = agregarPago, quien
  // paga es el cliente); en Comprobante de Egreso son facturas de compra
  // por pagar (botón PAGAR = agregarPagoProveedor, quien paga es la
  // empresa). El filtro por NIT ya trae lo correcto en cada caso porque
  // cliente y proveedor casi nunca comparten NIT.
  mostrarCartera() {
    const input  = document.getElementById('ct-tercero')?.value || '';
    const nit    = input.split(' - ')[0];
    const div    = document.getElementById('ct-lista-cartera');
    if (!div) return;
    const esEgreso = this.getTipoDoc() === 'CE';
    const pendientes = (this.DB.cartera || []).filter(c => c.nit === nit);
    if (typeof ANTICIPOS !== 'undefined') ANTICIPOS.pintarPanelRC(nit, esEgreso);
    if (!pendientes.length) { div.innerHTML = '<small style="color:var(--primary)">¡Paz y Salvo!</small>'; return; }
    div.innerHTML = pendientes.map(p => `
      <div class="cartera-item">
        <div><div style="font-weight:500">${p.id}</div><div style="font-size:11px;color:#888">${p.fecha}</div></div>
        <div style="text-align:right">
          <div style="font-weight:700;color:#D32F2F">${UI.moneda(p.saldo)}</div>
          <button class="btn-primary-sm" style="font-size:11px;padding:3px 8px;margin-top:3px" onclick="CONTABILIDAD.${esEgreso ? 'agregarPagoProveedor' : 'agregarPago'}('${p.id}',${p.saldo},'${p.cuentaCartera||(esEgreso?'220501':'130505')}')">PAGAR</button>
        </div>
      </div>`).join('');
  },

  // cuentaCartera: cuenta real de cartera de ESA factura (viene del backend,
  // ver obtenerDatosIniciales en Datos.gs) — no siempre es 130505, algunas
  // facturas pueden quedar en otra cuenta según el tipo de crédito. Cae en
  // '130505' solo si el backend no pudo determinarla (documento sin
  // movimiento de cartera detectable).
  abonosDeLineas() {
    return this.MOVS.map(m => {
      const ref = /(?:Abono a|Pago) Factura ([A-Za-z]+-[\w-]+)/.exec(m.detalle || '');
      const cta = String(m.cuenta);
      const valor = cta.startsWith('13') ? m.credito : (cta.startsWith('22') ? m.debito : 0);
      return ref && valor > 0 ? { idDoc: ref[1], valor } : null;
    }).filter(Boolean);
  },

  agregarPago(idDoc, saldo, cuentaCartera = '130505') {
    const abono = parseFloat(prompt(`Saldo: ${UI.moneda(saldo)}\nIngrese valor a abonar:`, saldo));
    if (!abono || abono <= 0) return;
    if (abono > saldo) { UI.toast('Abono mayor al saldo', 'warn'); return; }
    this.addRow(cuentaCartera, 'Abono a Factura ' + idDoc, 0, abono);
    const esBanco = confirm('¿Entró al BANCO?\nAceptar = Banco (111005)\nCancelar = Caja (110505)');
    this.addRow(esBanco ? '111005' : '110505', 'Ingreso Pago Factura ' + idDoc, abono, 0);
    this.abonosTemp.push({ idDoc, valor: abono });
  },

  // Espejo de agregarPago pero para pagar una factura de COMPRA pendiente
  // (Comprobante de Egreso): se debita la cuenta por pagar del proveedor
  // (reduce lo que se le debe) y se acredita banco o caja (sale el dinero),
  // justo al revés que un recibo de caja.
  agregarPagoProveedor(idDoc, saldo, cuentaCartera = '220501') {
    const abono = parseFloat(prompt(`Saldo: ${UI.moneda(saldo)}\nIngrese valor a pagar:`, saldo));
    if (!abono || abono <= 0) return;
    if (abono > saldo) { UI.toast('Pago mayor al saldo', 'warn'); return; }
    this.addRow(cuentaCartera, 'Pago Factura ' + idDoc, abono, 0);
    const esBanco = confirm('¿Salió del BANCO?\nAceptar = Banco (111005)\nCancelar = Caja (110505)');
    this.addRow(esBanco ? '111005' : '110505', 'Egreso Pago Factura ' + idDoc, 0, abono);
    this.abonosTemp.push({ idDoc, valor: abono });
  },

  actualizarListaRef() {
    const input = document.getElementById('ct-tercero')?.value || '';
    const nit   = input.split(' - ')[0];
    const dl    = document.getElementById('ct-dl-ref');
    if (!dl) return;
    dl.innerHTML = '';
    (this.DB.cartera || []).filter(c => c.nit === nit).forEach(f => {
      const o = document.createElement('option');
      o.value = f.id; o.label = `Saldo: ${UI.moneda(f.saldo)} (${f.fecha})`;
      dl.appendChild(o);
    });
  },

  async seleccionarRef() {
    const ref = document.getElementById('ct-ref-factura')?.value || '';
    const td  = this.getTipoDoc();
    if (!ref) return;
    if (td === 'NCR') {
      document.getElementById('ct-concepto').value = 'Devolución / Ajuste Factura ' + ref;
      try {
        const res = await API.call('obtenerDetalleNCR', { idFactura: ref });
        if (res.exito) { this.MOVS = res.movimientos; this.actualizarTabla(); UI.toast('Ítems cargados automáticamente', 'ok'); }
        else UI.toast(res.error, 'err');
      } catch(e) { UI.toast(e.message, 'err'); }
    } else if (td === 'RC') {
      document.getElementById('ct-concepto').value = 'Pago Factura ' + ref;
      const factura = (this.DB.cartera || []).find(f => f.id === ref);
      if (factura && confirm(`¿Generar asiento automático por ${UI.moneda(factura.saldo)}?`)) {
        this.agregarPago(ref, factura.saldo, factura.cuentaCartera || '130505');
      }
    }
  },

  // ──────────────────────────────────────────
  //  GUARDAR DOCUMENTO
  // ──────────────────────────────────────────
  async guardar() {
    // Guardarrail contra doble registro: procesarDocumento genera el PDF y
    // lo sube a Drive como parte de la misma petición, así que puede tardar
    // varios segundos — si alguien piensa que "no cargó" y vuelve a darle
    // clic mientras la primera petición sigue en curso, sin esto se
    // procesarían las dos. El botón deshabilitado (UI.spin) ya ayuda, pero
    // esta bandera cubre también el caso de un segundo clic disparado antes
    // de que el navegador termine de pintar el botón como deshabilitado.
    if (this._guardando) return;
    const idTercero = (document.getElementById('ct-tercero')?.value || '').split(' - ')[0].replace(/[.\s]/g, '');
    if (!/^\d{5,15}(-\d)?$/.test(idTercero)) { UI.toast('Falta la cédula o NIT: escoja el tercero de la lista o créelo con +', 'warn'); return; }
    if (!confirm('¿Procesar documento?')) return;
    if (this._guardando) return;
    this._guardando = true;
    const btn = document.getElementById('ct-btn-save');
    UI.spin(btn, true);
    const tercRaw = document.getElementById('ct-tercero')?.value || '';
    const pkg = {
      tipoDoc:     this.getTipoDoc(),
      fecha:       document.getElementById('ct-fecha')?.value,
      plazo:       document.getElementById('ct-plazo')?.value || 0,
      tercero:     { nit: tercRaw.split(' - ')[0], nombre: tercRaw.split(' - ')[1] || tercRaw },
      concepto:    document.getElementById('ct-concepto')?.value,
      total:       Math.round(this.MOVS.reduce((s, m) => s + (Number(m.debito) || 0), 0) * 100) / 100,
      movimientos: this.MOVS,
      centroCosto: document.getElementById('ct-cc')?.value || '',
      abonos:      this.abonosDeLineas(),
      refFactura:  document.getElementById('ct-ref-factura')?.value || ''
    };
    try {
      const r = await API.call('procesarDocumento', pkg);
      if (r.exito) {
        API.clearCache('obtenerDatosERP', {}); if (typeof DatosERP !== 'undefined') DatosERP.invalidar(); // la cartera cambió — que la próxima carga la traiga fresca
        if (typeof ANTICIPOS !== 'undefined') ANTICIPOS.refrescarCaches();
        UI.toast('✅ Guardado: ' + r.consecutivo, 'ok');
        if (r.url) window.open(r.url, '_blank');
        this.resetForm();
      } else {
        UI.toast('Error: ' + r.error, 'err');
      }
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardando = false; UI.spin(btn, false); }
  },

  resetForm() {
    this.MOVS = []; this.abonosTemp = [];
    const ids = ['ct-tercero','ct-concepto','ct-cc','ct-ref-factura','ct-val-base','ct-sel-prod'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('ct-plazo').value = 0;
    this.actualizarTabla();
    this.setFechaHoy();
    // Reload ERP data
    API.call('obtenerDatosERP').then(data => { this.DB = data; this.renderUI(); }).catch(() => {});
  },

  // ──────────────────────────────────────────
  //  CONSULTAS
  // ──────────────────────────────────────────
  // Tres formas de buscar, en este orden de prioridad: por N° de Documento
  // exacto (encuentra ESE documento sin importar de qué tercero es — para
  // "cómo veo la ND-5 sin acordarme del cliente"), por Tercero (el
  // historial completo de ese cliente/proveedor, con su saldo), o por Tipo
  // de documento solo (todas las notas débito, todas las facturas de venta,
  // etc., sin filtrar por tercero — para "ver todas las ND que he hecho").
  // El saldo con deudor/a favor solo tiene sentido cuando se buscó por
  // tercero puntual, así que el encabezado se oculta en los otros dos modos.
  async buscarHistorial() {
    const docBuscado = document.getElementById('ct-cons-doc')?.value?.trim() || '';
    const input       = document.getElementById('ct-cons-tercero')?.value || '';
    const nit         = input.split(' - ')[0];
    const nombre      = input.split(' - ')[1] || input;
    const fIni        = document.getElementById('ct-cons-ini')?.value;
    const fFin        = document.getElementById('ct-cons-fin')?.value;
    const tDoc        = document.getElementById('ct-cons-tipo')?.value;

    if (!docBuscado && !input && !tDoc) {
      UI.toast('Escribe un N° de documento, un tercero, o elige un tipo de documento', 'warn');
      return;
    }

    const tbody = document.getElementById('ct-tbody-hist');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">⏳ Consultando...</td></tr>';
    const result = document.getElementById('ct-result-cons');
    if (result) result.style.display = 'block';
    const header = document.getElementById('ct-res-header');

    try {
      const res = await API.call('consultarHistorial', { nit: docBuscado ? '' : nit, fIni, fFin, tipoDoc: tDoc, idDoc: docBuscado });
      if (!res.exito) { UI.toast('Error: ' + res.error, 'err'); return; }

      if (res.tieneSaldo) {
        if (header) header.style.display = 'flex';
        document.getElementById('ct-res-nombre').textContent = nombre;
        document.getElementById('ct-res-nit').textContent    = 'NIT: ' + nit;
        document.getElementById('ct-res-saldo').textContent  = UI.moneda(res.saldo);
        document.getElementById('ct-res-saldo').style.color  = res.saldo >= 0 ? '#D32F2F' : '#4C9F2E';
        document.getElementById('ct-res-estado').textContent = res.saldo === 0 ? 'PAZ Y SALVO' : res.saldo > 0 ? 'DEUDOR' : 'A FAVOR';
      } else if (header) {
        header.style.display = 'none';
      }

      if (!tbody) return;
      if (!res.movimientos.length) { tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Sin movimientos en el período</td></tr>'; return; }
      tbody.innerHTML = '';
      res.movimientos.forEach(m => {
        const tr = document.createElement('tr');
        const esReversion = m.doc.startsWith('ANU-'); // reversión generada por anular — no se edita ni se vuelve a anular
        // Se usa el emoji directo (📄 / 🚫) en vez del ícono de la fuente
        // web, para que se vea claro aunque esa fuente no cargue bien en el
        // equipo de quien lo esté usando (antivirus, firewall corporativo,
        // navegador viejo) — el emoji lo dibuja el sistema operativo, no
        // depende de ningún archivo externo.
        const botonVer = m.urlDoc ? `<button class="btn-icon" style="color:#8B5CF6;font-size:15px;" onclick="window.open('${m.urlDoc}','_blank')" title="Ver documento">📄 Ver</button>` : '';
        const botonAnular = esReversion ? '' : `<button class="btn-icon" style="color:#D32F2F;font-size:15px;" onclick="CONTABILIDAD.anularDocumentoUI('${m.doc}', this)" title="Anular documento">🚫 Anular</button>`;
        tr.innerHTML = `
          <td>${m.fecha}</td><td><b>${m.doc}</b></td><td>${m.cuenta}</td><td>${m.detalle}</td>
          <td class="text-right">${m.debito  > 0 ? UI.moneda(m.debito)  : '-'}</td>
          <td class="text-right">${m.credito > 0 ? UI.moneda(m.credito) : '-'}</td>
          <td style="text-align:center;white-space:nowrap;">${botonVer}${botonAnular}</td>`;
        tbody.appendChild(tr);
      });
    } catch(e) { UI.toast(e.message, 'err'); }
  },

  // Anular un documento posteado — el backend genera la reversión (débito↔
  // crédito invertidos) y marca el original ANULADO, nunca borra ni edita
  // los movimientos originales. Es el único mecanismo de corrección "fuerte"
  // disponible (junto con NCR/ND) — editar in-place quedó deshabilitado a
  // propósito para no perder el rastro de auditoría.
  async anularDocumentoUI(idDoc, btn) {
    if (this._anulando) return;
    if (!confirm(`¿Anular el documento ${idDoc}? Se registrará una reversión contable; el original queda marcado como anulado y no se puede deshacer.`)) return;
    const motivo = prompt('Motivo de la anulación (queda en la bitácora):') || '';
    if (this._anulando) return;
    this._anulando = true;
    if (btn) btn.disabled = true;
    try {
      const res = await API.call('anularDocumento', { id: idDoc, motivo });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      API.clearCache('obtenerDatosERP', {}); if (typeof DatosERP !== 'undefined') DatosERP.invalidar(); // la cartera cambió — que la próxima carga la traiga fresca
      if (typeof ANTICIPOS !== 'undefined') ANTICIPOS.refrescarCaches();
      UI.toast(res.mensaje, 'ok');
      this.buscarHistorial();
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._anulando = false; if (btn) btn.disabled = false; }
  },

  // ──────────────────────────────────────────
  //  BANCOS
  // ──────────────────────────────────────────
  async cargarBancos() {
    const tbody = document.getElementById('ct-tbody-bancos');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">⏳ Cargando...</td></tr>';
    try {
      const data = await API.call('obtenerBancos');
      if (!data.length) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No hay movimientos pendientes</td></tr>'; return; }
      tbody.innerHTML = '';
      data.forEach(d => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td style="text-align:center;"><input type="checkbox" onchange="CONTABILIDAD.conciliar(this,'${d.uuid}')"></td>
          <td>${d.fecha}</td><td>${d.doc}</td><td>${d.detalle}</td>
          <td class="text-right">${UI.moneda(d.debito)}</td>
          <td class="text-right">${UI.moneda(d.credito)}</td>`;
        tbody.appendChild(tr);
      });
    } catch(e) { UI.toast(e.message, 'err'); }
  },

  async conciliar(chk, uuid) {
    if (!chk.checked) return;
    if (!confirm('¿Marcar como conciliado?')) { chk.checked = false; return; }
    chk.disabled = true;
    try {
      const ok = await API.call('marcarConciliado', { uuid });
      if (ok) chk.closest('tr').style.opacity = '0.4';
    } catch(e) { chk.checked = false; UI.toast(e.message, 'err'); }
    finally { chk.disabled = false; }
  },

  // ──────────────────────────────────────────
  //  MODALS TERCERO Y PRODUCTO
  // ──────────────────────────────────────────
  abrirModalTercero() {
    ['ct-n-nit','ct-n-nom','ct-n-dir','ct-n-ciu','ct-n-tel'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('ct-modal-tercero').classList.add('open');
  },

  async crearTercero(btn) {
    if (this._guardandoTercero) return;
    const obj = {
      nit:       document.getElementById('ct-n-nit')?.value,
      nombre:    document.getElementById('ct-n-nom')?.value,
      direccion: document.getElementById('ct-n-dir')?.value,
      ciudad:    document.getElementById('ct-n-ciu')?.value,
      telefono:  document.getElementById('ct-n-tel')?.value,
      regimen:   document.getElementById('ct-n-reteiva')?.value || 'Responsable de IVA'
    };
    if (!obj.nit || !obj.nombre) { UI.toast('NIT y nombre son requeridos', 'warn'); return; }
    this._guardandoTercero = true;
    if (btn) UI.spin(btn, true);
    try {
      const res = await API.call('crearTercero', obj);
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      API.clearCache('obtenerDatosERP', {});
      this.DB.terceros.push(res.data);
      this.renderUI();
      document.getElementById('ct-modal-tercero').classList.remove('open');
      UI.toast('Tercero creado', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoTercero = false; if (btn) UI.spin(btn, false); }
  },

  abrirModalProducto() {
    document.getElementById('ct-modal-prod').classList.add('open');
  },

  async crearProducto(btn) {
    if (this._guardandoProducto) return;
    const obj = {
      codigo:       document.getElementById('ct-s-cod')?.value,
      nombre:       document.getElementById('ct-s-nom')?.value,
      tipo:         document.getElementById('ct-s-tipo')?.value,
      ctaInventario: document.getElementById('ct-s-cta-inv')?.value?.split(' - ')[0],
      ctaGasto:     document.getElementById('ct-s-cta-gas')?.value?.split(' - ')[0],
      iva:          document.getElementById('ct-s-iva')?.value,
      ctaIva:       document.getElementById('ct-s-cta-iva')?.value,
      rete:         document.getElementById('ct-s-rete')?.value,
      ctaRete:      document.getElementById('ct-s-cta-rete')?.value
    };
    if (!obj.nombre) { UI.toast('Falta nombre', 'warn'); return; }
    this._guardandoProducto = true;
    if (btn) UI.spin(btn, true);
    try {
      const res = await API.call('crearProducto', obj);
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      API.clearCache('obtenerDatosERP', {});
      await API.call('obtenerDatosERP').then(d => { this.DB = d; this.renderUI(); });
      document.getElementById('ct-modal-prod').classList.remove('open');
      UI.toast('Producto creado', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoProducto = false; if (btn) UI.spin(btn, false); }
  },

  abrirModalCuentaPUC() {
    ['ct-puc-cod','ct-puc-nom'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('ct-modal-puc')?.classList.add('open');
  },

  async crearCuentaPUC(btn) {
    if (this._guardandoPUC) return;
    const codigo = document.getElementById('ct-puc-cod')?.value?.trim();
    const nombre = document.getElementById('ct-puc-nom')?.value?.trim();
    if (!codigo || !nombre) { UI.toast('Código y nombre son requeridos', 'warn'); return; }
    this._guardandoPUC = true;
    if (btn) UI.spin(btn, true);
    try {
      const res = await API.call('crearCuentaPUC', { codigo, nombre });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      API.clearCache('obtenerDatosERP', {});
      this.DB.puc = this.DB.puc || [];
      this.DB.puc.push(res.data.texto);
      this.renderUI();
      // Deja el código recién creado listo para usar en el campo donde
      // probablemente se estaba trabajando cuando se dio cuenta de que faltaba.
      const campoManual = document.getElementById('ct-m-cta');
      if (campoManual && document.getElementById('ct-p-manual').style.display !== 'none') campoManual.value = res.data.texto;
      document.getElementById('ct-modal-puc')?.classList.remove('open');
      UI.toast('Cuenta PUC creada', 'ok');
    } catch(e) { UI.toast(e.message, 'err'); }
    finally { this._guardandoPUC = false; if (btn) UI.spin(btn, false); }
  },

  cerrarModal(id) { document.getElementById(id)?.classList.remove('open'); },

  // ──────────────────────────────────────────
  //  REPORTES NIIF (sub-panel)
  // ──────────────────────────────────────────
  async generarReporte() {
    const tipo    = document.getElementById('ct-rep-tipo')?.value;
    const ini     = document.getElementById('ct-rep-ini')?.value;
    const fin     = document.getElementById('ct-rep-fin')?.value;
    const filtro  = document.getElementById('ct-rep-filtro')?.value;
    const thead   = document.querySelector('#ct-tbl-reporte thead');
    const tbody   = document.querySelector('#ct-tbl-reporte tbody');
    if (!thead || !tbody) return;
    tbody.innerHTML = '<tr><td colspan="6">Generando...</td></tr>';
    try {
      const data = await API.call('generarReporte', { tipo, fIni: ini, fFin: fin, filtro });
      thead.innerHTML = ''; tbody.innerHTML = '';
      let head = '';
      const N = v => '<td class="text-right">' + UI.moneda(v) + '</td>';
      const fila = html => { const tr = document.createElement('tr'); tr.innerHTML = html; tbody.appendChild(tr); };
      const suma = (lista, k) => lista.reduce((s, d) => s + (Number(d[k]) || 0), 0);
      const total = (rotulo, columnas, valores) => fila('<td colspan="' + columnas + '" class="text-right"><b>' + rotulo + '</b></td>' + valores.map(v => '<td class="text-right"><b>' + (v === '' ? '' : UI.moneda(v)) + '</b></td>').join(''));
      if (!data.length) fila('<td colspan="6" style="text-align:center;">Sin movimientos en el período</td>');
      if (['BALANCE','PYG','GENERAL'].includes(tipo)) {
        head = '<tr><th>CUENTA</th><th>NOMBRE</th><th style="text-align:right;">DÉBITO</th><th style="text-align:right;">CRÉDITO</th><th style="text-align:right;">SALDO</th></tr>';
        data.forEach(d => fila('<td>' + d.c1 + '</td><td>' + d.c2 + '</td>' + N(d.c3) + N(d.c4) + '<td class="text-right"><b>' + UI.moneda(d.c5) + '</b></td>'));
        const clase = c => suma(data.filter(d => String(d.c1).charAt(0) === c), 'c5');
        if (data.length && tipo === 'BALANCE') total('Totales', 2, [suma(data, 'c3'), suma(data, 'c4'), '']);
        if (data.length && tipo === 'PYG') total('Utilidad del período (ingresos − gastos − costos)', 4, [clase('4') - clase('5') - clase('6') - clase('7')]);
        if (data.length && tipo === 'GENERAL') { total('Total activo', 4, [clase('1')]); total('Total pasivo + patrimonio', 4, [clase('2') + clase('3')]); }
      } else if (tipo === 'CARTERA') {
        head = '<tr><th>TERCERO</th><th>DOC</th><th>VENCE</th><th>DÍAS</th><th>RANGO</th><th style="text-align:right;">SALDO</th></tr>';
        data.forEach(d => fila('<td>' + d.c1 + '</td><td>' + d.c2 + '</td><td>' + d.c3 + '</td><td style="' + (d.c4 > 30 ? 'color:red' : '') + '">' + d.c4 + '</td><td>' + d.c5 + '</td>' + N(d.c6)));
        if (data.length) total('Total por cobrar', 5, [suma(data, 'c6')]);
      } else if (tipo === 'AUXILIAR') {
        head = '<tr><th>FECHA</th><th>DOCUMENTO</th><th>CUENTA</th><th>DETALLE</th><th style="text-align:right;">DÉBITO</th><th style="text-align:right;">CRÉDITO</th></tr>';
        data.forEach(d => fila('<td style="white-space:nowrap;">' + d.c1 + '</td><td>' + d.c2 + '</td><td>' + d.c3 + '</td><td>' + d.c4 + '</td>' + N(d.c5) + N(d.c6)));
        if (data.length) total('Totales', 4, [suma(data, 'c5'), suma(data, 'c6')]);
      } else {
        head = '<tr><th>NIT</th><th>TERCERO</th><th style="text-align:right;">INGRESOS</th><th style="text-align:right;">COMPRAS Y GASTOS</th></tr>';
        data.forEach(d => fila('<td>' + d.c1 + '</td><td>' + d.c2 + '</td>' + N(d.c3) + N(d.c4)));
        if (data.length) total('Totales', 2, [suma(data, 'c3'), suma(data, 'c4')]);
      }
      thead.innerHTML = head;
    } catch(e) { UI.toast(e.message, 'err'); }
  }
};
