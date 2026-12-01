import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  Download,
  FileText,
  GraduationCap,
  Search,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import useSesion from '../../hooks/useSesion';

const API = import.meta.env.VITE_API_URL;
const FILTROS_INICIALES = { q: '', idBeneficio: '', estado: '', cum: '', idSede: '' };
const ESTADOS_BENEFICIO = ['Activa', 'Suspendida', 'Finalizada'];

function normalizar(valor = '') {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function obtenerDato(objeto, claves) {
  if (!objeto || typeof objeto !== 'object') return null;
  for (const clave of claves) {
    const valor = objeto[clave];
    if (valor !== undefined && valor !== null && valor !== '') return valor;
  }
  return null;
}

function numero(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const convertido = Number(String(valor).replace(/[$,%\s]/g, ''));
  return Number.isFinite(convertido) ? convertido : null;
}

function dinero(valor) {
  return `$${(numero(valor) ?? 0).toFixed(2)}`;
}

function texto(valor, alternativo = '—') {
  if (valor === undefined || valor === null || valor === '') return alternativo;
  return String(valor);
}

function extraerLista(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const base = Array.isArray(payload.data) ? payload.data : (payload.data ?? payload);
  for (const clave of ['content', 'becados', 'resultados', 'resultado', 'items', 'lista']) {
    if (Array.isArray(base?.[clave])) return base[clave];
  }
  if (Array.isArray(base)) return base;
  return [];
}

function listaDe(objeto, claves) {
  for (const clave of claves) {
    if (Array.isArray(objeto?.[clave])) return objeto[clave];
  }
  return [];
}

function nombreBeneficioDe(objeto) {
  const valor = obtenerDato(objeto, ['beneficio', 'nombreBeneficio', 'programa', 'tipoBeneficio']);
  if (valor && typeof valor === 'object') {
    return obtenerDato(valor, ['nombre', 'beneficio', 'nombreBeneficio']) ?? 'Sin beneficio';
  }
  return valor ?? 'Sin beneficio';
}

function idBeneficioDe(objeto) {
  const valor = obtenerDato(objeto, ['idBeneficio', 'beneficioId', 'idTipoBeneficio']);
  if (valor && typeof valor === 'object') {
    return obtenerDato(valor, ['idBeneficio', 'id', 'valor']) ?? nombreBeneficioDe(objeto);
  }
  return valor ?? nombreBeneficioDe(objeto);
}

function nombreEstudianteDe(objeto) {
  const directo = obtenerDato(objeto, ['nombreCompleto', 'nombreEstudiante', 'nombre']);
  if (directo) return String(directo);
  const estudiante = objeto?.estudiante ?? objeto?.persona ?? {};
  const nombres = obtenerDato(estudiante, ['nombreCompleto', 'nombre', 'nombres']);
  const apellidos = obtenerDato(estudiante, ['apellidos', 'apellido']);
  return [nombres, apellidos].filter(Boolean).join(' ') || 'Sin nombre';
}

function carnetDe(objeto) {
  return texto(obtenerDato(objeto, ['carnet', 'codigoEstudiante', 'numeroCarnet'])
    ?? obtenerDato(objeto?.estudiante ?? objeto?.persona ?? {}, ['carnet', 'codigoEstudiante', 'numeroCarnet']));
}

function correoDe(objeto) {
  return texto(obtenerDato(objeto, ['correo', 'correoPersonal', 'email'])
    ?? obtenerDato(objeto?.estudiante ?? objeto?.persona ?? {}, ['correo', 'correoPersonal', 'email']));
}

function carreraDe(objeto) {
  const valor = obtenerDato(objeto, ['carrera', 'nombreCarrera', 'carreraNombre'])
    ?? obtenerDato(objeto?.estudiante ?? {}, ['carrera', 'nombreCarrera']);
  if (valor && typeof valor === 'object') return obtenerDato(valor, ['nombre', 'nombreCarrera']) ?? '—';
  return texto(valor);
}

function sedeDe(objeto) {
  const valor = obtenerDato(objeto, ['sede', 'nombreSede', 'sedeNombre'])
    ?? obtenerDato(objeto?.estudiante ?? {}, ['sede', 'nombreSede']);
  if (valor && typeof valor === 'object') return obtenerDato(valor, ['nombre', 'nombreSede']) ?? '—';
  return texto(valor);
}

function sedeIdDe(objeto) {
  const valor = obtenerDato(objeto, ['idSede', 'sedeId'])
    ?? obtenerDato(objeto?.estudiante ?? {}, ['idSede', 'sedeId']);
  if (valor && typeof valor === 'object') return obtenerDato(valor, ['id', 'idSede']);
  return valor;
}

function idBecadoDe(objeto) {
  return obtenerDato(objeto, ['idBecado', 'id']);
}

function idEstudianteDe(objeto) {
  return obtenerDato(objeto, ['idEstudiante', 'estudianteId', 'idPersona', 'personaId'])
    ?? obtenerDato(objeto?.estudiante ?? {}, ['idEstudiante', 'id']);
}

function estadoBeneficioDe(objeto) {
  const valor = normalizar(obtenerDato(objeto, ['estadoBeneficio', 'estado', 'estadoBeca']));
  if (valor.includes('suspend')) return 'Suspendida';
  if (valor.includes('final')) return 'Finalizada';
  return 'Activa';
}

function cumActualDe(objeto) {
  return obtenerDato(objeto, ['cumActual', 'cum', 'promedioGeneral', 'promedioCum']);
}

function cumMinimoDe(objeto) {
  return obtenerDato(objeto, ['cumMinimo', 'cumRequerido', 'minimoCum', 'requisitoCum']);
}

function cumplimientoDe(objeto) {
  const directo = normalizar(obtenerDato(objeto, ['estadoCumplimiento', 'cumplimientoCum', 'estadoCum', 'cumStatus']));
  if (directo.includes('bajo') || directo.includes('incumpl')) return 'BAJO_MINIMO';
  if (directo.includes('primer')) return 'PRIMER_CICLO';
  if (directo.includes('cumple')) return 'CUMPLE';

  const actual = numero(cumActualDe(objeto));
  const minimo = numero(cumMinimoDe(objeto));
  if (actual === null) return 'PRIMER_CICLO';
  if (minimo === null) return 'CUMPLE';
  return actual >= minimo ? 'CUMPLE' : 'BAJO_MINIMO';
}

function subsidioDe(objeto) {
  return obtenerDato(objeto, ['subsidioCiclo', 'montoSubsidio', 'subsidioTotal', 'descuentoAplicado']);
}

function cuotasPendientesDe(objeto) {
  return obtenerDato(objeto, ['cuotasPendientes', 'cuotasRestantes', 'cuotasPorPagar']);
}

function coberturaDe(objeto) {
  const directa = obtenerDato(objeto, ['cobertura', 'detalleCobertura', 'descripcionBeneficio']);
  if (directa) return String(directa);
  const porcentaje = numero(obtenerDato(objeto, ['porcentaje', 'porcentajeCobertura']));
  if (porcentaje !== null) return `${porcentaje}% de cobertura`;
  const monto = numero(obtenerDato(objeto, ['monto', 'montoBeneficio']));
  if (monto !== null) return `${dinero(monto)} de cobertura`;
  return normalizar(nombreBeneficioDe(objeto)).includes('franja') ? 'Cuota subsidiada' : 'Beneficio activo';
}

function aprobadoPorDe(objeto) {
  return texto(obtenerDato(objeto, ['aprobadoPor', 'nombreAprobador', 'usuarioAprobador', 'aprobadoPorNombre']));
}

function observacionesDe(objeto) {
  return texto(obtenerDato(objeto, ['observaciones', 'observacion', 'motivo']), 'Sin observaciones registradas.');
}

function beneficiosDesde(payload) {
  return extraerLista(payload)
    .filter((item) => item && (typeof item !== 'object' || item.activo !== false))
    .map((item) => {
      if (typeof item === 'string') return { id: item, nombre: item };
      const nombre = texto(obtenerDato(item, ['beneficio', 'nombre', 'nombreBeneficio']), '');
      const id = obtenerDato(item, ['id', 'idBeneficio', 'valor']) ?? nombre;
      return { id: String(id), nombre };
    })
    .filter((item) => item.nombre && !normalizar(item.nombre).includes('beca completa'));
}

function sedesDesde(payload) {
  const base = payload?.sedes ?? payload?.data?.sedes ?? payload?.data ?? payload;
  return extraerLista(base)
    .map((sede) => ({
      id: String(obtenerDato(sede, ['id', 'idSede']) ?? ''),
      nombre: texto(obtenerDato(sede, ['nombre', 'nombreSede']), ''),
    }))
    .filter((sede) => sede.id && sede.nombre);
}

async function apiFetch(ruta, opciones = {}) {
  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}`, ...(opciones.headers ?? {}) };
  if (opciones.body) headers['Content-Type'] = 'application/json';
  return fetch(`${API}${ruta}`, { ...opciones, headers });
}

function mensajeDeError(payload, alternativo) {
  return payload?.mensaje ?? payload?.message ?? payload?.error ?? alternativo;
}

async function obtenerBecados() {
  const res = await apiFetch('/api/v1/finanzas/becados');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(mensajeDeError(data, 'No se pudo cargar la gestión de becados.'));
  return {
    lista: extraerLista(data),
    kpis: data?.kpis ?? data?.resumen ?? data?.data?.kpis ?? null,
  };
}

function Modal({ children, onClose, maxWidth = 'max-w-4xl' }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl`}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function EncabezadoModal({ titulo, subtitulo, onClose }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{titulo}</h2>
        {subtitulo && <p className="mt-1 text-sm text-slate-500">{subtitulo}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        aria-label="Cerrar modal"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

function TarjetaKpi({ titulo, valor, nota, icono: Icono, alerta = false }) {
  return (
    <article className={`rounded-2xl border bg-white p-5 shadow-sm ${alerta ? 'border-red-200 bg-red-50/40' : 'border-slate-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">{titulo}</p>
          <p className={`mt-2 text-2xl font-black tracking-tight ${alerta ? 'text-red-700' : 'text-slate-900'}`}>{valor}</p>
          <p className={`mt-1 text-xs ${alerta ? 'text-red-600' : 'text-slate-500'}`}>{nota}</p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${alerta ? 'border-red-200 bg-red-100 text-red-600' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
          <Icono className="h-5 w-5" strokeWidth={1.8} />
        </span>
      </div>
    </article>
  );
}

function BadgeCumplimiento({ valor }) {
  const estilos = {
    CUMPLE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    BAJO_MINIMO: 'border-red-200 bg-red-50 text-red-700',
    PRIMER_CICLO: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  const etiquetas = {
    CUMPLE: 'Cumple',
    BAJO_MINIMO: 'Bajo mínimo',
    PRIMER_CICLO: 'Primer ciclo',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${estilos[valor] ?? estilos.PRIMER_CICLO}`}>
      {etiquetas[valor] ?? 'Primer ciclo'}
    </span>
  );
}

function BadgeEstado({ valor }) {
  const estilos = {
    Activa: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Suspendida: 'border-amber-200 bg-amber-50 text-amber-700',
    Finalizada: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${estilos[valor] ?? estilos.Finalizada}`}>
      {valor}
    </span>
  );
}

function CampoInfo({ etiqueta, valor, className = '' }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50/60 p-3 ${className}`}>
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{etiqueta}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{valor}</p>
    </div>
  );
}

export default function GestionBecados() {
  const { payload } = useSesion();
  const sedeAsignada = String(payload?.idSede ?? '');
  const [becados, setBecados] = useState([]);
  const [kpisApi, setKpisApi] = useState(null);
  const [beneficiosDb, setBeneficiosDb] = useState([]);
  const [sedesDb, setSedesDb] = useState([]);
  const [filtros, setFiltros] = useState({ ...FILTROS_INICIALES, idSede: sedeAsignada });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [modalExpediente, setModalExpediente] = useState(null);
  const [modalEstado, setModalEstado] = useState(null);
  const [nuevoEstado, setNuevoEstado] = useState('Activa');
  const [motivoEstado, setMotivoEstado] = useState('');
  const [recalcularCuotas, setRecalcularCuotas] = useState(true);
  const [guardandoEstado, setGuardandoEstado] = useState(false);
  const [modalAsignar, setModalAsignar] = useState(false);
  const [carnetBusqueda, setCarnetBusqueda] = useState('');
  const [buscandoEstudiante, setBuscandoEstudiante] = useState(false);
  const [estudianteEncontrado, setEstudianteEncontrado] = useState(null);
  const [idBeneficioAsignar, setIdBeneficioAsignar] = useState('');
  const [observacionAsignar, setObservacionAsignar] = useState('');
  const [aplicarDescuento, setAplicarDescuento] = useState(true);
  const [guardandoAsignacion, setGuardandoAsignacion] = useState(false);

  const cargarBecados = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const { lista, kpis: resumen } = await obtenerBecados();
      setBecados(lista);
      setKpisApi(resumen);
    } catch (err) {
      setError(err.message || 'No se pudo cargar la gestión de becados.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;
    const cargarInicial = async () => {
      try {
        const { lista, kpis: resumen } = await obtenerBecados();
        if (!activo) return;
        setBecados(lista);
        setKpisApi(resumen);
      } catch (err) {
        if (activo) setError(err.message || 'No se pudo cargar la gestión de becados.');
      } finally {
        if (activo) setCargando(false);
      }
    };
    cargarInicial();
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    const cargarCatalogos = async () => {
      try {
        const [resBeneficios, resSedes] = await Promise.all([
          apiFetch('/api/v1/finanzas/beneficios'),
          apiFetch('/api/v1/catalogos?nombres=sedes'),
        ]);
        if (resBeneficios.ok) {
          const data = await resBeneficios.json();
          if (activo) setBeneficiosDb(beneficiosDesde(data));
        }
        if (resSedes.ok) {
          const data = await resSedes.json();
          if (activo) setSedesDb(sedesDesde(data));
        }
      } catch {
        if (activo) {
          setBeneficiosDb([]);
          setSedesDb([]);
        }
      }
    };
    cargarCatalogos();
    return () => {
      activo = false;
    };
  }, []);

  const beneficiosDisponibles = useMemo(() => {
    const mapa = new Map();
    const agregar = (id, nombre) => {
      const nombreLimpio = texto(nombre, '').trim();
      if (!nombreLimpio || normalizar(nombreLimpio).includes('beca completa')) return;
      const clave = String(id ?? nombreLimpio);
      if (!mapa.has(clave)) mapa.set(clave, { id: clave, nombre: nombreLimpio });
    };
    beneficiosDb.forEach((beneficio) => agregar(beneficio.id, beneficio.nombre));
    becados.forEach((becado) => agregar(idBeneficioDe(becado), nombreBeneficioDe(becado)));
    const tieneFranja = [...mapa.values()].some((beneficio) => normalizar(beneficio.nombre).includes('franja'));
    if (!tieneFranja) agregar('FRANJA', 'Franja Becaria');
    return [...mapa.values()];
  }, [beneficiosDb, becados]);

  const sedesDisponibles = useMemo(() => {
    const mapa = new Map();
    const agregar = (id, nombre) => {
      const nombreLimpio = texto(nombre, '').trim();
      if (!nombreLimpio) return;
      const clave = String(id ?? nombreLimpio);
      if (!mapa.has(clave)) mapa.set(clave, { id: clave, nombre: nombreLimpio });
    };
    sedesDb.forEach((sede) => agregar(sede.id, sede.nombre));
    becados.forEach((becado) => agregar(sedeIdDe(becado), sedeDe(becado)));
    return [...mapa.values()];
  }, [sedesDb, becados]);

  const kpisCalculados = useMemo(() => {
    const activos = becados.filter((becado) => estadoBeneficioDe(becado) === 'Activa');
    const franja = activos.filter((becado) => normalizar(nombreBeneficioDe(becado)).includes('franja'));
    return {
      totalActivos: activos.length,
      totalFranjaBecaria: franja.length,
      totalOtrosBeneficios: Math.max(0, activos.length - franja.length),
      alertasCumBajo: activos.filter((becado) => cumplimientoDe(becado) === 'BAJO_MINIMO').length,
      subsidioTotalCiclo: activos.reduce((total, becado) => total + (numero(subsidioDe(becado)) ?? 0), 0),
    };
  }, [becados]);

  const kpis = {
    totalActivos: numero(kpisApi?.totalActivos) ?? kpisCalculados.totalActivos,
    totalFranjaBecaria: numero(kpisApi?.totalFranjaBecaria) ?? kpisCalculados.totalFranjaBecaria,
    totalOtrosBeneficios: numero(kpisApi?.totalOtrosBeneficios) ?? kpisCalculados.totalOtrosBeneficios,
    alertasCumBajo: numero(kpisApi?.alertasCumBajo) ?? kpisCalculados.alertasCumBajo,
    subsidioTotalCiclo: numero(kpisApi?.subsidioTotalCiclo) ?? kpisCalculados.subsidioTotalCiclo,
  };

  const becadosFiltrados = useMemo(() => {
    const busqueda = normalizar(filtros.q);
    const nombreSedeFiltro = sedesDisponibles.find((sede) => String(sede.id) === String(filtros.idSede))?.nombre;

    return becados.filter((becado) => {
      const coincideBusqueda = !busqueda || [nombreEstudianteDe(becado), carnetDe(becado), correoDe(becado), carreraDe(becado)]
        .some((valor) => normalizar(valor).includes(busqueda));
      const coincideBeneficio = !filtros.idBeneficio
        || String(idBeneficioDe(becado)) === String(filtros.idBeneficio)
        || normalizar(nombreBeneficioDe(becado)) === normalizar(filtros.idBeneficio);
      const coincideEstado = !filtros.estado || estadoBeneficioDe(becado) === filtros.estado;
      const coincideCum = !filtros.cum || cumplimientoDe(becado) === filtros.cum;
      const coincideSede = !filtros.idSede
        || String(sedeIdDe(becado)) === String(filtros.idSede)
        || normalizar(sedeDe(becado)) === normalizar(nombreSedeFiltro);
      return coincideBusqueda && coincideBeneficio && coincideEstado && coincideCum && coincideSede;
    });
  }, [becados, filtros, sedesDisponibles]);

  const abrirModalEstado = (becado) => {
    setModalEstado(becado);
    setNuevoEstado(estadoBeneficioDe(becado));
    setMotivoEstado('');
    setRecalcularCuotas(true);
  };

  const abrirModalAsignar = () => {
    setCarnetBusqueda('');
    setEstudianteEncontrado(null);
    setObservacionAsignar('');
    setAplicarDescuento(true);
    setIdBeneficioAsignar(beneficiosDisponibles[0]?.id ?? '');
    setModalAsignar(true);
  };

  const manejarConstancia = async (becado, descargar = false) => {
    const id = idBecadoDe(becado);
    if (!id) {
      toast.error('No se encontró el identificador del becado.');
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/finanzas/becados/${id}/constancia-pdf`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(mensajeDeError(data, 'No se pudo generar la constancia PDF.'));
      }
      const tipo = res.headers.get('content-type') ?? '';
      if (tipo.includes('application/json')) {
        const data = await res.json();
        const enlace = data.url ?? data.urlConstancia ?? data.archivoUrl;
        if (!enlace) throw new Error('La constancia no devolvió un archivo válido.');
        if (descargar) {
          const descarga = document.createElement('a');
          descarga.href = enlace;
          descarga.download = `constancia-${carnetDe(becado) || id}.pdf`;
          document.body.appendChild(descarga);
          descarga.click();
          descarga.remove();
        } else {
          window.open(enlace, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (descargar) {
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `constancia-${carnetDe(becado) || id}.pdf`;
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success(descargar ? 'Constancia descargada.' : 'Constancia abierta en una nueva pestaña.');
    } catch (err) {
      toast.error(err.message || 'No se pudo descargar la constancia.');
    }
  };

  const guardarCambioEstado = async (event) => {
    event.preventDefault();
    const id = idBecadoDe(modalEstado);
    if (!id) {
      toast.error('No se encontró el identificador del becado.');
      return;
    }
    if (!motivoEstado.trim()) {
      toast.error('El motivo del cambio es obligatorio.');
      return;
    }
    setGuardandoEstado(true);
    try {
      const res = await apiFetch(`/api/v1/finanzas/becados/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: nuevoEstado,
          nuevoEstado,
          motivo: motivoEstado.trim(),
          recalcularCuotas,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(mensajeDeError(data, 'No se pudo actualizar el estado del beneficio.'));
      toast.success('Estado del beneficio actualizado.');
      setModalEstado(null);
      await cargarBecados();
    } catch (err) {
      toast.error(err.message || 'No se pudo actualizar el estado del beneficio.');
    } finally {
      setGuardandoEstado(false);
    }
  };

  const buscarEstudiante = async (event) => {
    event?.preventDefault();
    const carnet = carnetBusqueda.trim();
    if (!carnet) {
      toast.error('Ingresa un carnet para buscar.');
      return;
    }
    setBuscandoEstudiante(true);
    setEstudianteEncontrado(null);
    try {
      const local = becados.find((becado) => normalizar(carnetDe(becado)) === normalizar(carnet));
      if (local) {
        setEstudianteEncontrado({
          idEstudiante: idEstudianteDe(local) ?? idBecadoDe(local),
          carnet: carnetDe(local),
          nombreCompleto: nombreEstudianteDe(local),
          carrera: carreraDe(local),
          sede: sedeDe(local),
        });
        return;
      }

      const res = await apiFetch(`/api/v1/finanzas/estudiantes/${encodeURIComponent(carnet)}/estado-cuenta`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(mensajeDeError(data, 'No se encontró un estudiante con ese carnet.'));
      const estudiante = data.estudiante ?? data.data?.estudiante ?? data;
      setEstudianteEncontrado({
        idEstudiante: obtenerDato(estudiante, ['idEstudiante', 'id']),
        carnet: obtenerDato(estudiante, ['carnet', 'codigoEstudiante']) ?? carnet,
        nombreCompleto: nombreEstudianteDe(estudiante),
        carrera: carreraDe(estudiante),
        sede: sedeDe(estudiante),
      });
    } catch (err) {
      toast.error(err.message || 'No se encontró un estudiante con ese carnet.');
    } finally {
      setBuscandoEstudiante(false);
    }
  };

  const guardarAsignacion = async (event) => {
    event.preventDefault();
    if (!estudianteEncontrado?.idEstudiante) {
      toast.error('Busca y confirma un estudiante antes de asignar.');
      return;
    }
    if (!idBeneficioAsignar) {
      toast.error('Selecciona un beneficio.');
      return;
    }
    setGuardandoAsignacion(true);
    try {
      const idBeneficio = Number.isNaN(Number(idBeneficioAsignar)) ? idBeneficioAsignar : Number(idBeneficioAsignar);
      const res = await apiFetch('/api/v1/finanzas/becados/asignar', {
        method: 'POST',
        body: JSON.stringify({
          idEstudiante: estudianteEncontrado.idEstudiante,
          carnet: estudianteEncontrado.carnet,
          idBeneficio,
          observacion: observacionAsignar.trim(),
          aplicarDescuentoCuotas: aplicarDescuento,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(mensajeDeError(data, 'No se pudo asignar el beneficio.'));
      toast.success('Beneficio asignado correctamente.');
      setModalAsignar(false);
      await cargarBecados();
    } catch (err) {
      toast.error(err.message || 'No se pudo asignar el beneficio.');
    } finally {
      setGuardandoAsignacion(false);
    }
  };

  const historialExpediente = listaDe(modalExpediente, ['historialCiclos', 'ciclos', 'historialAcademico']);
  const cargosExpediente = listaDe(modalExpediente, ['cargosCicloActual', 'cargos', 'detalleCargos', 'cargosPendientes']);

  return (
    <div className="w-full max-w-7xl pb-20 font-sans text-slate-900 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500">Finanzas</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900">Gestión de Becados y Beneficios</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Administra beneficios activos, cumplimiento mínimo y constancias de beca en un solo lugar.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModalAsignar}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-slate-800"
        >
          <Award className="h-4 w-4" />
          Asignar beneficio
        </button>
      </header>

      <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi
          titulo="Becados activos"
          valor={kpis.totalActivos}
          nota="Beneficios vigentes en el ciclo"
          icono={Users}
        />
        <TarjetaKpi
          titulo="Franja becaria"
          valor={kpis.totalFranjaBecaria}
          nota={`${kpis.totalOtrosBeneficios} en otros beneficios`}
          icono={GraduationCap}
        />
        <TarjetaKpi
          titulo="Cumplimiento bajo"
          valor={kpis.alertasCumBajo}
          nota="Alertas con CUM por debajo del mínimo"
          icono={AlertTriangle}
          alerta={kpis.alertasCumBajo > 0}
        />
        <TarjetaKpi
          titulo="Subsidio del ciclo"
          valor={dinero(kpis.subsidioTotalCiclo)}
          nota="Monto total descontado"
          icono={Wallet}
        />
      </section>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filtros.q}
              onChange={(event) => setFiltros((previos) => ({ ...previos, q: event.target.value }))}
              placeholder="Buscar por carnet, nombre, correo o carrera"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200"
            />
          </div>
          <select
            value={filtros.idBeneficio}
            onChange={(event) => setFiltros((previos) => ({ ...previos, idBeneficio: event.target.value }))}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
          >
            <option value="">Todos los beneficios</option>
            {beneficiosDisponibles.map((beneficio) => (
              <option key={beneficio.id} value={beneficio.id}>{beneficio.nombre}</option>
            ))}
          </select>
          <select
            value={filtros.estado}
            onChange={(event) => setFiltros((previos) => ({ ...previos, estado: event.target.value }))}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
          >
            <option value="">Todos los estados</option>
            {ESTADOS_BENEFICIO.map((estado) => (
              <option key={estado} value={estado}>{estado}</option>
            ))}
          </select>
          <select
            value={filtros.cum}
            onChange={(event) => setFiltros((previos) => ({ ...previos, cum: event.target.value }))}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
          >
            <option value="">Todo cumplimiento</option>
            <option value="CUMPLE">Cumple</option>
            <option value="BAJO_MINIMO">Bajo mínimo</option>
            <option value="PRIMER_CICLO">Primer ciclo</option>
          </select>
          <select
            value={filtros.idSede}
            onChange={(event) => setFiltros((previos) => ({ ...previos, idSede: event.target.value }))}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 xl:col-span-1"
          >
            <option value="">Todas las sedes</option>
            {sedesDisponibles.map((sede) => (
              <option key={sede.id} value={sede.id}>{sede.nombre}</option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            {error}
          </span>
          <button
            type="button"
            onClick={cargarBecados}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-widest text-slate-900">Becados registrados</h2>
            <p className="mt-1 text-xs text-slate-500">{becadosFiltrados.length} de {becados.length} registros</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3 font-bold">Estudiante</th>
                <th className="px-3 py-3 font-bold">Carrera / Sede</th>
                <th className="px-3 py-3 font-bold">Beneficio</th>
                <th className="px-3 py-3 font-bold">CUM</th>
                <th className="px-3 py-3 font-bold">Estado</th>
                <th className="px-3 py-3 font-bold">Subsidio ciclo</th>
                <th className="px-5 py-3 text-right font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cargando && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    Cargando becados...
                  </td>
                </tr>
              )}
              {!cargando && becadosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-700">No hay becados que coincidan con los filtros.</p>
                    <p className="mt-1 text-xs text-slate-500">Prueba limpiando la búsqueda o asignando un nuevo beneficio.</p>
                  </td>
                </tr>
              )}
              {!cargando && becadosFiltrados.map((becado, indice) => {
                const cum = cumActualDe(becado);
                const cumMinimo = cumMinimoDe(becado);
                const cuotasPendientes = cuotasPendientesDe(becado);
                return (
                  <tr key={idBecadoDe(becado) ?? `${carnetDe(becado)}-${indice}`} className="align-top transition-colors hover:bg-slate-50/60">
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">{nombreEstudianteDe(becado)}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{carnetDe(becado)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{correoDe(becado)}</p>
                    </td>
                    <td className="px-3 py-4">
                      <p className="font-semibold text-slate-700">{carreraDe(becado)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{sedeDe(becado)}</p>
                    </td>
                    <td className="px-3 py-4">
                      <p className="font-semibold text-slate-900">{nombreBeneficioDe(becado)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{coberturaDe(becado)}</p>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex flex-col gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {texto(cum, 'N/A')}
                          <span className="ml-1 text-[11px] font-medium text-slate-500">/ {texto(cumMinimo, 'sin mínimo')}</span>
                        </span>
                        <BadgeCumplimiento valor={cumplimientoDe(becado)} />
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      <BadgeEstado valor={estadoBeneficioDe(becado)} />
                    </td>
                    <td className="px-3 py-4">
                      <p className="font-bold text-slate-900">{dinero(subsidioDe(becado))}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {cuotasPendientes === null ? 'Sin cuotas pendientes' : `${cuotasPendientes} cuotas pendientes`}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setModalExpediente(becado)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Expediente
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirModalEstado(becado)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <Award className="h-3.5 w-3.5" />
                          Estado
                        </button>
                        <button
                          type="button"
                          onClick={() => manejarConstancia(becado, true)}
                          title="Descargar constancia PDF"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {modalExpediente && createPortal(
        <Modal onClose={() => setModalExpediente(null)}>
          <EncabezadoModal
            titulo="Expediente del becado"
            subtitulo={`${nombreEstudianteDe(modalExpediente)} · ${carnetDe(modalExpediente)}`}
            onClose={() => setModalExpediente(null)}
          />
          <div className="space-y-6 px-6 py-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <CampoInfo etiqueta="Beneficio" valor={nombreBeneficioDe(modalExpediente)} />
              <CampoInfo etiqueta="Cobertura" valor={coberturaDe(modalExpediente)} />
              <CampoInfo etiqueta="Estado" valor={estadoBeneficioDe(modalExpediente)} />
              <CampoInfo etiqueta="Carrera" valor={carreraDe(modalExpediente)} />
              <CampoInfo etiqueta="Sede" valor={sedeDe(modalExpediente)} />
              <CampoInfo etiqueta="Subsidio del ciclo" valor={dinero(subsidioDe(modalExpediente))} />
              <CampoInfo etiqueta="CUM actual" valor={texto(cumActualDe(modalExpediente), 'N/A')} />
              <CampoInfo etiqueta="CUM mínimo" valor={texto(cumMinimoDe(modalExpediente), 'Sin mínimo')} />
              <CampoInfo etiqueta="Aprobado por" valor={aprobadoPorDe(modalExpediente)} />
              <CampoInfo etiqueta="Cuotas pendientes" valor={texto(cuotasPendientesDe(modalExpediente), 'Sin cuotas pendientes')} />
              <CampoInfo etiqueta="Observaciones" valor={observacionesDe(modalExpediente)} className="sm:col-span-2" />
            </div>

            <div>
              <h3 className="mb-3 text-[12px] font-extrabold uppercase tracking-widest text-slate-900">Historial de ciclos</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5 font-bold">Ciclo</th>
                      <th className="px-4 py-2.5 font-bold">Promedio</th>
                      <th className="px-4 py-2.5 font-bold">CUM</th>
                      <th className="px-4 py-2.5 font-bold">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historialExpediente.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">Sin historial de ciclos registrado.</td>
                      </tr>
                    )}
                    {historialExpediente.map((ciclo, indice) => (
                      <tr key={`${texto(obtenerDato(ciclo, ['ciclo', 'nombreCiclo', 'codigoCiclo']), 'ciclo')}-${indice}`}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{texto(obtenerDato(ciclo, ['ciclo', 'nombreCiclo', 'codigoCiclo']))}</td>
                        <td className="px-4 py-2.5 text-slate-700">{texto(obtenerDato(ciclo, ['promedio', 'promedioGeneral']))}</td>
                        <td className="px-4 py-2.5 text-slate-700">{texto(obtenerDato(ciclo, ['cum', 'cumActual']))}</td>
                        <td className="px-4 py-2.5 text-slate-700">{texto(obtenerDato(ciclo, ['resultado', 'estado']))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-[12px] font-extrabold uppercase tracking-widest text-slate-900">Cargos del ciclo actual</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5 font-bold">Concepto</th>
                      <th className="px-4 py-2.5 font-bold">Monto base</th>
                      <th className="px-4 py-2.5 font-bold">Subsidio aplicado</th>
                      <th className="px-4 py-2.5 font-bold">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cargosExpediente.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">Sin cargos registrados en el ciclo actual.</td>
                      </tr>
                    )}
                    {cargosExpediente.map((cargo, indice) => (
                      <tr key={`${texto(obtenerDato(cargo, ['concepto', 'nombre']), 'cargo')}-${indice}`}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{texto(obtenerDato(cargo, ['concepto', 'nombre']))}</td>
                        <td className="px-4 py-2.5 text-slate-700">{dinero(obtenerDato(cargo, ['montoBase', 'monto', 'valorBase']))}</td>
                        <td className="px-4 py-2.5 text-emerald-700">{dinero(obtenerDato(cargo, ['subsidioAplicado', 'subsidio', 'descuento']))}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{dinero(obtenerDato(cargo, ['saldo', 'montoPendiente', 'saldoPendiente']))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalExpediente(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => manejarConstancia(modalExpediente, true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              Descargar constancia PDF
            </button>
          </div>
        </Modal>,
        document.body,
      )}

      {modalEstado && createPortal(
        <Modal onClose={() => setModalEstado(null)} maxWidth="max-w-xl">
          <form onSubmit={guardarCambioEstado}>
            <EncabezadoModal
              titulo="Cambiar estado del beneficio"
              subtitulo={`${nombreEstudianteDe(modalEstado)} · ${nombreBeneficioDe(modalEstado)}`}
              onClose={() => setModalEstado(null)}
            />
            <div className="space-y-4 px-6 py-5">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-slate-600">Nuevo estado</span>
                <select
                  value={nuevoEstado}
                  onChange={(event) => setNuevoEstado(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                >
                  {ESTADOS_BENEFICIO.map((estado) => (
                    <option key={estado} value={estado}>{estado}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-slate-600">Motivo del cambio *</span>
                <textarea
                  required
                  rows={4}
                  value={motivoEstado}
                  onChange={(event) => setMotivoEstado(event.target.value)}
                  placeholder="Describe el motivo del cambio de estado..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200"
                />
              </label>
              <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <input
                  type="checkbox"
                  checked={recalcularCuotas}
                  onChange={(event) => setRecalcularCuotas(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Recalcular cuotas pendientes del ciclo actual</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Aplica o retira el subsidio en las cuotas aún no pagadas.</span>
                </span>
              </label>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalEstado(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoEstado}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {guardandoEstado ? 'Guardando...' : 'Guardar cambio'}
              </button>
            </div>
          </form>
        </Modal>,
        document.body,
      )}

      {modalAsignar && createPortal(
        <Modal onClose={() => setModalAsignar(false)} maxWidth="max-w-2xl">
          <form onSubmit={guardarAsignacion}>
            <EncabezadoModal
              titulo="Asignar beneficio"
              subtitulo="Busca al estudiante por carnet y confirma sus datos antes de asignar."
              onClose={() => setModalAsignar(false)}
            />
            <div className="space-y-5 px-6 py-5">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-slate-600">Carnet del estudiante</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={carnetBusqueda}
                    onChange={(event) => {
                      setCarnetBusqueda(event.target.value);
                      setEstudianteEncontrado(null);
                    }}
                    placeholder="Ej. 2026-0001"
                    className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200"
                  />
                  <button
                    type="button"
                    onClick={buscarEstudiante}
                    disabled={buscandoEstudiante || !carnetBusqueda.trim()}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Search className="h-4 w-4" />
                    {buscandoEstudiante ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>
              </div>

              {estudianteEncontrado && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">Estudiante encontrado</p>
                  <p className="mt-1 text-base font-bold text-slate-900">{estudianteEncontrado.nombreCompleto}</p>
                  <div className="mt-2 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                    <p><span className="font-semibold text-slate-800">Carnet:</span> {estudianteEncontrado.carnet}</p>
                    <p><span className="font-semibold text-slate-800">Carrera:</span> {texto(estudianteEncontrado.carrera)}</p>
                    <p><span className="font-semibold text-slate-800">Sede:</span> {texto(estudianteEncontrado.sede)}</p>
                  </div>
                </div>
              )}

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-slate-600">Beneficio a asignar *</span>
                <select
                  required
                  value={idBeneficioAsignar}
                  onChange={(event) => setIdBeneficioAsignar(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                >
                  <option value="">Selecciona un beneficio</option>
                  {beneficiosDisponibles.map((beneficio) => (
                    <option key={beneficio.id} value={beneficio.id}>{beneficio.nombre}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-slate-600">Observación</span>
                <textarea
                  rows={3}
                  value={observacionAsignar}
                  onChange={(event) => setObservacionAsignar(event.target.value)}
                  placeholder="Detalle opcional sobre la asignación..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-200"
                />
              </label>

              <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <input
                  type="checkbox"
                  checked={aplicarDescuento}
                  onChange={(event) => setAplicarDescuento(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Aplicar descuento a cuotas pendientes</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Recalcula el saldo del ciclo actual con el nuevo beneficio.</span>
                </span>
              </label>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalAsignar(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoAsignacion || !estudianteEncontrado}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {guardandoAsignacion ? 'Asignando...' : 'Asignar beneficio'}
              </button>
            </div>
          </form>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
