import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, UserX, Users, XCircle } from 'lucide-react';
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

async function pedirHistorial() {
  const token = localStorage.getItem('token');
  if (!token) throw new Error('No hay una sesión activa.');
  const respuesta = await apiInterceptor('/api/v1/docente/historial-ciclos', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    throw new Error(error.mensaje || error.message || `Error ${respuesta.status} del servidor`);
  }
  const datos = await respuesta.json().catch(() => ({}));
  const cuerpo = datos?.data ?? datos ?? {};
  if (Array.isArray(cuerpo)) return cuerpo;
  return lista(cuerpo.ciclos);
}

function Pildora({ children, tono = 'border-gray-200 bg-gray-50 text-gray-600' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${tono}`}>
      {children}
    </span>
  );
}

function Metrica({ etiqueta: nombre, valor, icono: Icono, tono = 'text-gray-900' }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{nombre}</p>
        {Icono && <Icono className={`h-4 w-4 ${tono}`} strokeWidth={1.8} />}
      </div>
      <p className={`mt-2 text-xl font-black ${tono}`}>{numero(valor)}</p>
    </div>
  );
}

export default function HistorialCiclosDocente() {
  const [ciclos, setCiclos] = useState([]);
  const [idCicloSeleccionado, setIdCicloSeleccionado] = useState('');
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const respuesta = await pedirHistorial();
        if (activo) setCiclos(respuesta);
      } catch (error) {
        if (activo) toast.error('No se pudo cargar el historial', { description: error.message });
      } finally {
        if (activo) setCargando(false);
      }
    })();
    return () => { activo = false; };
  }, []);

  const cicloActivo = ciclos.find(ciclo => String(ciclo.idCiclo) === String(idCicloSeleccionado)) ?? ciclos[0];
  const grupos = lista(cicloActivo?.grupos);
  const totalInscritos = grupos.reduce((total, grupo) => total + numero(grupo.totalInscritos), 0);

  return (
    <div className="w-full max-w-7xl pb-20 font-sans">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Historial de ciclos</h1>
          <p className="mt-1 text-sm text-gray-500">Métricas finales de los ciclos que has impartido.</p>
        </div>
        <Pildora>{ciclos.length} ciclos</Pildora>
      </div>

      {cargando ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-20 shadow-sm">
          <div className="mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
          <p className="text-sm font-medium text-gray-500">Cargando historial de ciclos...</p>
        </div>
      ) : !ciclos.length ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-20 text-center shadow-sm">
          <p className="text-sm font-semibold text-gray-900">Sin ciclos finalizados</p>
          <p className="mt-1 text-xs text-gray-500">Todavía no hay ciclos cerrados con grupos asignados.</p>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in duration-500">
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-500">Selecciona un ciclo</p>
            <div className="flex flex-wrap gap-2">
              {ciclos.map(ciclo => {
                const activo = String(ciclo.idCiclo) === String(cicloActivo?.idCiclo);
                return (
                  <button
                    key={ciclo.idCiclo}
                    type="button"
                    onClick={() => setIdCicloSeleccionado(ciclo.idCiclo)}
                    className={`inline-flex flex-col items-start gap-1 rounded-full border px-4 py-2 text-left text-xs font-bold transition-colors ${activo ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Ciclo {numero(ciclo.numeroCiclo)} · {texto(ciclo.anio)}
                    </span>
                    <span className={`pl-5 text-[10px] font-medium ${activo ? 'text-gray-300' : 'text-gray-500'}`}>
                      {texto(ciclo.codigoCiclo)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {cicloActivo && (
            <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Ciclo seleccionado</p>
                  <h2 className="mt-1 text-xl font-bold text-gray-900">
                    {texto(cicloActivo.codigoCiclo)} · Ciclo {numero(cicloActivo.numeroCiclo)} {texto(cicloActivo.anio)}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Pildora>{grupos.length} grupos</Pildora>
                  <Pildora>{totalInscritos} inscritos</Pildora>
                </div>
              </div>
            </section>
          )}

          {grupos.length ? (
            <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {grupos.map(grupo => {
                const asistencia = numero(grupo.porcentajeAsistenciaGrupo);
                const ancho = Math.min(100, Math.max(0, asistencia));
                return (
                  <article key={grupo.idGrupo} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-500">{texto(grupo.codigoMateria)}</p>
                        <h3 className="mt-1 font-bold text-gray-900">{texto(grupo.nombreMateria)}</h3>
                        <p className="text-xs text-gray-500">Grupo {texto(grupo.codigoGrupo)}</p>
                      </div>
                      <Pildora><Users className="h-3 w-3" /> {numero(grupo.totalInscritos)} inscritos</Pildora>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Metrica etiqueta="Aprobados" valor={grupo.aprobados} icono={CheckCircle2} tono="text-emerald-600" />
                      <Metrica etiqueta="Reprobados" valor={grupo.reprobados} icono={XCircle} tono="text-red-600" />
                      <Metrica etiqueta="Retirados" valor={grupo.retirados} icono={UserX} tono="text-gray-500" />
                      <Metrica etiqueta="Promedio" valor={formatoNumero(grupo.promedioGrupo)} tono="text-gray-900" />
                    </div>

                    <div className="mt-5 rounded-xl border border-gray-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Asistencia promedio</p>
                        <span className={`text-sm font-bold ${asistencia < 80 ? 'text-amber-600' : 'text-gray-900'}`}>
                          {formatoNumero(asistencia, 0)}%
                        </span>
                      </div>
                      <div className="relative mt-3 h-2 w-full rounded-full bg-gray-100">
                        <div
                          className={`h-2 rounded-full ${asistencia < 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${ancho}%` }}
                        />
                        <span className="absolute -top-1 left-[80%] h-4 w-px bg-gray-900/50" />
                      </div>
                      <p className="mt-1 text-[10px] text-gray-400">Referencia institucional: 80%</p>
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
              <p className="text-sm font-semibold text-gray-900">Sin grupos en este ciclo</p>
              <p className="mt-1 text-xs text-gray-500">Selecciona otro ciclo para ver sus métricas finales.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
