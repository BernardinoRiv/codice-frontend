import { useEffect, useState } from 'react';
import {
  ArrowRight, CalendarDays, Eye, GraduationCap, IdCard, MapPin, Search, UserPlus, Users,
} from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { puedeVerRuta } from '../../config/permisos';
import apiInterceptor from '../../services/apiInterceptor';

const accionesPrincipales = [
  { ruta: 'nuevo-ingreso', titulo: 'Registrar aspirante', descripcion: 'Inicia un trámite de nuevo ingreso.', icono: UserPlus },
  { ruta: 'directorio-estudiantes', titulo: 'Buscar estudiante', descripcion: 'Consulta el carné y el expediente académico.', icono: Search },
];

const accionesPersonal = [
  { ruta: 'registro-empleados', titulo: 'Registrar empleado', icono: IdCard },
  { ruta: 'directorio-empleados', titulo: 'Directorio de empleados', icono: Users },
  { ruta: 'registro-docente', titulo: 'Registrar docente', icono: UserPlus },
  { ruta: 'directorio-docentes', titulo: 'Directorio de docentes', icono: GraduationCap },
];

const formatoFecha = new Intl.DateTimeFormat('es-SV', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export default function InicioRegistroAcademico({ sesion, nombre }) {
  const { codigoCiclo } = useOutletContext() ?? {};
  const sede = sesion.payload?.nombreSede;
  const ciclo = codigoCiclo && !['...', 'undefined', 'null'].includes(codigoCiclo)
    ? codigoCiclo
    : null;
  const puedeVer = ruta => puedeVerRuta(sesion, `/dashboard/${ruta}`);
  const verDirectorio = puedeVer('directorio-estudiantes');
  const verExpediente = puedeVer('directorio-estudiantes/:idEstudiante');
  const principales = accionesPrincipales.filter(({ ruta }) => puedeVer(ruta));
  const personal = accionesPersonal.filter(({ ruta }) => puedeVer(ruta));
  const { token } = sesion;
  const [consulta, setConsulta] = useState(null);
  const resultado = consulta?.token === token ? consulta : null;
  const estudiantes = resultado?.estudiantes ?? [];

  useEffect(() => {
    if (!verDirectorio || !token) return;
    const controlador = new AbortController();

    async function cargarIngresos() {
      try {
        const respuesta = await apiInterceptor('/api/v1/estudiantes', {
          signal: controlador.signal,
        });
        if (!respuesta.ok) throw new Error('No se pudieron consultar los ingresos.');

        const datos = await respuesta.json();
        if (!Array.isArray(datos)) throw new Error('Respuesta inesperada del directorio.');

        const recientes = datos
          .filter(e => e.idEstudiante != null && e.fechaIngreso && Number.isFinite(Date.parse(e.fechaIngreso)))
          .sort((a, b) => b.fechaIngreso.localeCompare(a.fechaIngreso) || b.idEstudiante - a.idEstudiante)
          .slice(0, 5);

        if (!controlador.signal.aborted) {
          setConsulta({ token, estudiantes: recientes });
        }
      } catch {
        if (!controlador.signal.aborted) {
          setConsulta({ token, error: true });
        }
      }
    }

    cargarIngresos();
    return () => controlador.abort();
  }, [token, verDirectorio]);

  return (
    <div className="space-y-6 pb-10">
      <header className="rounded-2xl bg-slate-900 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-slate-300">Hola, {nombre} · Registrador académico</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Registro Académico</h1>
        {(sede || ciclo) && (
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-200">
            {sede && (
              <span className="flex items-center gap-2">
                <MapPin size={16} aria-hidden="true" />{sede}
              </span>
            )}
            {ciclo && (
              <span className="flex items-center gap-2">
                <CalendarDays size={16} aria-hidden="true" />Ciclo {ciclo}
              </span>
            )}
          </div>
        )}
      </header>

      {principales.length > 0 && (
        <nav aria-label="Admisión y estudiantes" className="grid gap-4 md:grid-cols-2">
          {principales.map(({ ruta, titulo, descripcion, icono: Icono }) => (
            <Link
              key={ruta}
              to={`/dashboard/${ruta}`}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
                <Icono size={21} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900">{titulo}</span>
                <span className="mt-1 block text-sm text-slate-600">{descripcion}</span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-slate-500 group-hover:text-blue-700" aria-hidden="true" />
            </Link>
          ))}
        </nav>
      )}

      {verDirectorio && (
        <section aria-labelledby="ingresos-recientes" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-6">
            <h2 id="ingresos-recientes" className="text-lg font-bold text-slate-900">Ingresos recientes</h2>
            <Link to="/dashboard/directorio-estudiantes" className="text-sm font-semibold text-blue-700 hover:underline">
              Ver directorio
            </Link>
          </div>

          {estudiantes.length > 0 ? (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {estudiantes.map(({ idEstudiante, nombres, apellidos, carnet, fechaIngreso, carreras }) => {
                const nombreEstudiante = [nombres, apellidos].filter(Boolean).join(' ') || 'Estudiante';
                const programas = [...new Set((carreras ?? []).map(c => c.nombreCarrera).filter(Boolean))];

                return (
                  <li key={idEstudiante} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:gap-x-5 sm:px-6">
                    <div className="break-words">
                      <div className="font-semibold text-slate-900">{nombreEstudiante}</div>
                      {carnet && <div className="text-sm text-slate-600">{carnet}</div>}
                    </div>
                    {verExpediente && (
                      <Link
                        to={`/dashboard/directorio-estudiantes/${idEstudiante}`}
                        aria-label={`Ver expediente de ${nombreEstudiante}`}
                        title="Ver expediente"
                        className="col-start-2 row-start-1 grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600 sm:col-start-4"
                      >
                        <Eye size={17} aria-hidden="true" />
                      </Link>
                    )}
                    <div className="col-start-1 row-start-2 break-words text-sm text-slate-600 sm:col-start-2 sm:row-start-1">
                      {programas.join(' · ') || 'Carrera sin registrar'}
                    </div>
                    <time dateTime={fechaIngreso} className="col-start-2 row-start-2 text-sm text-slate-600 sm:col-start-3 sm:row-start-1">
                      {formatoFecha.format(new Date(fechaIngreso))}
                    </time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p role="status" className="px-5 pb-5 text-sm text-slate-600 sm:px-6">
              {resultado?.error
                ? 'No se pudieron cargar los ingresos recientes.'
                : resultado
                  ? 'Aún no hay estudiantes con fecha de ingreso registrada.'
                  : 'Cargando ingresos recientes…'}
            </p>
          )}
        </section>
      )}

      {personal.length > 0 && (
        <section aria-labelledby="personal-registro" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:px-6">
          <h2 id="personal-registro" className="text-lg font-bold text-slate-900">Personal</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {personal.map(({ ruta, titulo, icono: Icono }) => (
              <Link
                key={ruta}
                to={`/dashboard/${ruta}`}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <Icono size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
                {titulo}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
