import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ClipboardList, Clock, Eye, Users } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';
import useSesion from '../../hooks/useSesion';

const UMBRAL_NOTA = 6;
const UMBRAL_ASISTENCIA = 80;

const MOTIVOS_ALERTA = {
  PROMEDIO_BAJO: 'Promedio bajo',
  ASISTENCIA_BAJA: 'Asistencia baja (< 80%)',
  ASISTENCIA_PREVENTIVA: 'Asistencia preventiva',
};

const TONOS = {
  verde: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  ambar: 'border-amber-200 bg-amber-50 text-amber-700',
  rojo: 'border-red-200 bg-red-50 text-red-700',
  azul: 'border-blue-200 bg-blue-50 text-blue-700',
  neutro: 'border-gray-200 bg-gray-50 text-gray-600',
};

const VALOR_TONOS = {
  verde: 'text-emerald-600',
  ambar: 'text-amber-600',
  rojo: 'text-red-600',
  neutro: 'text-gray-900',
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

function etiquetaMotivo(motivo) {
  const clave = texto(motivo).toUpperCase();
  return MOTIVOS_ALERTA[clave] ?? texto(motivo);
}

function lista(valor) {
  return Array.isArray(valor) ? valor : [];
}

function formatearHora(valor) {
  const original = texto(valor, '');
  if (!original) return '—';
  const coincide = /^(\d{1,2}:\d{2})/.exec(original);
  if (coincide) return coincide[1];
  const fecha = new Date(original);
  if (!Number.isNaN(fecha.getTime())) {
    return fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return original.slice(0, 5);
}

function textoHorario(horario) {
  if (typeof horario === 'string') return horario;
  if (!horario || typeof horario !== 'object') return 'Horario por definir';
  const partes = [
    horario.dia,
    horario.horaInicio || horario.horaFin
      ? `${formatearHora(horario.horaInicio)} - ${formatearHora(horario.horaFin)}`
      : null,
    horario.aula ? `Aula ${horario.aula}` : null,
  ].filter(Boolean);
  return partes.join(' · ') || 'Horario por definir';
}

async function pedirDashboard() {
  const token = localStorage.getItem('token');
  if (!token) throw new Error('No hay una sesión activa.');
  const respuesta = await apiInterceptor('/api/v1/docente/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.mensaje || error.message || `Error ${respuesta.status} del servidor`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  return datos?.data ?? datos ?? {};
}

function Pildora({ children, tono = 'neutro' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${TONOS[tono] ?? TONOS.neutro}`}>
      {children}
    </span>
  );
}

function EstadoVacio({ titulo, descripcion }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
      <p className="text-sm font-semibold text-gray-900">{titulo}</p>
      <p className="mt-1 text-xs text-gray-500">{descripcion}</p>
    </div>
  );
}

function TarjetaKpi({ titulo, valor, nota, icono: Icono, tono = 'neutro' }) {
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{titulo}</p>
          <p className={`mt-3 text-3xl font-black tracking-tight ${VALOR_TONOS[tono] ?? VALOR_TONOS.neutro}`}>
            {numero(valor)}
          </p>
        </div>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${TONOS[tono] ?? TONOS.neutro}`}>
          <Icono className="h-5 w-5" strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-3 text-xs font-medium text-gray-500">{nota}</p>
    </article>
  );
}

export default function DashboardDocente() {
  const { nombreCompleto, roles } = useSesion();
  const navigate = useNavigate();
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const nombre = nombreCompleto.split(' ')[0] || 'Docente';

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const respuesta = await pedirDashboard();
        if (activo) setDatos(respuesta);
      } catch (error) {
        if (activo) toast.error('No se pudo cargar tu dashboard', { description: error.message });
      } finally {
        if (activo) setCargando(false);
      }
    })();
    return () => { activo = false; };
  }, []);

  const kpis = datos?.kpis ?? {};
  const clasesHoy = lista(datos?.clasesHoy);
  const alertas = lista(datos?.alertasEstudiantes);
  const resumenGrupos = lista(datos?.resumenGrupos);
  const riesgoNota = numero(kpis.alumnosEnRiesgoNota) > 0;
  const riesgoAsistencia = numero(kpis.alumnosEnRiesgoAsistencia) > 0;

  return (
    <div className="w-full max-w-7xl pb-20 font-sans">
      <header className="mb-8 flex items-center justify-between rounded-3xl bg-black p-8 text-white shadow-lg">
        <div>
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight">¡Hola, {nombre}!</h1>
          <p className="text-sm text-gray-300">Radar de riesgo y carga académica del ciclo activo.</p>
        </div>
        <div className="hidden md:block">
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-widest">
            {roles[0] || 'DOCENTE'}
          </span>
        </div>
      </header>

      {cargando ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
          <p className="text-sm font-medium tracking-wide text-gray-500">Cargando tu espacio académico...</p>
        </div>
      ) : (
        <div className="space-y-8 animate-in fade-in duration-500">
          <section>
            <h2 className="text-2xl font-bold text-gray-900">Mi espacio académico</h2>
            <p className="mt-1 text-sm text-gray-500">Clases, alertas y rendimiento de tus grupos asignados.</p>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              <TarjetaKpi
                titulo="Clases hoy"
                valor={kpis.clasesHoy}
                nota="Grupos programados para hoy"
                icono={Clock}
              />
              <TarjetaKpi
                titulo="Evaluaciones activas"
                valor={kpis.evaluacionesActivas}
                nota="Evaluaciones con plazo abierto"
                icono={ClipboardList}
              />
              <TarjetaKpi
                titulo="Riesgo por nota (< 6.0)"
                valor={kpis.alumnosEnRiesgoNota}
                nota={riesgoNota ? 'Estudiantes requieren seguimiento' : 'Sin alertas por calificación'}
                icono={AlertTriangle}
                tono={riesgoNota ? 'rojo' : 'neutro'}
              />
              <TarjetaKpi
                titulo="Alerta de asistencia (< 80%)"
                valor={kpis.alumnosEnRiesgoAsistencia}
                nota={riesgoAsistencia ? 'Por debajo del umbral institucional' : 'Asistencia dentro del umbral'}
                icono={Users}
                tono={riesgoAsistencia ? 'ambar' : 'neutro'}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Clases programadas hoy</h3>
                  <p className="mt-0.5 text-xs text-gray-500">Horario, aula e inscritos por grupo.</p>
                </div>
                <Pildora>{clasesHoy.length}</Pildora>
              </div>

              {clasesHoy.length ? (
                <div className="space-y-3">
                  {clasesHoy.map(clase => (
                    <article
                      key={clase.idGrupo}
                      className={`rounded-xl border p-4 ${clase.enCurso === true ? 'border-gray-900 bg-gray-50/60' : 'border-gray-200'}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                            {formatearHora(clase.horaInicio)} - {formatearHora(clase.horaFin)}
                          </p>
                          <p className="mt-1 font-bold text-gray-900">{texto(clase.nombreMateria)}</p>
                          <p className="text-xs text-gray-500">
                            {texto(clase.codigoMateria)} · Grupo {texto(clase.codigoGrupo)}
                          </p>
                        </div>
                        {clase.enCurso === true
                          ? <Pildora tono="verde">En curso</Pildora>
                          : <Pildora>Programada</Pildora>}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                        <span className="font-medium">
                          Aula {texto(clase.aula)} · {numero(clase.totalInscritos)} inscritos
                        </span>
                        {clase.enCurso === true && (
                          <Link
                            to="/dashboard/asistencias"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-gray-800"
                          >
                            Ir a asistencias <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EstadoVacio titulo="Sin clases hoy" descripcion="No tienes clases programadas para el día de hoy." />
              )}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Estudiantes que requieren atención</h3>
                  <p className="mt-0.5 text-xs text-gray-500">Alertas de nota y asistencia del ciclo activo.</p>
                </div>
                <Pildora tono={alertas.length ? 'rojo' : 'neutro'}>{alertas.length}</Pildora>
              </div>

              {alertas.length ? (
                <div className="space-y-3">
                  {alertas.slice(0, 3).map(alerta => {
                    const tono = alerta.nivelRiesgo === 'ALTO' ? 'rojo' : 'ambar';
                    const promedio = numero(alerta.promedioActual);
                    const asistencia = numero(alerta.porcentajeAsistencia);
                    return (
                      <article key={alerta.idInscripcion} className="rounded-xl border border-gray-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Pildora tono={tono}>{texto(alerta.nivelRiesgo)}</Pildora>
                              <span className="font-mono text-xs text-gray-500">{texto(alerta.carnet)}</span>
                            </div>
                            <p className="mt-2 font-bold text-gray-900">{texto(alerta.nombreCompleto)}</p>
                            <p className="text-xs text-gray-500">
                              {texto(alerta.codigoMateria)} · {texto(alerta.nombreMateria)} · Grupo {texto(alerta.codigoGrupo)}
                            </p>
                          </div>
                          <Link
                            to={`/dashboard/mis-estudiantes/${alerta.idInscripcion}`}
                            title="Ver ficha"
                            aria-label={`Ver ficha de ${texto(alerta.nombreCompleto)}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 text-white transition-colors hover:bg-gray-800"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                          <p className="text-gray-500">
                            Promedio{' '}
                            <span className={`font-bold ${promedio < UMBRAL_NOTA ? 'text-red-600' : 'text-gray-900'}`}>
                              {formatoNumero(promedio)}
                            </span>
                          </p>
                          <p className="text-gray-500">
                            Asistencia{' '}
                            <span className={`font-bold ${asistencia < UMBRAL_ASISTENCIA ? 'text-amber-600' : 'text-gray-900'}`}>
                              {formatoNumero(asistencia, 0)}%
                            </span>
                          </p>
                        </div>
                        {lista(alerta.motivosAlerta).length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {lista(alerta.motivosAlerta).map((motivo, indice) => (
                              <Pildora key={`${motivo}-${indice}`} tono={tono}>{etiquetaMotivo(motivo)}</Pildora>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                  {alertas.length > 3 && (
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/mis-estudiantes?estado=ATENCION')}
                      className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-xs font-bold text-gray-900 transition-colors hover:bg-gray-50"
                    >
                      Ver más ({alertas.length - 3} restantes) →
                    </button>
                  )}
                </div>
              ) : (
                <EstadoVacio titulo="Sin alertas activas" descripcion="Tus estudiantes están dentro de los umbrales institucionales." />
              )}
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Rendimiento por grupo asignado</h3>
                <p className="mt-0.5 text-xs text-gray-500">Promedio, asistencia y estudiantes en riesgo por grupo.</p>
              </div>
              <Pildora>{resumenGrupos.length} grupos</Pildora>
            </div>

            {resumenGrupos.length ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {resumenGrupos.map(grupo => {
                  const asistenciaGrupo = numero(grupo.porcentajeAsistenciaGrupo);
                  const enRiesgo = numero(grupo.cantidadEnRiesgo);
                  const ancho = Math.min(100, Math.max(0, asistenciaGrupo));
                  return (
                    <article key={grupo.idGrupo} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                            {texto(grupo.codigoMateria)}
                          </p>
                          <h4 className="mt-1 font-bold text-gray-900">{texto(grupo.nombreMateria)}</h4>
                          <p className="text-xs text-gray-500">Grupo {texto(grupo.codigoGrupo)}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Pildora>{numero(grupo.totalInscritos)} inscritos</Pildora>
                          <Pildora tono={enRiesgo > 0 ? 'rojo' : 'neutro'}>{enRiesgo} en riesgo</Pildora>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Promedio del grupo</p>
                          <p className={`mt-1 text-2xl font-black ${numero(grupo.promedioGrupo) < UMBRAL_NOTA ? 'text-red-600' : 'text-gray-900'}`}>
                            {formatoNumero(grupo.promedioGrupo)}
                          </p>
                        </div>
                        <div>
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Asistencia</p>
                            <span className={`text-sm font-bold ${asistenciaGrupo < UMBRAL_ASISTENCIA ? 'text-amber-600' : 'text-gray-900'}`}>
                              {formatoNumero(asistenciaGrupo, 0)}%
                            </span>
                          </div>
                          <div className="relative mt-2 h-2 w-full rounded-full bg-gray-100">
                            <div
                              className={`h-2 rounded-full ${asistenciaGrupo < UMBRAL_ASISTENCIA ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${ancho}%` }}
                            />
                            <span className="absolute -top-1 left-[80%] h-4 w-px bg-gray-900/50" />
                          </div>
                          <p className="mt-1 text-[10px] text-gray-400">Referencia institucional: 80%</p>
                        </div>
                      </div>

                      {lista(grupo.horarios).length > 0 && (
                        <div className="mt-5 space-y-1.5">
                          {lista(grupo.horarios).map((horario, indice) => (
                            <p key={indice} className="rounded-lg bg-gray-50 px-3 py-2 text-xs font-medium text-gray-600">
                              {textoHorario(horario)}
                            </p>
                          ))}
                        </div>
                      )}

                      <div className="mt-5 flex flex-wrap gap-2">
                        <Link
                          to="/dashboard/notas"
                          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50"
                        >
                          Notas
                        </Link>
                        <Link
                          to="/dashboard/asistencias"
                          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50"
                        >
                          Asistencias
                        </Link>
                        <Link
                          to={`/dashboard/mis-estudiantes?idGrupo=${encodeURIComponent(grupo.idGrupo)}`}
                          className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-gray-800"
                        >
                          Estudiantes
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <EstadoVacio titulo="Sin grupos asignados" descripcion="No tienes grupos asignados para el ciclo activo." />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
