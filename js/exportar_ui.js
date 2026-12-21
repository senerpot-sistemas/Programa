// Contabilidad → Exportar a Siigo: arma el Excel con los comprobantes del año o del mes.
const EXPORTAR = {
  MESES: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  COLUMNAS: ['Tipo de comprobante', 'Consecutivo', 'Fecha de elaboración', 'Código cuenta contable', 'Débito', 'Crédito', 'Identificación tercero', 'Sucursal', 'Centro de costo', 'Descripción', 'Observaciones', 'Documento en la app', 'Factura que cruza', 'Nombre tercero', 'Cuenta en la app', 'Nombre de la cuenta', 'Ya emitido en Siigo'],
  _datos: null,

  _esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

  montar() {
    const caja = document.getElementById('exportar-root');
    if (!caja || caja.dataset.listo) return;
    caja.dataset.listo = '1';
    const hoy = new Date().getFullYear(), anios = [];
    for (let a = hoy; a >= 2026; a--) anios.push(a);
    caja.innerHTML = `
      <p class="panel-nota" style="margin-bottom:12px;">Genera el Excel con los comprobantes registrados, para entregarlo al contador o cargarlo en Siigo. No cambia nada en la contabilidad.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;background:#f8fafc;padding:14px;border-radius:8px;margin-bottom:14px;">
        <div class="field-group"><label>Año</label><select id="exp-anio">${anios.map(a => `<option>${a}</option>`).join('')}</select></div>
        <div class="field-group"><label>Mes</label><select id="exp-mes"><option value="">Todo el año</option>${this.MESES.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}">${m}</option>`).join('')}</select></div>
        <button class="btn-primary-sm" id="exp-generar" onclick="EXPORTAR.generar()">Revisar</button>
      </div>
      <div id="exp-resultado"></div>`;
  },

  async generar() {
    const btn = document.getElementById('exp-generar'), out = document.getElementById('exp-resultado');
    UI.spin(btn, true);
    this._datos = null;
    out.innerHTML = '<p class="panel-nota">Revisando…</p>';
    try {
      const r = await API.call('exportarContable', { anio: document.getElementById('exp-anio').value, mes: document.getElementById('exp-mes').value });
      if (!r.exito) { out.innerHTML = ''; UI.toast(r.error || 'No se pudo generar', 'err'); return; }
      this._datos = r;
      this._pintar(r);
    } catch (e) { out.innerHTML = ''; UI.toast(e.message, 'err'); }
    finally { UI.spin(btn, false); }
  },

  _pintar(r) {
    const s = r.resumen, out = document.getElementById('exp-resultado');
    if (!s.documentos) { out.innerHTML = '<p class="panel-nota">No hay documentos en ese período.</p>'; return; }
    const cuadra = Math.abs(s.debitos - s.creditos) < 0.01;
    const filas = r.pendientes.map(p => `<tr><td>${this._esc(p[0])}</td><td>${this._esc(p[1])}</td><td>${this._esc(p[2])}</td><td class="text-right">${UI.moneda(p[3])}</td><td>${this._esc(p[4])}</td></tr>`).join('');
    out.innerHTML = `
      <p style="margin-bottom:10px;"><b>${s.documentos}</b> documentos · <b>${s.lineas}</b> líneas · débitos ${UI.moneda(s.debitos)} ${cuadra ? '= créditos' : '· <b style="color:#B91C1C;">créditos ' + UI.moneda(s.creditos) + ' (no cuadra)</b>'}</p>
      <p style="margin-bottom:12px;">${s.porCompletar ? `<b style="color:#B45309;">${s.porCompletar} documentos por completar</b> antes de cargarlos en Siigo (van en la hoja «Por completar»).` : '<b style="color:#4C9F2E;">Todo completo.</b>'}</p>
      <button class="btn-generate" onclick="EXPORTAR.descargar(this)">Descargar Excel</button>
      ${filas ? `<div class="table-scroll" style="margin-top:14px;max-height:340px;overflow:auto;"><table class="data-tbl"><thead><tr><th>Documento</th><th>Fecha</th><th>Tercero</th><th class="text-right">Valor</th><th>Qué falta</th></tr></thead><tbody>${filas}</tbody></table></div>` : ''}`;
  },

  _libreria() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = ok;
      s.onerror = () => { s.remove(); mal(new Error('No se pudo cargar el generador de Excel. Revise la conexión.')); };
      document.head.appendChild(s);
    });
  },

  libro(r) {
    const wb = XLSX.utils.book_new();
    const hoja = (nombre, filas, anchos, numericas) => {
      const ws = XLSX.utils.aoa_to_sheet(filas);
      ws['!cols'] = anchos.map(w => ({ wch: w }));
      (numericas || []).forEach(c => { for (let i = 1; i < filas.length; i++) { const z = ws[XLSX.utils.encode_cell({ r: i, c })]; if (z && z.t === 'n') z.z = '#,##0.00'; } });
      XLSX.utils.book_append_sheet(wb, ws, nombre);
    };
    r.partes.forEach((p, i) => hoja(r.partes.length > 1 ? `Comprobantes ${i + 1}` : 'Comprobantes', [this.COLUMNAS, ...p], [10, 11, 13, 13, 15, 15, 15, 8, 14, 40, 40, 12, 12, 32, 11, 30, 10], [4, 5]));
    hoja('Terceros', [['Identificación', 'Tipo', 'Nombre'], ...r.terceros], [16, 8, 50]);
    hoja('Cuentas', [['Cuenta en la app', 'Nombre', 'Código cuenta contable'], ...r.cuentas], [16, 50, 22]);
    hoja('Por completar', [['Documento', 'Fecha', 'Tercero', 'Valor', 'Qué falta'], ...r.pendientes], [12, 12, 44, 15, 30], [3]);
    return wb;
  },

  async descargar(btn) {
    if (!this._datos) return;
    UI.spin(btn, true);
    try {
      await this._libreria();
      XLSX.writeFile(this.libro(this._datos), `Siigo_NODIA_${this._datos.periodo}.xlsx`);
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { UI.spin(btn, false); }
  }
};
