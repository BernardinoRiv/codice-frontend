import useSesion from '../../hooks/useSesion';
import { normalizarBusqueda } from '../../utils/validacionesRegistro';

import InicioAdministrador from './InicioAdministrador';
import InicioFinanzas from './InicioFinanzas';
import InicioAsistenteFinanciero from './InicioAsistenteFinanciero';
import InicioDocente from './InicioDocente';
import InicioEmpleado from './InicioEmpleado';
import InicioRegistroAcademico from './InicioRegistroAcademico';
import DashboardEstudiante from '../estudiantes/DashboardEstudiante';

export default function Inicio() {
  const sesion = useSesion();
  const { roles, nombreCompleto, nombreArea, nombreCargo, token, vistasEmpleado } = sesion;
  const esRegistrador = roles.includes('EMPLEADO') &&
    normalizarBusqueda(nombreArea) === 'administracion academica' &&
    normalizarBusqueda(nombreCargo) === 'registrador academico';
  const nombre = nombreCompleto.split(' ')[0] || 'Usuario';

  if (esRegistrador) return <InicioRegistroAcademico sesion={sesion} nombre={nombre} />;

  const renderDashboardPorRol = () => {
    if (
      roles.includes('ADMINISTRADOR') ||
      (roles.includes('EMPLEADO') && vistasEmpleado?.includes('panel-administracion'))
    ) {
      return <InicioAdministrador />;
    }

    if (
      roles.includes('EMPLEADO') &&
      normalizarBusqueda(nombreArea) === 'finanzas' &&
      ['cajero', 'asistente financiero'].includes(normalizarBusqueda(nombreCargo))
    ) {
      return <InicioAsistenteFinanciero token={token} />;
    }

    if (roles.includes('FINANZAS')) return <InicioFinanzas />;
    if (roles.includes('DOCENTE')) return <InicioDocente />;

    if (roles.includes('EMPLEADO') || roles.includes('REGISTRO_ACADEMICO')) {
      return <InicioEmpleado />;
    }

    if (roles.includes('ESTUDIANTE')) return <DashboardEstudiante />;

    return (
      <div className="bg-white p-6 rounded-2xl border border-gray-100 text-center text-gray-500 mt-6 shadow-sm">
        <p className="font-bold text-gray-700 mb-1">Cargando portal o rol no detectado...</p>
        <p className="text-xs">Rol encontrado: {roles.length > 0 ? roles[0] : 'Ninguno'}</p>
      </div>
    );
  };

  return (
    <div className="w-full max-w-7xl pb-20 font-sans">
      <div className="mb-8 flex items-center justify-between bg-black text-white p-8 rounded-3xl shadow-lg">
        <div>
          <h1 className="text-3xl font-inter font-extrabold tracking-tight mb-2">
            ¡Hola, {nombre}!
          </h1>
          <p className="text-gray-300 text-sm">
            Bienvenido de vuelta al Sistema de Registro Académico.
          </p>
        </div>
        <div className="hidden md:block">
          <span className="px-3 py-1 bg-white/20 rounded-full text-xs font-bold tracking-widest uppercase">
            {roles[0] || 'CARGANDO...'}
          </span>
        </div>
      </div>

      {renderDashboardPorRol()}
    </div>
  );
}