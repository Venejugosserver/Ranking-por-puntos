/* Ranking comercial Venejugos: estado, cargas, cálculo y tablero. */
(function () {
  'use strict';

  var LS_DATOS = 'ranking_vj_datos', LS_GH = 'ranking_vj_github';
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var CLASE = { nestle: 'c-nestle', pepsico: 'c-pepsico', sanDomingo: 'c-sd', resto: 'c-resto' };
  var VAR_COLOR = { nestle: '--s-nestle', pepsico: '--s-pepsico', sanDomingo: '--s-sd', resto: '--s-resto' };
  var TABLERO = ['ranking', 'mvp', 'bloques', 'grupos', 'control'], ADMIN = ['historico', 'rolling', 'modelo', 'fotos', 'github'];

  var S = {
    datos: { version: 1, actualizado: null, historico: null, rolling: null, config: {}, fotos: {} },
    mes: null, grupo: 'TODOS', orden: 'total', bloque: 'nestle', origen: '', cargaInicial: true,
    cache: new Map(), anchos: {}, graficos: {}, vista: 'ranking', visible: [], primera: true, cuenta: 0, lectura: 'EQUIPO', ctxLectura: null, restoAsesor: 'TODOS'
  };

  /* ---------- utilidades ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var fmtUsd = new Intl.NumberFormat('es-VE', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var fmt0 = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 0 });
  var fmt1 = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function usd(x) { return fmtUsd.format(x || 0); }
  function pct(x) { return x == null || !isFinite(x) ? 'sin meta' : fmt0.format(x * 100) + ' %'; }
  function titulo(s) { return String(s).toLowerCase().replace(/(^|[\s(])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function corto(s) { var p = titulo(s).split(' '); return p.length > 1 ? p[0] + ' ' + p[1].charAt(0) + '.' : p[0]; }
  function nombreMes(p) { return MESES[(p % 100) - 1] + ' ' + Math.floor(p / 100); }
  function mesMin(p) { return MESES[(p % 100) - 1].toLowerCase(); }
  function rangoMeses(l) { if (!l.length) return ''; if (l.length === 1) return mesMin(l[0]); return 'de ' + mesMin(l[0]) + ' a ' + mesMin(l[l.length - 1]); }
  function fecha(iso) { try { return new Date(iso).toLocaleString('es-VE', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso || ''; } }
  function fechaCorta(iso) { try { return new Date(iso).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  /* Semáforo del tablero KPI: verde desde 100 %, ámbar desde 70 %, rojo debajo. Recibe fracción (1 = 100 %). */
  function sem(f) { return f == null || !isFinite(f) ? '' : (f >= 1 ? 'ok' : (f >= 0.7 ? 'med' : 'mal')); }
  function estado(el, html, tipo, base) { el.className = (base || 'estado') + (tipo ? ' ' + tipo : ''); el.innerHTML = html || ''; }
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  var reducido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- almacenamiento ---------- */
  function leerLocal() {
    try { var d = JSON.parse(localStorage.getItem(LS_DATOS) || 'null'); if (d && d.version) return d; } catch (e) { /* datos dañados */ }
    return null;
  }
  function guardarLocal() {
    try { localStorage.setItem(LS_DATOS, JSON.stringify(S.datos)); return true; }
    catch (e) { registrar('No se pudo guardar en este navegador (espacio lleno). Publica en GitHub para no perder los datos.', true); return false; }
  }
  function ghCfg() { try { return JSON.parse(localStorage.getItem(LS_GH) || '{}'); } catch (e) { return {}; } }
  function ghListo(c) { c = c || ghCfg(); return !!(c.owner && c.repo && c.token); }
  function cambiosGuardados(motivo) {
    S.datos.actualizado = new Date().toISOString();
    S.cache.clear();
    guardarLocal();
    var c = ghCfg();
    if (c.auto && ghListo(c)) publicarGitHub(motivo);
  }

  /* ---------- cálculo con caché por mes ---------- */
  function calc(p) {
    if (!S.datos.historico) return null;
    if (!S.cache.has(p)) S.cache.set(p, window.Modelo.calcular(S.datos.historico, S.datos.rolling, S.datos.config, p));
    return S.cache.get(p);
  }
  function periodos() { return S.datos.historico ? S.datos.historico.periodos : []; }
  function mesAnterior(p) { var l = periodos(), i = l.indexOf(p); return i > 0 ? l[i - 1] : null; }
  function cfgActual() { return window.Modelo.mergeConfig(S.datos.config); }

  /* ---------- gráficos ---------- */
  var lineaCien = {
    id: 'lineaCien',
    afterDatasetsDraw: function (ch, args, o) {
      if (!o || o.valor == null) return;
      var esc = o.horizontal ? ch.scales.x : ch.scales.y; if (!esc) return;
      var p = esc.getPixelForValue(o.valor), a = ch.chartArea, ctx = ch.ctx;
      ctx.save(); ctx.strokeStyle = css('--marino'); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.beginPath();
      if (o.horizontal) { ctx.moveTo(p, a.top); ctx.lineTo(p, a.bottom); } else { ctx.moveTo(a.left, p); ctx.lineTo(a.right, p); }
      ctx.stroke(); ctx.restore();
    }
  };
  function grafico(id, cfg) {
    var cv = $(id); if (!cv) return;
    if (S.graficos[id]) { S.graficos[id].destroy(); delete S.graficos[id]; }
    if (!window.Chart) {
      var p = cv.parentNode; if (!p.querySelector('.nota')) p.insertAdjacentHTML('beforeend', '<p class="nota">No se pudo cargar la librería de gráficos. Revisa la conexión y recarga la página; las tablas siguen disponibles.</p>');
      return;
    }
    cfg.options = cfg.options || {};
    cfg.options.maintainAspectRatio = false;
    cfg.options.responsive = true;
    if (reducido) cfg.options.animation = false;
    S.graficos[id] = new window.Chart(cv, cfg);
  }
  function prepararChart() {
    if (!window.Chart) return;
    window.Chart.defaults.font.family = "'Helvetica Neue', Helvetica, Arial, sans-serif";
    window.Chart.defaults.font.size = 12;
    window.Chart.defaults.color = css('--g-texto');
    window.Chart.defaults.plugins.legend.labels.boxWidth = 12;
    window.Chart.register(lineaCien);
  }

  /* ---------- navegación ---------- */
  var TEXTOS = {
    ranking: ['Ranking comercial de asesores.', 'El ranking combina Rolling en kilos, activación de cartera y venta por línea en una sola tabla de posiciones'],
    bloques: ['Cumplimiento por bloque.', 'La vista por bloque compara metas del Rolling, activados y lo que falta, por asesor y por coordinación'],
    grupos: ['Coordinaciones.', 'Las coordinaciones salen de los subtotales del archivo de Rolling; su puntaje es el promedio de sus asesores'],
    mvp: ['MVP Venejugos.', 'El MVP es el asesor con el mayor puntaje del mes; la mejor coordinación es la de mayor puntaje promedio de sus asesores'],
    fotos: ['Fotos de los asesores.', 'Las fotos se ven en el MVP y en el ranking general de vendedores.'],
    control: ['Control independiente.', 'Los casos con condiciones comerciales especiales se auditan aparte y no ocupan posición'],
    historico: ['Carga del histórico.', 'El archivo se procesa en este navegador y no se sube a ningún servidor.'],
    rolling: ['Carga del Rolling.', 'Metas de kilos y de activación por asesor para Nestlé, PepsiCo y San Domingo.'],
    modelo: ['Modelo y pesos.', 'Cómo se reparten los 100 puntos y las reglas de cada bloque.'],
    github: ['Conexión GitHub.', 'Publica los datos procesados para que todo el equipo vea el mismo ranking.']
  };
  function textos(R) {
    var t = TEXTOS[S.vista] || TEXTOS.ranking;
    $('titular').textContent = t[0];
    var d = $('disclaimer');
    d.hidden = !(R && TABLERO.indexOf(S.vista) >= 0);
    if (d.hidden) return;
    var p = [t[1] + '.'];
    p.push('Datos de ' + mesMin(R.periodo) + ' de ' + Math.floor(R.periodo / 100) + (S.datos.actualizado ? ', actualizados el ' + fechaCorta(S.datos.actualizado) : '') +
      '. ' + (R.config.pesoModo === 'manual' ? 'Pesos de cada bloque definidos por gerencia: ' + window.Modelo.BLOQUES.map(function (b) { return b.nombre + ' ' + fmt0.format(R.pesos[b.id]); }).join(', ') + ' puntos. Las otras líneas se reparten en partes iguales entre las líneas asignadas a cada asesor. Promedios de venta calculados ' + rangoMeses(R.base) : 'Pesos de cada bloque y promedios de venta calculados ' + rangoMeses(R.base) + ', según la proporción de cada bloque en la facturación') + '.');
    p.push('El puntaje va de 0 a ' + R.config.tope + ' puntos: 100 equivale a cumplir todas las metas y ningún indicador aporta más de ' + R.config.tope + ' %. Kilos, clientes y dólares se cuentan netos de devoluciones. ' +
      (R.config.casosEspeciales.length ? R.config.casosEspeciales.map(titulo).join(', ') + ' se controla aparte y no ocupa posición. ' : '') + 'El mejor vendedor es el de mayor puntaje; en empate, el de mayor venta neta.');
    $('discTexto').innerHTML = p.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
  }
  function aviso(msg, tipo) {
    var el = $('aviso');
    el.textContent = msg; el.className = 'aviso' + (tipo === 'error' ? ' error' : '');
    requestAnimationFrame(function () { el.classList.add('ver'); });
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { el.classList.remove('ver'); }, 3800);
  }
  function conTransicion(fn) {
    if (document.startViewTransition && !reducido && !S.cargaInicial) document.startViewTransition(fn); else fn();
  }
  function irA() { conTransicion(mostrarVista); }
  function mostrarVista() {
    var v = (location.hash || '#ranking').slice(1);
    if (TABLERO.indexOf(v) < 0 && ADMIN.indexOf(v) < 0) v = 'ranking';
    S.vista = v;
    var admin = ADMIN.indexOf(v) >= 0;
    $('navTablero').hidden = admin; $('navAdmin').hidden = !admin;
    TABLERO.concat(ADMIN).forEach(function (x) { $('vista-' + x).hidden = x !== v; });
    document.querySelectorAll('.chips a.chip').forEach(function (a) {
      if (a.dataset.vista === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.segmentos a').forEach(function (a) {
      if (a.dataset.seccion === (admin ? 'admin' : 'tablero')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    textos(null);
    if (admin) {
      $('tablero').hidden = true; $('filtros').hidden = true; estado($('estadoGeneral'), '', '', 'estado-g');
      $('pieFuentes').textContent = textoFuentes();
      if (v === 'modelo') pintarModelo();
      if (v === 'historico') pintarResumenHist();
      if (v === 'rolling') pintarResumenRolling();
      if (v === 'github') pintarGitHub();
      if (v === 'fotos') pintarFotos();
    } else pintarTablero();
  }

  /* Entrada escalonada de las tarjetas: solo la primera vez que se pinta el tablero */
  function aparecer(raiz) {
    if (!S.primera || reducido) return;
    raiz.querySelectorAll('.tarjeta').forEach(function (el) {
      if (el.offsetParent === null) return;
      el.classList.add('aparece'); el.style.setProperty('--i', S.cuenta++);
      el.addEventListener('animationend', function () { el.classList.remove('aparece'); }, { once: true });
    });
  }

  /* ================= TABLERO ================= */
  function pintarTablero() {
    var eg = $('estadoGeneral');
    $('pieFuentes').textContent = textoFuentes();
    if (!S.datos.historico) {
      $('tablero').hidden = true; $('filtros').hidden = true;
      textos(null);
      if (S.cargaInicial) { estado(eg, '<p class="cargando">Buscando los datos publicados del ranking.</p>', '', 'estado-g'); return; }
      estado(eg, '<h2>Carga los dos archivos para generar el ranking</h2><p>El histórico de ventas da la venta, los kilos y las activaciones de cada asesor. El Rolling da las metas de kilos y de activación de Nestlé, PepsiCo y San Domingo.</p>' +
        '<div class="acciones"><a class="btn btn-primario" href="#historico">Cargar histórico de ventas</a><a class="btn btn-borde" href="#rolling">Cargar Rolling y activaciones</a></div>', 'vacio', 'estado-g');
      return;
    }
    var R;
    try { var per = periodos(); if (!S.mes || per.indexOf(S.mes) < 0) S.mes = per[per.length - 1]; R = calc(S.mes); }
    catch (e) {
      $('tablero').hidden = true; $('filtros').hidden = true;
      estado(eg, '<h2>No se pudo calcular el ranking</h2><p>' + esc(e.message) + '</p><div class="acciones"><a class="btn btn-borde" href="#historico">Revisar el histórico</a></div>', 'error', 'estado-g');
      return;
    }
    estado(eg, '', '', 'estado-g');
    $('tablero').hidden = false; $('filtros').hidden = false;
    var pa = mesAnterior(R.periodo), Rp = pa ? calc(pa) : null;
    var posAnt = {}; if (Rp) Rp.ranking.forEach(function (r) { posAnt[r.asesor] = r.posicion; });
    R.ranking.forEach(function (r) { r.posAnterior = posAnt[r.asesor] || null; });

    pintarFiltros(R);
    var lista = filtrar(R);
    S.visible = lista;
    textos(R);

    pintarKpis(R, Rp, lista);
    pintarAvisos(R);
    if (S.vista === 'ranking') { S.ctxLectura = { R: R, Rp: Rp, lista: lista }; pintarLectura(); pintarLista(R, lista); pintarReparto(R); pintarCumplBloques(R, lista); }
    if (S.vista === 'bloques') pintarBloque(R, lista);
    if (S.vista === 'mvp') pintarMvp(R, Rp, lista);
    if (S.vista === 'grupos') pintarGrupos(R);
    if (S.vista === 'control') pintarControl(R);
    aparecer($('tablero'));
    S.primera = false;
  }

  function pintarFiltros(R) {
    $('selMes').innerHTML = periodos().slice().reverse().map(function (p) { return '<option value="' + p + '"' + (p === R.periodo ? ' selected' : '') + '>' + nombreMes(p) + '</option>'; }).join('');
    $('selBase').value = String(R.config.mesesBase);
    var grupos = R.equipos.map(function (e) { return e.supervisor; });
    if (S.grupo !== 'TODOS' && grupos.indexOf(S.grupo) < 0) S.grupo = 'TODOS';
    $('selGrupo').innerHTML = '<option value="TODOS">Todas las coordinaciones</option>' + grupos.map(function (g) { return '<option value="' + esc(g) + '"' + (g === S.grupo ? ' selected' : '') + '>' + esc(titulo(g)) + '</option>'; }).join('');
    $('selOrden').value = S.orden;
  }

  function valorOrden(r) {
    if (S.orden === 'total') return r.total;
    if (S.orden === 'venta') return r.ventaTotal;
    return r.bloques[S.orden].puntos;
  }
  function filtrar(R) {
    var l = R.ranking.filter(function (r) { return S.grupo === 'TODOS' || r.equipo === S.grupo; });
    return l.slice().sort(function (a, b) { return valorOrden(b) - valorOrden(a) || a.posicion - b.posicion; });
  }

  function textoFuentes() {
    var d = S.datos, partes = [];
    if (d.historico) partes.push('Histórico: ' + (d.historico.fuente.archivo || 'sin nombre') + ' (' + fecha(d.historico.fuente.procesado) + ')');
    if (d.rolling) partes.push('Rolling: ' + (d.rolling.fuente.archivo || 'sin nombre') + ' (' + fecha(d.rolling.fuente.procesado) + ')');
    if (S.origen) partes.push('Origen de los datos: ' + S.origen);
    return partes.length ? partes.join('. ') + '.' : 'Sin datos cargados.';
  }

  /* ---------- KPI ---------- */
  function prom(l, f) { return l.length ? l.reduce(function (t, x) { return t + f(x); }, 0) / l.length : 0; }
  function pintarKpis(R, Rp, lista) {
    var avg = prom(lista, function (r) { return r.total; });
    var listaAnt = Rp ? Rp.ranking.filter(function (r) { return S.grupo === 'TODOS' || r.equipo === S.grupo; }) : [];
    var avgAnt = listaAnt.length ? prom(listaAnt, function (r) { return r.total; }) : null;
    var dif = avgAnt != null ? avg - avgAnt : null;
    var lider = lista.slice().sort(function (a, b) { return b.total - a.total; })[0];
    var n = { ok: 0, med: 0, mal: 0 };
    lista.forEach(function (r) { n[sem(r.total / 100)]++; });
    var venta = lista.reduce(function (t, r) { return t + r.ventaTotal; }, 0);
    var esp = R.control.filter(function (c) { return c.presente; });
    var movLider = '';
    if (lider && lider.posAnterior) {
      var d = lider.posAnterior - lider.posicion;
      movLider = d > 0 ? ' Subió ' + d + (d === 1 ? ' puesto' : ' puestos') + ' frente a ' + mesMin(Rp.periodo) + '.' : (d < 0 ? ' Bajó ' + (-d) + (d === -1 ? ' puesto' : ' puestos') + ' frente a ' + mesMin(Rp.periodo) + '.' : ' Repite el primer lugar.');
    }
    var html = '';
    html += '<article class="tarjeta kpi c3 ' + sem(avg / 100) + '"><p class="rot">Puntaje promedio' + (S.grupo === 'TODOS' ? ' de la fuerza de ventas' : ' de la coordinación') + '</p>' +
      '<p class="val">' + fmt1.format(avg) + '<small>de 100</small></p>' +
      '<div class="barrita"><span class="' + sem(avg / 100) + '" data-w="' + Math.min(100, avg) + '"></span></div>' +
      '<p class="pie">' + (dif == null ? 'Sin mes anterior para comparar.' : mesMin(Rp.periodo).charAt(0).toUpperCase() + mesMin(Rp.periodo).slice(1) + ': <b>' + fmt1.format(avgAnt) + '</b> (' + (dif >= 0 ? '+' : '') + fmt1.format(dif) + ' puntos).') + '</p></article>';
    html += '<article class="tarjeta kpi c3 ' + (lider ? sem(lider.total / 100) : '') + '"><p class="rot">Primer lugar</p>' +
      '<p class="val nombre">' + (lider ? esc(titulo(lider.asesor)) : 'Sin asesores') + '</p>' +
      '<p class="pie">' + (lider ? '<b>' + fmt1.format(lider.total) + ' puntos</b>' + (lider.equipo ? ', coordinación ' + esc(titulo(lider.equipo)) : '') + '.' + movLider : '') + '</p></article>';
    var tot = lista.length || 1;
    html += '<article class="tarjeta kpi c3"><p class="rot">Asesores por semáforo</p>' +
      '<p class="val">' + n.ok + '<small>en verde, desde 100</small></p>' +
      '<div class="cintas" aria-hidden="true"><span class="ok" style="flex-grow:' + n.ok / tot + '"></span><span class="med" style="flex-grow:' + n.med / tot + '"></span><span class="mal" style="flex-grow:' + n.mal / tot + '"></span></div>' +
      '<p class="pie"><b>' + n.med + '</b> en ámbar (70 a 99) y <b>' + n.mal + '</b> en rojo (menos de 70).</p></article>';
    html += '<article class="tarjeta kpi c3"><p class="rot">Venta del mes de los asesores rankeados</p>' +
      '<p class="val">' + usd(venta) + '</p>' +
      '<p class="pie">' + (esp.length ? 'Fuera del ranking: ' + esp.map(function (c) { return esc(titulo(c.asesor)) + ' <b>' + usd(c.venta) + '</b>'; }).join(', ') + '.' : 'Sin casos especiales con venta en el mes.') + '</p></article>';
    $('kpis').innerHTML = html;
    animarAnchos($('kpis'));
  }
  function animarAnchos(raiz) {
    var els = raiz.querySelectorAll('[data-w]');
    requestAnimationFrame(function () { requestAnimationFrame(function () { els.forEach(function (e) { e.style.width = e.dataset.w + '%'; }); }); });
  }

  function pintarAvisos(R) {
    var av = R.avisos.slice();
    if (R.fueraDeRolling.length) av.push('Con venta en el mes pero sin metas en el Rolling (no se rankean): ' + R.fueraDeRolling.map(titulo).join(', ') + '.');
    if (S.datos.rolling && S.datos.rolling.avisos) av = av.concat(S.datos.rolling.avisos);
    if (!S.datos.rolling) av.unshift('Falta el archivo de Rolling: solo se mide la venta de otras líneas. Cárgalo en el panel administrativo.');
    $('avisos').innerHTML = av.length ? '<article class="tarjeta revisar c12"><h2>Para revisar</h2><ul>' + av.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></article>' : '';
  }

  /* ---------- Narrativa: frases calculadas con los datos del mes ---------- */
  function lecturaEquipo(R, Rp, lista) {
    var p = [], orden = lista.slice().sort(function (a, b) { return b.total - a.total; });
    if (!orden.length) return '<p>No hay asesores para mostrar con este filtro.</p>';
    var a = orden[0], b = orden[1];
    p.push('<b>' + esc(titulo(a.asesor)) + '</b> encabeza ' + mesMin(R.periodo) + ' con <b>' + fmt1.format(a.total) + ' puntos</b>' +
      (b ? ', ' + fmt1.format(a.total - b.total) + ' por encima de ' + esc(titulo(b.asesor)) + '.' : '.'));
    if (Rp) {
      var mov = lista.filter(function (r) { return r.posAnterior; }).map(function (r) { return { r: r, d: r.posAnterior - r.posicion }; });
      var sube = mov.slice().sort(function (x, y) { return y.d - x.d; })[0];
      var baja = mov.slice().sort(function (x, y) { return x.d - y.d; })[0];
      var t = [];
      if (sube && sube.d > 0) t.push('la mayor subida es de <b>' + esc(titulo(sube.r.asesor)) + '</b>, del puesto ' + sube.r.posAnterior + ' al ' + sube.r.posicion);
      if (baja && baja.d < 0) t.push('la mayor caída es de <b>' + esc(titulo(baja.r.asesor)) + '</b>, del ' + baja.r.posAnterior + ' al ' + baja.r.posicion);
      if (t.length) p.push('Frente a ' + mesMin(Rp.periodo) + ', ' + t.join(', y ') + '.');
    }
    var bl = window.Modelo.BLOQUES.map(function (bq) {
      var con = lista.filter(function (r) { return r.bloques[bq.id].score != null; });
      return { b: bq, v: con.length ? prom(con, function (r) { return r.bloques[bq.id].score; }) : null };
    }).filter(function (x) { return x.v != null; }).sort(function (x, y) { return x.v - y.v; });
    if (bl.length) {
      var bajo = bl[0], frase = 'El bloque con menor cumplimiento promedio es <b>' + esc(bajo.b.nombre) + '</b> (' + pct(bajo.v) + ').';
      var subs = {};
      lista.forEach(function (r) { r.bloques.nestle.indicadores.forEach(function (i) { if (i.grupo) { (subs[i.nombre] = subs[i.nombre] || []).push(i.cumpl); } }); });
      var peor = Object.keys(subs).map(function (k) { return { k: k, v: subs[k].reduce(function (t, x) { return t + x; }, 0) / subs[k].length }; }).sort(function (x, y) { return x.v - y.v; })[0];
      if (peor) frase += ' En Nestlé, la activación más rezagada es ' + esc(peor.k.replace('Activación ', '').toLowerCase()) + ', con ' + pct(peor.v) + ' de la meta en promedio.';
      p.push(frase);
    }
    if (S.grupo === 'TODOS' && R.equipos.length) {
      var e = R.equipos[0];
      p.push('La coordinación de <b>' + esc(titulo(e.supervisor)) + '</b> tiene el mejor promedio: ' + fmt1.format(e.promedio) + ' puntos.');
    }
    return '<h2>Equipo comercial</h2>' + p.map(function (x) { return '<p>' + x + '</p>'; }).join('');
  }


  /* ---------- Lectura adaptativa por asesor ---------- */
  function semPalabra(v) { return v >= 100 ? 'en verde' : (v >= 70 ? 'en ámbar' : 'en rojo'); }
  /* Puntos que el asesor deja de ganar en cada indicador por no llegar al 100 % */
  function puntosPorRecuperar(r) {
    var out = [], nom = { nestle: 'Nestlé', pepsico: 'PepsiCo', sanDomingo: 'San Domingo' };
    ['nestle', 'pepsico', 'sanDomingo'].forEach(function (b) {
      var bl = r.bloques[b];
      if (bl.score == null || !bl.pesoAplicado) return;
      var ind = bl.indicadores, share;
      if (b === 'nestle') {
        var act = ind.filter(function (i) { return i.grupo; }), roll = ind.filter(function (i) { return !i.grupo; });
        var wr = roll.length ? bl.pesoRolling : 0, wa = act.length ? bl.pesoActivacion : 0, sw = act.reduce(function (t, i) { return t + i.peso; }, 0);
        share = function (i) { return i.grupo ? (wa / (wr + wa)) * (sw ? i.peso / sw : 0) : wr / (wr + wa); };
      } else {
        var sp = ind.reduce(function (t, i) { return t + i.peso; }, 0);
        share = function (i) { return sp ? i.peso / sp : 0; };
      }
      ind.forEach(function (i) {
        var perd = bl.pesoAplicado * share(i) * Math.max(0, 1 - i.cumplTope);
        if (perd <= 0.05) return;
        var kg = i.id === 'rolling', etiqueta;
        if (kg) etiqueta = 'kilos de ' + nom[b];
        else if (i.id === 'activacion') etiqueta = 'activación de ' + nom[b];
        else if (i.id === 'act-RESTO') etiqueta = 'activación de otras marcas Nestlé';
        else etiqueta = 'activación de ' + titulo(i.id.replace('act-', ''));
        out.push({ etiqueta: etiqueta, perd: perd, cumpl: i.cumpl, falta: kg ? fmt0.format(i.meta - i.real) + ' kg' : fmt0.format(Math.max(0, i.meta - i.real)) + (i.meta - i.real === 1 ? ' cliente' : ' clientes') });
      });
    });
    var br = r.bloques.resto;
    if (br.score != null && br.lineas.length) {
      br.lineas.forEach(function (l) {
        var perd = br.pesoAplicado / br.lineas.length * Math.max(0, 1 - l.cumplTope);
        if (perd > 0.05) out.push({ etiqueta: 'venta de ' + titulo(l.unidad), perd: perd, cumpl: l.cumpl, falta: usd(l.promedio - l.real) });
      });
    }
    return out.sort(function (a, b) { return b.perd - a.perd; });
  }
  function lecturaAsesor(r, R, Rp) {
    var p = [], n = R.ranking.length, mes = mesMin(R.periodo), nombre = titulo(r.asesor);
    var arriba = R.ranking[r.posicion - 2], abajo = R.ranking[r.posicion];
    var f = '<b>' + esc(nombre) + '</b> quedó en el puesto <b>' + r.posicion + ' de ' + n + '</b> en ' + mes + ' con <b>' + fmt1.format(r.total) + ' puntos</b>, ' + semPalabra(r.total) + '. ';
    if (!arriba) f += abajo ? 'Lidera con ' + fmt1.format(r.total - abajo.total) + ' puntos de ventaja sobre ' + esc(titulo(abajo.asesor)) + '.' : '';
    else f += 'Está a ' + fmt1.format(arriba.total - r.total) + ' puntos de ' + esc(titulo(arriba.asesor)) + ' (puesto ' + arriba.posicion + ')' + (abajo ? ' y le saca ' + fmt1.format(r.total - abajo.total) + ' a ' + esc(titulo(abajo.asesor)) + '.' : '.');
    p.push(f);
    if (Rp) {
      var ant = Rp.ranking.find(function (x) { return x.asesor === r.asesor; });
      if (ant) {
        var d = ant.posicion - r.posicion, dp = r.total - ant.total;
        p.push('Frente a ' + mesMin(Rp.periodo) + (d > 0 ? ' subió ' + d + (d === 1 ? ' puesto' : ' puestos') : (d < 0 ? ' bajó ' + (-d) + (d === -1 ? ' puesto' : ' puestos') : ' mantuvo el puesto')) +
          ' y su puntaje ' + (dp >= 0 ? 'creció ' : 'cayó ') + fmt1.format(Math.abs(dp)) + ' puntos (tenía ' + fmt1.format(ant.total) + ').');
      }
    }
    var inds = [];
    ['nestle', 'pepsico', 'sanDomingo'].forEach(function (b) {
      r.bloques[b].indicadores.forEach(function (i) { inds.push({ b: b, i: i }); });
    });
    var nomB = { nestle: 'Nestlé', pepsico: 'PepsiCo', sanDomingo: 'San Domingo' };
    var etq = function (x) {
      if (x.i.id === 'rolling') return 'kilos de ' + nomB[x.b];
      if (x.i.id === 'activacion') return 'activación de ' + nomB[x.b];
      if (x.i.id === 'act-RESTO') return 'activación de otras marcas Nestlé';
      return 'activación de ' + titulo(x.i.id.replace('act-', ''));
    };
    var logros = inds.filter(function (x) { return x.i.cumpl >= 1; }).sort(function (a, b) { return b.i.cumpl - a.i.cumpl; });
    if (logros.length) p.push('Cumplió la meta en ' + logros.map(function (x) { return etq(x) + ' (' + pct(x.i.cumpl) + ')'; }).join(', ') + '.');
    else if (inds.length) {
      var mejor = inds.slice().sort(function (a, b) { return b.i.cumpl - a.i.cumpl; })[0];
      p.push('Ningún indicador de kilos o activación llegó al 100 %; el más cercano fue ' + etq(mejor) + ', con ' + pct(mejor.i.cumpl) + '.');
    }
    var rec = puntosPorRecuperar(r), top = rec.slice(0, 3);
    if (top.length) {
      var suma = top.reduce(function (t, x) { return t + x.perd; }, 0), meta = r.total + suma;
      var puesto = R.ranking.filter(function (x) { return x.asesor !== r.asesor && x.total > meta; }).length + 1;
      p.push('Donde más puntos deja: ' + top.map(function (x) { return '<b>' + esc(x.etiqueta) + '</b> (' + pct(x.cumpl) + ', faltan ' + esc(x.falta) + ', ' + fmt1.format(x.perd) + ' puntos)'; }).join('; ') +
        '. Si llegara al 100 % en esos tres, sumaría ' + fmt1.format(suma) + ' puntos: ' + fmt1.format(meta) + ' en total' + (puesto < r.posicion ? ', suficiente para el puesto ' + puesto + '.' : ', y mantendría el puesto.'));
    } else p.push('Llegó al 100 % o más en todos sus indicadores: no deja puntos por recuperar.');
    var br = r.bloques.resto;
    if (br.lineas.length) {
      var verdes = br.lineas.filter(function (l) { return l.cumpl >= 1; }).length, rojas = br.lineas.filter(function (l) { return l.cumpl < 0.7; });
      p.push('En otras líneas tiene ' + br.lineas.length + ' líneas asignadas: ' + verdes + ' igualaron o superaron su promedio y ' + rojas.length + ' quedaron debajo del 70 %' +
        (rojas.length ? ', entre ellas ' + rojas.slice(0, 2).map(function (l) { return titulo(l.unidad) + ' (' + pct(l.cumpl) + ')'; }).join(' y ') + '.' : '.'));
    }
    if (r.equipo) {
      var grupo = R.ranking.filter(function (x) { return x.equipo === r.equipo; });
      p.push('En la coordinación de ' + esc(titulo(r.equipo)) + ' es ' + (grupo.indexOf(r) + 1) + '.º de ' + grupo.length + '.');
    }
    var mejorB = window.Modelo.BLOQUES.filter(function (b) { return r.bloques[b.id].score != null; }).sort(function (a, b) { return r.bloques[b.id].score - r.bloques[a.id].score; })[0];
    var cifras = '<div class="indicadores">' +
      '<div><span>Puntaje</span><b class="t-' + sem(r.total / 100) + '">' + fmt1.format(r.total) + ' puntos</b></div>' +
      '<div><span>Puesto</span><b>' + r.posicion + ' de ' + n + '</b></div>' +
      '<div><span>Venta del mes</span><b>' + usd(r.ventaTotal) + '</b></div>' +
      (mejorB ? '<div><span>Mejor bloque</span><b>' + esc(mejorB.nombre) + ', ' + pct(r.bloques[mejorB.id].score) + '</b></div>' : '') + '</div>';
    return '<h2>' + esc(nombre) + '</h2>' + p.map(function (x) { return '<p>' + x + '</p>'; }).join('') + cifras +
      '<div class="acciones acciones-lectura"><button type="button" class="btn btn-borde" data-detalle="' + esc(r.asesor) + '">Ver detalle completo</button></div>';
  }
  function pintarLectura() {
    var c = S.ctxLectura; if (!c) return;
    var orden = c.lista.slice().sort(function (a, b) { return b.total - a.total; });
    if (S.lectura !== 'EQUIPO' && !orden.some(function (r) { return r.asesor === S.lectura; })) S.lectura = 'EQUIPO';
    $('chipsLectura').innerHTML = '<button type="button" class="chip" data-lectura="EQUIPO" aria-pressed="' + (S.lectura === 'EQUIPO') + '">Equipo</button>' +
      orden.map(function (r) { return '<button type="button" class="chip" data-lectura="' + esc(r.asesor) + '" aria-pressed="' + (S.lectura === r.asesor) + '"><b>' + r.posicion + '</b>' + esc(corto(r.asesor)) + '</button>'; }).join('');
    var r = c.R.ranking.find(function (x) { return x.asesor === S.lectura; });
    $('narrativa').innerHTML = r ? lecturaAsesor(r, c.R, c.Rp) : lecturaEquipo(c.R, c.Rp, c.lista);
  }

  /* ---------- Posiciones con reordenamiento animado ---------- */
  function movHtml(r) {
    if (!r.posAnterior) return '<span class="mov nuevo" title="Sin posición el mes anterior">nuevo</span>';
    var d = r.posAnterior - r.posicion;
    if (d > 0) return '<span class="mov sube"><span aria-hidden="true">▲</span> ' + d + '<span class="sr"> puestos arriba</span></span>';
    if (d < 0) return '<span class="mov baja"><span aria-hidden="true">▼</span> ' + (-d) + '<span class="sr"> puestos abajo</span></span>';
    return '<span class="mov igual"><span aria-hidden="true">=</span><span class="sr">misma posición</span></span>';
  }
  function anchos(r, tope) { return window.Modelo.BLOQUES.map(function (b) { return Math.max(0, r.bloques[b.id].puntos || 0) / tope * 100; }); }
  function barraPts(r, tope, previos) {
    var w = anchos(r, tope);
    return '<span class="barra-pts" aria-hidden="true">' + window.Modelo.BLOQUES.map(function (b, i) {
      return '<i class="' + CLASE[b.id] + '" style="width:' + (previos ? previos[i] : 0).toFixed(2) + '%" data-w="' + w[i].toFixed(2) + '"></i>';
    }).join('') + '<span class="m100" style="left:' + (100 / tope * 100).toFixed(2) + '%"></span></span>';
  }
  function pintarLista(R, lista) {
    var ol = $('listaRanking');
    $('subPos').textContent = (S.grupo === 'TODOS' ? lista.length + ' asesores' : 'Coordinación ' + titulo(S.grupo) + ', ' + lista.length + ' asesores') +
      '. Pesos y promedios ' + rangoMeses(R.base) + (R.config.pesoModo === 'manual' ? ', pesos definidos por gerencia' : '') + '. Toca un asesor para ver su detalle.';
    $('leyenda').innerHTML = window.Modelo.BLOQUES.map(function (b) { return '<span><i class="' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</span>'; }).join('') + '<span>La raya marca 100</span>';
    if (!lista.length) { ol.innerHTML = '<li class="nota">No hay asesores para rankear con este filtro.</li>'; return; }
    var antes = {};
    ol.querySelectorAll('.fila').forEach(function (li) { antes[li.dataset.a] = li.getBoundingClientRect().top; });
    ol.innerHTML = lista.map(function (r) {
      var desc = window.Modelo.BLOQUES.map(function (b) { return b.nombre + ' ' + fmt1.format(r.bloques[b.id].puntos); }).join(', ');
      return '<li class="fila" data-pos="' + r.posicion + '" data-a="' + esc(r.asesor) + '"><button type="button" class="fila-btn" data-a="' + esc(r.asesor) + '">' +
        '<span class="pos">' + r.posicion + '</span>' + movHtml(r) +
        '<span class="quien"><b>' + esc(titulo(r.asesor)) + '</b><small>' + (r.equipo ? 'Coord. ' + esc(titulo(r.equipo)) + '. ' : '') + usd(r.ventaTotal) + '</small></span>' +
        barraPts(r, R.config.tope, S.anchos[r.asesor]) +
        '<span class="puntaje"><span class="pill ' + sem(r.total / 100) + '">' + fmt1.format(r.total) + '</span></span>' +
        '<span class="sr">Puntos por bloque: ' + esc(desc) + '. Abrir detalle.</span></button></li>';
    }).join('');
    /* FLIP: cada fila parte de donde estaba y se desliza a su nueva posición */
    if (!reducido && ol.animate) {
      ol.querySelectorAll('.fila').forEach(function (li) {
        var y0 = antes[li.dataset.a];
        if (y0 == null) return;
        var dy = y0 - li.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) li.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' });
      });
    }
    lista.forEach(function (r) { S.anchos[r.asesor] = anchos(r, R.config.tope); });
    animarAnchos(ol);
  }

  function pintarReparto(R) {
    var total = 0; window.Modelo.BLOQUES.forEach(function (b) { total += R.pesos[b.id] || 0; });
    var datos = window.Modelo.BLOQUES.map(function (b) { return total ? (R.pesos[b.id] || 0) / total * 100 : 0; });
    grafico('gReparto', {
      type: 'doughnut',
      data: { labels: window.Modelo.BLOQUES.map(function (b) { return b.nombre; }),
        datasets: [{ data: datos, backgroundColor: window.Modelo.BLOQUES.map(function (b) { return css(VAR_COLOR[b.id]); }), borderColor: '#fff', borderWidth: 2 }] },
      options: { cutout: '62%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + fmt1.format(c.raw) + ' puntos'; } } } } }
    });
    $('subReparto').textContent = R.config.pesoModo === 'manual' ? 'Pesos definidos por gerencia. Otras líneas se reparte en partes iguales entre las líneas de cada asesor.' : 'Peso de cada bloque según el promedio mensual de facturación.';
    $('repartoLista').innerHTML = window.Modelo.BLOQUES.map(function (b, i) {
      var extra = b.id === 'resto' ? ' (' + R.lineasResto.length + ' líneas)' : '';
      return '<li><i class="' + CLASE[b.id] + '"></i><span>' + esc(b.nombre + extra) + '</span><b>' + fmt1.format(datos[i]) + '</b></li>';
    }).join('');
  }

  function pintarCumplBloques(R, lista) {
    $('cumplBloques').innerHTML = window.Modelo.BLOQUES.map(function (b) {
      var con = lista.filter(function (r) { return r.bloques[b.id].score != null; });
      if (!con.length) return '<li><div class="fila-cb"><span><i class="' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</span><span>sin metas</span></div></li>';
      var v = prom(con, function (r) { return r.bloques[b.id].score; });
      return '<li><div class="fila-cb"><span><i class="' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</span><span class="t-' + sem(v) + '">' + pct(v) + '</span></div>' +
        '<div class="barrita"><span class="' + sem(v) + '" data-w="' + Math.min(100, v * 100).toFixed(1) + '"></span></div></li>';
    }).join('');
    animarAnchos($('cumplBloques'));
  }

  /* ---------- Por bloque ---------- */
  function agrupar(lista, clave) {
    var grupos = {}, orden = [];
    lista.forEach(function (r) { var g = r.equipo || 'SIN GRUPO'; if (!grupos[g]) { grupos[g] = []; orden.push(g); } grupos[g].push(r); });
    orden.forEach(function (g) { grupos[g].sort(function (a, b) { return clave(b) - clave(a); }); });
    return { grupos: grupos, orden: orden };
  }
  function celdaAct(real, meta) {
    if (!(meta > 0)) return '<td class="bl">sin meta</td>';
    var c = real / meta, falta = Math.max(0, meta - real);
    return '<td class="bl"><span class="pill ' + sem(c) + '">' + pct(c) + '</span><small class="rotulo">' + fmt0.format(real) + ' de ' + fmt0.format(meta) + (falta > 0 ? ', falta ' + fmt0.format(falta) : '') + '</small></td>';
  }
  function celdaKg(real, meta) {
    if (!(meta > 0)) return '<td class="bl">sin meta</td>';
    var c = real / meta;
    return '<td class="bl"><span class="pill ' + sem(c) + '">' + pct(c) + '</span><small class="rotulo">' + fmt0.format(real) + ' de ' + fmt0.format(meta) + ' kg</small></td>';
  }
  function ind(r, b, id) { return r.bloques[b].indicadores.find(function (x) { return x.id === id; }); }
  function sumaInd(l, b, id) {
    var real = 0, meta = 0;
    l.forEach(function (r) { var i = ind(r, b, id); if (i) { real += i.real; meta += i.meta; } });
    return { real: real, meta: meta };
  }

  function pintarBloque(R, lista) {
    document.querySelectorAll('#selBloque .chip').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.b === S.bloque); });
    var b = S.bloque, nombre = window.Modelo.BLOQUES.find(function (x) { return x.id === b; }).nombre;
    var conBloque = lista.filter(function (r) { return r.bloques[b].score != null; });
    var orden = conBloque.slice().sort(function (x, y) { return y.bloques[b].score - x.bloques[b].score; });
    var labels = orden.map(function (r) { return corto(r.asesor); });
    var ds = [];
    if (b === 'resto') {
      ds.push({ label: 'Cumplimiento promedio de sus líneas', data: orden.map(function (r) { return r.bloques.resto.score * 100; }), backgroundColor: css('--azul'), borderRadius: 4 });
      $('t-gb').textContent = 'Otras líneas: cumplimiento contra el promedio propio';
      $('sub-gb').textContent = 'Venta del mes en cada línea asignada dividida entre el promedio ' + rangoMeses(R.base) + '. La línea punteada marca 100 %.';
    } else {
      ds.push({ label: 'Rolling en kilos', data: orden.map(function (r) { var i = ind(r, b, 'rolling'); return i ? Math.min(i.cumpl, 1.5) * 100 : null; }), backgroundColor: css('--azul'), borderRadius: 4 });
      ds.push({ label: 'Activación', data: orden.map(function (r) {
        var acts = r.bloques[b].indicadores.filter(function (i) { return i.id !== 'rolling'; });
        return acts.length ? Math.min(prom(acts, function (i) { return i.cumpl; }), 1.5) * 100 : null;
      }), backgroundColor: css('--rojo'), borderRadius: 4 });
      $('t-gb').textContent = nombre + ': Rolling en kilos y activación por asesor';
      $('sub-gb').textContent = 'Cumplimiento contra las metas del Rolling' + (b === 'nestle' ? '; la activación es el promedio de las subcategorías' : '') + '. La línea punteada marca 100 %.';
    }
    grafico('gBloque', {
      type: 'bar', data: { labels: labels, datasets: ds },
      options: { plugins: { lineaCien: { valor: 100 }, legend: { position: 'top', align: 'end' },
        tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + fmt0.format(c.raw) + ' %'; } } } },
        scales: { y: { beginAtZero: true, suggestedMax: 120, ticks: { callback: function (v) { return v + ' %'; } }, grid: { color: css('--g-linea') } }, x: { grid: { display: false } } } }
    });

    var ag = agrupar(conBloque, function (r) { return r.bloques[b].score; });
    var t = $('tablaBloque'), cab, filas = '', subs = cfgActual().subcategoriasClave;
    var fila, total;
    if (b === 'nestle') {
      $('t-tb').textContent = 'Nestlé por asesor y coordinación';
      $('sub-tb').textContent = 'Cada celda muestra el cumplimiento y debajo activados de la meta, con lo que falta. En coordinaciones y total la falta es la del equipo.';
      cab = '<tr><th>Asesor</th><th class="bl">Rolling kg</th>' + subs.map(function (s) { return '<th class="bl">' + esc(titulo(s)) + '</th>'; }).join('') + '<th class="bl">Otras marcas</th><th class="bl">Puntos</th></tr>';
      fila = function (l, etiqueta, clase) {
        var k = sumaInd(l, 'nestle', 'rolling');
        return '<tr class="' + (clase || '') + '"><td>' + etiqueta + '</td>' + celdaKg(k.real, k.meta) +
          subs.concat(['RESTO']).map(function (s) { var a = sumaInd(l, 'nestle', 'act-' + s); return celdaAct(a.real, a.meta); }).join('') +
          '<td class="bl">' + fmt1.format(prom(l, function (r) { return r.bloques.nestle.puntos; })) + (l.length > 1 ? '<small class="rotulo">promedio</small>' : '') + '</td></tr>';
      };
    } else if (b === 'resto') {
      $('t-tb').textContent = 'Otras líneas por asesor y coordinación';
      $('sub-tb').textContent = 'Cada asesor se compara con su propio promedio en cada línea asignada; el bloque se reparte en partes iguales entre esas líneas.';
      cab = '<tr><th>Asesor</th><th class="bl">Líneas asignadas</th><th>Venta del mes</th><th>Promedio base</th><th class="bl">Cumplimiento</th><th>Líneas en verde</th><th>Líneas en rojo</th><th class="bl">Puntos</th></tr>';
      fila = function (l, etiqueta, clase) {
        var lin = [], v = 0, pr = 0;
        l.forEach(function (r) { r.bloques.resto.lineas.forEach(function (x) { lin.push(x); v += x.real; pr += x.promedio; }); });
        var sc = prom(l, function (r) { return r.bloques.resto.score; });
        return '<tr class="' + (clase || '') + '"><td>' + etiqueta + '</td><td class="bl">' + lin.length + '</td><td>' + usd(v) + '</td><td>' + usd(pr) + '</td>' +
          '<td class="bl"><span class="pill ' + sem(sc) + '">' + pct(sc) + '</span></td><td>' + lin.filter(function (x) { return x.cumpl >= 1; }).length + '</td><td>' + lin.filter(function (x) { return x.cumpl < 0.7; }).length + '</td>' +
          '<td class="bl">' + fmt1.format(prom(l, function (r) { return r.bloques.resto.puntos; })) + (l.length > 1 ? '<small class="rotulo">promedio</small>' : '') + '</td></tr>';
      };
    } else {
      $('t-tb').textContent = nombre + ' por asesor y coordinación';
      $('sub-tb').textContent = 'Rolling en kilos y clientes activados contra las metas del Rolling. En coordinaciones y total la falta es la del equipo.';
      cab = '<tr><th>Asesor</th><th class="bl">Rolling kg</th><th class="bl">Activación</th><th class="bl">Puntos</th></tr>';
      fila = function (l, etiqueta, clase) {
        var k = sumaInd(l, b, 'rolling'), a = sumaInd(l, b, 'activacion');
        return '<tr class="' + (clase || '') + '"><td>' + etiqueta + '</td>' + celdaKg(k.real, k.meta) + celdaAct(a.real, a.meta) +
          '<td class="bl">' + fmt1.format(prom(l, function (r) { return r.bloques[b].puntos; })) + (l.length > 1 ? '<small class="rotulo">promedio</small>' : '') + '</td></tr>';
      };
    }
    ag.orden.forEach(function (g) {
      filas += fila(ag.grupos[g], 'Coordinación ' + esc(titulo(g)), 'grupo');
      ag.grupos[g].forEach(function (r) { filas += fila([r], esc(titulo(r.asesor))); });
    });
    total = conBloque.length ? fila(conBloque, 'Total', 'granTotal') : '';
    t.innerHTML = '<thead>' + cab + '</thead><tbody>' + (filas || '<tr><td colspan="9">Sin asesores con metas en este bloque.</td></tr>') + total + '</tbody>';
    var dr = $('desgloseResto');
    dr.hidden = b !== 'resto';
    if (b === 'resto') pintarDesgloseResto(R, conBloque);
  }

  /* ---------- Desglose de otras líneas por marca ---------- */
  function lineasAgregadas(asesores) {
    var m = {};
    asesores.forEach(function (r) {
      var n = r.bloques.resto.lineas.length;
      r.bloques.resto.lineas.forEach(function (l) {
        var x = m[l.unidad] || (m[l.unidad] = { unidad: l.unidad, real: 0, promedio: 0, asesores: 0, verdes: 0, rojas: 0, puntos: 0, perdidos: 0 });
        var vale = n ? r.bloques.resto.pesoAplicado / n : 0;
        x.real += l.real; x.promedio += l.promedio; x.asesores++;
        if (l.cumpl >= 1) x.verdes++; if (l.cumpl < 0.7) x.rojas++;
        x.puntos += vale * l.cumplTope; x.perdidos += vale * Math.max(0, 1 - l.cumplTope);
      });
    });
    return Object.keys(m).map(function (k) { var x = m[k]; x.cumpl = x.promedio > 0 ? x.real / x.promedio : null; return x; })
      .sort(function (a, b) { return b.promedio - a.promedio; });
  }
  function pintarDesgloseResto(R, conBloque) {
    var cont = $('desgloseResto');
    if (S.restoAsesor !== 'TODOS' && !conBloque.some(function (r) { return r.asesor === S.restoAsesor; })) S.restoAsesor = 'TODOS';
    var uno = conBloque.find(function (r) { return r.asesor === S.restoAsesor; });
    var lineas = lineasAgregadas(uno ? [uno] : conBloque);
    var TOPE = 20, enGraf = lineas.slice(0, TOPE);
    var tot = lineas.reduce(function (t, x) { t.real += x.real; t.prom += x.promedio; return t; }, { real: 0, prom: 0 });
    var verdes = lineas.filter(function (x) { return x.cumpl >= 1; }).length, rojas = lineas.filter(function (x) { return x.cumpl < 0.7; }).length;
    var quien = uno ? titulo(uno.asesor) : (S.grupo === 'TODOS' ? 'toda la fuerza de ventas' : 'la coordinación ' + titulo(S.grupo));
    var opciones = '<option value="TODOS">Toda la fuerza de ventas' + (S.grupo === 'TODOS' ? '' : ' de la coordinación') + '</option>' +
      conBloque.slice().sort(function (a, b) { return a.posicion - b.posicion; }).map(function (r) { return '<option value="' + esc(r.asesor) + '"' + (r === uno ? ' selected' : '') + '>' + r.posicion + '. ' + esc(titulo(r.asesor)) + '</option>'; }).join('');
    var alto = Math.max(320, enGraf.length * 30 + 70);
    cont.innerHTML =
      '<article class="tarjeta c12"><div class="t-cab"><div><h2>Desglose de otras líneas por marca</h2><p class="sub">Líneas asignadas de ' + esc(quien) + ' en ' + mesMin(R.periodo) + ': venta del mes contra el promedio ' + rangoMeses(R.base) + '. El puntaje promedia el cumplimiento de cada línea con tope de 120 %, así que puede diferir del cumplimiento en dólares, donde pesan más las líneas grandes.</p></div>' +
      '<div class="campo"><label for="selRestoAsesor">Ver</label><select id="selRestoAsesor">' + opciones + '</select></div></div>' +
      '<div class="cifras"><div><b>' + lineas.length + '</b><span>líneas asignadas</span></div><div><b>' + usd(tot.real) + '</b><span>venta del mes</span></div><div><b>' + usd(tot.prom) + '</b><span>promedio base</span></div>' +
      '<div><b class="t-' + sem(tot.prom ? tot.real / tot.prom : null) + '">' + pct(tot.prom ? tot.real / tot.prom : null) + '</b><span>cumplimiento en dólares</span></div><div><b>' + verdes + ' / ' + rojas + '</b><span>líneas en verde / en rojo</span></div></div></article>' +
      '<article class="tarjeta c7"><h2>Venta del mes contra promedio por línea</h2><p class="sub">' + (lineas.length > TOPE ? 'Las ' + TOPE + ' líneas con mayor promedio; la tabla trae las ' + lineas.length + '.' : 'Todas las líneas asignadas.') + '</p><div class="grafico" style="height:' + alto + 'px"><canvas id="gLineasVenta" role="img" aria-label="Venta del mes contra promedio por línea"></canvas></div></article>' +
      '<article class="tarjeta c5"><h2>Cumplimiento por línea</h2><p class="sub">Venta del mes ÷ promedio. Verde desde 100 %, ámbar desde 70 %. La línea punteada marca 100 %.</p><div class="grafico" style="height:' + alto + 'px"><canvas id="gLineasCumpl" role="img" aria-label="Cumplimiento por línea"></canvas></div></article>' +
      '<article class="tarjeta c12"><h2>Detalle por línea</h2><p class="sub">' + (uno ? 'Cada línea vale ' + fmt1.format(uno.bloques.resto.pesoAplicado / (uno.bloques.resto.lineas.length || 1)) + ' puntos para ' + esc(titulo(uno.asesor)) + '.' : 'Suma de los asesores que tienen la línea asignada. Los puntos son la suma de lo que cada línea aporta a sus asesores.') + '</p>' +
      '<div class="tw alto-max"><table><thead><tr><th class="izq">Línea</th>' + (uno ? '' : '<th>Asesores</th>') + '<th>Venta del mes</th><th>Promedio base</th><th>Diferencia</th><th>Cumplimiento</th>' + (uno ? '' : '<th>En verde</th><th>En rojo</th>') + '<th>Puntos ganados</th><th>Puntos por recuperar</th></tr></thead><tbody>' +
      lineas.map(function (x) {
        var dif = x.real - x.promedio;
        return '<tr><td class="izq"><b>' + esc(titulo(x.unidad)) + '</b></td>' + (uno ? '' : '<td>' + x.asesores + '</td>') + '<td>' + usd(x.real) + '</td><td>' + usd(x.promedio) + '</td><td class="t-' + (dif >= 0 ? 'ok' : 'mal') + '">' + (dif >= 0 ? '+' : '−') + usd(Math.abs(dif)) + '</td>' +
          '<td><span class="pill ' + sem(x.cumpl) + '">' + pct(x.cumpl) + '</span></td>' + (uno ? '' : '<td>' + x.verdes + '</td><td>' + x.rojas + '</td>') + '<td>' + fmt1.format(x.puntos) + '</td><td>' + fmt1.format(x.perdidos) + '</td></tr>';
      }).join('') + '</tbody></table></div></article>';
    var etiquetas = enGraf.map(function (x) { return titulo(x.unidad); });
    var ejes = { y: { grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } } };
    grafico('gLineasVenta', {
      type: 'bar',
      data: { labels: etiquetas, datasets: [
        { label: 'Promedio base', data: enGraf.map(function (x) { return x.promedio; }), backgroundColor: css('--s-resto'), borderRadius: 3 },
        { label: 'Venta del mes', data: enGraf.map(function (x) { return x.real; }), backgroundColor: css('--azul'), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { legend: { position: 'top', align: 'end' },
        tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + usd(c.raw); }, afterBody: function (it) { var x = enGraf[it[0].dataIndex]; return 'Cumplimiento: ' + pct(x.cumpl); } } } },
        scales: Object.assign({ x: { beginAtZero: true, grid: { color: css('--g-linea') }, ticks: { callback: function (v) { return v >= 1000 ? fmt0.format(v / 1000) + ' mil' : fmt0.format(v); } } } }, ejes) }
    });
    var colorSem = function (c) { return css(c >= 1 ? '--verde-v' : (c >= 0.7 ? '--ambar-v' : '--malo-v')); };
    grafico('gLineasCumpl', {
      type: 'bar',
      data: { labels: etiquetas, datasets: [{ label: 'Cumplimiento', data: enGraf.map(function (x) { return x.cumpl == null ? null : Math.min(x.cumpl, 2) * 100; }), backgroundColor: enGraf.map(function (x) { return colorSem(x.cumpl); }), borderRadius: 3 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, lineaCien: { valor: 100, horizontal: true },
        tooltip: { callbacks: { label: function (c) { return pct(enGraf[c.dataIndex].cumpl) + (enGraf[c.dataIndex].cumpl > 2 ? ' (barra cortada en 200 %)' : ''); } } } },
        scales: Object.assign({ x: { beginAtZero: true, suggestedMax: 140, grid: { color: css('--g-linea') }, ticks: { stepSize: 50, maxRotation: 0, callback: function (v) { return v + ' %'; } } } }, ejes) }
    });
  }

  /* ---------- Grupos ---------- */
  function dona(valor, tam) {
    var r = (tam - 12) / 2, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, valor / 100));
    var color = css(f >= 1 ? '--verde-v' : (valor >= 70 ? '--ambar-v' : '--malo-v'));
    return '<svg class="dona" width="' + tam + '" height="' + tam + '" viewBox="0 0 ' + tam + ' ' + tam + '" role="img" aria-label="' + fmt1.format(valor) + ' puntos">' +
      '<circle class="pista" cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke-width="10"/>' +
      '<circle class="arco" cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + c.toFixed(1) + '" data-off="' + (c * (1 - f)).toFixed(1) + '" transform="rotate(-90 ' + tam / 2 + ' ' + tam / 2 + ')"/>' +
      '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="' + Math.round(tam / 4.4) + '">' + fmt1.format(valor) + '</text></svg>';
  }
  function animarDonas(raiz) {
    var els = raiz.querySelectorAll('.arco[data-off]');
    requestAnimationFrame(function () { requestAnimationFrame(function () { els.forEach(function (e) { e.setAttribute('stroke-dashoffset', e.dataset.off); }); }); });
  }
  function pintarGrupos(R) {
    var cont = $('gruposTarjetas');
    var eqs = R.equipos.filter(function (e) { return S.grupo === 'TODOS' || e.supervisor === S.grupo; });
    if (!eqs.length) { cont.innerHTML = '<article class="tarjeta c12"><h2>Sin coordinaciones</h2><p class="sub">El Rolling cargado no trae filas de subtotal por coordinación.</p></article>'; return; }
    var html = '<article class="tarjeta c12"><h2>Puntos promedio por bloque y coordinación</h2><p class="sub">Promedio de los asesores de cada coordinación, según los subtotales del archivo de Rolling.</p><div class="grafico bajo"><canvas id="gGrupos" role="img" aria-label="Puntos promedio por bloque y coordinación"></canvas></div></article>';
    html += eqs.map(function (e) {
      var miembros = R.ranking.filter(function (r) { return r.equipo === e.supervisor; });
      return '<article class="tarjeta c6"><div class="sup-cab">' + dona(e.promedio, 96) + '<div><p class="nom">' + esc(titulo(e.supervisor)) + '</p>' +
        '<p class="cifra">' + miembros.length + ' asesores. Venta ' + usd(e.venta) + '.<br>Puntaje promedio de la coordinación en ' + mesMin(R.periodo) + '.</p></div></div>' +
        '<ul class="equipo">' + miembros.map(function (r) {
          return '<li' + (r.total < 70 ? ' class="bajo"' : '') + '><button type="button" data-a="' + esc(r.asesor) + '"><i class="punto" style="background:' + css(r.total >= 100 ? '--verde-v' : (r.total >= 70 ? '--ambar-v' : '--malo-v')) + '"></i>' +
            '<span class="quien">' + esc(titulo(r.asesor)) + '</span><span class="par">puesto ' + r.posicion + '</span><span class="pill ' + sem(r.total / 100) + '">' + fmt1.format(r.total) + '</span></button></li>';
        }).join('') + '</ul></article>';
    }).join('');
    cont.innerHTML = html;
    animarDonas(cont);
    grafico('gGrupos', {
      type: 'bar',
      data: { labels: eqs.map(function (e) { return titulo(e.supervisor); }),
        datasets: window.Modelo.BLOQUES.map(function (b) {
          return { label: b.nombre, backgroundColor: css(VAR_COLOR[b.id]), data: eqs.map(function (e) {
            var m = R.ranking.filter(function (r) { return r.equipo === e.supervisor; });
            return prom(m, function (r) { return r.bloques[b.id].puntos; });
          }) };
        }) },
      options: { indexAxis: 'y', plugins: { lineaCien: { valor: 100, horizontal: true }, legend: { position: 'top', align: 'end' },
        tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + fmt1.format(c.raw) + ' puntos'; } } } },
        scales: { x: { stacked: true, max: R.config.tope, grid: { color: css('--g-linea') } }, y: { stacked: true, grid: { display: false } } } }
    });
  }

  /* ---------- Fotos de los asesores ---------- */
  function iniciales(n) { return titulo(n).split(' ').filter(Boolean).slice(0, 2).map(function (x) { return x.charAt(0); }).join(''); }
  function avatar(asesor, clase) {
    var f = S.datos.fotos && S.datos.fotos[asesor];
    return f ? '<img class="avatar ' + (clase || '') + '" src="' + f + '" alt="Foto de ' + esc(titulo(asesor)) + '">'
      : '<span class="avatar ini ' + (clase || '') + '" aria-hidden="true">' + esc(iniciales(asesor)) + '</span>';
  }
  /* Recorta la foto al cuadrado del centro y la reduce a 320 px para que pese poco al publicarla */
  function procesarFoto(file) {
    return new Promise(function (ok, mal) {
      if (!file || !/^image\//.test(file.type)) { mal(new Error('El archivo no es una imagen (JPG, PNG o WebP).')); return; }
      if (file.size > 15 * 1024 * 1024) { mal(new Error('La imagen pesa más de 15 MB.')); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var lado = Math.min(img.naturalWidth, img.naturalHeight), t = 320, cv = document.createElement('canvas');
        cv.width = t; cv.height = t;
        var cx = cv.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, t, t);
        URL.revokeObjectURL(url);
        ok(cv.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen.')); };
      img.src = url;
    });
  }
  function asesoresConFoto() {
    var R = S.datos.historico ? calc(S.mes || periodos()[periodos().length - 1]) : null;
    if (!R) return [];
    return R.ranking.map(function (r) { return { asesor: r.asesor, detalle: 'Puesto ' + r.posicion + (r.equipo ? ', coordinación ' + titulo(r.equipo) : '') }; })
      .concat(R.control.map(function (c) { return { asesor: c.asesor, detalle: 'Control especial' }; }));
  }
  function pintarFotos() {
    var cont = $('fotosLista'), l = asesoresConFoto();
    if (!l.length) { cont.innerHTML = '<p class="nota">Carga primero el histórico y el Rolling para ver la lista de asesores.</p>'; return; }
    var con = l.filter(function (x) { return S.datos.fotos[x.asesor]; }).length;
    $('fotosResumen').textContent = con + ' de ' + l.length + ' asesores tienen foto.';
    cont.innerHTML = l.map(function (x) {
      var tiene = !!S.datos.fotos[x.asesor], id = 'foto-' + x.asesor.replace(/[^A-Z0-9]/gi, '-');
      return '<li class="foto-item">' + avatar(x.asesor, 'mediano') + '<div class="foto-datos"><b>' + esc(titulo(x.asesor)) + '</b><small>' + esc(x.detalle) + '</small></div>' +
        '<div class="foto-acc"><input class="sr" type="file" id="' + id + '" accept="image/*" data-foto="' + esc(x.asesor) + '">' +
        '<label class="btn btn-borde" for="' + id + '">' + (tiene ? 'Cambiar foto' : 'Cargar foto') + '<span class="sr"> de ' + esc(titulo(x.asesor)) + '</span></label>' +
        (tiene ? '<button type="button" class="btn btn-texto" data-quitar="' + esc(x.asesor) + '">Quitar</button>' : '') + '</div></li>';
    }).join('');
  }

  /* ---------- MVP Venejugos y coordinaciones ---------- */
  var TROFEO = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M18 4V2H6v2H2v3a5 5 0 0 0 4.4 5 6 6 0 0 0 4.6 3.9V19H7v3h10v-3h-4v-3.1a6 6 0 0 0 4.6-3.9A5 5 0 0 0 22 7V4h-4zM4 7V6h2v3.8A3 3 0 0 1 4 7zm16 0a3 3 0 0 1-2 2.8V6h2v1z"/></svg>';
  function pintarMvp(R, Rp, lista) {
    var cont = $('mvpContenido');
    if (!R.ranking.length) { cont.innerHTML = '<article class="tarjeta c12"><h2>Sin asesores para premiar</h2><p class="sub">Revisa que el Rolling tenga asesores y que el mes tenga ventas.</p></article>'; return; }
    var mvp = R.ranking[0], seg = R.ranking[1], ant = Rp ? Rp.ranking.find(function (x) { return x.asesor === mvp.asesor; }) : null;
    var mv = ant ? (ant.posicion > 1 ? 'Subió desde el puesto ' + ant.posicion + ' de ' + mesMin(Rp.periodo) + '.' : 'Repite el primer lugar de ' + mesMin(Rp.periodo) + '.') : '';
    var barras = window.Modelo.BLOQUES.map(function (b) {
      var bl = mvp.bloques[b.id];
      if (bl.score == null) return '';
      return '<li><div class="fila-cb"><span><i class="' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</span><span>' + fmt1.format(bl.puntos) + ' de ' + fmt1.format(bl.pesoAplicado) + '</span></div>' +
        '<div class="barrita"><span class="' + sem(bl.score) + '" data-w="' + Math.min(100, bl.score * 100).toFixed(1) + '"></span></div></li>';
    }).join('');
    var html = '<article class="tarjeta mvp c7"><div class="mvp-cab"><span class="mvp-sello">' + TROFEO + 'MVP Venejugos</span><span class="mvp-mes">' + esc(nombreMes(R.periodo)) + '</span></div>' +
      '<div class="mvp-cuerpo"><div class="mvp-foto">' + avatar(mvp.asesor, 'grande') +
      (S.datos.fotos[mvp.asesor] ? '' : '<a class="mvp-cargar" href="#fotos">Cargar foto</a>') + '</div>' +
      '<div class="mvp-datos"><h2>' + esc(titulo(mvp.asesor)) + '</h2><p class="sub">' + (mvp.equipo ? 'Coordinación ' + esc(titulo(mvp.equipo)) + '. ' : '') + mv + '</p>' +
      '<div class="mvp-cifras"><div><b>' + fmt1.format(mvp.total) + '</b><span>puntos</span></div><div><b>' + (seg ? '+' + fmt1.format(mvp.total - seg.total) : '') + '</b><span>' + (seg ? 'sobre ' + esc(corto(seg.asesor)) : '') + '</span></div><div><b>' + usd(mvp.ventaTotal) + '</b><span>venta del mes</span></div></div></div></div>' +
      '<ul class="cumpl-bloques">' + barras + '</ul>' +
      '<div class="acciones"><button type="button" class="btn btn-borde" data-detalle="' + esc(mvp.asesor) + '">Ver detalle del MVP</button></div></article>';

    /* Coordinación del mes */
    var eqs = R.equipos.map(function (e) {
      var m = R.ranking.filter(function (r) { return r.equipo === e.supervisor; });
      var n = { ok: 0, med: 0, mal: 0 }; m.forEach(function (r) { n[sem(r.total / 100)]++; });
      return { e: e, m: m, n: n };
    });
    if (eqs.length) {
      var top = eqs[0], seg2 = eqs[1];
      html += '<article class="tarjeta coord-mes c5"><p class="rot">Coordinación del mes</p><div class="sup-cab">' + dona(top.e.promedio, 104) +
        '<div><p class="nom">' + esc(titulo(top.e.supervisor)) + '</p><p class="cifra">Puntaje promedio de sus ' + top.m.length + ' asesores' + (seg2 ? ', ' + fmt1.format(top.e.promedio - seg2.e.promedio) + ' sobre ' + esc(titulo(seg2.e.supervisor)) : '') + '. Venta ' + usd(top.e.venta) + '.</p></div></div>' +
        '<ul class="equipo">' + top.m.map(function (r) {
          return '<li><button type="button" data-a="' + esc(r.asesor) + '">' + avatar(r.asesor, 'mini') + '<span class="quien">' + esc(titulo(r.asesor)) + '</span><span class="par">puesto ' + r.posicion + '</span><span class="pill ' + sem(r.total / 100) + '">' + fmt1.format(r.total) + '</span></button></li>';
        }).join('') + '</ul></article>';
      html += '<article class="tarjeta c12"><h2>Ranking de coordinaciones</h2><p class="sub">Ordenadas por el puntaje promedio de sus asesores en ' + mesMin(R.periodo) + '.</p><div class="tw"><table><thead><tr><th>Puesto</th><th class="izq">Coordinación</th><th>Puntaje promedio</th><th>Asesores</th><th>Verde</th><th>Ámbar</th><th>Rojo</th><th>Venta</th><th class="izq">Mejor asesor</th></tr></thead><tbody>' +
        eqs.map(function (x, i) {
          var mejor = x.m[0];
          return '<tr' + (i === 0 ? ' class="destacada"' : '') + '><td>' + (i + 1) + '</td><td class="izq"><b>' + esc(titulo(x.e.supervisor)) + '</b></td><td><span class="pill ' + sem(x.e.promedio / 100) + '">' + fmt1.format(x.e.promedio) + '</span></td><td>' + x.m.length + '</td><td>' + x.n.ok + '</td><td>' + x.n.med + '</td><td>' + x.n.mal + '</td><td>' + usd(x.e.venta) + '</td><td class="izq">' + (mejor ? esc(titulo(mejor.asesor)) + ' (' + fmt1.format(mejor.total) + ')' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div></article>';
    }

    /* Ranking general de vendedores */
    html += '<article class="tarjeta c12"><h2>Ranking general de vendedores</h2><p class="sub">' + (S.grupo === 'TODOS' ? 'Toda la fuerza de ventas' : 'Coordinación ' + esc(titulo(S.grupo))) + ', ' + lista.length + ' asesores. Toca un asesor para ver su detalle.</p>' +
      '<div class="tw"><table class="tabla-vend"><thead><tr><th>Puesto</th><th class="izq">Asesor</th><th class="izq">Coordinación</th><th>Nestlé</th><th>PepsiCo</th><th>San Domingo</th><th>Otras líneas</th><th>Total</th></tr></thead><tbody>' +
      lista.map(function (r) {
        var b = r.bloques, c = function (x) { return x.score == null ? '<td>no aplica</td>' : '<td>' + fmt1.format(x.puntos) + '<small class="rotulo">' + pct(x.score) + '</small></td>'; };
        return '<tr' + (r.posicion === 1 ? ' class="destacada"' : '') + '><td><b>' + r.posicion + '</b></td><td class="izq"><button type="button" class="vend" data-detalle="' + esc(r.asesor) + '">' + avatar(r.asesor, 'mini') + '<span>' + esc(titulo(r.asesor)) + (r.posicion === 1 ? '<span class="etiqueta">MVP</span>' : '') + '</span></button></td>' +
          '<td class="izq">' + esc(r.equipo ? titulo(r.equipo) : 'Sin coordinación') + '</td>' + c(b.nestle) + c(b.pepsico) + c(b.sanDomingo) + c(b.resto) + '<td><span class="pill ' + sem(r.total / 100) + '">' + fmt1.format(r.total) + '</span></td></tr>';
      }).join('') + '</tbody></table></div></article>';
    cont.innerHTML = html;
    animarAnchos(cont); animarDonas(cont);
  }

  /* ---------- Control especial ---------- */
  function ventasMensuales(asesor) {
    var h = S.datos.historico, n = window.Modelo.norm(asesor), iA = h.asesores.map(window.Modelo.norm).indexOf(n), out = h.periodos.map(function () { return 0; });
    if (iA < 0) return out;
    h.ventas.forEach(function (v) { if (v[1] === iA) out[v[0]] += v[3]; });
    return out;
  }
  function pintarControl(R) {
    var cont = $('controlTarjetas');
    if (!R.control.length) { cont.innerHTML = '<article class="tarjeta c12"><h2>Sin casos especiales</h2><p class="sub">Se agregan en Modelo y pesos del panel administrativo.</p></article>'; return; }
    cont.innerHTML = R.control.map(function (c, k) {
      if (!c.presente) return '<article class="tarjeta especial c12"><h2>' + esc(titulo(c.asesor)) + '</h2><p class="sub">Sin ventas en ' + mesMin(R.periodo) + ' ni en los meses base. Revisa que el nombre coincida con la columna ASESOR ACTUAL del histórico.</p></article>';
      var varc = c.promedio > 0 ? c.venta / c.promedio : null, part = R.ventaEmpresa > 0 ? c.venta / R.ventaEmpresa : 0;
      var filas = c.porUnidad.slice(0, 10).map(function (u) {
        var cu = u.promedio > 0 ? u.venta / u.promedio : null;
        return '<tr><td>' + esc(titulo(u.unidad)) + '</td><td>' + usd(u.venta) + '</td><td>' + usd(u.promedio) + '</td><td>' + (cu == null ? '<span class="pill ok">nueva</span>' : '<span class="pill ' + sem(cu) + '">' + pct(cu) + '</span>') + '</td><td>' + fmt0.format(u.kg) + '</td><td>' + fmt0.format(u.activaciones) + '</td></tr>';
      }).join('');
      return '<article class="tarjeta especial c12"><h2>' + esc(titulo(c.asesor)) + '<span class="etiqueta">fuera del ranking</span></h2>' +
        '<p class="sub">Condiciones comerciales especiales. Se audita aquí y no ocupa posición.</p>' +
        '<div class="cifras"><div><b>' + usd(c.venta) + '</b><span>Venta de ' + mesMin(R.periodo) + '</span></div><div><b>' + usd(c.promedio) + '</b><span>Promedio mensual ' + rangoMeses(R.base) + '</span></div>' +
        '<div><b class="t-' + sem(varc) + '">' + (varc == null ? 'sin base' : pct(varc)) + '</b><span>Mes contra promedio</span></div><div><b>' + fmt1.format(part * 100) + ' %</b><span>De la venta de la empresa</span></div></div>' +
        '<div class="rej"><div class="c5"><h2>Venta mensual</h2><p class="sub">Todos los meses del histórico.</p><div class="grafico linea"><canvas id="gEsp' + k + '" role="img" aria-label="Venta mensual de ' + esc(titulo(c.asesor)) + '"></canvas></div></div>' +
        '<div class="c7"><h2>Por unidad de negocio</h2><p class="sub">Las diez con más venta en el mes.</p><div class="tw"><table><thead><tr><th>Unidad</th><th>Venta mes</th><th>Promedio</th><th>Cumplimiento</th><th>Kg</th><th>Clientes</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
        (c.porUnidad.length > 10 ? '<p class="nota">Y ' + (c.porUnidad.length - 10) + ' unidades más con venta menor.</p>' : '') + '</div></div></article>';
    }).join('');
    R.control.forEach(function (c, k) {
      if (!c.presente) return;
      var serie = ventasMensuales(c.asesor), per = periodos();
      grafico('gEsp' + k, {
        type: 'line',
        data: { labels: per.map(function (p) { return MESES[(p % 100) - 1].slice(0, 3); }),
          datasets: [{ label: 'Venta', data: serie, borderColor: css('--azul'), backgroundColor: 'rgba(31,79,209,.12)', fill: true, tension: .3,
            pointBackgroundColor: per.map(function (p) { return p === R.periodo ? css('--rojo') : css('--azul'); }), pointRadius: per.map(function (p) { return p === R.periodo ? 6 : 3; }) }] },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (x) { return usd(x.raw); } } } },
          scales: { y: { ticks: { callback: function (v) { return fmt0.format(v / 1000) + ' mil'; } }, grid: { color: css('--g-linea') } }, x: { grid: { display: false } } } }
      });
    });
  }

  /* ---------- Detalle del asesor ---------- */
  function abrirDetalle(asesor) {
    var R = calc(S.mes), r = R && R.ranking.find(function (x) { return x.asesor === asesor; });
    if (!r) return;
    $('dlgTitulo').textContent = r.posicion + '. ' + titulo(r.asesor);
    var mv = '';
    if (r.posAnterior) { var d = r.posAnterior - r.posicion; mv = d > 0 ? 'Subió ' + d + ' desde el puesto ' + r.posAnterior + '.' : (d < 0 ? 'Bajó ' + (-d) + ' desde el puesto ' + r.posAnterior + '.' : 'Mantiene el puesto.'); }
    var html = '<div class="det-cab">' + dona(r.total, 104) + '<div><p class="grande">Puesto ' + r.posicion + '<small>de ' + R.ranking.length + '</small></p>' +
      '<p>' + fmt1.format(r.total) + ' puntos en ' + mesMin(R.periodo) + (r.equipo ? ', coordinación ' + esc(titulo(r.equipo)) : '') + '. ' + mv + '<br>Venta del mes ' + usd(r.ventaTotal) + '.</p></div></div>';
    html += '<section class="det-bloque"><h4>Evolución del puntaje<small>con las metas del Rolling cargado</small></h4><div class="grafico linea"><canvas id="gDet" role="img" aria-label="Puntaje por mes"></canvas></div></section>';
    window.Modelo.BLOQUES.forEach(function (b) {
      var bl = r.bloques[b.id];
      html += '<section class="det-bloque"><h4><span><i class="punto ' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</span><small>' +
        (bl.score == null ? 'no aplica' : fmt1.format(bl.puntos) + ' de ' + fmt1.format(bl.pesoAplicado) + ' puntos, ' + pct(bl.score)) + '</small></h4>';
      if (b.id === 'resto') {
        html += !bl.lineas.length ? '<p class="nota">Sin líneas asignadas en los meses base.</p>' :
          '<div class="tw"><table><thead><tr><th>Línea</th><th>Promedio</th><th>Venta del mes</th><th>Cumplimiento</th></tr></thead><tbody>' +
          bl.lineas.map(function (l) { return '<tr><td>' + esc(titulo(l.unidad)) + '</td><td>' + usd(l.promedio) + '</td><td>' + usd(l.real) + '</td><td><span class="pill ' + sem(l.cumpl) + '">' + pct(l.cumpl) + '</span></td></tr>'; }).join('') +
          '</tbody></table></div><p class="nota">' + bl.lineas.length + ' líneas, cada una vale ' + fmt1.format(bl.pesoAplicado / bl.lineas.length) + ' puntos.</p>';
      } else if (!bl.indicadores.length) {
        html += '<p class="nota">El Rolling no trae metas de este bloque para el asesor.</p>';
      } else {
        html += '<div class="tw"><table><thead><tr><th>Indicador</th><th>Meta</th><th>Real</th><th>Falta</th><th>Cumplimiento</th><th>Peso interno</th></tr></thead><tbody>' +
          bl.indicadores.map(function (x) {
            var kg = x.id === 'rolling', u = kg ? ' kg' : '';
            return '<tr><td>' + esc(x.nombre) + '</td><td>' + fmt0.format(x.meta) + u + '</td><td>' + fmt0.format(x.real) + u + '</td><td>' + fmt0.format(Math.max(0, x.meta - x.real)) + u + '</td><td><span class="pill ' + sem(x.cumpl) + '">' + pct(x.cumpl) + '</span></td><td>' + fmt1.format(x.peso) + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        if (b.id === 'nestle') html += '<p class="nota">Rolling ' + fmt0.format(bl.pesoRolling) + ' % y activación ' + fmt0.format(bl.pesoActivacion) + ' % del bloque. Cartera Nestlé: ' + fmt0.format(bl.cartera) + ' clientes.</p>';
      }
      html += '</section>';
    });
    $('dlgCuerpo').innerHTML = html;
    var d = $('dlgDetalle');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    animarDonas($('dlgCuerpo'));
    var per = periodos(), serie = per.map(function (p) { var x = calc(p); var y = x && x.ranking.find(function (z) { return z.asesor === asesor; }); return y ? +y.total.toFixed(1) : null; });
    grafico('gDet', {
      type: 'line',
      data: { labels: per.map(function (p) { return MESES[(p % 100) - 1].slice(0, 3); }),
        datasets: [{ label: 'Puntaje', data: serie, borderColor: css('--azul'), backgroundColor: 'rgba(31,79,209,.12)', fill: true, tension: .3, spanGaps: true,
          pointBackgroundColor: per.map(function (p) { return p === R.periodo ? css('--rojo') : css('--azul'); }), pointRadius: per.map(function (p) { return p === R.periodo ? 6 : 3; }) }] },
      options: { plugins: { lineaCien: { valor: 100 }, legend: { display: false }, tooltip: { callbacks: { label: function (x) { return fmt1.format(x.raw) + ' puntos'; } } } },
        scales: { y: { beginAtZero: true, suggestedMax: 110, grid: { color: css('--g-linea') } }, x: { grid: { display: false } } } }
    });
  }

  /* ---------- exportar ---------- */
  function descargarCsv() {
    var R = calc(S.mes); if (!R) return;
    var n2 = function (x) { return (Math.round(x * 100) / 100).toString().replace('.', ','); };
    var cab = ['Posicion', 'Movimiento', 'Asesor', 'Coordinacion', 'Puntaje total', 'Puntos Nestle', 'Puntos PepsiCo', 'Puntos San Domingo', 'Puntos otras lineas',
      'Cumplimiento Nestle %', 'Cumplimiento PepsiCo %', 'Cumplimiento San Domingo %', 'Cumplimiento otras lineas %', 'Venta USD'];
    var filas = S.visible.map(function (r) {
      var b = r.bloques, c = function (x) { return x.score == null ? '' : n2(x.score * 100); };
      return [r.posicion, r.posAnterior ? r.posAnterior - r.posicion : '', r.asesor, r.equipo, n2(r.total), n2(b.nestle.puntos), n2(b.pepsico.puntos), n2(b.sanDomingo.puntos), n2(b.resto.puntos),
        c(b.nestle), c(b.pepsico), c(b.sanDomingo), c(b.resto), n2(r.ventaTotal)];
    });
    var csv = '\ufeff' + [cab].concat(filas).map(function (f) { return f.map(function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'ranking-' + R.periodo + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    aviso('CSV descargado: ' + a.download + '.');
  }

  /* ================= MODELO ================= */
  function pintarModelo() {
    var cfg = cfgActual(), f = $('formModelo'), R = null;
    if (S.datos.historico) { try { var per = periodos(); R = calc(S.mes || per[per.length - 1]); } catch (e) { R = null; } }
    estado($('mdEstado'), S.datos.historico ? '' : '<h2>Sin histórico cargado</h2><p>Los pesos automáticos salen del histórico de ventas. Puedes ajustar las reglas ahora y se aplicarán al cargarlo.</p><div class="acciones"><a class="btn btn-primario" href="#historico">Cargar histórico de ventas</a></div>');
    f.querySelectorAll('input[name="pesoModo"]').forEach(function (x) { x.checked = x.value === cfg.pesoModo; });
    ['nestle.rolling', 'nestle.activacion', 'nestle.metaRestoPct', 'pepsico.rolling', 'pepsico.activacion', 'sanDomingo.rolling', 'sanDomingo.activacion',
      'resto.minMeses', 'resto.minPromedioUsd', 'tope'].forEach(function (k) {
      var p = k.split('.'); f.elements[k].value = p.length === 2 ? cfg[p[0]][p[1]] : cfg[k];
    });
    f.elements.casosEspeciales.value = cfg.casosEspeciales.join('\n');
    f.elements.noVendedores.value = cfg.noVendedores.join('\n');
    f.elements.excluirEspecialesDeLaBase.checked = !!cfg.excluirEspecialesDeLaBase;
    $('camposSub').innerHTML = cfg.subcategoriasClave.concat(['RESTO']).map(function (s) {
      var et = s === 'RESTO' ? 'Otras marcas Nestlé' : titulo(s), id = 'sub-' + s.toLowerCase();
      return '<div class="campo"><label for="' + id + '">' + esc(et) + ' (%)</label><input id="' + id + '" type="number" min="0" max="100" step="0.25" name="sub.' + esc(s) + '" value="' + (cfg.nestle.sub[s] != null ? cfg.nestle.sub[s] : 0) + '"></div>';
    }).join('');
    var auto = R ? R.pesosAuto : null;
    $('tablaPesos').innerHTML = '<thead><tr><th>Bloque</th><th>Automático</th><th>Manual (%)</th></tr></thead><tbody>' +
      window.Modelo.BLOQUES.map(function (b) {
        return '<tr><td><i class="punto ' + CLASE[b.id] + '"></i>' + esc(b.nombre) + '</td><td>' + (auto ? fmt1.format(auto[b.id]) + ' %' : 'sin histórico') + '</td>' +
          '<td><label class="sr" for="pm-' + b.id + '">Peso manual de ' + esc(b.nombre) + '</label><input id="pm-' + b.id + '" type="number" min="0" max="100" step="0.5" name="pm.' + b.id + '" value="' + fmt1.format(cfg.pesosManuales[b.id]).replace(',', '.') + '"></td></tr>';
      }).join('') + '</tbody>';
    actualizarSumaManual();
    var tu = $('tablaUnidades');
    if (!R) { tu.innerHTML = ''; $('notaUnidades').textContent = 'Aparece al cargar el histórico.'; return; }
    var UN = {}; UN[window.Modelo.norm(cfg.unidades.nestle)] = 'Nestlé'; UN[window.Modelo.norm(cfg.unidades.pepsico)] = 'PepsiCo'; UN[window.Modelo.norm(cfg.unidades.sanDomingo)] = 'Café San Domingo';
    var unidades = Object.keys(R.promedioPorUnidad).filter(function (u) { return R.promedioPorUnidad[u] > 0; }).sort(function (a, b) { return R.promedioPorUnidad[b] - R.promedioPorUnidad[a]; });
    var suma = unidades.reduce(function (t, u) { return t + R.promedioPorUnidad[u]; }, 0);
    $('notaUnidades').textContent = 'Promedio de facturación ' + rangoMeses(R.base) + ', dividido entre los meses en que la unidad vendió' + (cfg.excluirEspecialesDeLaBase ? ', sin la venta de los casos especiales.' : '.') + ' ' + R.lineasResto.length + ' unidades forman el bloque de otras líneas.';
    tu.innerHTML = '<thead><tr><th>Unidad de negocio</th><th class="izq">Bloque</th><th>Promedio mensual</th><th>Meses con venta</th><th>Participación</th></tr></thead><tbody>' +
      unidades.map(function (u) { var p = R.promedioPorUnidad[u]; return '<tr><td>' + esc(titulo(u)) + '</td><td class="izq">' + (UN[u] || 'Otras líneas') + '</td><td>' + usd(p) + '</td><td>' + R.mesesPorUnidad[u] + '</td><td>' + fmt1.format(p / suma * 100) + ' %</td></tr>'; }).join('') + '</tbody>';
  }
  function actualizarSumaManual() {
    var f = $('formModelo'), s = 0, m = f.querySelector('input[name="pesoModo"]:checked');
    var manual = m && m.value === 'manual';
    window.Modelo.BLOQUES.forEach(function (b) { var el = f.elements['pm.' + b.id]; el.disabled = !manual; s += parseFloat(el.value) || 0; });
    $('sumaManual').textContent = manual ? 'Los pesos manuales suman ' + fmt1.format(s) + ' %.' + (Math.abs(s - 100) > 0.05 ? ' Se ajustan en proporción para completar 100 puntos.' : '') : 'Para editar los pesos elige Manual.';
  }
  function leerFormModelo() {
    var f = $('formModelo'), c = cfgActual();
    var num = function (n, min, max) {
      var el = f.elements[n], v = parseFloat(el.value);
      if (!isFinite(v) || v < min || (max != null && v > max)) {
        var lb = (el.labels && el.labels[0]); el.focus();
        throw new Error('Revisa "' + (lb ? lb.textContent.trim() : n) + '": debe ser un número entre ' + min + (max != null ? ' y ' + max : ' o mayor') + '.');
      }
      return v;
    };
    var modo = f.querySelector('input[name="pesoModo"]:checked'); c.pesoModo = modo ? modo.value : 'automatico';
    window.Modelo.BLOQUES.forEach(function (b) { c.pesosManuales[b.id] = num('pm.' + b.id, 0, 100); });
    if (c.pesoModo === 'manual') {
      var s = 0; window.Modelo.BLOQUES.forEach(function (b) { s += c.pesosManuales[b.id]; });
      if (s <= 0) throw new Error('Con pesos manuales, al menos un bloque debe tener peso mayor que cero.');
      window.Modelo.BLOQUES.forEach(function (b) { c.pesosManuales[b.id] = c.pesosManuales[b.id] / s * 100; });
    }
    c.nestle.rolling = num('nestle.rolling', 0, 100); c.nestle.activacion = num('nestle.activacion', 0, 100); c.nestle.metaRestoPct = num('nestle.metaRestoPct', 0, 100);
    c.subcategoriasClave.concat(['RESTO']).forEach(function (s) { c.nestle.sub[s] = num('sub.' + s, 0, 100); });
    c.pepsico.rolling = num('pepsico.rolling', 0, 100); c.pepsico.activacion = num('pepsico.activacion', 0, 100);
    c.sanDomingo.rolling = num('sanDomingo.rolling', 0, 100); c.sanDomingo.activacion = num('sanDomingo.activacion', 0, 100);
    c.resto.minMeses = Math.round(num('resto.minMeses', 1, 12)); c.resto.minPromedioUsd = num('resto.minPromedioUsd', 0);
    c.tope = num('tope', 100, 200);
    var lista = function (n) { return f.elements[n].value.split(/\n|,/).map(function (x) { return window.Modelo.norm(x); }).filter(Boolean); };
    c.casosEspeciales = lista('casosEspeciales'); c.noVendedores = lista('noVendedores');
    c.excluirEspecialesDeLaBase = f.elements.excluirEspecialesDeLaBase.checked;
    return c;
  }

  /* ================= HISTÓRICO ================= */
  function procesarHistorico(file) {
    var est = $('histEstado');
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { estado(est, '<h2>Formato no válido</h2><p>"' + esc(file.name) + '" no es un .xlsx. Guarda el histórico como libro de Excel (.xlsx) y vuelve a intentarlo.</p>', 'error'); return; }
    estado(est, ''); $('histResumen').innerHTML = ''; $('progHist').hidden = false;
    progreso({ stage: 'Abriendo ' + file.name, pct: 0 });
    var cfg = cfgActual(), opciones = { nestleUnit: cfg.unidades.nestle, keySubs: cfg.subcategoriasClave };
    var listo = function (res) {
      $('progHist').hidden = true;
      S.datos.historico = res; S.mes = res.periodos[res.periodos.length - 1]; S.origen = 'este navegador'; S.anchos = {};
      cambiosGuardados('Histórico ' + res.fuente.archivo);
      pintarResumenHist();
      estado(est, '<h2>Histórico procesado</h2><p>' + fmt0.format(res.fuente.filas) + ' filas leídas de la hoja ' + esc(res.fuente.hoja) + '.</p><div class="acciones"><a class="btn btn-primario" href="#ranking">Ver ranking</a>' +
        (S.datos.rolling ? '' : '<a class="btn btn-borde" href="#rolling">Cargar Rolling y activaciones</a>') + '</div>', 'ok');
    };
    var falla = function (msg) {
      $('progHist').hidden = true;
      estado(est, '<h2>No se pudo procesar el histórico</h2><p>' + esc(msg) + '</p><p class="nota">Revisa que el archivo tenga la hoja DINAMICA con las columnas ASESOR ACTUAL, UNIDAD NEGOCIO, SUBLINEA, mes, RIF REAL, total_venta_dolar y PESO REAL.</p>', 'error');
    };
    var w = null;
    try { w = new Worker('historico-worker.js'); } catch (e) { w = null; }
    function enHiloPrincipal() {
      progreso({ stage: 'Procesando en la página (puede congelarse unos segundos)', pct: 2 });
      window.HistoricoCore.parseHistorico(file, Object.assign({ fileName: file.name, onProgress: progreso }, opciones)).then(listo, function (e) { falla(e.message); });
    }
    if (!w) { enHiloPrincipal(); return; }
    var fallo = false;
    w.onmessage = function (e) {
      var d = e.data;
      if (d.type === 'progress') progreso(d.progress);
      else if (d.type === 'done') { w.terminate(); listo(d.result); }
      else if (d.type === 'error') { w.terminate(); falla(d.message); }
    };
    w.onerror = function (ev) { ev.preventDefault(); w.terminate(); if (!fallo) { fallo = true; enHiloPrincipal(); } };
    w.postMessage(Object.assign({ file: file }, opciones));
  }
  function progreso(p) {
    $('progHistBarra').style.width = (p.pct || 0) + '%';
    $('progHistTxt').textContent = p.stage + (p.rows ? ': ' + fmt0.format(p.rows) + ' filas' : '') + ' (' + (p.pct || 0) + ' %)';
  }
  function pintarResumenHist() {
    var h = S.datos.historico, box = $('histResumen');
    if (!h) { box.innerHTML = ''; return; }
    var porMes = {}; h.periodos.forEach(function (p) { porMes[p] = { usd: 0, kgN: 0, asesores: new Set() }; });
    var iN = h.unidades.indexOf(window.Modelo.norm(cfgActual().unidades.nestle));
    h.ventas.forEach(function (r) { var m = porMes[h.periodos[r[0]]]; m.usd += r[3]; if (r[2] === iN) m.kgN += r[4]; if (r[3] > 0) m.asesores.add(r[1]); });
    box.innerHTML = '<article class="tarjeta"><h2>Datos cargados</h2><p class="sub">Resumen del histórico guardado.</p><dl class="datos-carga">' +
      '<div><dt>Archivo</dt><dd>' + esc(h.fuente.archivo || 'sin nombre') + '</dd></div><div><dt>Procesado</dt><dd>' + esc(fecha(h.fuente.procesado)) + '</dd></div>' +
      '<div><dt>Filas de venta</dt><dd>' + fmt0.format(h.fuente.filas) + '</dd></div><div><dt>Meses</dt><dd>' + esc(rangoMeses(h.periodos)) + '</dd></div>' +
      '<div><dt>Asesores</dt><dd>' + h.asesores.length + '</dd></div><div><dt>Unidades de negocio</dt><dd>' + h.unidades.length + '</dd></div></dl>' +
      '<div class="tw"><table><thead><tr><th>Mes</th><th>Venta neta</th><th>Kilos Nestlé</th><th>Asesores con venta</th></tr></thead><tbody>' +
      h.periodos.slice().reverse().map(function (p) { var m = porMes[p]; return '<tr><td>' + nombreMes(p) + '</td><td>' + usd(m.usd) + '</td><td>' + fmt0.format(m.kgN) + '</td><td>' + m.asesores.size + '</td></tr>'; }).join('') +
      '</tbody></table></div></article>';
  }

  /* ================= ROLLING ================= */
  function procesarRolling(file) {
    var est = $('rollEstado');
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name)) { estado(est, '<h2>Formato no válido</h2><p>"' + esc(file.name) + '" no es un archivo de Excel.</p>', 'error'); return; }
    if (!window.XLSX) { estado(est, '<h2>No cargó el lector de Excel</h2><p>La librería SheetJS no se pudo descargar. Revisa la conexión a internet y recarga la página.</p>', 'error'); return; }
    estado(est, '<p class="cargando">Leyendo ' + esc(file.name) + '</p>');
    file.arrayBuffer().then(function (buf) {
      var wb = window.XLSX.read(buf, { type: 'array' });
      var hojas = wb.SheetNames.map(function (n) { return { name: n, rows: window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) }; });
      var res = window.RollingParser.parseRolling(hojas, { fileName: file.name, subcategoriasClave: cfgActual().subcategoriasClave });
      S.datos.rolling = res; S.origen = 'este navegador';
      cambiosGuardados('Rolling ' + file.name);
      pintarResumenRolling();
      estado(est, '<h2>Rolling cargado</h2><p>' + Object.keys(res.vendedores).length + ' asesores con metas y ' + Object.keys(res.supervisores).length + ' coordinaciones detectadas.</p><div class="acciones"><a class="btn btn-primario" href="#ranking">Ver ranking</a>' +
        (S.datos.historico ? '' : '<a class="btn btn-borde" href="#historico">Cargar histórico de ventas</a>') + '</div>', 'ok');
    }).catch(function (e) { estado(est, '<h2>No se pudo leer el Rolling</h2><p>' + esc(e.message) + '</p>', 'error'); });
  }
  function pintarResumenRolling() {
    var r = S.datos.rolling, box = $('rollResumen');
    if (!r) { box.innerHTML = ''; return; }
    var subs = cfgActual().subcategoriasClave, noms = Object.keys(r.vendedores).sort();
    var porc = Object.keys(r.porcentajesNestle).map(function (s) { return titulo(s) + ' ' + fmt0.format(r.porcentajesNestle[s] * 100) + ' %'; }).join(', ');
    var v = function (x, d) { return x == null ? '' : (d ? fmt1.format(x) : fmt0.format(x)); };
    box.innerHTML = '<article class="tarjeta"><h2>Metas cargadas</h2><p class="sub">Resumen del Rolling guardado.</p><dl class="datos-carga">' +
      '<div><dt>Archivo</dt><dd>' + esc(r.fuente.archivo || 'sin nombre') + '</dd></div><div><dt>Procesado</dt><dd>' + esc(fecha(r.fuente.procesado)) + '</dd></div>' +
      '<div><dt>Asesores con metas</dt><dd>' + noms.length + '</dd></div><div><dt>Coordinaciones (subtotales)</dt><dd>' + (Object.keys(r.supervisores).map(titulo).join(', ') || 'ninguno') + '</dd></div>' +
      (porc ? '<div><dt>Meta de activación Nestlé</dt><dd>' + esc(porc) + '</dd></div>' : '') + '</dl>' +
      (r.avisos && r.avisos.length ? '<p class="nota">' + r.avisos.map(esc).join(' ') + '</p>' : '') +
      '<div class="tw"><table><thead><tr><th>Asesor</th><th>Cartera Nestlé</th>' + subs.map(function (s) { return '<th>' + esc(titulo(s)) + '</th>'; }).join('') +
      '<th>Rolling Nestlé kg</th><th>Activación PepsiCo</th><th>Rolling PepsiCo kg</th><th>Activación San Domingo</th><th>Rolling San Domingo kg</th></tr></thead><tbody>' +
      noms.map(function (n) {
        var x = r.vendedores[n], ne = x.nestle || {}, pe = x.pepsico || {}, sd = x.sanDomingo || {};
        return '<tr><td>' + esc(titulo(n)) + '</td><td>' + v(ne.cartera) + '</td>' + subs.map(function (s) { return '<td>' + v(ne.subcategorias ? ne.subcategorias[s] : null, true) + '</td>'; }).join('') +
          '<td>' + v(ne.rolling) + '</td><td>' + v(pe.activacion) + '</td><td>' + v(pe.rolling) + '</td><td>' + v(sd.activacion) + '</td><td>' + v(sd.rolling) + '</td></tr>';
      }).join('') + '</tbody></table></div></article>';
  }

  /* ================= GITHUB ================= */
  function registrar(msg, error) {
    var li = document.createElement('li'); if (error) li.className = 'error';
    li.innerHTML = '<time>' + new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }) + '</time>' + esc(msg);
    var ol = $('ghLog'); ol.insertBefore(li, ol.firstChild);
  }
  function pintarGitHub() {
    var c = ghCfg(), f = $('formGh'), det = window.GitHubSync.detectar();
    ['owner', 'repo', 'branch', 'path', 'token'].forEach(function (k) { f.elements[k].value = c[k] || ''; });
    if (!c.path) f.elements.path.value = 'ranking-data.json';
    if (!c.branch) f.elements.branch.value = 'main';
    var nota = $('ghDetectado');
    if (det && !c.owner && !c.repo) {
      f.elements.owner.value = det.owner; f.elements.repo.value = det.repo;
      nota.hidden = false; nota.textContent = 'Usuario y repositorio detectados desde la dirección del sitio: ' + det.owner + '/' + det.repo + '. Solo falta el token.';
    } else nota.hidden = true;
    f.elements.auto.checked = !!c.auto;
    actualizarEnlaceToken();
  }
  function actualizarEnlaceToken() {
    var f = $('formGh');
    $('lnkToken').href = window.GitHubSync.enlaceToken({ owner: f.elements.owner.value.trim(), repo: f.elements.repo.value.trim() });
  }
  /* Repositorio conocido para leer el JSON: el guardado en este navegador o el de la dirección de GitHub Pages */
  function repoLectura() {
    var c = ghCfg();
    if (c.owner && c.repo) return c;
    var d = window.GitHubSync && window.GitHubSync.detectar();
    return d ? { owner: d.owner, repo: d.repo, branch: 'main', path: 'ranking-data.json' } : null;
  }
  function leerFormGh() {
    var f = $('formGh');
    return { owner: f.elements.owner.value.trim(), repo: f.elements.repo.value.trim(), branch: f.elements.branch.value.trim() || 'main',
      path: f.elements.path.value.trim() || 'ranking-data.json', token: f.elements.token.value.trim(), auto: f.elements.auto.checked };
  }
  function botonesGh(on) { ['btnProbar', 'btnPublicar', 'btnTraer'].forEach(function (id) { $(id).disabled = !on; }); }
  var publicando = null;
  function publicarGitHub(motivo) {
    var c = ghCfg();
    if (!ghListo(c)) { estado($('ghEstado'), '<h2>Falta configurar la conexión</h2><p>Completa usuario, repositorio y token, y guarda.</p>', 'error'); return Promise.resolve(); }
    if (!S.datos.historico && !S.datos.rolling) { estado($('ghEstado'), '<h2>No hay datos para publicar</h2><p>Carga primero el histórico o el Rolling.</p>', 'error'); return Promise.resolve(); }
    if (publicando) return publicando;
    estado($('ghEstado'), '<p class="cargando">Publicando ' + esc(c.path) + ' en ' + esc(c.owner + '/' + c.repo) + '</p>');
    botonesGh(false);
    publicando = window.GitHubSync.publicar(c, S.datos, 'Ranking comercial: ' + (motivo || 'actualización de datos')).then(function (r) {
      estado($('ghEstado'), '<h2>Datos publicados</h2><p>' + esc(c.path) + ' (' + fmt0.format(r.bytes / 1024) + ' KB) quedó en ' + esc(c.owner + '/' + c.repo) + '. Quien abra o recargue la página verá estos datos, porque el sitio lee el JSON directo del repositorio.</p>', 'ok');
      registrar('Publicado: ' + (motivo || 'datos del ranking') + '.');
      aviso('Datos publicados en GitHub para todo el equipo.');
    }).catch(function (e) {
      estado($('ghEstado'), '<h2>No se pudo publicar</h2><p>' + esc(e.message) + '</p>', 'error');
      registrar('Error al publicar: ' + e.message, true);
      aviso('No se pudo publicar en GitHub.', 'error');
    }).finally(function () { publicando = null; botonesGh(true); });
    return publicando;
  }

  /* ================= INICIO ================= */
  function aplicarDatos(d, origen) {
    S.datos = { version: 1, actualizado: d.actualizado || null, historico: d.historico || null, rolling: d.rolling || null, config: d.config || {}, fotos: d.fotos || {} };
    S.origen = origen; S.mes = null; S.cache.clear(); S.anchos = {};
  }
  /* Toma la versión más nueva entre la copia del navegador, el JSON del sitio (GitHub Pages) y el JSON del repositorio.
     El repositorio se consulta por la API porque GitHub Pages puede tardar unos minutos en mostrar una publicación nueva. */
  function cargarInicial() {
    var local = leerLocal();
    if (local) aplicarDatos(local, 'este navegador');
    var conTiempo = function (p, ms) { return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); })]); };
    var sitio = fetch('ranking-data.json', { cache: 'no-store' }).then(function (res) { return res.ok ? res.json() : null; }).catch(function () { return null; });
    var rc = repoLectura();
    var repo = rc ? conTiempo(window.GitHubSync.leer(rc).catch(function () { return null; }), 5000) : Promise.resolve(null);
    return Promise.all([sitio, repo]).then(function (v) {
      var mejor = local, origen = null;
      [[v[0], 'el archivo publicado del sitio'], [v[1], 'el JSON del repositorio en GitHub']].forEach(function (x) {
        var d = x[0];
        if (!d || !d.version || !(d.historico || d.rolling)) return;
        if (!mejor || !mejor.actualizado || (d.actualizado && d.actualizado > mejor.actualizado)) { mejor = d; origen = x[1]; }
      });
      if (origen) { aplicarDatos(mejor, origen); guardarLocal(); }
    });
  }
  function arrastrar(zona, input, fn) {
    ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('sobre'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.remove('sobre'); }); });
    zona.addEventListener('drop', function (e) { var f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) fn(f); });
    input.addEventListener('change', function () { fn(input.files[0]); input.value = ''; });
  }

  function iniciar() {
    prepararChart();
    window.addEventListener('hashchange', irA);
    $('selMes').addEventListener('change', function () { S.mes = +this.value; pintarTablero(); });
    $('selBase').addEventListener('change', function () {
      S.datos.config = Object.assign({}, S.datos.config, { mesesBase: +this.value });
      cambiosGuardados('meses base del promedio'); pintarTablero();
    });
    $('selGrupo').addEventListener('change', function () { S.grupo = this.value; pintarTablero(); });
    $('selOrden').addEventListener('change', function () { S.orden = this.value; pintarTablero(); });
    $('selBloque').addEventListener('click', function (e) { var b = e.target.closest('.chip'); if (b) { S.bloque = b.dataset.b; pintarTablero(); } });
    $('desgloseResto').addEventListener('change', function (e) {
      if (e.target.id !== 'selRestoAsesor') return;
      S.restoAsesor = e.target.value; pintarDesgloseResto(calc(S.mes), S.visible.filter(function (r) { return r.bloques.resto.score != null; }));
    });
    $('chipsLectura').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      S.lectura = b.dataset.lectura; pintarLectura();
      if (!reducido) { var n = $('narrativa'); n.classList.remove('aparece'); void n.offsetWidth; n.style.setProperty('--i', -8); n.classList.add('aparece'); }
    });
    document.addEventListener('click', function (e) {
      var dd = e.target.closest('[data-detalle]'); if (dd) { abrirDetalle(dd.dataset.detalle); return; }
      var b = e.target.closest('#listaRanking .fila-btn, .equipo button');
      if (b) abrirDetalle(b.dataset.a);
    });
    $('dlgCerrar').addEventListener('click', function () { $('dlgDetalle').close(); });
    $('dlgDetalle').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    $('btnCsv').addEventListener('click', descargarCsv);
    $('btnImprimir').addEventListener('click', function () { window.print(); });

    var fm = $('formModelo');
    fm.addEventListener('input', function (e) { if (/^pm\./.test(e.target.name)) actualizarSumaManual(); });
    fm.addEventListener('change', function (e) { if (e.target.name === 'pesoModo') actualizarSumaManual(); });
    fm.addEventListener('submit', function (e) {
      e.preventDefault();
      try { S.datos.config = leerFormModelo(); cambiosGuardados('cambio de pesos del modelo'); pintarModelo(); $('mdMsg').textContent = 'Modelo guardado. El ranking ya usa estos valores.'; aviso('Modelo guardado. El ranking ya usa estos valores.'); }
      catch (err) { $('mdMsg').textContent = err.message; aviso(err.message, 'error'); }
    });
    $('btnRestaurar').addEventListener('click', function () {
      S.datos.config = { mesesBase: S.datos.config.mesesBase };
      cambiosGuardados('valores iniciales del modelo'); pintarModelo();
      $('mdMsg').textContent = 'Se restauraron los valores iniciales.';
    });

    arrastrar($('zonaHist'), $('fileHist'), procesarHistorico);
    $('fotosLista').addEventListener('change', function (e) {
      var inp = e.target.closest('input[data-foto]'); if (!inp || !inp.files[0]) return;
      var a = inp.dataset.foto;
      procesarFoto(inp.files[0]).then(function (url) {
        S.datos.fotos[a] = url; cambiosGuardados('foto de ' + titulo(a)); pintarFotos(); aviso('Foto de ' + titulo(a) + ' guardada.');
      }).catch(function (err) { aviso(err.message, 'error'); });
    });
    $('fotosLista').addEventListener('click', function (e) {
      var b = e.target.closest('[data-quitar]'); if (!b) return;
      delete S.datos.fotos[b.dataset.quitar]; cambiosGuardados('foto quitada'); pintarFotos(); aviso('Foto quitada.');
    });
    arrastrar($('zonaRoll'), $('fileRoll'), procesarRolling);

    $('formGh').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = leerFormGh();
      try { localStorage.setItem(LS_GH, JSON.stringify(c)); } catch (err) { /* sin almacenamiento */ }
      estado($('ghEstado'), ghListo(c) ? '<h2>Conexión guardada</h2><p>Se usará ' + esc(c.owner + '/' + c.repo) + ', rama ' + esc(c.branch) + '.</p>' : '<h2>Conexión incompleta</h2><p>Faltan usuario, repositorio o token.</p>', ghListo(c) ? 'ok' : 'error');
      registrar('Conexión guardada para ' + (c.owner || '?') + '/' + (c.repo || '?') + '.');
      aviso(ghListo(c) ? 'Conexión guardada en este navegador.' : 'Faltan usuario, repositorio o token.', ghListo(c) ? '' : 'error');
    });
    $('btnProbar').addEventListener('click', function () {
      var c = leerFormGh();
      estado($('ghEstado'), '<p class="cargando">Probando acceso a ' + esc(c.owner + '/' + c.repo) + '</p>'); botonesGh(false);
      window.GitHubSync.probar(c).then(function (r) {
        estado($('ghEstado'), '<h2>Conexión correcta</h2><p>El token puede escribir en ' + esc(r.repo) + (r.privado ? ' (repositorio privado: GitHub Pages solo lo publica con plan de pago).' : '.') + '</p>', 'ok');
        registrar('Conexión probada con ' + r.repo + '.');
      }).catch(function (e) { estado($('ghEstado'), '<h2>La conexión falló</h2><p>' + esc(e.message) + '</p>', 'error'); registrar('Prueba fallida: ' + e.message, true); })
        .finally(function () { botonesGh(true); });
    });
    $('btnPublicar').addEventListener('click', function () { publicarGitHub('publicación manual'); });
    $('formGh').addEventListener('input', function (e) { if (e.target.name === 'owner' || e.target.name === 'repo') actualizarEnlaceToken(); });
    $('btnVerToken').addEventListener('click', function () {
      var t = $('g-token'), ver = t.type === 'password';
      t.type = ver ? 'text' : 'password'; this.textContent = ver ? 'Ocultar' : 'Mostrar'; this.setAttribute('aria-pressed', ver);
    });
    $('btnEstadoJson').addEventListener('click', function () {
      var c = leerFormGh();
      estado($('ghEstado'), '<p class="cargando">Revisando ' + esc(c.path) + ' en ' + esc(c.owner + '/' + c.repo) + '</p>');
      window.GitHubSync.estado(c).then(function (r) {
        if (!r.existe) { estado($('ghEstado'), '<h2>El JSON todavía no está en el repositorio</h2><p>Pulsa <b>Publicar JSON ahora</b> para crear <code>' + esc(c.path) + '</code> en la rama ' + esc(c.branch) + '.</p>', 'error'); return; }
        estado($('ghEstado'), '<h2>JSON publicado en GitHub</h2><dl><dt>Archivo</dt><dd><a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.owner + '/' + c.repo + '/' + c.path) + '</a></dd>' +
          '<dt>Tamaño</dt><dd>' + fmt0.format(r.bytes / 1024) + ' KB</dd>' +
          (r.commit ? '<dt>Último cambio</dt><dd>' + esc(fecha(r.commit.fecha)) + ', ' + esc(r.commit.autor) + ': ' + esc(r.commit.mensaje) + '</dd>' : '') +
          '<dt>En este navegador</dt><dd>Datos del ' + esc(fecha(S.datos.actualizado)) + '</dd></dl>', 'ok');
        registrar('JSON revisado en ' + c.owner + '/' + c.repo + '.');
      }).catch(function (e) { estado($('ghEstado'), '<h2>No se pudo revisar el JSON</h2><p>' + esc(e.message) + '</p>', 'error'); });
    });
    $('btnTraer').addEventListener('click', function () {
      var c = leerFormGh();
      estado($('ghEstado'), '<p class="cargando">Trayendo ' + esc(c.path) + '</p>'); botonesGh(false);
      window.GitHubSync.traer(c).then(function (d) {
        if (!d || !d.version) throw new Error('El archivo de GitHub no tiene el formato del ranking.');
        aplicarDatos(d, 'GitHub (' + c.owner + '/' + c.repo + ')'); guardarLocal();
        estado($('ghEstado'), '<h2>Datos traídos de GitHub</h2><p>Versión del ' + esc(fecha(d.actualizado)) + '.</p><div class="acciones"><a class="btn btn-primario" href="#ranking">Ver ranking</a></div>', 'ok');
        registrar('Datos traídos de GitHub (' + fecha(d.actualizado) + ').');
      }).catch(function (e) { estado($('ghEstado'), '<h2>No se pudieron traer los datos</h2><p>' + esc(e.message) + '</p>', 'error'); registrar('Error al traer: ' + e.message, true); })
        .finally(function () { botonesGh(true); });
    });
    $('btnOlvidar').addEventListener('click', function () {
      var c = ghCfg(); delete c.token;
      try { localStorage.setItem(LS_GH, JSON.stringify(c)); } catch (e) { /* sin almacenamiento */ }
      $('formGh').elements.token.value = '';
      estado($('ghEstado'), '<h2>Token borrado</h2><p>Este navegador ya no puede publicar hasta que guardes un token nuevo.</p>');
      registrar('Token borrado de este navegador.');
      aviso('Token borrado de este navegador.');
    });

    mostrarVista();
    cargarInicial().then(function () { mostrarVista(); S.cargaInicial = false; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
