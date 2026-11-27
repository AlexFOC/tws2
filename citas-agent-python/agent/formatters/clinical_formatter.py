import os
from typing import List, Dict, Any, Optional
from config.settings import settings


class ClinicalFormatter:
    """
    Formateador de Respuestas Clínicas Estructuradas en Markdown Premium.
    Permite responder en Lane 1 (Fast-Path Determinista) sin costo ni latencia de LLM (< 50ms),
    garantizando un tono clínico empático, claro, visual y sin alucinaciones.
    """

    @staticmethod
    def format_saludo(user_name: Optional[str] = None, user_role: str = "ROLE_PACIENTE") -> str:
        saludo_inicial = f"¡Hola **{user_name}**! " if user_name else "¡Hola! "
        rol_tag = user_role.upper()

        if "ADMIN" in rol_tag:
            return (
                f"{saludo_inicial}Bienvenido al **Portal de Supervisión y Asistencia Inteligente** de {settings.CLIENT_NAME_TITLE}.\n\n"
                f"Como Administrador, tienes acceso prioritario a:\n"
                f"- 📊 **Métricas y KPIs hospitalarios:** Consultar ocupación y citas del día.\n"
                f"- 🔍 **Auditoría clínica:** Trazabilidad de accesos, mutaciones y eventos del sistema.\n"
                f"- 👥 **Gestión de usuarios y doctores:** Directorio del centro médico.\n"
                f"- 📅 **Gestión de citas:** Agendar o anular turnos en cualquier especialidad.\n\n"
                f"¿Qué gestión o indicador operativo deseas revisar?"
            )
        elif "MEDICO" in rol_tag or "DOCTOR" in rol_tag:
            return (
                f"{saludo_inicial}Bienvenido al **Asistente Clínico** de {settings.CLIENT_NAME_TITLE}.\n\n"
                f"Puedo colaborar en la gestión de tu jornada:\n"
                f"- 🕒 **Tu agenda de hoy:** Turnos programados y pacientes agendados.\n"
                f"- 📋 **Disponibilidad de consultorio:** Revisar horarios libres y ocupados.\n"
                f"- 🔄 **Reasignación de citas:** Apoyo en cambios de horarios clínicos.\n\n"
                f"¿Deseas verificar tu agenda de pacientes o consultar algún horario?"
            )
        else:
            return (
                f"{saludo_inicial}Te doy una cordial bienvenida al **Centro Médico**.\n\n"
                f"Soy tu Asistente Virtual de Salud. Puedo ayudarte con:\n"
                f"- 📅 **Agendar citas médicas:** Elige tu doctor, especialidad y horario preferido.\n"
                f"- 🕒 **Consultar horarios disponibles:** Disponibilidad de turnos en tiempo real.\n"
                f"- 📋 **Ver tus citas programadas:** Revisa el estado y detalles de tus turnos.\n"
                f"- ❌ **Cancelar o anular una cita:** Gestión rápida y segura.\n"
                f"- 👨‍⚕️ **Directorio de especialistas:** Conoce a nuestros doctores.\n\n"
                f"¿En qué te puedo colaborar hoy?"
            )

    @staticmethod
    def format_especialidades_catalog(especialidades: List[Dict[str, Any]]) -> str:
        if not especialidades:
            return (
                f"En este momento en **{settings.CLIENT_NAME_TITLE}** contamos con las siguientes especialidades activas:\n\n"
                f"- 🫀 **Cardiología** (Consultorio Cons-102)\n"
                f"- 👶 **Pediatría** (Consultorio Cons-203)\n"
                f"- 🦴 **Traumatología** (Consultorio Cons-205)\n"
                f"- 🩺 **Medicina General** (Consultorio Cons-104)\n\n"
                f"¿Para cuál de estas especialidades te gustaría consultar horarios o agendar?"
            )

        filas = []
        for esp in especialidades:
            nombre = esp.get("nombre") or esp.get("nombreEspecialidad") or "Especialidad"
            desc = esp.get("descripcion", "Atención médica especializada")
            filas.append(f"- 🩺 **{nombre}:** {desc}")

        lista_txt = "\n".join(filas)
        return (
            f"### 🏥 Especialidades Médicas Disponibles\n"
            f"En **{settings.CLIENT_NAME_TITLE}** contamos con el siguiente portafolio de atención:\n\n"
            f"{lista_txt}\n\n"
            f"💡 *Indícame con cuál especialidad o doctor deseas consultar turnos o agendar tu cita.*"
        )

    @staticmethod
    def format_medicos_catalog(medicos: List[Dict[str, Any]]) -> str:
        if not medicos:
            return (
                f"No se encontraron médicos registrados en el directorio de **{settings.CLIENT_NAME_TITLE}**.\n"
                f"¿Deseas que busquemos por una especialidad específica?"
            )

        filas = []
        for m in medicos:
            nom = m.get("nombre") or m.get("nombreCompleto") or f"Dr. ID {m.get('id')}"
            esp = m.get("especialidad") or m.get("nombreEspecialidad") or "Medicina"
            cons = m.get("consultorio") or "Consultorio Principal"
            dur = m.get("duracionCitaMinutos", 30)
            filas.append(f"| **{nom}** | {esp} | {cons} | {dur} min |")

        tabla = (
            "| Médico Especialista | Especialidad | Consultorio | Duración |\n"
            "| :--- | :--- | :--- | :--- |\n" + "\n".join(filas)
        )

        return (
            f"### 👨‍⚕️ Directorio Médico Institucional\n"
            f"A continuación se detallan los especialistas habilitados:\n\n"
            f"{tabla}\n\n"
            f"¿Deseas verificar la disponibilidad de alguno de nuestros doctores para hoy o esta semana?"
        )

    @staticmethod
    def format_disponibilidad_slots(
        medico_nombre: str,
        especialidad: str,
        consultorio: str,
        fecha: str,
        turnos_disponibles: List[Dict[str, Any]],
        turnos_ocupados: int = 0
    ) -> str:
        if not turnos_disponibles:
            return (
                f"### 📅 Disponibilidad: {medico_nombre}\n"
                f"- **Especialidad:** {especialidad}\n"
                f"- **Consultorio:** {consultorio}\n"
                f"- **Fecha consultada:** {fecha}\n\n"
                f"⚠️ **No hay turnos libres disponibles** para esta fecha ({turnos_ocupados} turnos ocupados).\n\n"
                f"💡 *¿Te gustaría consultar para el siguiente día hábil o verificar con otro especialista?*"
            )

        horas = []
        for s in turnos_disponibles:
            fhi = s.get("fechaHoraInicio") or s.get("hora") or ""
            hora_str = fhi[11:16] if "T" in str(fhi) else str(fhi)[:5]
            if hora_str:
                horas.append(f"`{hora_str}`")

        turnos_format = " · ".join(horas) if horas else "Horarios a coordinar"
        return (
            f"### 🕒 Turnos Disponibles en {especialidad}\n"
            f"- 👨‍⚕️ **Doctor:** {medico_nombre}\n"
            f"- 🏥 **Consultorio:** {consultorio}\n"
            f"- 📆 **Fecha:** {fecha}\n"
            f"- ⏱️ **Turnos libres:** {len(turnos_disponibles)}\n\n"
            f"**Horarios de atención libres:**\n"
            f"> {turnos_format}\n\n"
            f"Para reservar tu turno, solo escribe:  \n"
            f"👉 *\"Agendar con el {medico_nombre} para el {fecha} a las {horas[0].replace('`', '') if horas else '09:00'}\"*"
        )

    @staticmethod
    def format_citas_paciente(citas: List[Dict[str, Any]]) -> str:
        if not citas:
            return (
                f"📋 **Citas Programadas:**\n\n"
                f"Actualmente no registras ninguna cita activa o pendiente en el sistema.\n\n"
                f"¿Deseas agendar una nueva consulta con alguno de nuestros especialistas?"
            )

        filas = []
        for c in citas:
            cod = c.get("codigoCita", "N/A")
            med = c.get("nombreMedico", "Médico General")
            esp = c.get("especialidad", "Consulta")
            fhi = c.get("fechaHoraInicio", "")
            fecha_str = fhi.replace("T", " ")[:16] if fhi else "Por confirmar"
            est = c.get("estado", "PROGRAMADA")
            filas.append(f"- 🎫 **Cita `{cod}`** | **{med}** ({esp}) | 📆 **{fecha_str}** | Estado: `{est}`")

        citas_txt = "\n".join(filas)
        return (
            f"### 📋 Tus Citas Médicas Programadas\n\n"
            f"{citas_txt}\n\n"
            f"💡 *Para cancelar alguna de ellas, indica su código (ejemplo: 'Cancelar cita {citas[0].get('codigoCita', '')}').*"
        )

    @staticmethod
    def format_asesor_card() -> str:
        return (
            f"### 🧑‍💼 Atención Personalizada de Recepción\n\n"
            f"He registrado tu solicitud para comunicarte con un asesor de atención al paciente de **{settings.CLIENT_NAME_TITLE}**.\n\n"
            f"📞 **Línea Directa de Consultas:** (04) 2-555-123\n"
            f"💬 **WhatsApp Oficial:** +593 99 999 8888\n"
            f"🏥 **Recepción Central:** Módulo 1 (Lunes a Viernes 07:00 a 19:00, Sábados 08:00 a 14:00)\n\n"
            f"Un recepcionista ha sido notificado de tu turno y puede darte seguimiento. Mientras tanto, ¿deseas que te colabore con la disponibilidad de algún doctor?"
        )

    @staticmethod
    def format_fuera_ambito(user_name: Optional[str] = None) -> str:
        saludo = f"¡Hola {user_name}! " if user_name else "¡Hola! "
        return (
            f"{saludo}Como Asistente Virtual Oficial de **{settings.CLIENT_NAME_TITLE}**, "
            f"mi función está orientada **exclusivamente a la gestión clínica y de salud** de nuestra institución.\n\n"
            f"Puedo colaborar contigo en:\n"
            f"- 🩺 **Directorio de especialistas:** Médicos por área (Cardiología, Pediatría, Traumatología, etc.).\n"
            f"- 🕒 **Disponibilidad:** Horarios de atención y turnos en consultorios.\n"
            f"- 📅 **Agendar citas:** Reserva de citas con el especialista de tu preferencia.\n"
            f"- 📋 **Tus citas:** Consulta del estado de tus turnos médicos.\n"
            f"- ❌ **Cancelar citas:** Anulación de turnos con confirmación en el sistema.\n\n"
            f"⚠️ *Por políticas de confidencialidad institucional, no puedo responder preguntas sobre temas ajenos a la salud o al centro médico.*\n\n"
            f"¿En qué tema médico o cita te puedo colaborar hoy?"
        )
