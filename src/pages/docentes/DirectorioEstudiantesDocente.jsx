import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';
import { normalizarBusqueda } from '../../utils/validacionesRegistro';

const ESTADOS = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'ATENCION', etiqueta: 'Requieren atención' },
  { valor: 'EN_RIESGO', etiqueta: 'En riesgo' },
  { valor: 'PREVENTIVO', etiqueta: 'Preventivo' },
  { valor: 'OPTIMO', etiqueta: 'Óptimo' },
];

const ESTADOS_VALIDOS = new Set(ESTADOS.map(estado => estado.valor));

function estadoInicial(searchParams) {
  const valor = String(searchParams.get('estado') ?? '').toUpperCase();
  return ESTADOS_VALIDOS.has(valor) ? valor : 'TODOS';
}

const TONOS_ESTADO = {
  EN_RIESGO: 'border-red-200 bg-red-50 text-red-700',
  PREVENTIVO: 'border-amber-200 bg-amber-50 text-amber-700',
  OPTIMO: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

function texto(valor, vacio = '—') {
  if (valor === null || valor === undefined) return vacio;
  const resultado = String(valor).trim();
  return resultado || vacio;
}

function numero(valor, porDefecto = 0) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : porDefecto;
  if (valor === null || valor === undefined || valor === '') return porDefecto;
  const resultado = Number.parseFloat(String(valor).replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(resultado) ? resultado : porDefecto;
}

function formatoNumero(valor, decimales = 2) {
  return numero(valor).toFixed(decimales);
}

function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

async function pedirDirectorio(url) {
  const token = localStorage.getItem('token');
  if (!token) throw new Error('No hay una sesión activa.');
  const respuesta = await apiInterceptor(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.mensaje || error.message || `Error ${respuesta.status} del servidor`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  return datos?.data ?? datos ?? {};
}

function PildoraEstado({ estado }) {
  const clave = String(estado ?? '').toUpperCase();
  const tono = TONOS_ESTADO[clave] ?? 'border-gray-200 bg-gray-50 text-gray-600';
  const etiqueta = ESTADOS.find(item => item.valor === clave)?.etiqueta || texto(estado);
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${tono}`}>
      {etiqueta}
    </span>
  );
}

export default function DirectorioEstudiantesDocente() {
  const [searchParams, setSearchParams] = useSearchParams();
  const idGrupo = searchParams.get('idGrupo') || '';
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState(() => estadoInicial(searchParams));

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const url = idGrupo
          ? `/api/v1/docente/estudiantes?idGrupo=${encodeURIComponent(idGrupo)}`
          : '/api/v1/docente/estudiantes';
        const respuesta = await pedirDirectorio(url);
        if (activo) setDatos(respuesta);
      } catch (error) {
        if (activo) toast.error('No se pudo cargar el directorio', { description: error.message });
      } finally {
        if (activo) setCargando(false);
      }
    })();
    return () => { activo = false; };
  }, [idGrupo]);

  const seleccionarGrupo = valor => {
    const parametros = new URLSearchParams(searchParams);
    if (valor) parametros.set('idGrupo', valor);
    else parametros.delete('idGrupo');
    setSearchParams(parametros, { replace: true });
  };

  const seleccionarEstado = valor => {
    setFiltroEstado(valor);
    const parametros = new URLSearchParams(searchParams);
    if (valor === 'TODOS') parametros.delete('estado');
    else parametros.set('estado', valor);
    setSearchParams(parametros, { replace: true });
  };

  const grupos = lista(datos?.grupos);
  const estudiantes = lista(datos?.estudiantes);

  const filtrados = useMemo(() => {
    const termino = normalizarBusqueda(busqueda);
    return estudiantes.filter(estudiante => {
      const estadoAcademico = String(estudiante.estadoAcademico ?? '').toUpperCase();
      const coincideEstado = filtroEstado === 'TODOS'
        || (filtroEstado === 'ATENCION'
          ? estadoAcademico === 'EN_RIESGO' || estadoAcademico === 'PREVENTIVO'
          : estadoAcademico === filtroEstado);
      const coincideBusqueda = !termino || normalizarBusqueda([
        estudiante.carnet,
        estudiante.nombreCompleto,
        estudiante.nombres,
        estudiante.apellidos,
        estudiante.correoInstitucional,
      ].join(' ')).includes(termino);
      return coincideEstado && coincideBusqueda;
    });
  }, [estudiantes, busqueda, filtroEstado]);

  return (
    <div className="w-full max-w-7xl pb-20 font-sans">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Mis estudiantes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Directorio acotado a los grupos asignados del ciclo activo.
        </p>
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-500">Filtrar por grupo</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => seleccionarGrupo('')}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${!idGrupo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            Todos
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${!idGrupo ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'}`}>
              {estudiantes.length}
            </span>
          </button>
          {grupos.map(grupo => {
            const activo = String(grupo.idGrupo) === String(idGrupo);
            return (
              <button
                key={grupo.idGrupo}
                type="button"
                onClick={() => seleccionarGrupo(grupo.idGrupo)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${activo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                {texto(grupo.codigoMateria)} · {texto(grupo.codigoGrupo)}
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${activo ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  {numero(grupo.totalInscritos)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={busqueda}
            onChange={evento => setBusqueda(evento.target.value)}
            placeholder="Buscar por carnet, nombre o correo"
            className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-gray-400"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {ESTADOS.map(estado => (
            <button
              key={estado.valor}
              type="button"
              onClick={() => seleccionarEstado(estado.valor)}
              className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-colors ${filtroEstado === estado.valor ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {estado.etiqueta}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-5 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {cargando ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
            <p className="text-sm font-medium text-gray-500">Cargando estudiantes...</p>
          </div>
        ) : filtrados.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-5 py-4">Carnet</th>
                  <th className="px-5 py-4">Estudiante y Carrera</th>
                  <th className="px-5 py-4">Correo institucional</th>
                  <th className="px-5 py-4">Materia / Grupo</th>
                  <th className="px-5 py-4">Promedio</th>
                  <th className="px-5 py-4">Asistencia</th>
                  <th className="px-5 py-4">Estado</th>
                  <th className="px-5 py-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtrados.map(estudiante => {
                  const promedio = numero(estudiante.promedioActual);
                  const asistencia = numero(estudiante.porcentajeAsistencia);
                  return (
                    <tr key={estudiante.idInscripcion} className="transition-colors hover:bg-gray-50/60">
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-gray-600">
                        {texto(estudiante.carnet)}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">{texto(estudiante.nombreCompleto)}</p>
                        <p className="mt-0.5 text-xs text-gray-500">{texto(estudiante.carrera)}</p>
                      </td>
                      <td className="px-5 py-4 text-xs text-gray-600">{texto(estudiante.correoInstitucional)}</td>
                      <td className="px-5 py-4">
                        <p className="text-xs font-semibold text-gray-900">{texto(estudiante.nombreMateria)}</p>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {texto(estudiante.codigoMateria)} · Grupo {texto(estudiante.codigoGrupo)}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`font-bold ${promedio < 6 ? 'text-red-600' : 'text-gray-900'}`}>
                          {formatoNumero(promedio)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`font-bold ${asistencia < 80 ? 'text-amber-600' : 'text-gray-900'}`}>
                          {formatoNumero(asistencia, 0)}%
                        </span>
                        <p className="mt-0.5 text-[11px] text-gray-500">
                          {numero(estudiante.inasistencias)} inasistencias
                        </p>
                      </td>
                      <td className="px-5 py-4"><PildoraEstado estado={estudiante.estadoAcademico} /></td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          to={`/dashboard/mis-estudiantes/${estudiante.idInscripcion}`}
                          title="Ver ficha"
                          aria-label={`Ver ficha de ${texto(estudiante.nombreCompleto)}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gray-900 text-white transition-colors hover:bg-gray-800"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-20 text-center">
            <p className="text-sm font-semibold text-gray-900">No se encontraron estudiantes</p>
            <p className="mt-1 text-xs text-gray-500">Ajusta el grupo, el buscador o el filtro de estado.</p>
          </div>
        )}
      </section>
    </div>
  );
}
