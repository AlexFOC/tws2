import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import type { UsuarioDetalleResponse, Rol, EspecialidadResponse } from '../types'
import {
  Users, UserPlus, Search, KeyRound, Ban, CheckCircle,
  Stethoscope, UserCheck, X
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function UsuariosPage() {
  const queryClient = useQueryClient()
  const [busqueda, setBusqueda] = useState('')
  const [filtroRol, setFiltroRol] = useState<string>('TODOS')
  const [filtroEstado, setFiltroEstado] = useState<string>('TODOS')

  // Modales
  const [modalCrear, setModalCrear] = useState(false)
  const [modalEditar, setModalEditar] = useState<UsuarioDetalleResponse | null>(null)
  const [modalPassword, setModalPassword] = useState<UsuarioDetalleResponse | null>(null)
  const [modalPerfilMedico, setModalPerfilMedico] = useState<UsuarioDetalleResponse | null>(null)
  const [modalPerfilPaciente, setModalPerfilPaciente] = useState<UsuarioDetalleResponse | null>(null)

  // Formularios
  const [nuevoUsuario, setNuevoUsuario] = useState({
    nombre: '', apellido: '', email: '', password: '',
    rol: 'ROLE_PACIENTE' as Rol, activo: true,
    especialidadId: '', numeroColegiatura: '', consultorio: 'Cons-101', duracionCitaMinutos: 30,
    dni: '', numeroHistorialClinico: ''
  })
  const [nuevaPassword, setNuevaPassword] = useState('')

  // Query de usuarios
  const { data: usuarios = [], isLoading } = useQuery<UsuarioDetalleResponse[]>({
    queryKey: ['usuarios-lista'],
    queryFn: async () => {
      const { data } = await api.get('/usuarios')
      return data
    }
  })

  // Query de especialidades
  const { data: especialidades = [] } = useQuery<EspecialidadResponse[]>({
    queryKey: ['especialidades-select'],
    queryFn: async () => {
      const { data } = await api.get('/especialidades')
      return data
    }
  })

  // Mutaciones
  const crearMutation = useMutation({
    mutationFn: async (payload: unknown) => {
      return (await api.post('/usuarios', payload)).data
    },
    onSuccess: () => {
      toast.success('Usuario creado exitosamente')
      queryClient.invalidateQueries({ queryKey: ['usuarios-lista'] })
      setModalCrear(false)
      setNuevoUsuario({
        nombre: '', apellido: '', email: '', password: '',
        rol: 'ROLE_PACIENTE', activo: true,
        especialidadId: '', numeroColegiatura: '', consultorio: 'Cons-101', duracionCitaMinutos: 30,
        dni: '', numeroHistorialClinico: ''
      })
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al crear usuario')
    }
  })

  const actualizarMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: unknown }) => {
      return (await api.put(`/usuarios/${id}`, data)).data
    },
    onSuccess: () => {
      toast.success('Usuario actualizado correctamente')
      queryClient.invalidateQueries({ queryKey: ['usuarios-lista'] })
      setModalEditar(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al actualizar usuario')
    }
  })

  const cambiarEstadoMutation = useMutation({
    mutationFn: async ({ id, activo, motivo }: { id: number; activo: boolean; motivo: string }) => {
      return (await api.patch(`/usuarios/${id}/estado`, { activo, motivo })).data
    },
    onSuccess: (_, variables) => {
      toast.success(variables.activo ? 'Usuario desbloqueado' : 'Usuario bloqueado por seguridad')
      queryClient.invalidateQueries({ queryKey: ['usuarios-lista'] })
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al cambiar estado')
    }
  })

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ id, nuevaPassword }: { id: number; nuevaPassword: string }) => {
      return (await api.patch(`/usuarios/${id}/password`, { nuevaPassword })).data
    },
    onSuccess: () => {
      toast.success('Contraseña restablecida exitosamente')
      setModalPassword(null)
      setNuevaPassword('')
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al restablecer contraseña')
    }
  })

  const vincularMedicoMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: unknown }) => {
      return (await api.post(`/usuarios/${id}/vincular-medico`, payload)).data
    },
    onSuccess: () => {
      toast.success('Perfil médico vinculado correctamente')
      queryClient.invalidateQueries({ queryKey: ['usuarios-lista'] })
      setModalPerfilMedico(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al vincular médico')
    }
  })

  const vincularPacienteMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: unknown }) => {
      return (await api.post(`/usuarios/${id}/vincular-paciente`, payload)).data
    },
    onSuccess: () => {
      toast.success('Perfil paciente vinculado correctamente')
      queryClient.invalidateQueries({ queryKey: ['usuarios-lista'] })
      setModalPerfilPaciente(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al vincular paciente')
    }
  })

  // Filtrado
  const usuariosFiltrados = usuarios.filter(u => {
    const coincideTexto = (
      u.nombreCompleto?.toLowerCase().includes(busqueda.toLowerCase()) ||
      u.email.toLowerCase().includes(busqueda.toLowerCase()) ||
      u.id.toString() === busqueda.trim()
    )
    const coincideRol = filtroRol === 'TODOS' || u.rol === filtroRol
    const coincideEstado = filtroEstado === 'TODOS' ||
      (filtroEstado === 'ACTIVO' && u.activo) ||
      (filtroEstado === 'BLOQUEADO' && !u.activo)

    return coincideTexto && coincideRol && coincideEstado
  })

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-7 h-7 text-blue-700" />
            <h1 className="text-2xl font-bold text-gray-800">Gestión de Usuarios y Roles</h1>
          </div>
          <p className="text-sm text-gray-500">
            Creación, edición, control de roles (RBAC), bloqueo de accesos y vinculación de perfiles clínicos.
          </p>
        </div>
        <button
          onClick={() => setModalCrear(true)}
          className="flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
        >
          <UserPlus className="w-4 h-4" /> Nuevo Usuario
        </button>
      </div>

      {/* Barra de Filtros */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Buscar por nombre, email o ID..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex gap-2">
          <select
            value={filtroRol}
            onChange={e => setFiltroRol(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500 bg-white"
          >
            <option value="TODOS">Todos los Roles</option>
            <option value="ROLE_ADMIN">Administradores</option>
            <option value="ROLE_MEDICO">Médicos</option>
            <option value="ROLE_PACIENTE">Pacientes</option>
            <option value="ROLE_RECEPCIONISTA">Recepcionistas</option>
          </select>
          <select
            value={filtroEstado}
            onChange={e => setFiltroEstado(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500 bg-white"
          >
            <option value="TODOS">Todos los Estados</option>
            <option value="ACTIVO">Solo Activos</option>
            <option value="BLOQUEADO">Bloqueados / Inactivos</option>
          </select>
        </div>
      </div>

      {/* Tabla de Usuarios */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500">Cargando directorio de usuarios...</div>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="p-12 text-center text-gray-500">No se encontraron usuarios con los filtros indicados.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Correo Electrónico</th>
                  <th className="py-3 px-4">Rol Asignado</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4">Perfil Vinculado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usuariosFiltrados.map(u => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-800">{u.nombreCompleto}</div>
                      <div className="text-xs text-gray-400">ID #{u.id}</div>
                    </td>
                    <td className="py-3 px-4 text-gray-600">{u.email}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.rol === 'ROLE_ADMIN' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                        u.rol === 'ROLE_MEDICO' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                        u.rol === 'ROLE_PACIENTE' ? 'bg-green-100 text-green-800 border border-green-200' :
                        'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}>
                        {u.rol.replace('ROLE_', '')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {u.activo ? (
                        <span className="flex items-center gap-1 text-green-700 text-xs font-medium">
                          <CheckCircle className="w-3.5 h-3.5" /> Activo
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-red-600 text-xs font-medium">
                          <Ban className="w-3.5 h-3.5" /> Bloqueado
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600">
                      {u.perfilMedico && (
                        <div className="flex items-center gap-1 text-blue-700 font-medium">
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>{u.perfilMedico.nombreEspecialidad} ({u.perfilMedico.consultorio})</span>
                        </div>
                      )}
                      {u.perfilPaciente && (
                        <div className="flex items-center gap-1 text-green-700 font-medium">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>DNI: {u.perfilPaciente.dni}</span>
                        </div>
                      )}
                      {!u.perfilMedico && !u.perfilPaciente && (
                        <span className="text-gray-400 italic">Sin perfil clínico</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex justify-end gap-1.5">
                        {/* Bloquear / Desbloquear */}
                        <button
                          onClick={() => cambiarEstadoMutation.mutate({
                            id: u.id,
                            activo: !u.activo,
                            motivo: u.activo ? 'Bloqueo preventivo administrativo' : 'Desbloqueo administrativo'
                          })}
                          title={u.activo ? 'Bloquear acceso por actividad sospechosa' : 'Desbloquear acceso'}
                          className={`p-1.5 rounded transition-colors ${
                            u.activo ? 'text-gray-500 hover:text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'
                          }`}
                        >
                          <Ban className="w-4 h-4" />
                        </button>

                        {/* Reset Password */}
                        <button
                          onClick={() => setModalPassword(u)}
                          title="Restablecer contraseña"
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>

                        {/* Vincular Perfil Médico */}
                        {u.rol === 'ROLE_MEDICO' && (
                          <button
                            onClick={() => setModalPerfilMedico(u)}
                            title="Configurar especialidad y datos médicos"
                            className="p-1.5 text-gray-500 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                          >
                            <Stethoscope className="w-4 h-4" />
                          </button>
                        )}

                        {/* Vincular Perfil Paciente */}
                        {u.rol === 'ROLE_PACIENTE' && (
                          <button
                            onClick={() => setModalPerfilPaciente(u)}
                            title="Configurar DNI e historial clínico"
                            className="p-1.5 text-gray-500 hover:text-green-700 hover:bg-green-50 rounded transition-colors"
                          >
                            <UserCheck className="w-4 h-4" />
                          </button>
                        )}

                        {/* Editar */}
                        <button
                          onClick={() => setModalEditar(u)}
                          title="Editar usuario"
                          className="px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded border border-blue-200 transition-colors"
                        >
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL CREAR USUARIO */}
      {modalCrear && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-700" /> Crear Nuevo Usuario
              </h3>
              <button onClick={() => setModalCrear(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                crearMutation.mutate({
                  nombre: nuevoUsuario.nombre,
                  apellido: nuevoUsuario.apellido,
                  email: nuevoUsuario.email,
                  password: nuevoUsuario.password,
                  rol: nuevoUsuario.rol,
                  activo: nuevoUsuario.activo,
                  especialidadId: nuevoUsuario.rol === 'ROLE_MEDICO' && nuevoUsuario.especialidadId ? Number(nuevoUsuario.especialidadId) : undefined,
                  numeroColegiatura: nuevoUsuario.numeroColegiatura,
                  consultorio: nuevoUsuario.consultorio,
                  duracionCitaMinutos: Number(nuevoUsuario.duracionCitaMinutos),
                  dni: nuevoUsuario.dni,
                  numeroHistorialClinico: nuevoUsuario.numeroHistorialClinico
                })
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700">Nombre</label>
                  <input
                    type="text" required
                    value={nuevoUsuario.nombre}
                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, nombre: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700">Apellido</label>
                  <input
                    type="text" required
                    value={nuevoUsuario.apellido}
                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, apellido: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700">Correo Electrónico</label>
                <input
                  type="email" required
                  value={nuevoUsuario.email}
                  onChange={e => setNuevoUsuario({ ...nuevoUsuario, email: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700">Contraseña Inicial</label>
                  <input
                    type="password" required minLength={6}
                    value={nuevoUsuario.password}
                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, password: e.target.value })}
                    className="w-full mt-1 p-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700">Rol</label>
                  <select
                    value={nuevoUsuario.rol}
                    onChange={e => setNuevoUsuario({ ...nuevoUsuario, rol: e.target.value as Rol })}
                    className="w-full mt-1 p-2 border rounded-lg text-sm bg-white"
                  >
                    <option value="ROLE_PACIENTE">Paciente</option>
                    <option value="ROLE_MEDICO">Médico</option>
                    <option value="ROLE_ADMIN">Administrador</option>
                    <option value="ROLE_RECEPCIONISTA">Recepcionista</option>
                  </select>
                </div>
              </div>

              {/* Si es Médico */}
              {nuevoUsuario.rol === 'ROLE_MEDICO' && (
                <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg space-y-2 mt-2">
                  <p className="text-xs font-bold text-blue-800">Datos Clínicos de Médico</p>
                  <div>
                    <label className="text-xs text-gray-600">Especialidad</label>
                    <select
                      value={nuevoUsuario.especialidadId}
                      onChange={e => setNuevoUsuario({ ...nuevoUsuario, especialidadId: e.target.value })}
                      className="w-full p-2 border rounded text-xs bg-white"
                    >
                      <option value="">Selecciona especialidad...</option>
                      {especialidades.map(esp => (
                        <option key={esp.id} value={esp.id}>{esp.nombre}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text" placeholder="Colegiatura (ej. CMP-100)"
                      value={nuevoUsuario.numeroColegiatura}
                      onChange={e => setNuevoUsuario({ ...nuevoUsuario, numeroColegiatura: e.target.value })}
                      className="p-1.5 border rounded text-xs"
                    />
                    <input
                      type="text" placeholder="Consultorio (ej. Cons-101)"
                      value={nuevoUsuario.consultorio}
                      onChange={e => setNuevoUsuario({ ...nuevoUsuario, consultorio: e.target.value })}
                      className="p-1.5 border rounded text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Si es Paciente */}
              {nuevoUsuario.rol === 'ROLE_PACIENTE' && (
                <div className="p-3 bg-green-50 border border-green-100 rounded-lg space-y-2 mt-2">
                  <p className="text-xs font-bold text-green-800">Datos Clínicos de Paciente</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text" placeholder="DNI del Paciente"
                      value={nuevoUsuario.dni}
                      onChange={e => setNuevoUsuario({ ...nuevoUsuario, dni: e.target.value })}
                      className="p-1.5 border rounded text-xs"
                    />
                    <input
                      type="text" placeholder="N° Historial Clínico"
                      value={nuevoUsuario.numeroHistorialClinico}
                      onChange={e => setNuevoUsuario({ ...nuevoUsuario, numeroHistorialClinico: e.target.value })}
                      className="p-1.5 border rounded text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalCrear(false)}
                  className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={crearMutation.isPending}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium"
                >
                  {crearMutation.isPending ? 'Guardando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR USUARIO */}
      {modalEditar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-gray-800 text-lg">Editar Usuario #{modalEditar.id}</h3>
              <button onClick={() => setModalEditar(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                actualizarMutation.mutate({
                  id: modalEditar.id,
                  data: {
                    nombre: modalEditar.nombre,
                    apellido: modalEditar.apellido,
                    email: modalEditar.email,
                    rol: modalEditar.rol,
                    activo: modalEditar.activo
                  }
                })
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-medium text-gray-700">Nombre</label>
                <input
                  type="text" required
                  value={modalEditar.nombre}
                  onChange={e => setModalEditar({ ...modalEditar, nombre: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Apellido</label>
                <input
                  type="text" required
                  value={modalEditar.apellido}
                  onChange={e => setModalEditar({ ...modalEditar, apellido: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Correo Electrónico</label>
                <input
                  type="email" required
                  value={modalEditar.email}
                  onChange={e => setModalEditar({ ...modalEditar, email: e.target.value })}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Rol</label>
                <select
                  value={modalEditar.rol}
                  onChange={e => setModalEditar({ ...modalEditar, rol: e.target.value as Rol })}
                  className="w-full mt-1 p-2 border rounded-lg text-sm bg-white"
                >
                  <option value="ROLE_ADMIN">Administrador</option>
                  <option value="ROLE_MEDICO">Médico</option>
                  <option value="ROLE_PACIENTE">Paciente</option>
                  <option value="ROLE_RECEPCIONISTA">Recepcionista</option>
                </select>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="activoCheckbox"
                  checked={modalEditar.activo}
                  onChange={e => setModalEditar({ ...modalEditar, activo: e.target.checked })}
                  className="rounded text-blue-600 w-4 h-4"
                />
                <label htmlFor="activoCheckbox" className="text-sm text-gray-700">Cuenta Activa (Acceso Permitido)</label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalEditar(null)}
                  className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actualizarMutation.isPending}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium"
                >
                  {actualizarMutation.isPending ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RESTABLECER CONTRASEÑA */}
      {modalPassword && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-blue-600" /> Resetear Clave
              </h3>
              <button onClick={() => setModalPassword(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Establecer nueva contraseña para <strong>{modalPassword.email}</strong>.
            </p>
            <form
              onSubmit={e => {
                e.preventDefault()
                resetPasswordMutation.mutate({ id: modalPassword.id, nuevaPassword })
              }}
              className="space-y-3"
            >
              <input
                type="password"
                placeholder="Nueva Contraseña (mínimo 6 caracteres)"
                required minLength={6}
                value={nuevaPassword}
                onChange={e => setNuevaPassword(e.target.value)}
                className="w-full p-2 border rounded-lg text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalPassword(null)}
                  className="px-3 py-1.5 border rounded-lg text-xs text-gray-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-medium"
                >
                  {resetPasswordMutation.isPending ? 'Actualizando...' : 'Actualizar Contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL VINCULAR PERFIL MÉDICO */}
      {modalPerfilMedico && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-blue-700" /> Perfil Médico ({modalPerfilMedico.nombreCompleto})
              </h3>
              <button onClick={() => setModalPerfilMedico(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                const form = e.target as any
                vincularMedicoMutation.mutate({
                  id: modalPerfilMedico.id,
                  payload: {
                    especialidadId: Number(form.especialidadId.value),
                    numeroColegiatura: form.colegiatura.value,
                    consultorio: form.consultorio.value,
                    duracionCitaMinutos: Number(form.duracion.value)
                  }
                })
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-medium text-gray-700">Especialidad Médica</label>
                <select
                  name="especialidadId"
                  defaultValue={modalPerfilMedico.perfilMedico?.especialidadId || ''}
                  required
                  className="w-full mt-1 p-2 border rounded-lg text-sm bg-white"
                >
                  <option value="">Selecciona una especialidad...</option>
                  {especialidades.map(esp => (
                    <option key={esp.id} value={esp.id}>{esp.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700">Número de Colegiatura Médica</label>
                <input
                  type="text" name="colegiatura" required
                  defaultValue={modalPerfilMedico.perfilMedico?.numeroColegiatura || 'COL-' + modalPerfilMedico.id}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-700">Consultorio</label>
                  <input
                    type="text" name="consultorio"
                    defaultValue={modalPerfilMedico.perfilMedico?.consultorio || 'Cons-101'}
                    className="w-full mt-1 p-2 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700">Duración Cita (min)</label>
                  <input
                    type="number" name="duracion" min={15} max={120} step={5}
                    defaultValue={modalPerfilMedico.perfilMedico?.duracionCitaMinutos || 30}
                    className="w-full mt-1 p-2 border rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalPerfilMedico(null)}
                  className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={vincularMedicoMutation.isPending}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-sm font-medium"
                >
                  {vincularMedicoMutation.isPending ? 'Guardando...' : 'Guardar Perfil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL VINCULAR PERFIL PACIENTE */}
      {modalPerfilPaciente && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-green-700" /> Perfil Paciente ({modalPerfilPaciente.nombreCompleto})
              </h3>
              <button onClick={() => setModalPerfilPaciente(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                const form = e.target as any
                vincularPacienteMutation.mutate({
                  id: modalPerfilPaciente.id,
                  payload: {
                    dni: form.dni.value,
                    numeroHistorialClinico: form.hc.value
                  }
                })
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-medium text-gray-700">Documento de Identidad (DNI)</label>
                <input
                  type="text" name="dni" required
                  defaultValue={modalPerfilPaciente.perfilPaciente?.dni || 'DNI-' + modalPerfilPaciente.id}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700">Número de Historial Clínico</label>
                <input
                  type="text" name="hc"
                  defaultValue={modalPerfilPaciente.perfilPaciente?.numeroHistorialClinico || 'HC-' + modalPerfilPaciente.id}
                  className="w-full mt-1 p-2 border rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalPerfilPaciente(null)}
                  className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={vincularPacienteMutation.isPending}
                  className="px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-lg text-sm font-medium"
                >
                  {vincularPacienteMutation.isPending ? 'Guardando...' : 'Guardar Perfil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
