// Pantalla "Correos para alertas" (solo Administrador), dentro de Usuarios.
const NOTIF = {
  d: null, editando: '',
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  async init() {
    const caja = document.getElementById('notif-caja'); if (!caja) return;
    try { this.d = await API.call('notifListar'); this.render(); }
    catch (e) { caja.innerHTML = '<p class="panel-nota">No se pudieron cargar las alertas: ' + this.esc(e.message) + '</p>'; }
  },
  render() {
    const caja = document.getElementById('notif-caja'), d = this.d, A = d.alertas;
    const filas = d.destinatarios.map((x, i) => '<tr><td>' + this.esc(x.correo) + '</td><td>' + this.esc(x.nombre) + '</td><td>' + x.alertas.map(a => this.esc(A[a] || a)).join('<br>') + '</td><td>' + (x.activo ? 'Activo' : 'Pausado') + '</td>' +
      '<td><button class="btn-secondary-sm" onclick="NOTIF.editar(' + i + ')">Editar</button> <button class="btn-secondary-sm" onclick="NOTIF.probar(' + i + ')">Prueba</button> <button class="btn-danger-sm" onclick="NOTIF.borrar(' + i + ')">Quitar</button></td></tr>').join('');
    caja.innerHTML = '<div class="module-toolbar"><span style="flex:1;font-size:13px;color:var(--text-muted)">Quién recibe cada alerta. Envío diario a las 7 a. m., de lunes a viernes: <b>' + (d.envioDiario ? 'ENCENDIDO' : 'APAGADO') + '</b></span>' +
      '<button class="btn-secondary-sm" onclick="NOTIF.previa()">Ver qué se enviaría</button> <button class="btn-secondary-sm" onclick="NOTIF.envio(' + (!d.envioDiario) + ')">' + (d.envioDiario ? 'Apagar envío' : 'Encender envío') + '</button> <button class="btn-primary-sm" onclick="NOTIF.editar(-1)">➕ Agregar correo</button></div>' +
      '<div class="table-scroll"><table class="data-tbl"><thead><tr><th>Correo</th><th>Nombre</th><th>Alertas</th><th>Estado</th><th></th></tr></thead><tbody>' + (filas || '<tr><td colspan="5">Aún no hay correos.</td></tr>') + '</tbody></table></div><div id="notif-form"></div><div id="notif-previa"></div>';
  },
  editar(i) {
    const x = i < 0 ? { correo: '', nombre: '', alertas: [], activo: true } : this.d.destinatarios[i]; this.editando = i < 0 ? '' : x.correo;
    document.getElementById('notif-form').innerHTML = '<div style="border:1px solid #d1d5db;border-radius:8px;padding:12px;margin-top:10px">' +
      '<div class="field-group mb10"><label>Correo *</label><input type="email" id="notif-correo" value="' + this.esc(x.correo) + '"></div>' +
      '<div class="field-group mb10"><label>Nombre</label><input type="text" id="notif-nombre" value="' + this.esc(x.nombre) + '"></div>' +
      '<div class="field-group mb10"><label>Alertas que recibe *</label>' + Object.keys(this.d.alertas).map(a => '<label style="display:block;font-weight:400"><input type="checkbox" class="notif-al" value="' + a + '"' + (x.alertas.includes(a) ? ' checked' : '') + '> ' + this.esc(this.d.alertas[a]) + '</label>').join('') + '</div>' +
      '<label style="display:block;margin-bottom:10px"><input type="checkbox" id="notif-activo"' + (x.activo ? ' checked' : '') + '> Activo</label>' +
      '<button class="btn-primary-sm" onclick="NOTIF.guardar()">Guardar</button> <button class="btn-secondary-sm" onclick="NOTIF.render()">Cancelar</button></div>';
    document.getElementById('notif-correo').focus();
  },
  async accion(nombre, params, ok) {
    try { const r = await API.call(nombre, params); if (r && r.exito === false) { UI.toast(r.error || "No se pudo", "err"); return r; } if (r && r.destinatarios) { this.d = r; this.render(); } UI.toast(ok || (r && r.mensaje) || 'Listo', 'ok'); return r; }
    catch (e) { UI.toast(e.message, 'err'); }
  },
  guardar() {
    return this.accion('notifGuardar', { correoAnterior: this.editando, correo: document.getElementById('notif-correo').value, nombre: document.getElementById('notif-nombre').value,
      alertas: [...document.querySelectorAll('.notif-al:checked')].map(c => c.value), activo: document.getElementById('notif-activo').checked }, 'Correo guardado');
  },
  borrar(i) { const c = this.d.destinatarios[i].correo; if (confirm('¿Quitar ' + c + ' de las alertas?')) return this.accion('notifEliminar', { correo: c }, 'Correo quitado'); },
  probar(i) { const c = this.d.destinatarios[i].correo; if (confirm('¿Enviar ahora un correo de prueba a ' + c + '?')) return this.accion('notifEnviarPrueba', { correo: c }); },
  envio(encender) { if (confirm(encender ? '¿Encender el envío diario de alertas a los correos activos?' : '¿Apagar el envío diario?')) return this.accion('notifEnvioDiario', { encender }, encender ? 'Envío encendido' : 'Envío apagado'); },
  async previa() {
    const caja = document.getElementById('notif-previa'); caja.innerHTML = '<p class="panel-nota">Calculando…</p>';
    try {
      const r = await API.call('notifVistaPrevia');
      caja.innerHTML = r.resumen.map(s => '<h4 style="margin:14px 0 6px">' + this.esc(s.titulo) + ' (' + s.total + ')</h4>' + (s.error ? '<p>' + this.esc(s.error) + '</p>' : '') + (s.filas.length ? '<div class="table-scroll"><table class="data-tbl"><thead><tr>' + s.columnas.map(c => '<th>' + this.esc(c) + '</th>').join('') + '</tr></thead><tbody>' + s.filas.map(f => '<tr>' + f.map(v => '<td>' + this.esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : '<p class="panel-nota">Nada pendiente.</p>')).join('');
    } catch (e) { caja.innerHTML = '<p class="panel-nota">' + this.esc(e.message) + '</p>'; }
  }
};
