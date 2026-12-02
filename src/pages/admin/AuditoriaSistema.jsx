import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Database, Eye, Search, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';

const TAMANOS = [15, 30, 50];

const FILTROS_INICIALES = {
  q: '',
  tabla: '',
  accion: '',
  idUsuario: '',
  soloSistema: false,
  fechaDesde: '',
  fechaHasta: '',
};

const TONOS_ACCION = {
  rojo: 'border-red-200 bg-red-50 text-red-700',
  ambar: 'border-amber-200 bg-amber-50 text-amber-700',
  verde: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  neutro: 'border-gray-200 bg-gray-50 text-gray-600',
};

function obtenerDato(objeto, claves) {
  for (const clave of claves) {
    const valor = objeto?.[clave];
    if (valor !== null && valor !== undefined && valor !== '') return valor;
  }
  return null;
}

function comoTexto(valor, vacio = '—') {
  if (valor === null || valor === undefined) return vacio;
  const texto = String(valor).trim();
  return texto || vacio;
}

function numero(valor, porDefecto = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : porDefecto;
  if (valor === null || valor === undefined || valor === '') return porDefecto;
  const resultado = Number.parseFloat(String(valor));
  return Number.isFinite(resultado) ? resultado : porDefecto;
}

function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

function normalizarTexto(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function opcionesGenericas(valor) {
  return lista(valor).map(opcion => {
    if (opcion && typeof opcion === 'object') {
      const texto = comoTexto(obtenerDato(opcion, [
        'nombre', 'etiqueta', 'descripcion', 'valor', 'tabla', 'accion', 'codigo',
      ]), '');
      const id = obtenerDato(opcion, ['valor', 'id', 'codigo']) ?? texto;
      return { valor: String(id), etiqueta: texto === '—' ? String(id) : texto };
    }
    return { valor: String(opcion), etiqueta: String(opcion) };
  });
}

function opcionesUsuarios(valor) {
  return lista(valor).map(usuario => {
    if (usuario && typeof usuario === 'object') {
      const nombre = comoTexto(obtenerDato(usuario, [
        'nombreCompleto', 'nombre', 'nombres', 'nombreUsuario', 'correo', 'email',
      ]), '');
      const id = obtenerDato(usuario, ['idUsuario', 'id', 'valor']) ?? nombre;
      return { valor: String(id), etiqueta: nombre === '—' ? `Usuario #${id}` : nombre };
    }
    return { valor: String(usuario), etiqueta: String(usuario) };
  });
}

async function pedir(ruta) {
  const token = localStorage.getItem('token');
  if (!token) throw new Error('No hay una sesión activa.');
  const respuesta = await apiInterceptor(ruta, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.mensaje || error.message || `Error ${respuesta.status} del servidor`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  return datos?.data ?? datos ?? {};
}

function resumenDe(payload) {
  if (Array.isArray(payload)) return {};
  return payload && typeof payload === 'object' ? payload : {};
}

function paginaDe(payload, pagina, tamano) {
  if (Array.isArray(payload)) {
    return {
      content: payload,
      totalElements: payload.length,
      totalPages: 1,
      number: 0,
      size: payload.length || tamano,
    };
  }
  const cuerpo = payload && typeof payload === 'object' ? payload : {};
  const contenido = lista(
    cuerpo.content ?? cuerpo.resultado ?? cuerpo.resultados ?? cuerpo.eventos ?? cuerpo.data
  );
  return {
    content: contenido,
    totalElements: numero(cuerpo.totalElements ?? contenido.length),
    totalPages: Math.max(1, numero(cuerpo.totalPages ?? 1)),
    number: numero(cuerpo.number ?? pagina),
    size: numero(cuerpo.size ?? (contenido.length || tamano)),
  };
}

function construirUrl(filtros, pagina, tamano) {
  const parametros = new URLSearchParams();
  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.tabla) parametros.set('tabla', filtros.tabla);
  if (filtros.accion) parametros.set('accion', filtros.accion);
  if (filtros.soloSistema) parametros.set('soloSistema', 'true');
  else if (filtros.idUsuario) parametros.set('idUsuario', filtros.idUsuario);
  if (filtros.fechaDesde) parametros.set('fechaDesde', filtros.fechaDesde);
  if (filtros.fechaHasta) parametros.set('fechaHasta', filtros.fechaHasta);
  parametros.set('page', String(pagina));
  parametros.set('size', String(tamano));
  return `/api/v1/auditoria?${parametros.toString()}`;
}

const ZONA_LOCAL = 'America/El_Salvador';
const DESPLAZAMIENTO_LOCAL_MS = 6 * 60 * 60 * 1000;

function fechaDe(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  if (Array.isArray(valor)) {
    const [anio, mes, dia, hora = 0, minuto = 0, segundo = 0] = valor;
    const utc = Date.UTC(anio, Number(mes) - 1, dia, hora, minuto, segundo);
    return new Date(utc + DESPLAZAMIENTO_LOCAL_MS);
  }
  if (typeof valor === 'number') return new Date(valor);
  let texto = String(valor).trim();
  if (texto.includes(' ') && !texto.includes('T')) texto = texto.replace(' ', 'T');
  if (/T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2}$/.test(texto)) texto = `${texto.slice(0, -2)}:${texto.slice(-2)}`;
  const sinZona = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(texto);
  if (sinZona) {
    const [, anio, mes, dia, hora = '00', minuto = '00', segundo = '00'] = sinZona;
    const utc = Date.UTC(anio, Number(mes) - 1, dia, hora, minuto, segundo);
    return new Date(utc + DESPLAZAMIENTO_LOCAL_MS);
  }
  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function partesLocales(fecha) {
  const formateador = new Intl.DateTimeFormat('es-ES', {
    timeZone: ZONA_LOCAL,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return Object.fromEntries(formateador.formatToParts(fecha).map(parte => [parte.type, parte.value]));
}

function sufijoLocal(partes) {
  return normalizarTexto(partes.dayPeriod).startsWith('p') ? 'PM' : 'AM';
}

function formatearFechaHora(valor) {
  const fecha = fechaDe(valor);
  if (!fecha) return comoTexto(valor);
  const partes = partesLocales(fecha);
  return `${partes.day}/${partes.month}/${partes.year}, ${partes.hour}:${partes.minute}:${partes.second} ${sufijoLocal(partes)}`;
}

function formatearFechaCorta(valor) {
  const fecha = fechaDe(valor);
  if (!fecha) return comoTexto(valor);
  const partes = partesLocales(fecha);
  return `${partes.day}/${partes.month}/${partes.year}`;
}

function formatearHoraCorta(valor) {
  const fecha = fechaDe(valor);
  if (!fecha) return comoTexto(valor);
  const partes = partesLocales(fecha);
  return `${partes.hour}:${partes.minute} ${sufijoLocal(partes)}`;
}

function idUsuarioDe(evento) {
  return obtenerDato(evento, ['idUsuario', 'usuarioId']);
}

function nombreUsuarioDe(evento) {
  const nombre = comoTexto(obtenerDato(evento, [
    'nombreUsuario', 'nombreCompletoUsuario', 'nombreCompleto', 'nombre', 'nombres', 'usuarioNombre',
  ]), '');
  if (nombre !== '—') return nombre;
  const usuario = obtenerDato(evento, ['usuario']);
  if (usuario && typeof usuario === 'object') {
    return comoTexto(obtenerDato(usuario, ['nombreCompleto', 'nombre', 'nombres', 'correo']), '');
  }
  return nombre;
}

function correoUsuarioDe(evento) {
  const correo = comoTexto(obtenerDato(evento, [
    'correoUsuario', 'emailUsuario', 'correoElectronico', 'correo', 'email',
  ]), '');
  if (correo !== '—') return correo;
  const usuario = obtenerDato(evento, ['usuario']);
  if (usuario && typeof usuario === 'object') {
    return comoTexto(obtenerDato(usuario, ['correo', 'email', 'correoElectronico']), '');
  }
  return correo;
}

function accionDe(evento) {
  return comoTexto(obtenerDato(evento, ['accion', 'tipoAccion', 'operacion']));
}

function tablaDe(evento) {
  return comoTexto(obtenerDato(evento, ['tabla', 'nombreTabla', 'tablaAfectada', 'entidad']));
}

function idRegistroDe(evento) {
  return obtenerDato(evento, ['idRegistro', 'registroId', 'idEntidad']);
}

function ipDe(evento) {
  return comoTexto(obtenerDato(evento, ['direccionIp', 'ip', 'ipAddress', 'direccionIP']));
}

function descripcionDe(evento) {
  return comoTexto(obtenerDato(evento, ['descripcion', 'detalle', 'observacion']));
}

function tonoAccion(accion) {
  const texto = normalizarTexto(accion);
  if (texto.includes('eliminacion') || texto.includes('rechaz')) return TONOS_ACCION.rojo;
  if (texto.includes('actualizacion') || texto.includes('modific')) return TONOS_ACCION.ambar;
  if (texto.includes('creacion') || texto.includes('aprobac')) return TONOS_ACCION.verde;
  return TONOS_ACCION.neutro;
}

function esSistema(evento) {
  const id = idUsuarioDe(evento);
  return id === null || id === undefined || id === '' || String(id).toUpperCase() === 'NULL';
}

function esIpLocal(valor) {
  return /^(0:0:0:0:0:0:0:1|::1)$/.test(String(valor ?? '').replace(/\s/g, ''));
}

function Pildora({ children, tono = TONOS_ACCION.neutro, title, compacto = false, className = '' }) {
  const forma = compacto
    ? 'inline-block max-w-full whitespace-normal [overflow-wrap:anywhere] rounded-lg border px-2.5 py-0.5 text-[11px] font-bold tracking-wide'
    : 'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide';
  return (
    <span title={title} className={`${forma} ${className} ${tono}`}>
      {children}
    </span>
  );
}

function TarjetaKpi({ titulo, valor, nota, icono: Icono }) {
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{titulo}</p>
          <p className="mt-3 text-3xl font-black tracking-tight text-gray-900">{valor}</p>
        </div>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50">
          <Icono className="h-5 w-5 text-gray-600" strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-3 text-xs text-gray-500">{nota}</p>
    </article>
  );
}

function CampoDetalle({ etiqueta: nombre, valor }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{nombre}</p>
      <div className="mt-1 text-sm font-medium text-gray-900">{valor}</div>
    </div>
  );
}

export default function AuditoriaSistema() {
  const [resumen, setResumen] = useState(null);
  const [paginaDatos, setPaginaDatos] = useState({
    content: [], totalElements: 0, totalPages: 1, number: 0, size: 15,
  });
  const [cargandoResumen, setCargandoResumen] = useState(true);
  const [cargandoEventos, setCargandoEventos] = useState(false);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(0);
  const [tamano, setTamano] = useState(15);
  const [detalle, setDetalle] = useState(null);

  useEffect(() => {
    let activo = true;
    const cargarResumen = async () => {
      try {
        const datos = await pedir('/api/v1/auditoria/resumen-filtros');
        if (activo) setResumen(resumenDe(datos));
      } catch (error) {
        if (activo) toast.error('No se pudo cargar el resumen de auditoría', { description: error.message });
      } finally {
        if (activo) setCargandoResumen(false);
      }
    };
    cargarResumen();
    return () => { activo = false; };
  }, []);

  useEffect(() => {
    const temporizador = setTimeout(() => {
      setFiltros(anterior => (anterior.q === busqueda ? anterior : { ...anterior, q: busqueda }));
      setPagina(0);
    }, 350);
    return () => clearTimeout(temporizador);
  }, [busqueda]);

  useEffect(() => {
    let activo = true;
    const cargarEventos = async () => {
      setCargandoEventos(true);
      try {
        const datos = await pedir(construirUrl(filtros, pagina, tamano));
        if (activo) setPaginaDatos(paginaDe(datos, pagina, tamano));
      } catch (error) {
        if (activo) toast.error('No se pudieron cargar los eventos de auditoría', { description: error.message });
      } finally {
        if (activo) setCargandoEventos(false);
      }
    };
    cargarEventos();
    return () => { activo = false; };
  }, [filtros, pagina, tamano]);

  const tablas = useMemo(() => opcionesGenericas(resumen?.tablas), [resumen]);
  const acciones = useMemo(() => opcionesGenericas(resumen?.acciones), [resumen]);
  const usuarios = useMemo(() => opcionesUsuarios(resumen?.usuarios), [resumen]);
  const eventos = paginaDatos.content;
  const total = paginaDatos.totalElements;
  const totalPaginas = Math.max(1, paginaDatos.totalPages);
  const desde = total === 0 ? 0 : pagina * tamano + 1;
  const hasta = total === 0 ? 0 : Math.min(desde + eventos.length - 1, total);
  const fechaDetalle = detalle
    ? obtenerDato(detalle, ['fechaHora', 'fecha', 'fechaEvento', 'timestamp', 'fechaRegistro'])
    : null;

  const actualizarFiltro = (clave, valor) => {
    setFiltros(anterior => ({ ...anterior, [clave]: valor }));
    setPagina(0);
  };

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltros({ ...FILTROS_INICIALES });
    setPagina(0);
    setTamano(15);
  };

  return (
    <div className="w-full max-w-7xl space-y-6 pb-20 font-sans">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Auditoría del sistema</h1>
        <p className="mt-1 text-sm text-gray-500">
          Trazabilidad de acciones administrativas, cambios y eventos automáticos.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <TarjetaKpi
          titulo="Eventos registrados hoy"
          valor={cargandoResumen ? '—' : numero(resumen?.eventosHoy)}
          nota="Actividad registrada en la jornada actual"
          icono={CalendarDays}
        />
        <TarjetaKpi
          titulo="Registros en consulta actual"
          valor={cargandoEventos && !eventos.length ? '—' : total}
          nota="Resultados según los filtros aplicados"
          icono={Database}
        />
        <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Origen de trazabilidad</p>
              <div className="mt-3 space-y-2">
                <p className="text-sm text-gray-600">
                  <span className="text-xl font-black text-gray-900">{cargandoResumen ? '—' : numero(resumen?.eventosUsuarios)}</span> por usuarios
                </p>
                <p className="text-sm text-gray-600">
                  <span className="text-xl font-black text-gray-900">{cargandoResumen ? '—' : numero(resumen?.eventosSistema)}</span> del sistema
                </p>
              </div>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50">
              <ShieldCheck className="h-5 w-5 text-gray-600" strokeWidth={1.8} />
            </span>
          </div>
        </article>
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="block lg:col-span-2">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Búsqueda</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={busqueda}
                onChange={evento => setBusqueda(evento.target.value)}
                placeholder="Buscar por descripción, IP, ID registro o usuario..."
                className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
              />
            </div>
          </label>
          <label className="block">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Tabla / Módulo</span>
            <select
              value={filtros.tabla}
              onChange={evento => actualizarFiltro('tabla', evento.target.value)}
              className="w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
            >
              <option value="">Todas las tablas</option>
              {tablas.map(opcion => (
                <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Acción</span>
            <select
              value={filtros.accion}
              onChange={evento => actualizarFiltro('accion', evento.target.value)}
              className="w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
            >
              <option value="">Todas las acciones</option>
              {acciones.map(opcion => (
                <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Responsable</span>
            <select
              value={filtros.soloSistema ? 'SISTEMA' : String(filtros.idUsuario)}
              onChange={evento => {
                const valor = evento.target.value;
                setFiltros(anterior => ({
                  ...anterior,
                  idUsuario: valor === 'SISTEMA' ? '' : valor,
                  soloSistema: valor === 'SISTEMA',
                }));
                setPagina(0);
              }}
              className="w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
            >
              <option value="">Todos los responsables</option>
              <option value="SISTEMA">Solo sistema (sin usuario)</option>
              {usuarios.map(opcion => (
                <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Desde</span>
            <input
              type="date"
              value={filtros.fechaDesde}
              onChange={evento => actualizarFiltro('fechaDesde', evento.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
            />
          </label>
          <label className="block">
            <span className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-500">Hasta</span>
            <input
              type="date"
              value={filtros.fechaHasta}
              onChange={evento => actualizarFiltro('fechaHasta', evento.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={limpiarFiltros}
            className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-bold text-gray-900 transition-colors hover:bg-gray-50"
          >
            Limpiar filtros
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-6 py-5">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Registros de auditoría</h2>
            <p className="mt-0.5 text-xs text-gray-500">Eventos ordenados por fecha y hora.</p>
          </div>
          <Pildora>{total} registros</Pildora>
        </div>

        {cargandoEventos && !eventos.length ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
            <p className="text-sm font-medium text-gray-500">Cargando eventos...</p>
          </div>
        ) : eventos.length ? (
          <>
            <div className="w-full overflow-x-auto">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[15%]" />
                  <col className="w-[27%]" />
                  <col className="w-[24%]" />
                  <col className="w-[22%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Fecha y hora</th>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">Módulo / Registro</th>
                    <th className="px-4 py-3 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody className={`divide-y divide-gray-100 ${cargandoEventos ? 'opacity-60' : ''}`}>
                  {eventos.map((evento, indice) => {
                    const fechaValor = obtenerDato(evento, ['fechaHora', 'fecha', 'fechaEvento', 'timestamp', 'fechaRegistro']);
                    const accion = accionDe(evento);
                    const nombre = nombreUsuarioDe(evento) || `Usuario #${comoTexto(idUsuarioDe(evento))}`;
                    const correo = correoUsuarioDe(evento);
                    const modulo = tablaDe(evento);
                    const idRegistro = idRegistroDe(evento);
                    return (
                      <tr key={obtenerDato(evento, ['idAuditoria', 'id']) ?? indice} className="transition-colors hover:bg-gray-50/60">
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-xs font-semibold text-gray-900">{formatearFechaCorta(fechaValor)}</p>
                          <p className="mt-0.5 whitespace-nowrap text-xs text-gray-500">{formatearHoraCorta(fechaValor)}</p>
                        </td>
                        <td className="px-4 py-3">
                          {esSistema(evento) ? (
                            <Pildora>Sistema / Automático</Pildora>
                          ) : (
                            <>
                              <p className="[overflow-wrap:anywhere] font-semibold text-gray-900" title={nombre}>{nombre}</p>
                              <p className="mt-0.5 [overflow-wrap:anywhere] text-xs text-gray-500" title={correo}>{correo}</p>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Pildora
                            tono={tonoAccion(accion)}
                            title={evento.accion ?? accion}
                            compacto
                            className="leading-relaxed"
                          >
                            {accion}
                          </Pildora>
                        </td>
                        <td className="px-4 py-3">
                          <p className="[overflow-wrap:anywhere] font-bold text-gray-900" title={modulo}>{modulo}</p>
                          {idRegistro !== null && idRegistro !== undefined && idRegistro !== '' && (
                            <p className="mt-0.5 [overflow-wrap:anywhere] text-xs text-gray-500">#{idRegistro}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setDetalle(evento)}
                            title="Ver detalle completo"
                            aria-label="Ver detalle completo"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 px-6 py-4">
              <p className="text-xs font-medium text-gray-500">
                Mostrando {desde}–{hasta} de {total} registros
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-gray-500">
                  Por página
                  <select
                    value={tamano}
                    onChange={evento => {
                      setTamano(Number(evento.target.value));
                      setPagina(0);
                    }}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-bold text-gray-900 outline-none transition-colors focus:border-gray-900"
                  >
                    {TAMANOS.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={pagina === 0}
                  onClick={() => setPagina(actual => Math.max(0, actual - 1))}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${pagina === 0 ? 'cursor-not-allowed border border-gray-200 bg-white text-gray-400' : 'bg-gray-900 text-white hover:bg-gray-800'}`}
                >
                  Anterior
                </button>
                <span className="text-xs font-bold text-gray-700">Página {pagina + 1} de {totalPaginas}</span>
                <button
                  type="button"
                  disabled={pagina + 1 >= totalPaginas}
                  onClick={() => setPagina(actual => Math.min(totalPaginas - 1, actual + 1))}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${pagina + 1 >= totalPaginas ? 'cursor-not-allowed border border-gray-200 bg-white text-gray-400' : 'bg-gray-900 text-white hover:bg-gray-800'}`}
                >
                  Siguiente
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="px-6 py-20 text-center">
            <p className="text-sm font-semibold text-gray-900">No hay eventos con estos filtros</p>
            <p className="mt-1 text-xs text-gray-500">Ajusta la búsqueda o limpia los filtros para ver más registros.</p>
          </div>
        )}
      </section>

      {detalle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 bg-gray-50 px-6 py-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-gray-900">Detalle del evento</h2>
                  <Pildora tono={tonoAccion(accionDe(detalle))}>{accionDe(detalle)}</Pildora>
                </div>
                <p className="mt-1 font-mono text-xs text-gray-500">
                  ID #{comoTexto(obtenerDato(detalle, ['idAuditoria', 'id']))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetalle(null)}
                aria-label="Cerrar detalle"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <CampoDetalle
                  etiqueta="Fecha y hora exacta"
                  valor={
                    <>
                      {formatearFechaHora(fechaDetalle)}
                      <p className="mt-1 text-[11px] font-normal text-gray-500">Hora local (El Salvador)</p>
                    </>
                  }
                />
                <CampoDetalle
                  etiqueta="Usuario responsable"
                  valor={esSistema(detalle)
                    ? <Pildora>Sistema / Automático</Pildora>
                    : (nombreUsuarioDe(detalle) || `Usuario #${comoTexto(idUsuarioDe(detalle))}`)}
                />
                <CampoDetalle etiqueta="Correo" valor={correoUsuarioDe(detalle)} />
                <CampoDetalle
                  etiqueta="Dirección IP"
                  valor={
                    <>
                      <span className="font-mono text-xs">{ipDe(detalle)}</span>
                      {esIpLocal(ipDe(detalle)) && (
                        <p className="mt-1 text-[11px] font-normal text-gray-500">Local (::1)</p>
                      )}
                    </>
                  }
                />
                <CampoDetalle etiqueta="Tabla afectada" valor={tablaDe(detalle)} />
                <CampoDetalle
                  etiqueta="ID de registro"
                  valor={idRegistroDe(detalle) === null || idRegistroDe(detalle) === undefined ? '—' : `#${idRegistroDe(detalle)}`}
                />
              </div>
              <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Descripción completa</p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">
                  {descripcionDe(detalle)}
                </p>
              </div>
            </div>
            <div className="flex justify-end border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setDetalle(null)}
                className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-gray-800"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
