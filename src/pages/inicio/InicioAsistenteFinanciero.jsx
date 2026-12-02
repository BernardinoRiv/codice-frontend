import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';
import { normalizarBusqueda } from '../../utils/validacionesRegistro';
import CarteraAsistente from './CarteraAsistente';

const RUTA = '/api/v1/finanzas/recaudacion-cajeros';
const zona = 'America/El_Salvador';
const moneda = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const metodos = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'];

function periodoDesde(periodo) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());

  const campos = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  const hasta = `${campos.year}-${campos.month}-${campos.day}`;
  const inicio = new Date(`${hasta}T00:00:00Z`);

  if (periodo === 'semana') {
    inicio.setUTCDate(inicio.getUTCDate() - (inicio.getUTCDay() + 6) % 7);
  } else if (periodo === 'mes') {
    inicio.setUTCDate(1);
  } else {
    inicio.setUTCDate(inicio.getUTCDate() - periodo + 1);
  }

  return { desde: inicio.toISOString().slice(0, 10), hasta };
}

function agrupar(filas) {
  const operadores = new Map();

  for (const fila of filas) {
    const id = fila.idOperador;
    const actual = operadores.get(id) ?? {
      id,
      nombre: fila.operador?.trim() || 'Sin operador identificado',
      operaciones: 0,
      total: 0,
      porMetodo: {},
    };

    const monto = Math.round(Number(fila.total) * 100);
    actual.operaciones += Number(fila.operaciones);
    actual.total += monto;
    actual.porMetodo[fila.metodo] = (actual.porMetodo[fila.metodo] ?? 0) + monto;
    operadores.set(id, actual);
  }

  return [...operadores.values()].sort(
    (a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre)
  );
}

const dinero = centavos => moneda.format(centavos / 100);

async function consultar(ruta, rango, token, signal) {
  const respuesta = await apiInterceptor(`${ruta}?${new URLSearchParams(rango)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (!respuesta.ok) {
    throw new Error('No se pudo consultar la recaudación. Intenta de nuevo.');
  }

  return respuesta.json();
}

export default function InicioAsistenteFinanciero({ token }) {
  const [rango, setRango] = useState(() => periodoDesde(1));
  const [borrador, setBorrador] = useState(rango);
  const [revision, setRevision] = useState(0);
  const [consulta, setConsulta] = useState(null);
  const [operador, setOperador] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [descargando, setDescargando] = useState(null);
  const [seccion, setSeccion] = useState('recaudacion');
  const [nombre, setNombre] = useState('');
  const [metodo, setMetodo] = useState('');
  const [busquedaDetalle, setBusquedaDetalle] = useState('');
  const [referencia, setReferencia] = useState('');
  const [pagina, setPagina] = useState(0);

  useEffect(() => {
    const control = new AbortController();

    consultar(RUTA, rango, token, control.signal)
      .then(datos => {
        if (!control.signal.aborted) setConsulta({ rango, revision, datos });
      })
      .catch(error => {
        if (!control.signal.aborted) setConsulta({ rango, revision, error: error.message });
      });

    return () => control.abort();
  }, [rango, revision, token]);

  useEffect(() => {
    if (!operador || seccion !== 'recaudacion') return;

    const control = new AbortController();

    consultar(
      `${RUTA}/${operador.id}/detalle`,
      { ...rango, metodo, buscar: busquedaDetalle, pagina },
      token,
      control.signal
    )
      .then(datos => {
        if (!control.signal.aborted) {
          setDetalle({ operador, metodo, busquedaDetalle, pagina, ...datos });
        }
      })
      .catch(error => {
        if (!control.signal.aborted) {
          setDetalle({ operador, metodo, busquedaDetalle, pagina, error: error.message });
        }
      });

    return () => control.abort();
  }, [operador, rango, token, metodo, busquedaDetalle, pagina, seccion]);

  const resultado = consulta?.rango === rango && consulta?.revision === revision
    ? consulta
    : null;

  const porCajero = useMemo(() => agrupar(resultado?.datos?.filas ?? []), [resultado]);

  const visibles = useMemo(() => agrupar((resultado?.datos?.filas ?? []).filter(fila =>
    (!metodo || fila.metodo === metodo) &&
    normalizarBusqueda(fila.operador?.trim() || 'Sin operador identificado')
      .includes(normalizarBusqueda(nombre))
  )), [resultado, nombre, metodo]);

  const movimientos = operador && detalle?.operador === operador &&
    detalle?.metodo === metodo && detalle?.busquedaDetalle === busquedaDetalle &&
    detalle?.pagina === pagina ? detalle : null;

  const invalido = !borrador.desde || !borrador.hasta || borrador.hasta < borrador.desde;
  const total = porCajero.reduce((suma, fila) => suma + fila.total, 0);
  const operaciones = porCajero.reduce((suma, fila) => suma + fila.operaciones, 0);
  const subtotal = visibles.reduce((suma, fila) => suma + fila.total, 0);
  const operacionesVisibles = visibles.reduce((suma, fila) => suma + fila.operaciones, 0);
  const graficos = visibles.slice(0, 12).map(fila => ({ ...fila, importe: fila.total / 100 }));

  function aplicar(fechas) {
    setBorrador(fechas);
    setRango(fechas);
    setRevision(valor => valor + 1);
    setOperador(null);
    setDetalle(null);
  }

  function seleccionar(fila) {
    if (operador?.id === fila.id) return;

    setOperador(fila);
    setPagina(0);
    setReferencia('');
    setBusquedaDetalle('');
    setDetalle(null);
  }

  function exportarResumen() {
    const limpiar = valor => {
      const texto = String(valor ?? '');
      const seguro = /^\s*[=+@-]/.test(texto) ? "'" + texto : texto;
      return '"' + seguro.replaceAll('"', '""') + '"';
    };

    const filas = [
      ['Sede', 'Desde', 'Hasta', 'Operador', 'Operaciones', 'Efectivo USD', 'Tarjeta USD', 'Transferencia USD', 'Total USD'],
      ...visibles.map(fila => [
        resultado.datos.sede,
        rango.desde,
        rango.hasta,
        fila.nombre,
        fila.operaciones,
        ...metodos.map(m => ((fila.porMetodo[m] ?? 0) / 100).toFixed(2)),
        (fila.total / 100).toFixed(2),
      ]),
    ];

    const contenido = filas.map(fila => fila.map(limpiar).join(',')).join('\r\n');
    const url = URL.createObjectURL(
      new Blob(['\uFEFF', contenido], { type: 'text/csv;charset=utf-8' })
    );
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `recaudacion-${rango.desde}-${rango.hasta}.csv`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function descargar(movimiento) {
    setDescargando(movimiento.idPago);

    try {
      const respuesta = await apiInterceptor(
        `/api/v1/finanzas/pagos/${movimiento.idPago}/comprobante`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!respuesta.ok) throw new Error('No se pudo descargar el comprobante.');

      const url = URL.createObjectURL(await respuesta.blob());
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `comprobante-${movimiento.idPago}.pdf`;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDescargando(null);
    }
  }

  const panel = 'min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm';
  const boton = 'rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline focus-visible:outline-2';
  const celda = 'px-3 py-3';

  return (
    <section className="space-y-5 text-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Seguimiento financiero</h2>
          <p className="mt-1 text-sm text-slate-600">{resultado?.datos?.sede}</p>
        </div>
        <Link className={boton} to="/dashboard/facturas">Ir a Facturas</Link>
      </div>

      <nav aria-label="Secciones financieras" className="flex flex-wrap gap-2">
        {[
          ['recaudacion', 'Recaudación'],
          ['cartera', 'Cartera'],
          ['beneficios', 'Becas y descuentos'],
        ].map(([id, etiqueta]) => (
          <button
            key={id}
            type="button"
            aria-pressed={seccion === id}
            onClick={() => setSeccion(id)}
            className={`${boton} ${seccion === id ? 'border-teal-700 bg-teal-50 text-teal-900' : ''}`}
          >
            {etiqueta}
          </button>
        ))}
      </nav>

      {seccion !== 'recaudacion' && (
        <CarteraAsistente token={token} beneficios={seccion === 'beneficios'} ruta={RUTA} />
      )}

      {seccion === 'recaudacion' && (
        <>
          <form
            className={panel}
            onSubmit={event => {
              event.preventDefault();
              if (!invalido) aplicar(borrador);
            }}
          >
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1 text-sm font-medium">
                <span className="block">Desde</span>
                <input
                  className={boton}
                  type="date"
                  required
                  value={borrador.desde}
                  onChange={event => setBorrador({ ...borrador, desde: event.target.value })}
                />
              </label>

              <label className="space-y-1 text-sm font-medium">
                <span className="block">Hasta</span>
                <input
                  className={boton}
                  type="date"
                  required
                  value={borrador.hasta}
                  onChange={event => setBorrador({ ...borrador, hasta: event.target.value })}
                />
              </label>

              <button
                type="submit"
                disabled={invalido}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Consultar
              </button>
              <button type="button" className={boton} onClick={() => aplicar(periodoDesde(1))}>
                Hoy
              </button>
              <button type="button" className={boton} onClick={() => aplicar(periodoDesde(7))}>
                Últimos 7 días
              </button>
              <button type="button" className={boton} onClick={() => aplicar(periodoDesde('semana'))}>
                Esta semana
              </button>
              <button type="button" className={boton} onClick={() => aplicar(periodoDesde('mes'))}>
                Este mes
              </button>
            </div>
            {invalido && <p className="mt-2 text-sm text-rose-700">Selecciona las dos fechas en orden.</p>}
          </form>

          {!resultado && <p role="status">Cargando recaudación…</p>}
          {resultado?.error && <p role="alert" className={panel}>{resultado.error}</p>}

          {resultado?.datos && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
                  <p className="text-sm font-medium text-emerald-800">Total de ventanilla</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">
                    {dinero(total)}
                  </p>
                </div>

                <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm">
                  <p className="text-sm font-medium text-slate-600">Operaciones aprobadas</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                    {operaciones}
                  </p>
                </div>
              </div>

              {!porCajero.length ? (
                <p className={panel}>No hay cobros de ventanilla para el período seleccionado.</p>
              ) : (
                <div className={panel}>
                  <div className="mb-4 flex flex-wrap items-end gap-3">
                    <label className="space-y-1 text-sm font-medium">
                      <span className="block">Buscar operador</span>
                      <input
                        type="search"
                        className={boton}
                        placeholder="Nombre del cajero"
                        value={nombre}
                        onChange={event => {
                          setNombre(event.target.value);
                          setOperador(null);
                        }}
                      />
                    </label>

                    <label className="space-y-1 text-sm font-medium">
                      <span className="block">Método de pago</span>
                      <select
                        className={boton}
                        value={metodo}
                        onChange={event => {
                          setMetodo(event.target.value);
                          setPagina(0);
                        }}
                      >
                        <option value="">Todos los métodos</option>
                        {metodos.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>

                    <button
                      type="button"
                      className={boton}
                      disabled={!visibles.length}
                      onClick={exportarResumen}
                    >
                      Exportar resumen CSV
                    </button>
                  </div>

                  <h3 className="font-semibold">Cobros aprobados de ventanilla por operador</h3>
                  <p className="my-2 text-sm text-slate-600">
                    Subtotal filtrado: {dinero(subtotal)} · {operacionesVisibles} operaciones
                  </p>

                  {!visibles.length ? (
                    <p>No hay operadores que coincidan con los filtros.</p>
                  ) : (
                    <>
                      {visibles.length > 12 && (
                        <p className="text-sm text-slate-600">
                          El gráfico muestra los 12 operadores con mayor recaudación. La tabla incluye todos.
                        </p>
                      )}

                      <div className="min-w-0" style={{ height: Math.max(220, graficos.length * 32 + 45) }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={graficos} layout="vertical" margin={{ left: 0, right: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis type="number" tickFormatter={valor => moneda.format(valor)} tick={{ fontSize: 11 }} />
                            <YAxis
                              type="category"
                              dataKey="nombre"
                              width={145}
                              tick={{ fontSize: 11 }}
                              tickFormatter={valor => valor.length > 23 ? valor.slice(0, 21) + '…' : valor}
                            />
                            <Tooltip formatter={valor => moneda.format(valor)} />
                            <Bar
                              dataKey="importe"
                              name="Total cobrado"
                              fill="#0f766e"
                              radius={[0, 6, 6, 0]}
                              onClick={dato => dato.payload?.id != null && seleccionar(dato.payload)}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50">
                            <tr>
                              {['Operador', 'Operaciones', 'Efectivo', 'Tarjeta', 'Transferencia', 'Total'].map(label => (
                                <th key={label} scope="col" className={celda}>{label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {visibles.map(fila => (
                              <tr
                                key={fila.id ?? 'sin-operador'}
                                className={operador?.id === fila.id ? 'bg-teal-50' : ''}
                              >
                                <th scope="row" className={celda}>
                                  {fila.id == null ? fila.nombre : (
                                    <button
                                      type="button"
                                      aria-pressed={operador?.id === fila.id}
                                      onClick={() => seleccionar(fila)}
                                      className="text-teal-800 underline underline-offset-2"
                                    >
                                      {fila.nombre}
                                    </button>
                                  )}
                                </th>
                                <td className={celda}>{fila.operaciones}</td>
                                {metodos.map(m => (
                                  <td key={m} className={celda}>{dinero(fila.porMetodo[m] ?? 0)}</td>
                                ))}
                                <td className={`${celda} font-bold`}>{dinero(fila.total)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {operador && (
            <section className={panel}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Movimientos de {operador.nombre}</h3>
                <button type="button" className={boton} onClick={() => setOperador(null)}>
                  Cerrar detalle
                </button>
              </div>

              <form
                className="mb-3 flex flex-wrap items-end gap-2"
                onSubmit={event => {
                  event.preventDefault();
                  setBusquedaDetalle(referencia.trim());
                  setPagina(0);
                }}
              >
                <label className="space-y-1 text-sm font-medium">
                  <span className="block">Factura o referencia</span>
                  <input
                    type="search"
                    className={boton}
                    maxLength={100}
                    value={referencia}
                    onChange={event => setReferencia(event.target.value)}
                  />
                </label>
                <button className={boton} type="submit">Buscar movimiento</button>
              </form>

              {!movimientos && <p role="status">Cargando movimientos…</p>}
              {movimientos?.error && <p role="alert">{movimientos.error}</p>}
              {movimientos?.filas?.length === 0 && <p>No hay movimientos en el período.</p>}

              {movimientos?.filas?.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        {['Fecha y hora', 'Concepto', 'Método', 'Monto', 'Comprobante'].map(label => (
                          <th key={label} scope="col" className={celda}>{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {movimientos.filas.map(fila => (
                        <tr key={fila.idPago}>
                          <td className={celda}>{fila.fecha}</td>
                          <td className={celda}>{fila.conceptos || '—'}</td>
                          <td className={celda}>{fila.metodo}</td>
                          <td className={celda}>{moneda.format(fila.total)}</td>
                          <td className={celda}>
                            {fila.idFactura ? (
                              <button
                                type="button"
                                disabled={descargando != null}
                                onClick={() => descargar(fila)}
                                className="font-semibold text-teal-800 underline underline-offset-2"
                                aria-label={`Descargar comprobante ${fila.numeroFactura}`}
                              >
                                {descargando === fila.idPago ? 'Descargando…' : fila.numeroFactura}
                              </button>
                            ) : fila.referencia || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {movimientos?.filas && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={boton}
                    disabled={pagina === 0}
                    onClick={() => setPagina(pagina - 1)}
                  >
                    Anterior
                  </button>
                  <span className="text-sm">Página {pagina + 1}</span>
                  <button
                    type="button"
                    className={boton}
                    disabled={!movimientos.haySiguiente}
                    onClick={() => setPagina(pagina + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}