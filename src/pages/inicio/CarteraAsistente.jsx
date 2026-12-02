import { useEffect, useId, useState } from 'react';
import { Eye } from 'lucide-react';
import apiInterceptor from '../../services/apiInterceptor';
import { normalizarBusqueda } from '../../utils/validacionesRegistro';

const moneda = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const panel = 'min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm';
const campo = 'rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm';
const celda = 'px-3 py-2.5';
const dinero = valor => moneda.format(Number(valor ?? 0));

const tonos = {
  neutral: 'border-gray-200 bg-white text-slate-800',
  cobrado: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  pendiente: 'border-rose-200 bg-rose-50 text-rose-800',
  vencido: 'border-red-300 bg-red-100 text-red-900',
  proximo: 'border-amber-200 bg-amber-50 text-amber-900',
  beca: 'border-violet-200 bg-violet-50 text-violet-800',
};

function Indicadores({ items }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(([nombre, valor, tono = 'neutral', accion]) => (
        <div
          key={nombre}
          className={`min-w-0 rounded-2xl border p-5 shadow-sm ${tonos[tono]}`}
        >
          <p className="text-sm font-medium">{nombre}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-2xl font-semibold tabular-nums">{valor}</p>
            {accion}
          </div>
        </div>
      ))}
    </div>
  );
}

function Tabla({ filas, columnas }) {
  if (!filas.length) {
    return (
      <p className="mt-3 text-sm text-slate-600">
        No hay datos para esta selección.
      </p>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columnas.map(([nombre]) => (
              <th className={celda} scope="col" key={nombre}>{nombre}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filas.map(fila => (
            <tr key={fila.id ?? fila.nombre}>
              {columnas.map(([nombre, valor], i) =>
                i === 0 ? (
                  <th key={nombre} scope="row" className={`${celda} font-medium`}>
                    {valor(fila)}
                  </th>
                ) : (
                  <td key={nombre} className={`${celda} whitespace-nowrap tabular-nums`}>
                    {valor(fila)}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CarteraAsistente({ token, ruta, beneficios }) {
  const [ciclo, setCiclo] = useState('');
  const [resultado, setResultado] = useState(null);
  const [busquedas, setBusquedas] = useState({ beneficios: '', cartera: '' });
  const [agrupar, setAgrupar] = useState('carreras');
  const [actualizacion, setActualizacion] = useState(0);
  const [verMora, setVerMora] = useState(false);
  const [buscarMora, setBuscarMora] = useState('');
  const detalleMoraId = useId();

  const vista = beneficios ? 'beneficios' : 'cartera';
  const buscar = busquedas[vista];
  const setBuscar = texto => setBusquedas(anterior => ({ ...anterior, [vista]: texto }));

  useEffect(() => {
    const control = new AbortController();
    const query = ciclo ? `?${new URLSearchParams({ ciclo })}` : '';

    apiInterceptor(`${ruta}/cartera${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: control.signal,
    })
      .then(async response => {
        if (!response.ok) throw new Error('No se pudo consultar el ciclo.');
        const datos = await response.json();
        if (!control.signal.aborted) setResultado({ ciclo, actualizacion, datos });
      })
      .catch(error => {
        if (!control.signal.aborted) {
          setResultado({ ciclo, actualizacion, error: error.message });
        }
      });

    return () => control.abort();
  }, [ciclo, actualizacion, ruta, token]);

  const actual = resultado?.ciclo === ciclo && resultado.actualizacion === actualizacion
    ? resultado
    : null;
  const datos = actual?.datos;
  const opciones = resultado?.datos?.ciclos ?? [];
  const filas = (datos?.[beneficios ? 'beneficios' : agrupar] ?? []).filter(fila =>
    normalizarBusqueda(fila.nombre).includes(normalizarBusqueda(buscar))
  );

  const detalleMora = datos?.detalleMora;
  const filtroMora = normalizarBusqueda(buscarMora);
  const filasMora = verMora ? (detalleMora ?? []).filter(fila =>
    normalizarBusqueda(fila.nombre).includes(filtroMora)
    || normalizarBusqueda(fila.carnet).includes(filtroMora)
  ) : [];

  return (
    <div className="space-y-4">
      <div className={`${panel} flex flex-wrap items-end gap-3`}>
        <label className="space-y-1 text-sm font-medium">
          <span className="block">Ciclo académico</span>
          <select
            value={ciclo || String(datos?.ciclo ?? '')}
            className={campo}
            onChange={event => {
              setCiclo(event.target.value);
              setBuscar('');
              setBuscarMora('');
            }}
          >
            {!opciones.length && <option value="">Seleccionar ciclo</option>}
            {opciones.map(opcion => (
              <option key={opcion.id} value={opcion.id}>{opcion.codigo}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={campo}
          onClick={() => setActualizacion(valor => valor + 1)}
        >
          Actualizar
        </button>

        {datos?.fechaCorte && (
          <p className="text-sm text-slate-600">
            Saldo al {datos.fechaCorte} · Sede académica asignada
          </p>
        )}
      </div>

      {!actual && <p role="status">Consultando el ciclo…</p>}
      {actual?.error && <p role="alert" className={panel}>{actual.error}</p>}
      {datos && !datos.ciclo && (
        <p className={panel}>No hay un ciclo disponible para esta consulta.</p>
      )}

      {datos?.ciclo && (beneficios ? (
        <>
          <Indicadores items={[
            ['Descuentos y becas aplicados', dinero(datos.descuento), 'beca'],
            ['Reducción por tarifa becaria estimada', dinero(datos.reduccion), 'beca'],
          ]} />

          <div className={panel}>
            <h3 className="font-semibold">Cobertura por beneficio en el ciclo</h3>
            <p className="my-2 text-sm text-slate-600">
              Los cobros y saldos de la tabla corresponden a los cargos beneficiados.
              Un estudiante puede aparecer en más de un tipo de beneficio.
            </p>

            <label className="space-y-1 text-sm font-medium">
              <span className="block">Buscar beneficio</span>
              <input
                type="search"
                className={campo}
                value={buscar}
                onChange={event => setBuscar(event.target.value)}
              />
            </label>

            <Tabla filas={filas} columnas={[
              ['Beneficio', f => f.nombre],
              ['Estudiantes', f => f.estudiantes],
              ['Descuento o beca', f => dinero(f.descuento)],
              ['Tarifa reducida estimada', f => dinero(f.reduccion)],
              ['Cobrado', f => dinero(f.cobrado)],
              ['Pendiente', f => dinero(f.pendiente)],
            ]} />
          </div>
        </>
      ) : (
        <>
          <Indicadores items={[
            ['Cargos netos generados', dinero(datos.generado)],
            ['Cobrado aplicado al ciclo', dinero(datos.cobrado), 'cobrado'],
            ['Saldo pendiente', dinero(datos.pendiente), 'pendiente'],
            ['Saldo vencido', dinero(datos.vencido), 'vencido'],
            ['Estudiantes en mora', datos.estudiantesEnMora, 'vencido', (
              <button
                type="button"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-white hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-expanded={verMora}
                aria-controls={detalleMoraId}
                aria-label={verMora ? 'Ocultar estudiantes en mora' : 'Ver estudiantes en mora'}
                title={verMora ? 'Ocultar estudiantes en mora' : 'Ver estudiantes en mora'}
                onClick={() => setVerMora(abierto => !abierto)}
              >
                <Eye size={18} aria-hidden="true" />
              </button>
            )],
            ['Matrículas pendientes de pago', datos.matriculasPendientes],
            ['Por vencer hoy y próximos 7 días', dinero(datos.vencimiento7), 'proximo'],
            ['Recargos generados', dinero(datos.recargos)],
          ]} />

          <section id={detalleMoraId} hidden={!verMora} className={panel}>
            <h3 className="font-semibold">Estudiantes en mora</h3>

            {!Array.isArray(detalleMora) ? (
              <p className="mt-2 text-sm text-slate-600">
                El listado estará disponible cuando se actualice la API.
              </p>
            ) : detalleMora.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                No hay estudiantes en mora para este ciclo.
              </p>
            ) : (
              <>
                <label className="mt-3 block space-y-1 text-sm font-medium">
                  <span className="block">Buscar por nombre o carné</span>
                  <input
                    type="search"
                    className={campo}
                    value={buscarMora}
                    onChange={event => setBuscarMora(event.target.value)}
                  />
                </label>

                <p className="mt-2 text-sm text-slate-600" role="status">
                  {filasMora.length} de {detalleMora.length} estudiantes
                </p>

                <Tabla filas={filasMora} columnas={[
                  ['Carné', f => f.carnet],
                  ['Estudiante', f => f.nombre],
                  ['Cargos vencidos', f => f.cargos],
                  ['Vencimiento más antiguo', f => f.vencimiento],
                  ['Días de atraso', f => f.diasAtraso],
                  ['Saldo vencido', f => dinero(f.saldo)],
                ]} />
              </>
            )}
          </section>

          <div className={panel}>
            <h3 className="font-semibold">Antigüedad del saldo vencido</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-4">
              {[
                ['1–30 días', datos.mora30],
                ['31–60 días', datos.mora60],
                ['Más de 60 días', datos.moraMayor60],
                ['Pendiente sin fecha de vencimiento', datos.sinVencimiento],
              ].map(([label, valor]) => (
                <div key={label}>
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-1 font-semibold">{dinero(valor)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={panel}>
            <h3 className="font-semibold">Desglose de cartera</h3>

            <div className="mt-3 flex flex-wrap gap-3">
              <label className="space-y-1 text-sm font-medium">
                <span className="block">Agrupar por</span>
                <select
                  className={campo}
                  value={agrupar}
                  onChange={event => {
                    setAgrupar(event.target.value);
                    setBuscar('');
                  }}
                >
                  <option value="carreras">Carrera</option>
                  <option value="conceptos">Concepto de cobro</option>
                </select>
              </label>

              <label className="space-y-1 text-sm font-medium">
                <span className="block">
                  Buscar {agrupar === 'carreras' ? 'carrera' : 'concepto'}
                </span>
                <input
                  type="search"
                  className={campo}
                  value={buscar}
                  onChange={event => setBuscar(event.target.value)}
                />
              </label>
            </div>

            <Tabla filas={filas} columnas={[
              ['Nombre', f => f.nombre],
              ['Cobrado', f => dinero(f.cobrado)],
              ['Pendiente', f => dinero(f.pendiente)],
              ['Vencido', f => dinero(f.vencido)],
            ]} />
          </div>
        </>
      ))}
    </div>
  );
}