import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import SessionGuard from './components/SessionGuard';
import useSesion from './hooks/useSesion';
import { destinoSesion, limpiarSesion, ROLES } from './utils/sesion';
import { GRUPOS_RUTAS, puedeVerRuta } from './config/permisos';
import Login from './pages/auth/Login';
import ForzarPassword from './pages/auth/ForzarPassword';
import RecuperarPassword from './pages/auth/RecuperarPassword';
import DashboardLayout from './components/DashboardLayout';
import NotFound from './pages/NotFound';
import Inicio from './pages/inicio/Inicio'; 
import IngresoNotas from './pages/docentes/IngresoNotas';
import RegistroDocente from './pages/docentes/RegistroDocente';
import DirectorioDocentes, { InformacionDocente } from './pages/docentes/DirectorioDocentes';
import RegistroEmpleado from './pages/empleados/RegistroEmpleado';
import ConsultaNotas from './pages/estudiantes/ConsultaNotas';
import Ajustes from './pages/perfil/Ajustes';
import AperturaSeccion from './pages/academico/AperturaSeccion'; 
import VentanillaPagos from './pages/finanzas/VentanillaPagos';
import Asistencias from './pages/docentes/Asistencias';
import EscanearAsistencia from './pages/estudiantes/EscanearAsistencia';
import CatalogoAranceles from './pages/finanzas/CatalogoAranceles';
import CiclosPlanificacion from './pages/academico/CiclosPlanificacion';
import EstadoCuentaEstudiante from './pages/estudiantes/EstadoCuentaEstudiante';
import GestionSecciones from './pages/academico/GestionSecciones';
import RegistroNuevoIngreso from './pages/academico/RegistroNuevoIngreso';
import MisClasesPensum from './pages/estudiantes/MisClasesPensum';
import MatriculaContinua from './pages/estudiantes/MatriculaContinua';
import Facturas from './pages/finanzas/Facturas';
import GestionBecados from './pages/finanzas/GestionBecados';
import GestionCarreras from './pages/academico/GestionCarreras';
import GestionPensum from './pages/academico/GestionPensum';
import GestionMaterias from './pages/academico/GestionMaterias';
import AdmisionOnline from './pages/academico/AdmisionOnline';
import DirectorioEstudiantes from './pages/estudiantes/DirectorioEstudiantes'
import InformacionEstudiante from './pages/estudiantes/InformacionEstudiante';
import DirectorioEmpleados from './pages/empleados/DirectorioEmpleados';
import InformacionEmpleado from './pages/empleados/InformacionEmpleado';
import GestionEvaluacionesSolicitudes from './pages/admin/GestionEvaluacionesSolicitudes';
import AuditoriaSistema from './pages/admin/AuditoriaSistema';
import DashboardDocente from './pages/docentes/DashboardDocente';
import DirectorioEstudiantesDocente from './pages/docentes/DirectorioEstudiantesDocente';
import FichaEstudianteDocente from './pages/docentes/FichaEstudianteDocente';
import HistorialCiclosDocente from './pages/docentes/HistorialCiclosDocente';

function InicioSegunRol() {
  const { roles } = useSesion();
  const prioridad = [
    ROLES.ADMINISTRADOR,
    ROLES.FINANZAS,
    ROLES.DOCENTE,
    ROLES.EMPLEADO,
    ROLES.REGISTRO_ACADEMICO,
    ROLES.ESTUDIANTE,
  ];
  const rolPrincipal = prioridad.find(rol => roles.includes(rol));
  return rolPrincipal === ROLES.DOCENTE ? <DashboardDocente /> : <Inicio />;
}

const VISTAS = {
  'inicio': InicioSegunRol,
  'registro-empleados': RegistroEmpleado,
  'registro-docente': RegistroDocente,
  'carreras': GestionCarreras,
  'pensum': GestionPensum,
  'materias': GestionMaterias,
  'directorio-docentes': DirectorioDocentes,
  'directorio-docentes/:idDocente': InformacionDocente,
  'nuevo-ingreso': RegistroNuevoIngreso,
  'oferta-academica': AperturaSeccion,
  'ciclos-planificacion': CiclosPlanificacion,
  'gestion-secciones': GestionSecciones,
  'clases': MisClasesPensum,
  'mis-notas': ConsultaNotas,
  'mi-estado-cuenta': EstadoCuentaEstudiante,
  'escanear-asistencia': EscanearAsistencia,
  'matricula': MatriculaContinua,
  'notas': IngresoNotas,
  'asistencias': Asistencias,
  'mis-estudiantes': DirectorioEstudiantesDocente,
  'mis-estudiantes/:idInscripcion': FichaEstudianteDocente,
  'historial-ciclos': HistorialCiclosDocente,
  'pagos': VentanillaPagos,
  'aranceles': CatalogoAranceles,
  'facturas': Facturas,
  'finanzas/becados': GestionBecados,
  'directorio-estudiantes': DirectorioEstudiantes,
  'directorio-estudiantes/:idEstudiante': InformacionEstudiante,
  'directorio-empleados': DirectorioEmpleados,
  'directorio-empleados/:idEmpleado': InformacionEmpleado,
  'calendario-evaluaciones': GestionEvaluacionesSolicitudes,
  'auditoria': AuditoriaSistema
};

function RutaProtegida({ children }) {
  const sesion = useSesion();
  const destino = destinoSesion(sesion);
  return destino === '/dashboard/inicio' ? children : <Navigate to={destino} replace />;
}

function RutaCambioPassword({ children }) {
  const sesion = useSesion();
  if (!sesion.valida) return <Navigate to="/" replace />;
  if (!sesion.requiereCambio) return <Navigate to={destinoSesion(sesion)} replace />;
  return children;
}

function RutaConPermiso({ ruta, children }) {
  const sesion = useSesion();
  const { pathname } = useLocation();
  const permitido = puedeVerRuta(sesion, ruta);
  useEffect(() => {
    if (sesion.valida && !sesion.requiereCambio && sesion.roles.length && !permitido) {
      toast.error('Acceso restringido', {
        id: 'acceso-denegado',
        description: 'No tienes permisos asignados para acceder a esa vista.',
      });
    }
  }, [permitido, pathname, sesion.valida, sesion.requiereCambio, sesion.roles.length]);
  const destino = destinoSesion(sesion);
  if (destino !== '/dashboard/inicio') return <Navigate to={destino} replace />;
  return permitido ? children : <Navigate to="/dashboard/inicio" replace />;
}

function CuentaSinPermisos() {
  const sesion = useSesion();
  const destino = destinoSesion(sesion);
  if (destino !== '/sin-permisos') return <Navigate to={destino} replace />;
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <section className="max-w-md rounded-2xl bg-white p-8 shadow-sm text-center">
        <h1 className="text-2xl font-bold text-gray-900">Cuenta sin permisos asignados</h1>
        <p className="mt-3 text-gray-600">Tu sesión está activa, pero no tiene un rol reconocido. Contacta con el administrador.</p>
        <button type="button" onClick={limpiarSesion} className="mt-6 rounded-lg bg-black px-6 py-3 text-white">Volver al inicio de sesión</button>
      </section>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" toastOptions={{ className: 'mt-2 sm:mt-4', style: { borderRadius: '16px', padding: '16px' } }} />
      <SessionGuard />
      <Routes>
        {/* Públicas */}
        <Route path="/" element={<Login />} />
        <Route path="/recuperar-password" element={<RecuperarPassword />} />
        <Route path="/admision-online" element={<AdmisionOnline />} />
        {/* Estado de la sesión */}
        <Route path="/forzar-password" element={<RutaCambioPassword><ForzarPassword /></RutaCambioPassword>} />
        <Route path="/sin-permisos" element={<CuentaSinPermisos />} />
        {/* Privadas: permisos definidos en config/permisos.js */}
        <Route path="/dashboard" element={<RutaProtegida><DashboardLayout /></RutaProtegida>}>
          <Route index element={<Navigate to="inicio" replace />} />
          <Route path="ajustes" element={<Ajustes />} />
          {GRUPOS_RUTAS.flatMap(({ rutas }) => rutas.map(path => {
            const Componente = VISTAS[path];
            return <Route key={path} path={path} element={<RutaConPermiso ruta={`/dashboard/${path}`}><Componente /></RutaConPermiso>} />;
          }))}
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;