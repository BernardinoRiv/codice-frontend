import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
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

function formatearFechaCorta(valor) {
  const fecha = formatearFecha(valor);
  if (fecha === '—') return fecha;
  const [dia, hora] = fecha.split(' ');
  const [anio, mes, numeroDia] = dia.split('-');
  if (!anio || !mes || !numeroDia) return fecha;
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${Number(numeroDia)} ${meses[Number(mes) - 1] ?? mes}, ${hora}`;
}

function etiquetaEvaluacion(valor) {
  return comoTexto(valor)
    .replace(/laboratorio/gi, 'LAB')
    .replace(/parcial/gi, 'PARCIAL')
    .toUpperCase();
}

function textoEstudiantes(cantidad) {
  return `${cantidad} ${cantidad === 1 ? 'estudiante' : 'estudiantes'}`;
}

function resolutorDe(solicitud) {
  return comoTexto(obtenerDato(solicitud, [
    'nombreAdminResolutor', 'administradorResolutor', 'resueltoPor', 'usuarioResolucion',
    'nombreUsuarioResolucion', 'nombreAdministrador', 'aprobadoPor', 'revisadoPor', 'usuarioRevisor',
  ]));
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

function estadoAlumnoDe(alumno, grupo) {
  return comoTexto(alumno?.estadoSolicitud || grupo?.estado, '').toUpperCase();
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
  const valor = comoTexto(estado).toUpperCase();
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

function DatoResumen({ etiqueta, valor }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{etiqueta}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{valor}</p>
    </div>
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
  const [modal, setModal] = useState(null);
  const [seleccionModal, setSeleccionModal] = useState([]);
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
        const activos = lista.filter(ciclo => comoTexto(estadoCicloDe(ciclo), '').toUpperCase() === 'ACTIVO');
        const preferido = activos[0] || lista[0];
        if (preferido) {
          setIdCiclo(String(obtenerDato(preferido, ['idCiclo', 'id']) ?? ''));
        }
        setIdCicloSolicitudes(activos[0]
          ? String(obtenerDato(activos[0], ['idCiclo', 'id']) ?? '')
          : '');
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

  const ciclosActivos = useMemo(
    () => ciclos.filter(ciclo => comoTexto(estadoCicloDe(ciclo), '').toUpperCase() === 'ACTIVO'),
    [ciclos]
  );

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
        cantidadSolicitudes: ids.length,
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
        fechaSolicitudRaw: obtenerDato(primera, ['fechaSolicitud', 'fechaCreacion', 'fecha']),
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
            resueltoPor: resolutorDe(solicitud),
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

  const abrirDetalle = (grupo) => {
    const pendientes = grupo.alumnos
      .filter(alumno => estadoAlumnoDe(alumno, grupo) === 'PENDIENTE')
      .map(alumno => String(idSolicitudDe(alumno)))
      .filter(Boolean);
    setModal(grupo);
    setSeleccionModal(pendientes);
    setRespuesta('');
  };

  const alternarTodosModal = () => {
    if (!modal) return;
    const pendientes = modal.alumnos
      .filter(alumno => estadoAlumnoDe(alumno, modal) === 'PENDIENTE')
      .map(alumno => String(idSolicitudDe(alumno)))
      .filter(Boolean);
    setSeleccionModal(anterior => (anterior.length === pendientes.length ? [] : pendientes));
  };

  const alternarAlumnoModal = (id) => {
    setSeleccionModal(anterior => (anterior.includes(String(id))
      ? anterior.filter(item => item !== String(id))
      : [...anterior, String(id)]));
  };

  const confirmarResolucion = async (aprobar) => {
    const texto = respuesta.trim();
    if (!seleccionModal.length) return toast.error('Selecciona al menos un estudiante.');
    if (texto.length < MIN_CARACTERES) {
      return toast.error(`Usa al menos ${MIN_CARACTERES} caracteres.`);
    }
    if (!modal) return;
    setResolviendo(true);
    try {
      const idsSolicitudes = seleccionModal.map(id => Number(id)).filter(id => Number.isFinite(id));
      const response = await apiInterceptor(
        '/api/v1/evaluaciones/solicitudes/resolver',
        opcionesConToken({
          method: 'POST',
          body: JSON.stringify({
            idsSolicitudes,
            aprobada: aprobar,
            observacion: texto,
          }),
        })
      );
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.mensaje || errorData.message || `Error ${response.status}`);
      }
      toast.success(aprobar ? 'Solicitud aprobada.' : 'Solicitud rechazada.');
      setModal(null);
      setSeleccionModal([]);
      setActualizarSolicitudes(valor => valor + 1);
    } catch (error) {
      toast.error(error.message || 'No se pudo resolver la solicitud.');
    } finally {
      setResolviendo(false);
    }
  };

  const pendientesModal = modal
    ? modal.alumnos.filter(alumno => estadoAlumnoDe(alumno, modal) === 'PENDIENTE')
    : [];
  const idsPendientesModal = pendientesModal
    .map(alumno => String(idSolicitudDe(alumno)))
    .filter(Boolean);
  const todosSeleccionadosModal = idsPendientesModal.length > 0 && seleccionModal.length === idsPendientesModal.length;
  const algunosSeleccionadosModal = seleccionModal.length > 0 && !todosSeleccionadosModal;
  const modalPendiente = Boolean(modal && comoTexto(modal.estado).toUpperCase() === 'PENDIENTE');
  const resolucionModal = modal?.respuestas?.length ? modal.respuestas[modal.respuestas.length - 1] : null;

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
                {ciclosActivos.length === 0 && <option value="">Sin ciclo activo</option>}
                {ciclosActivos.map(ciclo => {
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

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {gruposSolicitudes.map(grupo => {
              const cantidadEstudiantes = grupo.alumnos.length || grupo.cantidadSolicitudes;
              return (
                <button
                  key={grupo.clave}
                  type="button"
                  onClick={() => abrirDetalle(grupo)}
                  className="bg-white border border-slate-200 rounded-2xl p-4 hover:border-slate-300 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        {etiquetaEvaluacion(grupo.evaluacion)}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                        {textoEstudiantes(cantidadEstudiantes)}
                      </span>
                    </div>
                    <EstadoPill estado={grupo.estado} />
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-slate-900">
                      {grupo.materia} · Grupo {grupo.grupo}
                    </p>
                    <p className="text-xs text-slate-600">Docente: {grupo.docente}</p>
                    <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2.5 line-clamp-2">
                      "{grupo.motivo}"
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between text-xs text-slate-400">
                    <span>Solicitado: {formatearFechaCorta(grupo.fechaSolicitudRaw)}</span>
                    <span className="text-slate-700 font-medium">Revisar solicitud →</span>
                  </div>
                </button>
              );
            })}
          </div>

        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onClick={() => { if (!resolviendo) setModal(null); }}
        >
          <div
            className="max-w-2xl w-full bg-white rounded-2xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
            onClick={evento => evento.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold leading-tight text-slate-900">
                    {modal.materia} · Grupo {modal.grupo}
                  </h2>
                  <EstadoPill estado={modal.estado} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {modal.evaluacion} · Ciclo {modal.ciclo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { if (!resolviendo) setModal(null); }}
                disabled={resolviendo}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                aria-label="Cerrar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <DatoResumen etiqueta="Docente solicitante" valor={modal.docente} />
                <DatoResumen etiqueta="Fecha de cierre original" valor={modal.fechaCierre} />
                <DatoResumen etiqueta="Fecha de solicitud" valor={modal.fechaSolicitud} />
                <DatoResumen etiqueta="Cantidad de estudiantes" valor={textoEstudiantes(modal.alumnos.length)} />
              </div>

              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">Justificante del docente</h3>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {modal.motivo}
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">Estudiantes incluidos</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <div className="flex items-center gap-2">
                            {modalPendiente && (
                              <input
                                type="checkbox"
                                checked={todosSeleccionadosModal}
                                ref={nodo => { if (nodo) nodo.indeterminate = algunosSeleccionadosModal; }}
                                onChange={alternarTodosModal}
                                aria-label="Seleccionar todos"
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-slate-900"
                              />
                            )}
                            <span>{modalPendiente ? 'Seleccionar todos' : 'Estudiante'}</span>
                          </div>
                        </th>
                        <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">Carnet</th>
                        <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">Nombre completo</th>
                        <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">Nota actual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {modal.alumnos.map((alumno, indiceAlumno) => {
                        const idAlumno = String(idSolicitudDe(alumno));
                        const esPendiente = estadoAlumnoDe(alumno, modal) === 'PENDIENTE';
                        const marcado = seleccionModal.includes(idAlumno);
                        return (
                          <tr key={`${idAlumno || indiceAlumno}`} className={marcado ? 'bg-slate-50' : 'hover:bg-slate-50/60'}>
                            <td className="px-4 py-3">
                              {modalPendiente && esPendiente ? (
                                <input
                                  type="checkbox"
                                  checked={marcado}
                                  onChange={() => alternarAlumnoModal(idAlumno)}
                                  aria-label={`Seleccionar a ${alumnoDe(alumno)}`}
                                  className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-slate-900"
                                />
                              ) : (
                                <span className="text-xs text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600">
                              {comoTexto(obtenerDato(alumno, ['carnet', 'carnetEstudiante']))}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">{alumnoDe(alumno)}</td>
                            <td className="px-4 py-3 text-center font-bold text-slate-900">
                              {comoTexto(obtenerDato(alumno, ['notaActual', 'nota', 'calificacionActual']))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {modalPendiente && (
                  <p className="mt-2 text-[11px] text-slate-400">
                    {seleccionModal.length} de {idsPendientesModal.length} estudiantes seleccionados
                  </p>
                )}
              </div>

              {modalPendiente ? (
                <div>
                  <label className="mb-2 ml-1 block text-[11px] font-bold uppercase tracking-widest text-slate-500">
                    Observación administrativa
                  </label>
                  <textarea
                    rows={4}
                    maxLength={MAX_CARACTERES}
                    value={respuesta}
                    onChange={evento => setRespuesta(evento.target.value)}
                    placeholder="Evaluación habilitada por 48 horas según lo solicitado"
                    className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  />
                  <p className="mt-2 text-right text-[11px] text-slate-400">
                    {respuesta.trim().length}/{MAX_CARACTERES} caracteres (mínimo {MIN_CARACTERES})
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Resolución administrativa</p>
                  {resolucionModal ? (
                    <>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {resolucionModal.respuestaAdmin}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        Resuelto por: {resolucionModal.resueltoPor} · {resolucionModal.fechaResolucion}
                      </p>
                      <div className="mt-2">
                        <EstadoPill estado={resolucionModal.estado} />
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Sin observación administrativa registrada.</p>
                  )}
                </div>
              )}
            </div>

            <footer className="border-t border-slate-200 px-6 py-4">
              {modalPendiente ? (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    disabled={resolviendo}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmarResolucion(false)}
                    disabled={resolviendo || seleccionModal.length === 0}
                    className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Rechazar seleccionados
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmarResolucion(true)}
                    disabled={resolviendo || seleccionModal.length === 0}
                    className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {resolviendo ? 'Procesando...' : `Aprobar (${seleccionModal.length})`}
                  </button>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
};

export default GestionEvaluacionesSolicitudes;
