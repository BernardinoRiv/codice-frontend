import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiInterceptor from '../../services/apiInterceptor';

const BLOQUES = [
  { key: 'P1_LABORATORIO', periodo: 1, tipo: 'Laboratorio', numero: 1 },
  { key: 'P1_PARCIAL', periodo: 1, tipo: 'Parcial', numero: 1 },
  { key: 'P2_LABORATORIO', periodo: 2, tipo: 'Laboratorio', numero: 2 },
  { key: 'P2_PARCIAL', periodo: 2, tipo: 'Parcial', numero: 2 },
  { key: 'P3_LABORATORIO', periodo: 3, tipo: 'Laboratorio', numero: 3 },
  { key: 'P3_PARCIAL', periodo: 3, tipo: 'Parcial', numero: 3 },
];

const FILTROS = [
  { valor: 'PENDIENTE', etiqueta: 'Pendientes' },
  { valor: 'APROBADA', etiqueta: 'Aprobadas' },
  { valor: 'RECHAZADA', etiqueta: 'Rechazadas' },
  { valor: 'TODAS', etiqueta: 'Todas' },
];

const FECHAS_VACIAS = Object.fromEntries(
  BLOQUES.map(bloque => [bloque.key, { fechaInicio: '', fechaFin: '' }])
);

const MIN_CARACTERES = 15;
const MAX_CARACTERES = 250;

const SUGERENCIAS = {
  aprobar: [
    'Justificante verificado, habilitado por 48 horas',
    'Evaluación habilitada por 48 horas según lo solicitado',
  ],
  rechazar: [
    'Solicitud fuera de plazo o sin respaldo suficiente',
    'Justificante insuficiente para modificar la evaluación',
  ],
};

function opcionesConToken(options = {}) {
  const token = localStorage.getItem('token');
  return {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  };
}

function obtenerDato(objeto, claves) {
  for (const clave of claves) {
    const valor = objeto?.[clave];
    if (valor !== null && valor !== undefined && valor !== '') return valor;
  }
  return null;
}

function comoTexto(valor, vacio = '—') {
  if (valor === null || valor === undefined) return vacio;
  if (typeof valor === 'object') {
    return comoTexto(
      obtenerDato(valor, ['codigo', 'nombre', 'descripcion', 'codigoGrupo', 'codigoCiclo']),
      vacio
    );
  }
  const texto = String(valor).trim();
  return texto || vacio;
}

function normalizarLista(payload, claves = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const clave of ['data', 'resultado', ...claves]) {
    const valor = payload[clave];
    if (Array.isArray(valor)) return valor;
    if (valor && typeof valor === 'object' && Array.isArray(valor.data)) return valor.data;
  }
  return [];
}

function estadoCicloDe(ciclo) {
  const valor = obtenerDato(ciclo, ['estadoCiclo', 'estado', 'estatus']);
  if (valor && typeof valor === 'object') {
    return obtenerDato(valor, ['estadoCiclo', 'estado', 'estatus']) ?? '';
  }
  return valor ?? '';
}

function aInputLocal(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (Array.isArray(valor)) {
    const [anio, mes, dia, hora = 0, minuto = 0] = valor;
    if (!anio || !mes || !dia) return '';
    return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}T${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
  }
  const texto = String(valor).trim();
  const coincidencia = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?/.exec(texto);
  return coincidencia ? `${coincidencia[1]}T${coincidencia[2]}` : '';
}

function aPayloadLocal(valor) {
  const texto = String(valor ?? '').trim();
  const coincidencia = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?/.exec(texto);
  if (!coincidencia) return '';
  return `${coincidencia[1]}T${coincidencia[2]}:${coincidencia[3] || '00'}`;
}

function formatearFecha(valor) {
  const fecha = aInputLocal(valor);
  return fecha ? fecha.replace('T', ' ') : '—';
}

function validarFechas(fechas) {
  for (const bloque of BLOQUES) {
    const inicio = fechas[bloque.key]?.fechaInicio || '';
    const fin = fechas[bloque.key]?.fechaFin || '';
    const nombre = `${bloque.tipo} ${bloque.numero}`;
    if ((!inicio && fin) || (inicio && !fin)) {
      return `Completa la fecha de inicio y de cierre de ${nombre}.`;
    }
    if (inicio && fin && aPayloadLocal(fin) <= aPayloadLocal(inicio)) {
      return `La fecha de cierre de ${nombre} debe ser posterior a la de inicio.`;
    }
  }
  return null;
}

function docenteDe(solicitud) {
  const nombres = comoTexto(obtenerDato(solicitud, ['nombresDocente', 'nombreDocente']), '');
  const apellidos = comoTexto(obtenerDato(solicitud, ['apellidosDocente']), '');
  if (nombres && apellidos && nombres !== apellidos) return `${nombres} ${apellidos}`;
  return comoTexto(obtenerDato(solicitud, [
    'docenteSolicitante', 'nombreCompletoDocente', 'docente', 'nombreDocente', 'nombresDocente',
  ]));
}

function alumnoDe(registro) {
  const nombres = comoTexto(obtenerDato(registro, ['nombresEstudiante', 'nombreEstudiante', 'nombre']), '');
  const apellidos = comoTexto(obtenerDato(registro, ['apellidosEstudiante', 'apellidoEstudiante']), '');
  if (nombres && apellidos && nombres !== apellidos) return `${nombres} ${apellidos}`;
  return comoTexto(obtenerDato(registro, [
    'nombreCompleto', 'nombreCompletoEstudiante', 'nombreEstudiante', 'estudiante', 'nombre',
  ]));
}

function alumnosDe(solicitud) {
  const lista = obtenerDato(solicitud, [
    'alumnos', 'estudiantes', 'detalles', 'detalleSolicitudes', 'alumnosIncluidos',
  ]);
  if (Array.isArray(lista) && lista.length) return lista;
  if (obtenerDato(solicitud, ['carnet', 'carnetEstudiante'])) return [solicitud];
  return [];
}

function normalizarBusqueda(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/\s+/g, ' ');
}

function idSolicitudDe(solicitud) {
  return obtenerDato(solicitud, ['idSolicitud', 'id']) ?? '';
}

function idCicloDe(solicitud) {
  const valor = obtenerDato(solicitud, ['idCiclo', 'cicloId']);
  if (valor && typeof valor === 'object') return obtenerDato(valor, ['idCiclo', 'id']) ?? '';
  return valor ?? '';
}

function codigoCicloDe(solicitud) {
  const valor = obtenerDato(solicitud, ['codigoCiclo', 'ciclo', 'nombreCiclo']);
  if (valor && typeof valor === 'object') return obtenerDato(valor, ['codigoCiclo', 'codigo', 'nombre']) ?? '';
  return valor ?? '';
}

function coincideCiclo(solicitud, cicloSeleccionado, ciclos) {
  if (!cicloSeleccionado || cicloSeleccionado === 'TODOS') return true;
  if (String(idCicloDe(solicitud)) === String(cicloSeleccionado)) return true;
  const ciclo = ciclos.find(item => String(obtenerDato(item, ['idCiclo', 'id']) ?? '') === String(cicloSeleccionado));
  const codigo = comoTexto(obtenerDato(ciclo, ['codigoCiclo', 'codigo', 'nombre']), '');
  return Boolean(codigo) && comoTexto(codigoCicloDe(solicitud), '') === codigo;
}

function coincideBusqueda(solicitud, termino) {
  if (!termino) return true;
  const piezas = [
    docenteDe(solicitud),
    comoTexto(obtenerDato(solicitud, ['nombreMateria', 'materia', 'asignatura']), ''),
    ...alumnosDe(solicitud).flatMap(alumno => [
      comoTexto(obtenerDato(alumno, ['carnet', 'carnetEstudiante']), ''),
      alumnoDe(alumno),
    ]),
  ];
  return normalizarBusqueda(piezas.join(' ')).includes(termino);
}

function CampoFecha({ etiqueta, valor, onChange }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2 ml-1">
        {etiqueta}
      </span>
      <input
        type="datetime-local"
        value={valor}
        onChange={evento => onChange(evento.target.value)}
        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
      />
    </label>
  );
}

function EstadoPill({ estado }) {
  const valor = comoTexto(estado);
  const clases = valor === 'PENDIENTE'
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : valor === 'APROBADA'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : valor === 'RECHAZADA'
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-gray-100 text-gray-600 border-gray-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${clases}`}>
      {valor}
    </span>
  );
}

function EstadoCicloPill({ estado }) {
  const valor = comoTexto(estado);
  const clases = valor === 'ACTIVO'
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : valor === 'PLANIFICADO'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : valor === 'EN PLANIFICACIÓN'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-gray-100 text-gray-600 border-gray-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${clases}`}>
      {valor}
    </span>
  );
}

const GestionEvaluacionesSolicitudes = () => {
  const [pestana, setPestana] = useState('calendario');
  const [ciclos, setCiclos] = useState([]);
  const [idCiclo, setIdCiclo] = useState('');
  const [fechas, setFechas] = useState(FECHAS_VACIAS);
  const [fechasIniciales, setFechasIniciales] = useState(FECHAS_VACIAS);
  const [cargandoCiclos, setCargandoCiclos] = useState(false);
  const [cargandoFechas, setCargandoFechas] = useState(false);
  const [guardandoFechas, setGuardandoFechas] = useState(false);
  const [errorFechas, setErrorFechas] = useState('');

  const [estadoFiltro, setEstadoFiltro] = useState('PENDIENTE');
  const [idCicloSolicitudes, setIdCicloSolicitudes] = useState('');
  const [busquedaSolicitudes, setBusquedaSolicitudes] = useState('');
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargandoSolicitudes, setCargandoSolicitudes] = useState(false);
  const [actualizarSolicitudes, setActualizarSolicitudes] = useState(0);
  const [seleccionadosPorTarjeta, setSeleccionadosPorTarjeta] = useState({});
  const [modal, setModal] = useState(null);
  const [respuesta, setRespuesta] = useState('');
  const [resolviendo, setResolviendo] = useState(false);

  useEffect(() => {
    let activo = true;
    const cargarCiclos = async () => {
      setCargandoCiclos(true);
      try {
        const response = await apiInterceptor(
          '/api/v1/gestion-evaluaciones/ciclos',
          opcionesConToken()
        );
        if (!response.ok) throw new Error(`Error ${response.status} al cargar los ciclos.`);
        const payload = await response.json().catch(() => []);
        const lista = normalizarLista(payload, ['ciclos']);
        if (!activo) return;
        setCiclos(lista);
        const preferido = lista.find(ciclo => comoTexto(estadoCicloDe(ciclo)) === 'ACTIVO');
        const primero = preferido || lista[0];
        if (primero) {
          const valor = String(obtenerDato(primero, ['idCiclo', 'id']) ?? '');
          setIdCiclo(valor);
          setIdCicloSolicitudes(valor);
        }
      } catch (error) {
        if (activo) toast.error('No se pudieron cargar los ciclos', { description: error.message });
      } finally {
        if (activo) setCargandoCiclos(false);
      }
    };
    cargarCiclos();
    return () => { activo = false; };
  }, []);

  useEffect(() => {
    if (!idCiclo) return;
    let activo = true;
    const cargarFechas = async () => {
      setCargandoFechas(true);
      setErrorFechas('');
      try {
        const response = await apiInterceptor(
          `/api/v1/gestion-evaluaciones/ciclos/${encodeURIComponent(idCiclo)}/fechas`,
          opcionesConToken()
        );
        if (!response.ok) throw new Error(`Error ${response.status} al cargar las fechas.`);
        const payload = await response.json().catch(() => ({}));
        const cuerpo = payload?.data ?? payload ?? {};
        const fechasDto = cuerpo.fechas ?? cuerpo ?? {};
        const siguientes = { ...FECHAS_VACIAS };
        BLOQUES.forEach(bloque => {
          siguientes[bloque.key] = {
            fechaInicio: aInputLocal(fechasDto[bloque.key]?.fechaInicio),
            fechaFin: aInputLocal(fechasDto[bloque.key]?.fechaFin),
          };
        });
        if (!activo) return;
        setFechas(siguientes);
        setFechasIniciales(siguientes);
      } catch (error) {
        if (activo) toast.error('No se pudieron cargar las fechas del ciclo', { description: error.message });
      } finally {
        if (activo) setCargandoFechas(false);
      }
    };
    cargarFechas();
    return () => { activo = false; };
  }, [idCiclo]);

  useEffect(() => {
    if (pestana !== 'solicitudes') return;
    let activo = true;
    const cargarSolicitudes = async () => {
      setCargandoSolicitudes(true);
      try {
        const url = `/api/v1/gestion-evaluaciones/solicitudes?estado=${encodeURIComponent(estadoFiltro)}`;
        const response = await apiInterceptor(url, opcionesConToken());
        if (!response.ok) throw new Error(`Error ${response.status} al cargar las solicitudes.`);
        const payload = await response.json().catch(() => []);
        const lista = normalizarLista(payload, ['solicitudes']);
        if (activo) {
          setSolicitudes(lista);
        }
      } catch (error) {
        if (activo) toast.error('No se pudieron cargar las solicitudes', { description: error.message });
      } finally {
        if (activo) setCargandoSolicitudes(false);
      }
    };
    cargarSolicitudes();
    return () => { activo = false; };
  }, [pestana, estadoFiltro, actualizarSolicitudes]);

  const cicloSeleccionado = ciclos.find(ciclo => String(obtenerDato(ciclo, ['idCiclo', 'id']) ?? '') === String(idCiclo));
  const hayCambiosFechas = BLOQUES.some(bloque =>
    (fechas[bloque.key]?.fechaInicio || '') !== (fechasIniciales[bloque.key]?.fechaInicio || '') ||
    (fechas[bloque.key]?.fechaFin || '') !== (fechasIniciales[bloque.key]?.fechaFin || '')
  );

  const solicitudesVisibles = useMemo(() => {
    const termino = normalizarBusqueda(busquedaSolicitudes);
    return solicitudes.filter(solicitud =>
      coincideCiclo(solicitud, idCicloSolicitudes, ciclos)
      && coincideBusqueda(solicitud, termino)
    );
  }, [solicitudes, idCicloSolicitudes, ciclos, busquedaSolicitudes]);

  const gruposSolicitudes = useMemo(() => {
    const agrupados = new Map();
    solicitudesVisibles.forEach(solicitud => {
      const firma = [
        docenteDe(solicitud),
        comoTexto(obtenerDato(solicitud, ['nombreMateria', 'materia', 'asignatura'])),
        comoTexto(obtenerDato(solicitud, ['codigoGrupo', 'grupo', 'nombreGrupo'])),
        comoTexto(obtenerDato(solicitud, ['nombreEvaluacion', 'evaluacion'])),
        comoTexto(obtenerDato(solicitud, ['tipoEvaluacion'])),
        comoTexto(obtenerDato(solicitud, ['numeroEvaluacion'])),
        comoTexto(obtenerDato(solicitud, ['motivo', 'justificante', 'observacion'])),
        comoTexto(obtenerDato(solicitud, ['fechaSolicitud', 'fechaCreacion', 'fecha'])),
      ].join('||');
      if (!agrupados.has(firma)) agrupados.set(firma, []);
      agrupados.get(firma).push(solicitud);
    });
    return [...agrupados.values()].map(lista => {
      const primera = lista[0];
      const ids = lista
        .map(solicitud => Number(obtenerDato(solicitud, ['idSolicitud', 'id'])))
        .filter(id => Number.isFinite(id));
      return {
        clave: [
          docenteDe(primera),
          comoTexto(obtenerDato(primera, ['nombreMateria', 'materia', 'asignatura'])),
          comoTexto(obtenerDato(primera, ['codigoGrupo', 'grupo', 'nombreGrupo'])),
          comoTexto(obtenerDato(primera, ['nombreEvaluacion', 'evaluacion'])),
          comoTexto(obtenerDato(primera, ['motivo', 'justificante', 'observacion'])),
          comoTexto(obtenerDato(primera, ['fechaSolicitud', 'fechaCreacion', 'fecha'])),
        ].join('||'),
        ids,
        estado: comoTexto(obtenerDato(primera, ['estado', 'estatus'])),
        docente: docenteDe(primera),
        materia: comoTexto(obtenerDato(primera, ['nombreMateria', 'materia', 'asignatura'])),
        grupo: comoTexto(obtenerDato(primera, ['codigoGrupo', 'grupo', 'nombreGrupo'])),
        ciclo: comoTexto(obtenerDato(primera, ['codigoCiclo', 'ciclo', 'nombreCiclo'])),
        evaluacion: comoTexto(obtenerDato(primera, ['nombreEvaluacion', 'evaluacion'])) !== '—'
          ? comoTexto(obtenerDato(primera, ['nombreEvaluacion', 'evaluacion']))
          : `${comoTexto(obtenerDato(primera, ['tipoEvaluacion', 'nombreEvaluacion', 'evaluacion']), '')} ${comoTexto(obtenerDato(primera, ['numeroEvaluacion']), '')}`.trim() || '—',
        fechaCierre: formatearFecha(obtenerDato(primera, [
          'fechaFinEvaluacion', 'fechaCierreOriginal', 'fechaFinOriginal', 'fechaCierre', 'fechaFin',
        ])),
        fechaSolicitud: formatearFecha(obtenerDato(primera, ['fechaSolicitud', 'fechaCreacion', 'fecha'])),
        motivo: comoTexto(obtenerDato(primera, ['motivo', 'justificante', 'observacion'])),
        respuestas: lista
          .filter(solicitud => obtenerDato(solicitud, [
            'respuestaAdmin', 'respuesta', 'observacionAdmin', 'observacionResolucion',
          ]) || obtenerDato(solicitud, ['fechaResolucion', 'fechaRevision', 'fechaRespuesta']))
          .map(solicitud => ({
            estado: comoTexto(obtenerDato(solicitud, ['estado', 'estatus'])),
            respuestaAdmin: comoTexto(obtenerDato(solicitud, [
              'respuestaAdmin', 'respuesta', 'observacionAdmin', 'observacionResolucion',
            ])),
            fechaResolucion: formatearFecha(obtenerDato(solicitud, [
              'fechaResolucion', 'fechaRevision', 'fechaRespuesta', 'fechaActualizacion',
            ])),
          })),
        alumnos: lista.flatMap(solicitud => {
          const idSolicitud = idSolicitudDe(solicitud);
          const estadoSolicitud = comoTexto(obtenerDato(solicitud, ['estado', 'estatus']));
          return alumnosDe(solicitud).map(alumno => ({
            ...alumno,
            idSolicitud: idSolicitudDe(alumno) || idSolicitud,
            estadoSolicitud,
          }));
        }),
      };
    });
  }, [solicitudesVisibles]);

  const cambiarFecha = (clave, campo, valor) => {
    setFechas(anterior => ({
      ...anterior,
      [clave]: { ...anterior[clave], [campo]: valor },
    }));
    setErrorFechas('');
  };

  const guardarFechasCiclo = async () => {
    if (!idCiclo) return toast.error('Selecciona un ciclo académico.');
    const error = validarFechas(fechas);
    if (error) {
      setErrorFechas(error);
      return toast.error('Revisa las fechas', { description: error });
    }
    const cuerpo = { fechas: {} };
    BLOQUES.forEach(bloque => {
      const inicio = fechas[bloque.key]?.fechaInicio || '';
      const fin = fechas[bloque.key]?.fechaFin || '';
      if (!inicio && !fin) return;
      cuerpo.fechas[bloque.key] = {
        fechaInicio: aPayloadLocal(inicio),
        fechaFin: aPayloadLocal(fin),
      };
    });
    setGuardandoFechas(true);
    try {
      const response = await apiInterceptor(
        `/api/v1/gestion-evaluaciones/ciclos/${encodeURIComponent(idCiclo)}/fechas`,
        opcionesConToken({ method: 'PUT', body: JSON.stringify(cuerpo) })
      );
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.mensaje || errorData.message || `Error ${response.status}`);
      }
      setFechasIniciales({ ...fechas });
      toast.success('Fechas del ciclo guardadas');
    } catch (error) {
      toast.error('No se pudieron guardar las fechas', { description: error.message });
    } finally {
      setGuardandoFechas(false);
    }
  };

  const abrirModal = (aprobar, ids, grupo) => {
    if (!ids.length) return toast.error('No hay solicitudes válidas en este lote.');
    const seleccion = ids.map(String);
    setModal({
      aprobar,
      ids,
      clave: grupo.clave,
      docente: grupo.docente,
      materia: grupo.materia,
      evaluacion: grupo.evaluacion,
      alumnos: grupo.alumnos.filter(alumno => seleccion.includes(String(idSolicitudDe(alumno)))),
    });
    setRespuesta('');
  };

  const confirmarResolucion = async () => {
    const texto = respuesta.trim();
    if (texto.length < MIN_CARACTERES) {
      return toast.error(`La observación debe tener al menos ${MIN_CARACTERES} caracteres.`);
    }
    if (!modal) return;
    setResolviendo(true);
    try {
      const idsSolicitudes = modal.ids.map(id => Number(id)).filter(id => Number.isFinite(id));
      const response = await apiInterceptor(
        '/api/v1/evaluaciones/solicitudes/resolver',
        opcionesConToken({
          method: 'POST',
          body: JSON.stringify({
            idsSolicitudes,
            aprobada: modal.aprobar,
            observacion: texto,
          }),
        })
      );
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.mensaje || errorData.message || `Error ${response.status}`);
      }
      toast.success(modal.aprobar ? 'Solicitudes aprobadas por 48 horas' : 'Solicitudes rechazadas');
      setSeleccionadosPorTarjeta(anterior => ({ ...anterior, [modal.clave]: [] }));
      setModal(null);
      setActualizarSolicitudes(valor => valor + 1);
    } catch (error) {
      toast.error('No se pudo resolver la solicitud', { description: error.message });
    } finally {
      setResolviendo(false);
    }
  };

  return (
    <div className="w-full pb-16 font-sans text-gray-900">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold tracking-tight">Evaluaciones y solicitudes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Configura el calendario de evaluaciones por ciclo y gestiona las solicitudes de modificación de notas.
        </p>
      </div>

      <div className="mb-8 inline-flex w-full flex-col gap-1 rounded-2xl border border-gray-200 bg-white p-1.5 shadow-sm sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={() => setPestana('calendario')}
          className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
            pestana === 'calendario' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          Calendario de evaluaciones
        </button>
        <button
          type="button"
          onClick={() => setPestana('solicitudes')}
          className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
            pestana === 'solicitudes' ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          Solicitudes de modificación
        </button>
      </div>

      {pestana === 'calendario' ? (
        <div className="space-y-6">
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="w-full max-w-lg">
                <label className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Ciclo académico
                </label>
                <select
                  value={idCiclo}
                  onChange={evento => {
                    const valor = evento.target.value;
                    setIdCiclo(valor);
                    if (!valor) {
                      setFechas(FECHAS_VACIAS);
                      setFechasIniciales(FECHAS_VACIAS);
                    }
                  }}
                  disabled={cargandoCiclos}
                  className="w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 disabled:opacity-60"
                >
                  <option value="">-- Selecciona un ciclo --</option>
                  {ciclos.map(ciclo => {
                    const valor = String(obtenerDato(ciclo, ['idCiclo', 'id']) ?? '');
                    return (
                      <option key={valor} value={valor}>
                        {comoTexto(obtenerDato(ciclo, ['codigoCiclo', 'codigo', 'nombre']))} · {comoTexto(estadoCicloDe(ciclo))}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <EstadoCicloPill estado={estadoCicloDe(cicloSeleccionado)} />
              </div>
            </div>
          </section>

          {cargandoFechas ? (
            <section className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 shadow-sm">
              <div className="animate-spin h-7 w-7 rounded-full border-b-2 border-gray-900" />
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {[1, 2, 3].map(periodo => (
                <section key={periodo} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="mb-5 flex items-center justify-between">
                    <h2 className="text-lg font-extrabold tracking-tight">Periodo {periodo}</h2>
                    <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                      P{periodo}
                    </span>
                  </div>
                  <div className="space-y-4">
                    {BLOQUES.filter(bloque => bloque.periodo === periodo).map(bloque => (
                      <div key={bloque.key} className="rounded-xl border border-gray-200 bg-gray-50/40 p-4">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-gray-900">
                            {bloque.tipo} {bloque.numero}
                          </h3>
                          <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-gray-400 ring-1 ring-gray-200">
                            {bloque.key}
                          </span>
                        </div>
                        <div className="space-y-3">
                          <CampoFecha
                            etiqueta="Fecha y hora de inicio"
                            valor={fechas[bloque.key]?.fechaInicio || ''}
                            onChange={valor => cambiarFecha(bloque.key, 'fechaInicio', valor)}
                          />
                          <CampoFecha
                            etiqueta="Fecha y hora de cierre"
                            valor={fechas[bloque.key]?.fechaFin || ''}
                            onChange={valor => cambiarFecha(bloque.key, 'fechaFin', valor)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {errorFechas && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorFechas}
            </p>
          )}

          <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-gray-500">
              Los rangos incompletos se omiten. Las fechas se envían como <span className="font-mono text-gray-700">YYYY-MM-DDTHH:mm:ss</span> sin zona horaria.
            </p>
            <button
              type="button"
              onClick={guardarFechasCiclo}
              disabled={!idCiclo || cargandoFechas || guardandoFechas || !hayCambiosFechas}
              className="w-full rounded-xl bg-gray-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {guardandoFechas ? 'Guardando...' : 'Guardar fechas del ciclo'}
            </button>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {FILTROS.map(filtro => (
                <button
                  key={filtro.valor}
                  type="button"
                  onClick={() => setEstadoFiltro(filtro.valor)}
                  className={`rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                    estadoFiltro === filtro.valor
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {filtro.etiqueta}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <select
                value={idCicloSolicitudes}
                onChange={evento => setIdCicloSolicitudes(evento.target.value)}
                disabled={cargandoCiclos}
                aria-label="Ciclo académico de las solicitudes"
                className="w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10 disabled:opacity-60 sm:w-auto"
              >
                <option value="TODOS">Todos los ciclos</option>
                {ciclos.map(ciclo => {
                  const valor = String(obtenerDato(ciclo, ['idCiclo', 'id']) ?? '');
                  return (
                    <option key={valor} value={valor}>
                      {comoTexto(obtenerDato(ciclo, ['codigoCiclo', 'codigo', 'nombre']))} · {comoTexto(estadoCicloDe(ciclo))}
                    </option>
                  );
                })}
              </select>
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={busquedaSolicitudes}
                  onChange={evento => setBusquedaSolicitudes(evento.target.value)}
                  placeholder="Buscar por docente, materia, carnet o estudiante..."
                  className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
                />
              </div>
              {cargandoSolicitudes && <span className="whitespace-nowrap text-xs text-gray-400">Cargando...</span>}
            </div>
          </section>

          {!cargandoSolicitudes && gruposSolicitudes.length === 0 && (
            <section className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
              <p className="text-sm font-semibold text-gray-900">No hay solicitudes en este filtro</p>
              <p className="mt-1 text-sm text-gray-500">Cambia el estado para ver otros envíos realizados por los docentes.</p>
            </section>
          )}

          <div className="space-y-6">
            {gruposSolicitudes.map(grupo => {
              const alumnosPendientes = grupo.alumnos.filter(alumno =>
                comoTexto(alumno.estadoSolicitud || grupo.estado, '') === 'PENDIENTE'
              );
              const idsPendientes = alumnosPendientes
                .map(alumno => String(idSolicitudDe(alumno)))
                .filter(Boolean);
              const seleccionados = (seleccionadosPorTarjeta[grupo.clave] ?? [])
                .filter(id => idsPendientes.includes(String(id)));
              const todosSeleccionados = idsPendientes.length > 0 && seleccionados.length === idsPendientes.length;
              const algunosSeleccionados = seleccionados.length > 0 && !todosSeleccionados;
              const cantidadSeleccionados = seleccionados.length;
              const alternarTodo = () => {
                setSeleccionadosPorTarjeta(anterior => ({
                  ...anterior,
                  [grupo.clave]: todosSeleccionados ? [] : idsPendientes,
                }));
              };
              const alternarUno = id => {
                setSeleccionadosPorTarjeta(anterior => {
                  const actuales = anterior[grupo.clave] ?? [];
                  return {
                    ...anterior,
                    [grupo.clave]: actuales.includes(String(id))
                      ? actuales.filter(item => item !== String(id))
                      : [...actuales, String(id)],
                  };
                });
              };
              return (
                <article key={grupo.clave} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                  <header className="flex flex-col gap-4 border-b border-gray-200 bg-gray-50/60 px-6 py-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-extrabold text-gray-900">{grupo.docente}</h2>
                        <EstadoPill estado={grupo.estado} />
                        <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-600">
                          {grupo.evaluacion}
                        </span>
                        <span className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-500">
                          {grupo.ids.length} solicitud(es)
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">
                        {grupo.materia} · Grupo {grupo.grupo} · Ciclo {grupo.ciclo}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        Cierre original: {grupo.fechaCierre} · Solicitado: {grupo.fechaSolicitud}
                      </p>
                    </div>
                    {idsPendientes.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={cantidadSeleccionados === 0}
                          onClick={() => abrirModal(true, seleccionados, grupo)}
                          className={`rounded-xl bg-gray-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-gray-800 ${cantidadSeleccionados === 0 ? 'cursor-not-allowed opacity-50' : ''}`}
                        >
                          Aprobar seleccionados ({cantidadSeleccionados})
                        </button>
                        <button
                          type="button"
                          disabled={cantidadSeleccionados === 0}
                          onClick={() => abrirModal(false, seleccionados, grupo)}
                          className={`rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-bold text-red-700 shadow-sm transition-colors hover:bg-red-50 ${cantidadSeleccionados === 0 ? 'cursor-not-allowed opacity-50' : ''}`}
                        >
                          Rechazar seleccionados ({cantidadSeleccionados})
                        </button>
                      </div>
                    )}
                  </header>

                  <div className="px-6 py-5">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <span className="font-bold">Justificante del docente:</span> {grupo.motivo}
                    </div>

                    {estadoFiltro !== 'PENDIENTE' && grupo.respuestas.length > 0 && (
                      <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Respuesta administrativa</p>
                        <div className="mt-2 space-y-2">
                          {grupo.respuestas.map((respuestaItem, indiceRespuesta) => (
                            <div key={indiceRespuesta} className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <EstadoPill estado={respuestaItem.estado} />
                                <span className="text-sm text-gray-700">{respuestaItem.respuestaAdmin}</span>
                              </div>
                              <span className="text-xs text-gray-500">{respuestaItem.fechaResolucion}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              <div className="flex items-center gap-3">
                                {idsPendientes.length > 0 && (
                                  <input
                                    type="checkbox"
                                    checked={todosSeleccionados}
                                    ref={nodo => { if (nodo) nodo.indeterminate = algunosSeleccionados; }}
                                    onChange={alternarTodo}
                                    aria-label="Seleccionar todo"
                                    className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-gray-900"
                                  />
                                )}
                                <span>Carnet</span>
                              </div>
                            </th>
                            <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500">Estudiante</th>
                            <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-gray-500">Nota actual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {grupo.alumnos.map((alumno, indiceAlumno) => {
                            const idAlumno = idSolicitudDe(alumno);
                            const esPendiente = comoTexto(alumno.estadoSolicitud || grupo.estado, '') === 'PENDIENTE';
                            const marcado = seleccionados.includes(String(idAlumno));
                            return (
                              <tr
                                key={`${grupo.evaluacion}-${idAlumno || indiceAlumno}`}
                                className={marcado ? 'bg-gray-50' : 'hover:bg-gray-50/50'}
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    {esPendiente && (
                                      <input
                                        type="checkbox"
                                        checked={marcado}
                                        onChange={() => alternarUno(idAlumno)}
                                        aria-label={`Seleccionar a ${alumnoDe(alumno)}`}
                                        className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-gray-900"
                                      />
                                    )}
                                    <span className="font-mono text-xs text-gray-600">
                                      {comoTexto(obtenerDato(alumno, ['carnet', 'carnetEstudiante']))}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 font-medium text-gray-900">{alumnoDe(alumno)}</td>
                                <td className="px-4 py-3 text-center font-bold text-gray-900">
                                  {comoTexto(obtenerDato(alumno, ['notaActual', 'nota', 'calificacionActual']))}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">
                  {modal.aprobar ? 'Aprobar solicitud (48h)' : 'Rechazar solicitud'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  La resolución se aplicará a {modal.alumnos.length} estudiante(s) seleccionado(s).
                </p>
              </div>
              <EstadoPill estado={modal.aprobar ? 'APROBADA' : 'RECHAZADA'} />
            </div>
            <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-5">
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                <p><span className="font-bold text-gray-900">Docente:</span> {modal.docente}</p>
                <p className="mt-1"><span className="font-bold text-gray-900">Materia:</span> {modal.materia}</p>
                <p className="mt-1"><span className="font-bold text-gray-900">Evaluación:</span> {modal.evaluacion}</p>
                <div className="mt-3 border-t border-gray-200 pt-3">
                  <p className="font-bold text-gray-900">Estudiantes seleccionados ({modal.alumnos.length})</p>
                  <ul className="mt-1 space-y-1 text-xs text-gray-600">
                    {modal.alumnos.map((alumno, indice) => (
                      <li key={indice}>
                        {alumnoDe(alumno)} · <span className="font-mono">{comoTexto(obtenerDato(alumno, ['carnet', 'carnetEstudiante']))}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div>
                <label className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Justificante / Observación administrativa *
                </label>
                <textarea
                  rows={4}
                  maxLength={MAX_CARACTERES}
                  value={respuesta}
                  onChange={evento => setRespuesta(evento.target.value)}
                  placeholder="Escribe la justificación de la resolución..."
                  className="w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition-colors focus:border-gray-900 focus:ring-2 focus:ring-gray-900/10"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGERENCIAS[modal.aprobar ? 'aprobar' : 'rechazar'].map(sugerencia => (
                    <button
                      key={sugerencia}
                      type="button"
                      onClick={() => setRespuesta(sugerencia)}
                      className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50"
                    >
                      {sugerencia}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-right text-[11px] text-gray-400">
                  {respuesta.trim().length}/{MAX_CARACTERES} caracteres (mínimo {MIN_CARACTERES})
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setModal(null)}
                disabled={resolviendo}
                className="rounded-xl border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarResolucion}
                disabled={resolviendo || respuesta.trim().length < MIN_CARACTERES}
                className="rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resolviendo ? 'Procesando...' : modal.aprobar ? 'Confirmar aprobación' : 'Confirmar rechazo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GestionEvaluacionesSolicitudes;
