// Bloque «Nómina» del Panel.
const NOMINA = {
  datos: null,

  async cargar() {
    const caja = document.getElementById('panel-nomina'); if (!caja) return;
    const ve = typeof PANEL !== 'undefined' && PANEL._veContabilidad();
    caja.hidden = !ve;
    if (!ve) return;
    try {
      const r = await API.call('nominaResumen', {});
      if (!r || !r.exito) throw new Error((r && r.error) || 'sin respuesta');
      this.datos = r;
      this.pintar();
    } catch (e) {
      document.getElementById('panel-nomina-caja').innerHTML = '<p class="panel-nota">No se pudo leer la nómina. Toque «Actualizar».</p>';
    }
  },

  _esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  _mes(k) { return PANEL.MESES[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4); },
  _dia(f) { return f ? f.split('-').reverse().join('/') : ''; },

  pintar() {
    const d = this.datos, caja = document.getElementById('panel-nomina-caja'); if (!d || !caja) return;
    const celda = 'padding:6px 10px;border-bottom:1px solid #E2E8F0;';
    const num = celda + 'text-align:right;white-space:nowrap;';
    let html = '';
    if (!d.empleados.length) {
      html += '<p class="panel-nota">Agregue los empleados para ver lo pagado y lo pendiente de cada mes.</p>';
    } else {
      html += '<p style="margin:0 0 8px;">Por pagar hoy: <strong>' + UI.moneda(d.totalPendiente) + '</strong></p>' +
        '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr>' +
        ['Mes', 'Nómina', 'Pagado', 'Por pagar', 'Estado'].map((t, i) => '<th style="' + (i && i < 4 ? num : celda + 'text-align:left;') + '">' + t + '</th>').join('') +
        '</tr></thead><tbody>' +
        [...d.meses].reverse().map(m => '<tr><td style="' + celda + '">' + this._mes(m.mes) + '</td>' +
          '<td style="' + num + '">' + UI.moneda(m.esperado) + (m.estimado ? ' *' : '') + '</td>' +
          '<td style="' + num + '">' + UI.moneda(m.pagado) + '</td>' +
          '<td style="' + num + '">' + UI.moneda(m.pendiente) + '</td>' +
          '<td style="' + celda + 'color:' + (m.pendiente ? '#B45309' : '#2E7D32') + ';font-weight:600;">' + (m.pendiente ? (m.pagado ? 'Falta una parte' : 'Pendiente') : 'Pagada') + '</td></tr>').join('') +
        '</tbody></table></div>' +
        (d.meses.some(m => m.estimado) ? '<p class="panel-nota">* Estimado con el neto mensual: la nómina de ese mes aún no está registrada completa.</p>' : '') +
        '<p style="margin:14px 0 4px;font-weight:600;">Empleados</p>' +
        d.empleados.map((e, i) => '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid #E2E8F0;font-size:13px;">' +
          '<span style="flex:1;min-width:220px;">' + this._esc(e.nombre) + ' · ' + UI.moneda(e.neto) + ' al mes · desde ' + this._dia(e.ingreso) +
          (e.retiro ? ' · <strong>retirado el ' + this._dia(e.retiro) + '</strong>' : '') + '</span>' +
          '<button type="button" class="btn-secondary-sm" onclick="NOMINA.formulario(' + i + ')">Editar o retirar</button></div>').join('');
    }
    if (d.sinAsignar) html += '<p class="panel-nota">Hay ' + UI.moneda(d.sinAsignar) + ' pagados a personas que no están en esta lista.</p>';
    html += '<p style="margin:10px 0 0;"><button type="button" class="btn-primary-sm" onclick="NOMINA.formulario(-1)">Agregar empleado</button></p><div id="nomina-form"></div>';
    caja.innerHTML = html;
  },

  formulario(i) {
    const e = i >= 0 ? this.datos.empleados[i] : {};
    const campo = (id, rotulo, tipo, valor, extra) => '<label style="display:flex;flex-direction:column;font-size:12px;gap:2px;">' + rotulo +
      '<input id="' + id + '" type="' + tipo + '" value="' + this._esc(valor) + '" ' + (extra || '') + ' style="padding:6px 8px;border:1px solid #CBD5E1;border-radius:6px;"></label>';
    document.getElementById('nomina-form').innerHTML = '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px;">' +
      campo('nom-doc', 'Documento', 'text', e.documento || '', i >= 0 ? 'readonly' : '') +
      campo('nom-nombre', 'Nombre', 'text', e.nombre || '') +
      campo('nom-neto', 'Neto mensual a pagar', 'number', e.neto || '', 'min="0"') +
      campo('nom-ingreso', 'Fecha de ingreso', 'date', e.ingreso || '') +
      campo('nom-retiro', 'Fecha de retiro (si aplica)', 'date', e.retiro || '') +
      '<button type="button" class="btn-primary-sm" onclick="NOMINA.guardar(this)">Guardar</button>' +
      '<button type="button" class="btn-secondary-sm" onclick="document.getElementById(\'nomina-form\').innerHTML=\'\'">Cancelar</button></div>';
  },

  async guardar(btn) {
    const v = id => document.getElementById(id).value.trim();
    btn.disabled = true;
    try {
      const r = await API.call('nominaGuardarEmpleado', { documento: v('nom-doc'), nombre: v('nom-nombre'), neto: v('nom-neto'), ingreso: v('nom-ingreso'), retiro: v('nom-retiro') });
      if (!r || !r.exito) throw new Error((r && r.error) || 'No se pudo guardar');
      UI.toast('Empleado guardado', 'ok');
      await this.cargar();
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  }
};
