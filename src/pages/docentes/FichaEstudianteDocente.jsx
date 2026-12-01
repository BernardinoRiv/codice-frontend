import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, CalendarCheck2, ClipboardCheck, Layers3 } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';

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

function formatearFecha(valor) {
  const original = texto(valor, '');
  if (!original) return '—';
  const coincide = /^(\d{4})-(\d{2})-(\d{2})/.exec(original);
  if (coincide) return `${coincide[3]}/${coincide[2]}/${coincide[1]}`;
  const fecha = new Date(original);
  if (!Number.isNaN(fecha.getTime())) return fecha.toLocaleDateString('es-ES');
  return original;
}

function marcaTiempo(valor) {
  const fecha = new Date(texto(valor, ''));
  return Number.isNaN(fecha.getTime()) ? 0 : fecha.getTime();
}

function etiqueta(valor, mapa, porDefecto = '—') {
  const clave = String(valor ?? '').toUpperCase();
  return mapa[clave] ?? texto(valor, porDefecto);
}

async function pedirDetalle(idInscripcion) {
  const token = localStorage.getItem('token');
  if (!token) throw new Error('No hay una sesión activa.');
  const respuesta = await apiInterceptor(
    `/api/v1/docente/estudiantes/${encodeURIComponent(idInscripcion)}/detalle`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.mensaje || error.message || `Error ${respuesta.status} del servidor`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  return datos?.data ?? datos ?? {};
}

const TONOS_ASISTENCIA = {
  EN_RIESGO: 'border-red-200 bg-red-50 text-red-700',
  PREVENTIVO: 'border-amber-200 bg-amber-50 text-amber-700',
  OPTIMO: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const TONOS_PERIODO = {
  COMPLETO: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  PARCIAL: 'border-amber-200 bg-amber-50 text-amber-700',
  PENDIENTE: 'border-gray-200 bg-gray-50 text-gray-600',
};

const TONOS_HISTORIAL = {
  PRESENTE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  AUSENTE: 'border-red-200 bg-red-50 text-red-700',
  TARDANZA: 'border-amber-200 bg-amber-50 text-amber-700',
  JUSTIFICADA: 'border-blue-200 bg-blue-50 text-blue-700',
};

function Pildora({ children, tono = 'border-gray-200 bg-gray-50 text-gray-600' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${tono}`}>
      {children}
    </span>
  );
}

function PildoraTendencia({ tendencia }) {
  const clave = String(tendencia ?? '').toUpperCase();
  if (clave === 'MEJORANDO') {
    return <Pildora tono="border-emerald-200 bg-emerald-50 text-emerald-700"><ArrowUp className="h-3 w-3" /> Mejorando</Pildora>;
  }
  if (clave === 'BAJANDO') {
    return <Pildora tono="border-red-200 bg-red-50 text-red-700"><ArrowDown className="h-3 w-3" /> Bajando</Pildora>;
  }
  if (clave === 'ESTABLE') {
    return <Pildora tono="border-gray-200 bg-gray-50 text-gray-600">Estable</Pildora>;
  }
  return <Pildora tono="border-gray-200 bg-gray-50 text-gray-400">Sin datos</Pildora>;
}

function CampoDetalle({ etiqueta: nombre, valor }) {
  return (
    <div>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{nombre}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-gray-900">{texto(valor)}</dd>
    </div>
  );
}

export default function FichaEstudianteDocente() {
  const { idInscripcion } = useParams();
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const respuesta = await pedirDetalle(idInscripcion);
        if (activo) setDatos(respuesta);
      } catch (error) {
        if (activo) toast.error('No se pudo cargar la ficha', { description: error.message });
      } finally {
        if (activo) setCargando(false);
      }
    })();
    return () => { activo = false; };
  }, [idInscripcion]);

  const estudiante = datos?.estudiante ?? {};
  const grupo = datos?.grupo ?? {};
  const resumen = datos?.resumen ?? {};
  const periodos = lista(datos?.periodos);
  const historial = useMemo(
    () => [...lista(datos?.historialAsistencia)].sort((a, b) => marcaTiempo(a.fecha) - marcaTiempo(b.fecha)),
    [datos]
  );

  return (
    <div className="w-full max-w-7xl pb-20 font-sans">
      <Link
        to="/dashboard/mis-estudiantes"
        className="mb-6 inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-gray-800"
      >
        <ArrowLeft className="h-4 w-4" /> Volver al directorio
      </Link>

      {cargando ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-20 shadow-sm">
          <div className="mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
          <p className="text-sm font-medium text-gray-500">Cargando ficha académica...</p>
        </div>
      ) : !datos?.estudiante ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-20 text-center shadow-sm">
          <p className="text-sm font-semibold text-gray-900">No se encontró la ficha solicitada</p>
          <p className="mt-1 text-xs text-gray-500">Vuelve al directorio e intenta nuevamente.</p>
        </div>
      ) : (
        <div className="space-y-8 animate-in fade-in duration-500">
          <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Perfil académico</p>
                <h1 className="mt-1 text-2xl font-bold text-gray-900">{texto(estudiante.nombreCompleto)}</h1>
                <p className="mt-1 font-mono text-xs text-gray-500">{texto(estudiante.carnet)}</p>
              </div>
              <Pildora>{texto(estudiante.estadoInscripcion)}</Pildora>
            </div>
            <dl className="mt-6 grid grid-cols-1 gap-5 border-t border-gray-100 pt-6 sm:grid-cols-2 lg:grid-cols-4">
              <CampoDetalle etiqueta="Correo institucional" valor={estudiante.correoInstitucional} />
              <CampoDetalle etiqueta="Carrera" valor={estudiante.carrera} />
              <CampoDetalle etiqueta="Materia / Grupo" valor={`${texto(grupo.codigoMateria)} · ${texto(grupo.nombreMateria)} · Grupo ${texto(grupo.codigoGrupo)}`} />
              <CampoDetalle etiqueta="Código de ciclo" valor={grupo.codigoCiclo} />
            </dl>
          </article>

          <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Promedio actual</p>
                  <p className={`mt-3 text-3xl font-black tracking-tight ${numero(resumen.promedioActual) < 6 ? 'text-red-600' : 'text-gray-900'}`}>
                    {formatoNumero(resumen.promedioActual)}
                  </p>
                </div>
                <ClipboardCheck className="h-5 w-5 shrink-0 text-gray-400" strokeWidth={1.8} />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <PildoraTendencia tendencia={resumen.tendencia} />
                <span className="text-xs text-gray-500">
                  Mínima de aprobación: {formatoNumero(resumen.notaMinimaAprobacion)}
                </span>
              </div>
            </article>

            <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Asistencia acumulada</p>
                  <p className={`mt-3 text-3xl font-black tracking-tight ${numero(resumen.porcentajeAsistencia) < 80 ? 'text-amber-600' : 'text-gray-900'}`}>
                    {formatoNumero(resumen.porcentajeAsistencia, 0)}%
                  </p>
                </div>
                <CalendarCheck2 className="h-5 w-5 shrink-0 text-gray-400" strokeWidth={1.8} />
              </div>
              <div className="mt-4">
                <Pildora tono={TONOS_ASISTENCIA[String(resumen.estadoAsistencia ?? '').toUpperCase()] ?? undefined}>
                  {etiqueta(resumen.estadoAsistencia, {
                    EN_RIESGO: 'En riesgo',
                    PREVENTIVO: 'Preventivo',
                    OPTIMO: 'Óptimo',
                  })}
                </Pildora>
                <span className="ml-2 text-xs text-gray-500">Umbral: 80%</span>
              </div>
              <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-gray-100 pt-4 text-center">
                {[
                  ['Asistidas', resumen.asistidas],
                  ['Tardanzas', resumen.tardanzas],
                  ['Justificadas', resumen.justificadas],
                  ['Inasistencias', resumen.inasistencias],
                ].map(([nombre, valor]) => (
                  <div key={nombre}>
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-gray-500">{nombre}</dt>
                    <dd className="mt-1 text-sm font-bold text-gray-900">{numero(valor)}</dd>
                  </div>
                ))}
              </dl>
            </article>

            <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Sesiones registradas</p>
                  <p className="mt-3 text-3xl font-black tracking-tight text-gray-900">{numero(resumen.totalSesiones)}</p>
                </div>
                <Layers3 className="h-5 w-5 shrink-0 text-gray-400" strokeWidth={1.8} />
              </div>
              <p className="mt-4 text-xs text-gray-500">Clases impartidas en el grupo del ciclo activo.</p>
            </article>
          </section>

          <section>
            <div className="mb-4">
              <h2 className="text-lg font-bold text-gray-900">Rendimiento por periodo</h2>
              <p className="mt-0.5 text-xs text-gray-500">Laboratorio, parcial y promedio de cada periodo.</p>
            </div>
            {periodos.length ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {periodos.map(periodo => (
                  <article key={periodo.periodo} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-lg font-bold text-gray-900">{texto(periodo.periodo)}</h3>
                      <Pildora tono={TONOS_PERIODO[String(periodo.estadoPeriodo ?? '').toUpperCase()]}>
                        {etiqueta(periodo.estadoPeriodo, { COMPLETO: 'Completo', PARCIAL: 'Parcial', PENDIENTE: 'Pendiente' })}
                      </Pildora>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      Porcentaje del periodo: <span className="font-bold text-gray-900">{formatoNumero(periodo.porcentajePeriodo, 0)}%</span>
                    </p>
                    <dl className="mt-5 space-y-3 border-t border-gray-100 pt-5 text-sm">
                      <div className="flex items-center justify-between">
                        <dt className="text-gray-500">Nota de laboratorio</dt>
                        <dd className="font-bold text-gray-900">{formatoNumero(periodo.notaLaboratorio)}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-gray-500">Nota de parcial</dt>
                        <dd className="font-bold text-gray-900">{formatoNumero(periodo.notaParcial)}</dd>
                      </div>
                      <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
                        <dt className="font-bold text-gray-700">Promedio del periodo</dt>
                        <dd className="text-lg font-black text-gray-900">{formatoNumero(periodo.promedioPeriodo)}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center shadow-sm">
                <p className="text-sm font-semibold text-gray-900">Sin periodos registrados</p>
                <p className="mt-1 text-xs text-gray-500">Todavía no hay notas por periodo para este estudiante.</p>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-6 py-5">
              <h2 className="text-lg font-bold text-gray-900">Historial de asistencia</h2>
              <p className="mt-0.5 text-xs text-gray-500">Registro cronológico de sesiones del estudiante.</p>
            </div>
            {historial.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    <tr>
                      <th className="px-6 py-4">Fecha</th>
                      <th className="px-6 py-4">Estado</th>
                      <th className="px-6 py-4">Observación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {historial.map((registro, indice) => (
                      <tr key={`${registro.fecha}-${indice}`} className="transition-colors hover:bg-gray-50/60">
                        <td className="whitespace-nowrap px-6 py-4 font-medium text-gray-900">{formatearFecha(registro.fecha)}</td>
                        <td className="px-6 py-4">
                          <Pildora tono={TONOS_HISTORIAL[String(registro.estado ?? '').toUpperCase()]}>
                            {etiqueta(registro.estado, {
                              PRESENTE: 'Presente',
                              AUSENTE: 'Ausente',
                              TARDANZA: 'Tardanza',
                              JUSTIFICADA: 'Justificada',
                            })}
                          </Pildora>
                        </td>
                        <td className="px-6 py-4 text-xs text-gray-600">{texto(registro.observacion)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-semibold text-gray-900">Sin historial de asistencia</p>
                <p className="mt-1 text-xs text-gray-500">Aún no se registraron sesiones para este estudiante.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
