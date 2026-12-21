/**
 * SENERPOT — auth.js
 * Login, sesión y control de qué módulos ve cada rol.
 *
 * Importante: ocultar botones/menús aquí es solo para que la interfaz
 * tenga sentido para cada persona — la seguridad real (qué puede hacer
 * cada rol) se aplica en el servidor (ver accionPermitida() en Auth.gs).
 * Alguien con conocimientos técnicos podría saltarse lo que se oculta
 * aquí; no podría saltarse el rechazo del backend.
 */

const AUTH = {
  rol: '',
  nombre: '',
  usuario: '',

  // Qué módulos (data-modulo en el HTML) puede ver cada rol.
  MODULOS_POR_ROL: {
    ADMINISTRADOR:  ['home','panel','ofertas','proyectos','contabilidad','almacen','reportes','usuarios','informes'],
    GERENTE_ADMINISTRATIVO: ['home','panel','ofertas','proyectos','contabilidad','almacen','reportes'],   // todo menos Usuarios
    COMERCIAL:      ['home','panel','ofertas','proyectos'],
    ADMINISTRATIVO: ['home','panel','contabilidad','almacen','reportes'],
    TECNICO:        ['home','proyectos','almacen'],
    INGENIERIA:     ['home','panel','ofertas','proyectos','almacen','informes']
  },

  init() {
    const token = sessionStorage.getItem('senerpot_token');
    const rol   = sessionStorage.getItem('senerpot_rol');
    if (token && rol) {
      this.rol     = rol;
      this.nombre  = sessionStorage.getItem('senerpot_nombre') || '';
      this.usuario = sessionStorage.getItem('senerpot_usuario') || '';
      this.mostrarApp();
    } else {
      this.mostrarLogin();
    }
  },

  mostrarLogin() {
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('app-shell').style.display = 'none';
    const pass = document.getElementById('login-password');
    if (pass) pass.value = '';
  },

  mostrarApp() {
    if (sessionStorage.getItem('senerpot_cambiar') === '1') { this._pedirClaveNueva(); return; }   // clave temporal: primero crea la suya
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';
    this.aplicarRol();

    const NOMBRES_ROL = { ADMINISTRADOR: 'Administrador', GERENTE_ADMINISTRATIVO: 'Gerente administrativo', COMERCIAL: 'Comercial', ADMINISTRATIVO: 'Administrativo', TECNICO: 'Técnico', INGENIERIA: 'Ingeniería' };
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('user-nombre-actual', this.nombre || this.usuario);
    set('user-rol-actual', NOMBRES_ROL[this.rol] || this.rol);
    const avatar = document.getElementById('user-avatar-letra');
    if (avatar) avatar.textContent = (this.nombre || this.usuario || '?').charAt(0).toUpperCase();

    if (typeof navegarA === 'function') navegarA('home');
    this._precargarDatos();
  },

  // Con Home ya visible, pide en segundo plano los datos que usan Ofertas, Proyectos,
  // Compras y Panel, para que al entrar a esos módulos ya estén (o ya vayan en camino).
  // Usa la misma DatosERP.obtener(): si la persona entra a un módulo mientras tanto,
  // comparte esta misma solicitud. Si falla, no se avisa ni se bloquea nada: el módulo
  // vuelve a pedir los datos con normalidad cuando se abra.
  _precargarDatos() {
    const usan = ['ofertas', 'proyectos', 'almacen', 'panel'];
    const permitidos = this.MODULOS_POR_ROL[this.rol] || [];
    if (!usan.some(m => permitidos.includes(m))) return;
    const generacion = this._generacion || 0;
    setTimeout(() => {
      if (generacion !== (this._generacion || 0) || !sessionStorage.getItem('senerpot_token')) return; // sesión ya cerrada
      // silencioso: sin avisos "Conexión lenta..." en Home; el error queda en la promesa y DatosERP
      // se recupera solo cuando un módulo vuelva a pedir los datos.
      DatosERP.obtener({ silencioso: true }).catch(() => {});
    }, 0);
  },

  // Muestra/oculta cada elemento marcado con data-modulo="xxx" según el
  // rol actual. Se aplica tanto al menú lateral como a las tarjetas del
  // Inicio, para que nadie vea una tarjeta de un módulo al que no entra.
  aplicarRol() {
    const permitidos = this.MODULOS_POR_ROL[this.rol] || [];
    document.querySelectorAll('[data-modulo]').forEach(el => {
      el.style.display = permitidos.includes(el.dataset.modulo) ? '' : 'none';
    });
  },

  // NODIA Informes (app aparte). Quien ya tiene sesión aquí entra sin escribir la clave: el servidor da un código de un solo uso (90 s)
  // y Informes lo cambia por su propia sesión. Solo Administrador e Ingeniería. Si algo falla, abre Informes con su ingreso normal.
  URL_INFORMES: 'https://nodia.com.co/informes/',   // página estática de Informes (sale de GitHub, como NODIA y Campo)
  API_INFORMES: 'https://script.google.com/macros/s/AKfycbyrq3sbXgNzWG6om3sWYwniKRW90dIlehgPrzyMdgwIbXeVw9SVipiFTwQNB2taG56CKQ/exec',          // servidor de Informes: solo para despertarlo mientras se abre la página
  async abrirInformes() {
    const w = window.open('about:blank', '_blank');   // se abre ya, antes de esperar al servidor, para que el navegador no la bloquee
    if (!w) { UI.toast('El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.', 'warn'); return; }
    let url = this.URL_INFORMES;
    try { fetch(this.API_INFORMES, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'infPing' }) }).catch(() => {}); } catch (e) { /* solo es un aviso previo */ }
    try {
      const r = await API.call('informesEnlace');
      if (r && /^[0-9a-f]{64}$/.test(r.ticket || '')) url += '?t=' + r.ticket;
    } catch (e) {
      UI.toast('Se abrió Informes, pero tendrás que ingresar con tu usuario y contraseña.', 'warn');
    }
    try { w.opener = null; } catch (e) { /* sin acceso: no importa */ }
    w.location.href = url;
  },

  async login() {
    const usuario  = document.getElementById('login-usuario')?.value?.trim();
    const password = document.getElementById('login-password')?.value;
    const errorEl  = document.getElementById('login-error');
    if (errorEl) errorEl.style.display = 'none';

    if (!usuario || !password) {
      if (errorEl) { errorEl.textContent = 'Usuario y contraseña son requeridos.'; errorEl.style.display = 'block'; }
      return;
    }

    const btn = document.getElementById('login-btn');
    UI.spin(btn, true);
    try {
      const res = await API.call('login', { usuario, password });
      if (!res.exito) {
        if (errorEl) { errorEl.textContent = res.error; errorEl.style.display = 'block'; }
        return;
      }
      sessionStorage.setItem('senerpot_token', res.token);
      sessionStorage.setItem('senerpot_rol', res.rol);
      sessionStorage.setItem('senerpot_nombre', res.nombre || usuario);
      sessionStorage.setItem('senerpot_usuario', usuario);
      if (res.debeCambiarClave) sessionStorage.setItem('senerpot_cambiar', '1'); else sessionStorage.removeItem('senerpot_cambiar');   // clave temporal: debe crear la suya antes de usar la app
      this.rol = res.rol; this.nombre = res.nombre || usuario; this.usuario = usuario;
      // Si entra OTRA persona en la misma pestaña, se recarga: así no queda en pantalla
      // nada (tablas, formularios a medias) de quien estuvo antes. La sesión nueva ya
      // quedó en sessionStorage, así que al recargar entra directo a la app.
      const anterior = this._usuarioAnterior;
      this._usuarioAnterior = null;
      if (anterior && anterior.toLowerCase() !== usuario.toLowerCase()) { location.reload(); return; }
      this.mostrarApp();
    } catch (e) {
      if (errorEl) { errorEl.textContent = e.message; errorEl.style.display = 'block'; }
    } finally {
      UI.spin(btn, false);
    }
  },

  async logout() {
    // El aviso al servidor se manda con el token actual (API.call lo lee de inmediato)
    // y NO se espera: si Google tarda, la persona no debe quedarse sin poder salir.
    API.call('logout', {}).catch(() => { /* si ya no hay sesión válida, no importa */ });
    this._limpiarSesionLocal();
    this.mostrarLogin();
  },

  // Se dispara desde API.call() cuando el servidor responde 401 en medio
  // del uso normal (sesión expiró, o fue invalidada) — saca a la persona
  // a la pantalla de login en vez de dejar la app en un estado a medias
  // donde los botones no funcionan sin explicación.
  sesionExpirada() {
    UI.toast('Tu sesión expiró — inicia sesión de nuevo', 'warn');
    this._limpiarSesionLocal();
    this.mostrarLogin();
  },

  // Cierra TODO lo que pertenece a la sesión en este navegador. No toca nada del
  // servidor (hojas, datos, configuración): solo copias locales de quien estuvo.
  _limpiarSesionLocal() {
    if (this.usuario) this._usuarioAnterior = this.usuario;
    this._generacion = (this._generacion || 0) + 1; // invalida cargas de módulos que sigan en curso

    sessionStorage.removeItem('senerpot_token');
    sessionStorage.removeItem('senerpot_rol');
    sessionStorage.removeItem('senerpot_nombre');
    sessionStorage.removeItem('senerpot_usuario');
    sessionStorage.removeItem('senerpot_cambiar');
    this.rol = ''; this.nombre = ''; this.usuario = '';

    // Copias en el navegador con datos del usuario anterior (obtenerDatos, ERP, dashboard...)
    try {
      const claves = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('senerpot_cache_') === 0) claves.push(k);
      }
      claves.forEach(k => localStorage.removeItem(k));
    } catch (e) {}

    // Estado en memoria: peticiones compartidas, bloqueos y datos de cada módulo
    API._enVuelo = {};
    API._noConfirmadas = {};
    DatosERP._promesa = null;
    if (typeof _modInited !== 'undefined')    Object.keys(_modInited).forEach(k => delete _modInited[k]);
    if (typeof _modIniciando !== 'undefined') Object.keys(_modIniciando).forEach(k => delete _modIniciando[k]);
    if (typeof OFERTAS      !== 'undefined') OFERTAS.DB      = { clientes: [], items: [], kits: [], activos: [], historial: [] };
    if (typeof PROYECTOS    !== 'undefined') PROYECTOS.DB    = { proyectos: [], historial: [], clientes: [] };
    if (typeof ALMACEN      !== 'undefined') { ALMACEN.DB = []; ALMACEN._proyectos = []; }
    if (typeof CONTABILIDAD !== 'undefined') CONTABILIDAD.DB = { config: {}, puc: [], terceros: [], productos: [], cartera: [], memoria: [] };
    if (typeof PANEL        !== 'undefined') { PANEL._erp = null; PANEL._estado = null; }
    if (typeof USUARIOS     !== 'undefined') USUARIOS.DB     = [];
  },

  // Clave temporal: pantalla obligatoria «Cree su contraseña». Mientras no la cree, el servidor rechaza todo lo demás (403).
  _pedirClaveNueva() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-shell').style.display = 'none';
    if (document.getElementById('modal-clave-temporal')) return;
    const d = document.createElement('div');
    d.id = 'modal-clave-temporal'; d.className = 'modal-overlay open';
    d.innerHTML = '<div class="modal-box"><div class="modal-header"><span>Cree su contraseña</span></div>'
      + '<p style="font-size:13px;color:#475569;margin:0 0 12px">La contraseña con la que entró es temporal. Cree la suya para continuar: será la misma en NODIA y en NODIA Campo.</p>'
      + '<div class="field-group mb10"><label>Contraseña nueva</label><div class="password-wrap"><input type="password" id="ct-nueva" placeholder="Mínimo 8 caracteres, con letras y números" autocomplete="new-password"><button type="button" class="password-toggle" onclick="UI.togglePassword(this)" tabindex="-1">👁️</button></div></div>'
      + '<div class="field-group mb15"><label>Repetir contraseña nueva</label><div class="password-wrap"><input type="password" id="ct-repetir" autocomplete="new-password"><button type="button" class="password-toggle" onclick="UI.togglePassword(this)" tabindex="-1">👁️</button></div></div>'
      + '<div id="ct-error" style="display:none;color:#D32F2F;font-size:12.5px;margin-bottom:10px"></div>'
      + '<button class="btn-generate" id="ct-guardar" onclick="AUTH.guardarClaveTemporal(this)">Guardar y entrar</button>'
      + '<div style="text-align:center;margin-top:10px"><a href="#" style="font-size:12.5px;color:#64748B" onclick="AUTH.cancelarClaveTemporal();return false;">Salir</a></div></div>';
    document.body.appendChild(d);
    setTimeout(() => document.getElementById('ct-nueva')?.focus(), 50);
  },

  async guardarClaveTemporal(btn) {
    if (this._guardandoClaveTemporal) return;
    const nueva = document.getElementById('ct-nueva')?.value || '', repetir = document.getElementById('ct-repetir')?.value || '';
    const err = document.getElementById('ct-error');
    const falla = m => { if (err) { err.textContent = m; err.style.display = 'block'; } };
    if (err) err.style.display = 'none';
    if (nueva.length < 8) return falla('Debe tener al menos 8 caracteres.');
    if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(nueva) || !/[0-9]/.test(nueva)) return falla('Debe tener letras y números.');
    if (nueva !== repetir) return falla('Las contraseñas no coinciden.');
    this._guardandoClaveTemporal = true; if (btn) UI.spin(btn, true);
    try {
      const res = await API.call('cambiarPasswordPropia', { password: nueva });
      if (!res.exito) return falla(res.error || 'No se pudo guardar la contraseña.');
      sessionStorage.removeItem('senerpot_cambiar');
      document.getElementById('modal-clave-temporal')?.remove();
      UI.toast('Contraseña creada', 'ok');
      this.mostrarApp();
    } catch (e) { falla(e.message); }
    finally { this._guardandoClaveTemporal = false; if (btn) UI.spin(btn, false); }
  },

  cancelarClaveTemporal() {
    document.getElementById('modal-clave-temporal')?.remove();
    this.logout();
  },

  async cambiarPasswordPropia(btn) {
    if (this._cambiandoPassword) return;
    const actual  = document.getElementById('pwd-actual')?.value;
    const nueva   = document.getElementById('pwd-nueva')?.value;
    const repetir = document.getElementById('pwd-repetir')?.value;
    if (!nueva || nueva.length < 6) { UI.toast('La contraseña nueva debe tener al menos 6 caracteres', 'warn'); return; }
    if (nueva !== repetir) { UI.toast('Las contraseñas nuevas no coinciden', 'warn'); return; }
    this._cambiandoPassword = true;
    if (btn) UI.spin(btn, true);
    // Verificamos la contraseña actual re-logueando contra ella antes de
    // cambiarla — así no se puede cambiar la clave desde una sesión
    // abierta que alguien dejó sin cerrar en un equipo compartido.
    try {
      const check = await API.call('login', { usuario: this.usuario, password: actual });
      if (!check.exito) { UI.toast('La contraseña actual no es correcta', 'err'); return; }
      const res = await API.call('cambiarPasswordPropia', { password: nueva });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      UI.toast('Contraseña actualizada', 'ok');
      this.cerrarModal('modal-cambiar-password');
      ['pwd-actual','pwd-nueva','pwd-repetir'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._cambiandoPassword = false; if (btn) UI.spin(btn, false); }
  },

  abrirModalCambiarPassword() {
    ['pwd-actual','pwd-nueva','pwd-repetir'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('modal-cambiar-password')?.classList.add('open');
  },

  cerrarModal(id) { document.getElementById(id)?.classList.remove('open'); }
};

/* ═══════════════════════════════════════════════
   USUARIOS — administración (solo rol ADMINISTRADOR,
   tanto en la UI — oculta el módulo — como en el
   servidor, que rechaza estas acciones a cualquier
   otro rol aunque alguien las llame directo).
═══════════════════════════════════════════════ */
const USUARIOS = {
  DB: [],

  async init() {
    try {
      this.DB = await API.call('listarUsuarios');
      this.render();
      if (typeof NOTIF !== 'undefined') NOTIF.init();
      if (typeof BITACORA_UI !== 'undefined') BITACORA_UI.init();
    } catch (e) { UI.toast('Error cargando usuarios: ' + e.message, 'err'); return false; }
  },

  render() {
    const tbody = document.getElementById('usr-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    const NOMBRES_ROL = { ADMINISTRADOR: 'Administrador', GERENTE_ADMINISTRATIVO: 'Gerente administrativo', COMERCIAL: 'Comercial', ADMINISTRATIVO: 'Administrativo', TECNICO: 'Técnico', INGENIERIA: 'Ingeniería' };
    (this.DB || []).forEach(u => {
      const activo = u.ACTIVO === true || String(u.ACTIVO).toUpperCase() === 'TRUE';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${u.USUARIO}</td>
        <td>${u.NOMBRE || '-'}</td>
        <td><span class="badge ${activo ? 'badge-blue' : 'badge-gray'}">${NOMBRES_ROL[u.ROL] || u.ROL}</span></td>
        <td><span class="badge ${activo ? 'badge-green' : 'badge-red'}">${activo ? 'Activo' : 'Deshabilitado'}</span>${u.DEBE_CAMBIAR_CLAVE === 'SI' ? ' <span class="badge badge-orange" title="La clave que puso el administrador es temporal: la persona debe crear la suya al entrar a NODIA Campo">Clave temporal</span>' : ''}</td>
        <td>
          <button class="btn-icon btn-icon-edit" onclick='USUARIOS.abrirModal(${JSON.stringify(u).replace(/'/g,"&#39;")})' title="Editar">✏️ Editar</button>
          <button class="btn-icon btn-icon-del" onclick="USUARIOS.eliminarUI('${u.USUARIO}',this)" title="Eliminar">🗑️ Eliminar</button>
        </td>`;
      tbody.appendChild(tr);
    });
  },

  abrirModal(u = null) {
    document.getElementById('usr-modal-title').textContent = u ? 'Editar Usuario' : 'Nuevo Usuario';
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('usr-usuario', u?.USUARIO);
    document.getElementById('usr-usuario').disabled = !!u; // el nombre de usuario no se cambia una vez creado
    set('usr-nombre', u?.NOMBRE);
    set('usr-password', '');
    // La contraseña actual nunca se puede mostrar (se guarda como hash, no
    // en texto plano — ver hashPassword en Auth.gs) — este campo, al editar,
    // es para RESTABLECER a una contraseña nueva, no para ver ni corregir la
    // que ya tiene. El label y la ayuda dejan eso explícito para que no se
    // confunda con "aquí está en blanco por un error".
    document.getElementById('usr-password').placeholder = u ? 'Nueva contraseña (dejar en blanco para no cambiarla)' : 'Contraseña (mínimo 6 caracteres)';
    const lblPassword = document.getElementById('usr-password-label');
    if (lblPassword) lblPassword.textContent = u ? 'Restablecer contraseña' : 'Contraseña';
    const hintPassword = document.getElementById('usr-password-hint');
    if (hintPassword) hintPassword.style.display = u ? 'block' : 'none';
    const selRol = document.getElementById('usr-rol');
    if (selRol) selRol.value = u?.ROL || 'COMERCIAL';
    const chkActivo = document.getElementById('usr-activo');
    if (chkActivo) chkActivo.checked = u ? (u.ACTIVO === true || String(u.ACTIVO).toUpperCase() === 'TRUE') : true;
    document.getElementById('usr-modal')?.classList.add('open');
  },

  async guardar(btn) {
    // Sin esto, el botón se queda con el mismo texto "Guardar" mientras
    // espera la respuesta del servidor (puede tardar varios segundos) —
    // se siente como que la app se congeló, aunque solo esté cargando, y
    // un clic repetido mientras tanto dispararía un segundo envío.
    if (this._guardando) return;
    const usuario  = document.getElementById('usr-usuario')?.value?.trim();
    const nombre   = document.getElementById('usr-nombre')?.value?.trim();
    const password = document.getElementById('usr-password')?.value;
    const rol      = document.getElementById('usr-rol')?.value;
    const activo   = document.getElementById('usr-activo')?.checked;
    const esEdicion = document.getElementById('usr-usuario')?.disabled;

    if (!usuario || !rol) { UI.toast('Usuario y rol son requeridos', 'warn'); return; }
    if (!esEdicion && (!password || password.length < 6)) { UI.toast('La contraseña debe tener al menos 6 caracteres', 'warn'); return; }

    this._guardando = true;
    if (btn) UI.spin(btn, true);
    try {
      let res;
      if (esEdicion) {
        const payload = { usuario, nombre, rol, activo };
        if (password) payload.password = password;
        res = await API.call('editarUsuario', payload);
      } else {
        res = await API.call('crearUsuario', { usuario, nombre, rol, password });
      }
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      Store.upsert(this.DB, res.data);
      this.render();
      document.getElementById('usr-modal')?.classList.remove('open');
      UI.toast('Usuario guardado', 'ok');
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._guardando = false; if (btn) UI.spin(btn, false); }
  },

  cerrarModal() { document.getElementById('usr-modal')?.classList.remove('open'); },

  async eliminarUI(usuario, btn) {
    if (this._eliminandoUsuario) return;
    if (usuario === AUTH.usuario) { UI.toast('No puedes eliminar tu propio usuario mientras tienes la sesión abierta', 'warn'); return; }
    if (!UI.confirmar(`¿Eliminar el usuario "${usuario}"? Esta acción no se puede deshacer.`)) return;
    if (this._eliminandoUsuario) return;
    this._eliminandoUsuario = true;
    if (btn) UI.spinIcon(btn, true);
    try {
      const res = await API.call('eliminarUsuario', { usuario });
      if (!res.exito) { UI.toast(res.error, 'err'); return; }
      this.DB = this.DB.filter(u => u.USUARIO !== usuario);
      this.render();
      UI.toast('Usuario eliminado', 'ok');
    } catch (e) { UI.toast(e.message, 'err'); }
    finally { this._eliminandoUsuario = false; if (btn) UI.spinIcon(btn, false); }
  }
};
