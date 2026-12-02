import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Download, Eye, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';
import { normalizarBusqueda } from '../../utils/validacionesRegistro';
import CarteraAsistente from './CarteraAsistente';

const RUTA = '/api/v1/finanzas/recaudacion-cajeros';
const ZONA_CAJA = 'America/El_Salvador';
const METODOS = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'];

const moneda = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const fechaCorta = new Intl.DateTimeFormat('es-SV', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const nombreMes = new Intl.DateTimeFormat('es-SV', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const fechaCaja = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_CAJA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const accesosRapidos = [
  ['hoy', 'Hoy'],
  ['treinta', 'Últimos 30 días'],
  ['este-mes', 'Este mes'],
];

const panel = 'min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm';
const boton = 'rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const botonPrincipal = 'rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const campo = 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100 sm:w-auto sm:text-sm';
const celda = 'px-3 py-3';

function hoyEnCaja() {
  const partes = fechaCaja.formatToParts(new Date());
  const campos = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return `${campos.year}-${campos.month}-${campos.day}`;
}

function fechaUTC(valor) {
  return new Date(`${valor}T00:00:00Z`);
}

function periodoRapido(tipo) {
  const hasta = hoyEnCaja();
  const inicio = fechaUTC(hasta);

  if (tipo === 'este-mes') {
    inicio.setUTCDate(1);
  } else if (tipo === 'treinta') {
    inicio.setUTCDate(inicio.getUTCDate() - 29);
  } else if (tipo === 'semana-inicial') {
    inicio.setUTCDate(inicio.getUTCDate() - 6);
  }

  return {
    tipo,
    desde: inicio.toISOString().slice(0, 10),
    hasta,
  };
}

function periodoPorMes(mes) {
  const hoy = hoyEnCaja();

  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ||
    mes.startsWith('0000') ||
    mes > hoy.slice(0, 7)
  ) {
    return null;
  }

  const desde = `${mes}-01`;

  if (mes === hoy.slice(0, 7)) {
    return { tipo: 'mes-elegido', desde, hasta: hoy };
  }

  const fin = fechaUTC(desde);
  fin.setUTCMonth(fin.getUTCMonth() + 1, 0);

  return {
    tipo: 'mes-elegido',
    desde,
    hasta: fin.toISOString().slice(0, 10),
  };
}

function etiquetaPeriodo(rango) {
  if (rango.tipo === 'semana-inicial') return 'Últimos 7 días';
  if (rango.tipo === 'personalizado') return 'Fechas personalizadas';
  if (rango.tipo === 'mes-elegido') return nombreMes.format(fechaUTC(rango.desde));
  return accesosRapidos.find(([tipo]) => tipo === rango.tipo)?.[1] ?? 'Período';
}

function fechasDelPeriodo(rango) {
  const desde = fechaCorta.format(fechaUTC(rango.desde));

  if (rango.desde === rango.hasta) return desde;

  return `${desde} – ${fechaCorta.format(fechaUTC(rango.hasta))}`;
}

function claseFiltro(activo) {
  const base = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';

  return activo
    ? `${base} border-teal-700 bg-teal-50 text-teal-900`
    : `${base} border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`;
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

async function consultar(ruta, parametros, token, signal) {
  const respuesta = await apiInterceptor(`${ruta}?${new URLSearchParams(parametros)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (!respuesta.ok) {
    throw new Error('No se pudo consultar la recaudación. Intenta de nuevo.');
  }

  return respuesta.json();
}

export default function InicioAsistenteFinanciero({ token }) {
  const [rango, setRango] = useState(() => periodoRapido('semana-inicial'));
  const [editor, setEditor] = useState(null);
  const [mesElegido, setMesElegido] = useState(() => rango.hasta.slice(0, 7));
  const [borrador, setBorrador] = useState(() => ({
    desde: rango.desde,
    hasta: rango.hasta,
  }));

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

    consultar(RUTA, { desde: rango.desde, hasta: rango.hasta }, token, control.signal)
      .then(datos => {
        if (!control.signal.aborted) setConsulta({ rango, datos });
      })
      .catch(error => {
        if (!control.signal.aborted) setConsulta({ rango, error: error.message });
      });

    return () => control.abort();
  }, [rango, token]);

  useEffect(() => {
    if (!operador || seccion !== 'recaudacion') return;

    const control = new AbortController();

    consultar(
      `${RUTA}/${operador.id}/detalle`,
      {
        desde: rango.desde,
        hasta: rango.hasta,
        metodo,
        buscar: busquedaDetalle,
        pagina,
      },
      token,
      control.signal
    )
      .then(datos => {
        if (!control.signal.aborted) {
          setDetalle({ operador, rango, metodo, busquedaDetalle, pagina, ...datos });
        }
      })
      .catch(error => {
        if (!control.signal.aborted) {
          setDetalle({ operador, rango, metodo, busquedaDetalle, pagina, error: error.message });
        }
      });

    return () => control.abort();
  }, [operador, rango, token, metodo, busquedaDetalle, pagina, seccion]);

  useEffect(() => {
    if (operador) document.getElementById('titulo-movimientos')?.focus();
  }, [operador]);

  const resultado = consulta?.rango === rango ? consulta : null;

  const porCajero = useMemo(
    () => agrupar(resultado?.datos?.filas ?? []),
    [resultado]
  );

  const visibles = useMemo(() => {
    const texto = normalizarBusqueda(nombre);
    const filas = resultado?.datos?.filas ?? [];

    return agrupar(filas.filter(fila =>
      (!metodo || fila.metodo === metodo) &&
      normalizarBusqueda(fila.operador?.trim() || 'Sin operador identificado').includes(texto)
    ));
  }, [resultado, nombre, metodo]);

  const movimientos =
    operador &&
    detalle?.operador === operador &&
    detalle.rango === rango &&
    detalle.metodo === metodo &&
    detalle.busquedaDetalle === busquedaDetalle &&
    detalle.pagina === pagina
      ? detalle
      : null;

  const total = porCajero.reduce((suma, fila) => suma + fila.total, 0);
  const operaciones = porCajero.reduce((suma, fila) => suma + fila.operaciones, 0);
  const subtotal = visibles.reduce((suma, fila) => suma + fila.total, 0);
  const operacionesVisibles = visibles.reduce((suma, fila) => suma + fila.operaciones, 0);
  const destacados = visibles.slice(0, 12);

  const fechasInvertidas = Boolean(
    borrador.desde && borrador.hasta && borrador.hasta < borrador.desde
  );
  const fechasIncompletas = !borrador.desde || !borrador.hasta;
  const mesActual = hoyEnCaja().slice(0, 7);
  const rangoMesElegido = periodoPorMes(mesElegido);

  function aplicar(nuevoRango) {
    setRango(nuevoRango);
    setEditor(null);
    setOperador(null);
    setDetalle(null);
    setPagina(0);
  }

  function abrirEditor(tipo) {
    if (editor === tipo) {
      setEditor(null);
      return;
    }

    if (tipo === 'mes') {
      setMesElegido(rango.hasta.slice(0, 7));
    } else {
      setBorrador({ desde: rango.desde, hasta: rango.hasta });
    }

    setEditor(tipo);
  }

  function seleccionar(fila) {
    if (operador?.id === fila.id) {
      document.getElementById('titulo-movimientos')?.focus();
      return;
    }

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
      [
        'Sede', 'Desde', 'Hasta', 'Operador', 'Operaciones',
        'Efectivo USD', 'Tarjeta USD', 'Transferencia USD', 'Total USD',
      ],
      ...visibles.map(fila => [
        resultado.datos.sede,
        rango.desde,
        rango.hasta,
        fila.nombre,
        fila.operaciones,
        ...METODOS.map(m => ((fila.porMetodo[m] ?? 0) / 100).toFixed(2)),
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

  return (
    <section className="space-y-5 text-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Seguimiento financiero</h2>
          <p className="mt-1 text-sm text-slate-600">{resultado?.datos?.sede}</p>
        </div>

        <Link className={boton} to="/dashboard/facturas">
          Ir a Facturas
        </Link>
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
            className={claseFiltro(seccion === id)}
          >
            {etiqueta}
          </button>
        ))}
      </nav>

      {seccion !== 'recaudacion' && (
        <CarteraAsistente
          token={token}
          beneficios={seccion === 'beneficios'}
          ruta={RUTA}
        />
      )}

      {seccion === 'recaudacion' && (
        <>
          <section className={panel} aria-labelledby="titulo-periodo">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                  <CalendarDays size={20} aria-hidden="true" />
                </span>

                <div>
                  <h3 id="titulo-periodo" className="text-base font-bold">
                    Período de recaudación
                  </h3>
                  <p aria-live="polite" className="mt-1 text-sm text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {etiquetaPeriodo(rango)}
                    </span>
                    {' · '}
                    {fechasDelPeriodo(rango)}
                  </p>
                </div>
              </div>

              {(rango.tipo !== 'semana-inicial' || editor !== null) && (
                <button
                  type="button"
                  title="Volver a los últimos 7 días"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  onClick={() => aplicar(periodoRapido('semana-inicial'))}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Restablecer
                </button>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Elegir período">
              {accesosRapidos.map(([tipo, etiqueta]) => (
                <button
                  key={tipo}
                  type="button"
                  className={claseFiltro(rango.tipo === tipo)}
                  aria-pressed={rango.tipo === tipo}
                  onClick={() => aplicar(periodoRapido(tipo))}
                >
                  {etiqueta}
                </button>
              ))}

              <button
                type="button"
                className={claseFiltro(rango.tipo === 'mes-elegido')}
                aria-expanded={editor === 'mes'}
                onClick={() => abrirEditor('mes')}
              >
                Elegir mes
              </button>

              <button
                type="button"
                className={claseFiltro(rango.tipo === 'personalizado')}
                aria-expanded={editor === 'fechas'}
                onClick={() => abrirEditor('fechas')}
              >
                Fechas personalizadas
              </button>
            </div>

            {editor === 'mes' && (
              <form
                className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4"
                onSubmit={event => {
                  event.preventDefault();
                  if (rangoMesElegido) aplicar(rangoMesElegido);
                }}
              >
                <label className="grid w-full gap-1.5 text-sm font-medium sm:w-auto">
                  <span>Mes y año</span>
                  <input
                    type="month"
                    required
                    min="0001-01"
                    max={mesActual}
                    value={mesElegido}
                    className={campo}
                    onChange={event => setMesElegido(event.target.value)}
                  />
                </label>

                <button type="submit" className={botonPrincipal} disabled={!rangoMesElegido}>
                  Consultar mes
                </button>
              </form>
            )}

            {editor === 'fechas' && (
              <form
                className="mt-4 border-t border-slate-100 pt-4"
                onSubmit={event => {
                  event.preventDefault();
                  if (!fechasIncompletas && !fechasInvertidas) {
                    aplicar({ tipo: 'personalizado', ...borrador });
                  }
                }}
              >
                <div className="flex flex-wrap items-end gap-3">
                  <label className="grid w-full gap-1.5 text-sm font-medium sm:w-auto">
                    <span>Desde</span>
                    <input
                      type="date"
                      required
                      min="0001-01-01"
                      max="9999-12-31"
                      className={campo}
                      value={borrador.desde}
                      onChange={event => setBorrador({ ...borrador, desde: event.target.value })}
                    />
                  </label>

                  <label className="grid w-full gap-1.5 text-sm font-medium sm:w-auto">
                    <span>Hasta</span>
                    <input
                      type="date"
                      required
                      min={borrador.desde || '0001-01-01'}
                      max="9999-12-31"
                      className={campo}
                      value={borrador.hasta}
                      onChange={event => setBorrador({ ...borrador, hasta: event.target.value })}
                    />
                  </label>

                  <button
                    type="submit"
                    className={botonPrincipal}
                    disabled={fechasIncompletas || fechasInvertidas}
                  >
                    Consultar fechas
                  </button>
                </div>

                {fechasInvertidas && (
                  <p className="mt-2 text-sm text-rose-700" role="alert">
                    La fecha final debe ser igual o posterior a la inicial.
                  </p>
                )}
              </form>
            )}
          </section>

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
                    <label className="grid gap-1.5 text-sm font-medium">
                      <span>Buscar operador</span>
                      <input
                        type="search"
                        className={campo}
                        placeholder="Nombre del cajero"
                        value={nombre}
                        onChange={event => {
                          setNombre(event.target.value);
                          setOperador(null);
                        }}
                      />
                    </label>

                    <label className="grid gap-1.5 text-sm font-medium">
                      <span>Método de pago</span>
                      <select
                        className={campo}
                        value={metodo}
                        onChange={event => {
                          setMetodo(event.target.value);
                          setPagina(0);
                        }}
                      >
                        <option value="">Todos los métodos</option>
                        {METODOS.map(m => <option key={m} value={m}>{m}</option>)}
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
                    Subtotal filtrado: {dinero(subtotal)} · {operacionesVisibles}{' '}
                    {operacionesVisibles === 1 ? 'operación' : 'operaciones'}
                  </p>

                  {!visibles.length ? (
                    <p>No hay operadores que coincidan con los filtros.</p>
                  ) : (
                    <>
                      <figure className="my-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <figcaption className="mb-3 text-sm font-semibold text-slate-700">
                          Participación en el total filtrado
                          {visibles.length > 12 ? ' · Primeros 12 operadores' : ''}
                        </figcaption>

                        <ul className="space-y-3">
                          {destacados.map(fila => {
                            const porcentaje = subtotal > 0 ? (fila.total * 100) / subtotal : 0;

                            return (
                              <li key={fila.id ?? 'sin-operador'}>
                                <div className="flex items-baseline justify-between gap-3 text-sm">
                                  <span className="min-w-0 break-words">{fila.nombre}</span>
                                  <span className="shrink-0 font-semibold tabular-nums">
                                    {dinero(fila.total)} · {porcentaje.toLocaleString('es-SV', {
                                      maximumFractionDigits: 1,
                                    })}%
                                  </span>
                                </div>

                                <div
                                  aria-hidden="true"
                                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200"
                                >
                                  <div
                                    className="h-full rounded-full bg-teal-700"
                                    style={{ width: `${porcentaje}%` }}
                                  />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </figure>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-slate-50">
                            <tr>
                              {[
                                'Operador', 'Operaciones', 'Efectivo', 'Tarjeta',
                                'Transferencia', 'Total', 'Acciones',
                              ].map(label => (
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
                                <th scope="row" className={celda}>{fila.nombre}</th>
                                <td className={celda}>{fila.operaciones}</td>
                                {METODOS.map(m => (
                                  <td key={m} className={celda}>{dinero(fila.porMetodo[m] ?? 0)}</td>
                                ))}
                                <td className={`${celda} font-bold`}>{dinero(fila.total)}</td>
                                <td className={celda}>
                                  {fila.id != null && (
                                    <button
                                      type="button"
                                      onClick={() => seleccionar(fila)}
                                      aria-label={`Ver movimientos de ${fila.nombre}`}
                                      aria-expanded={operador?.id === fila.id}
                                      title={`Ver movimientos de ${fila.nombre}`}
                                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white hover:bg-slate-700 focus-visible:outline-2"
                                    >
                                      <Eye size={18} aria-hidden="true" />
                                    </button>
                                  )}
                                </td>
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
                <h3
                  id="titulo-movimientos"
                  tabIndex={-1}
                  className="scroll-mt-24 font-semibold"
                >
                  Movimientos de {operador.nombre}
                </h3>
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
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Factura o referencia</span>
                  <input
                    type="search"
                    className={campo}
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
                        <th scope="col" className={`${celda} w-24 text-center`}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {movimientos.filas.map(fila => (
                        <tr key={fila.idPago}>
                          <td className={celda}>{fila.fecha}</td>
                          <td className={celda}>{fila.conceptos || '—'}</td>
                          <td className={celda}>{fila.metodo}</td>
                          <td className={`${celda} whitespace-nowrap tabular-nums`}>
                            {moneda.format(fila.total)}
                          </td>
                          <td className={`${celda} whitespace-nowrap font-medium`}>
                            {fila.numeroFactura || fila.referencia || '—'}
                          </td>
                          <td className={`${celda} text-center`}>
                            {fila.idFactura != null && (
                              <button
                                type="button"
                                onClick={() => descargar(fila)}
                                disabled={descargando != null}
                                aria-busy={descargando === fila.idPago}
                                aria-label={`Descargar comprobante ${fila.numeroFactura || fila.referencia || fila.idPago}`}
                                title="Descargar comprobante"
                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                              >
                                <Download size={18} aria-hidden="true" />
                              </button>
                            )}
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