-- Script de inicialización de la Base de Datos para el Centro Médico
CREATE DATABASE IF NOT EXISTS centro_medico_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE centro_medico_db;

-- 1. Especialidades Médicas
INSERT IGNORE INTO especialidades (id, nombre, descripcion, activa, fecha_creacion, creado_por) VALUES
(1, 'Cardiología', 'Diagnóstico y tratamiento de afecciones cardíacas', 1, NOW(), 'INIT_SCRIPT'),
(2, 'Pediatría', 'Atención médica integral para niños y adolescentes', 1, NOW(), 'INIT_SCRIPT'),
(3, 'Dermatología', 'Especialidad dedicada al cuidado de la piel', 1, NOW(), 'INIT_SCRIPT'),
(4, 'Medicina General', 'Atención primaria preventiva y diagnóstico general', 1, NOW(), 'INIT_SCRIPT'),
(5, 'Traumatología', 'Tratamiento de lesiones óseas y articulares', 1, NOW(), 'INIT_SCRIPT');

-- Contraseña para todos los usuarios: ClaveSegura123
-- Hash BCrypt: $2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6

-- 2. Usuarios Base
INSERT IGNORE INTO usuarios (id, nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
(1, 'Administrador', 'Sistema', 'admin@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_ADMIN', 1, NOW(), 'INIT_SCRIPT'),
(2, 'Ana', 'Recepción', 'ana@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_RECEPCIONISTA', 1, NOW(), 'INIT_SCRIPT');

-- 3. Médicos (Usuarios y Perfiles)
INSERT IGNORE INTO usuarios (id, nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
(3, 'Dr. Carlos', 'Gómez', 'carlos@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(4, 'Mario', 'López', 'mario@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(5, 'Elena', 'Vargas', 'elena@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(6, 'Roberto', 'Sánchez', 'roberto@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(7, 'Fernando', 'Torres', 'fernando@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(8, 'Sofía', 'Morales', 'sofia@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT'),
(9, 'Lucía', 'Ramírez', 'lucia@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'INIT_SCRIPT');

INSERT IGNORE INTO medicos (id, usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por) VALUES
(1, 3, 1, 'CMP-54321', 30, 'Cons-101', 1, NOW(), 'INIT_SCRIPT'),
(2, 4, 2, 'CMP-78901', 30, 'Cons-202', 1, NOW(), 'INIT_SCRIPT'),
(3, 5, 3, 'CMP-33441', 30, 'Cons-301', 1, NOW(), 'INIT_SCRIPT'),
(4, 6, 4, 'CMP-44552', 30, 'Cons-104', 1, NOW(), 'INIT_SCRIPT'),
(5, 7, 5, 'CMP-55663', 30, 'Cons-205', 1, NOW(), 'INIT_SCRIPT'),
(6, 8, 1, 'CMP-66774', 30, 'Cons-102', 1, NOW(), 'INIT_SCRIPT'),
(7, 9, 2, 'CMP-77885', 30, 'Cons-203', 1, NOW(), 'INIT_SCRIPT');

-- Horarios de atención (Lunes a Viernes 08:00 a 14:00)
INSERT IGNORE INTO horarios_medicos (medico_id, dia_semana, hora_inicio, hora_fin, activo, fecha_creacion, creado_por)
SELECT m.id, d.dia, '08:00:00', '14:00:00', 1, NOW(), 'INIT_SCRIPT'
FROM medicos m
CROSS JOIN (
    SELECT 'MONDAY' AS dia UNION ALL
    SELECT 'TUESDAY' UNION ALL
    SELECT 'WEDNESDAY' UNION ALL
    SELECT 'THURSDAY' UNION ALL
    SELECT 'FRIDAY'
) d;

-- 4. Pacientes (Usuarios y Perfiles)
INSERT IGNORE INTO usuarios (id, nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
(10, 'Juan', 'Pérez', 'juan@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT'),
(11, 'Valentina', 'Ríos', 'valentina@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT'),
(12, 'Lucas', 'Mendoza', 'lucas@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT'),
(13, 'Camila', 'Castro', 'camila@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT'),
(14, 'Mateo', 'Fernández', 'mateo@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT'),
(15, 'Gabriela', 'Ruíz', 'gabriela@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'INIT_SCRIPT');

INSERT IGNORE INTO pacientes (id, usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por) VALUES
(1, 10, '12345678', '+51 987654321', '1990-08-20', 'Av. Salud 456, Lima', 'HC-00000001', 1, NOW(), 'INIT_SCRIPT'),
(2, 11, '71234567', '+51 981122334', '1995-04-12', 'Calle Los Pinos 123, Miraflores', 'HC-00000002', 1, NOW(), 'INIT_SCRIPT'),
(3, 12, '72345678', '+51 982233445', '1988-11-25', 'Av. Arequipa 1450, Lince', 'HC-00000003', 1, NOW(), 'INIT_SCRIPT'),
(4, 13, '73456789', '+51 983344556', '2001-09-15', 'Jr. San Martín 340, Surco', 'HC-00000004', 1, NOW(), 'INIT_SCRIPT'),
(5, 14, '74567890', '+51 984455667', '1992-06-30', 'Av. Brasil 890, Jesús María', 'HC-00000005', 1, NOW(), 'INIT_SCRIPT'),
(6, 15, '75678901', '+51 985566778', '1985-02-18', 'Av. Javier Prado 2100, San Isidro', 'HC-00000006', 1, NOW(), 'INIT_SCRIPT');

-- 5. Citas Médicas Iniciales
INSERT IGNORE INTO citas_medicas (id, codigo_cita, paciente_id, medico_id, fecha_hora_inicio, fecha_hora_fin, motivo, estado, notas_diagnostico, motivo_cancelacion, version, fecha_creacion, creado_por) VALUES
(1, 'CIT-20261110-A1B2C3', 1, 1, '2026-11-10 09:00:00', '2026-11-10 09:30:00', 'Evaluación periódica de presión arterial y arritmia', 'ATENDIDA', 'Paciente presenta presión 120/80 mmHg. Electrocardiograma normal. Se mantiene tratamiento preventivo.', NULL, 0, NOW(), 'INIT_SCRIPT'),
(2, 'CIT-20261112-D4E5F6', 2, 2, '2026-11-12 10:00:00', '2026-11-12 10:30:00', 'Control de crecimiento y vacunas de infante', 'ATENDIDA', 'Peso y talla dentro de percentiles esperados. Se aplicó vacuna de refuerzo sin efectos adversos.', NULL, 0, NOW(), 'INIT_SCRIPT'),
(3, 'CIT-20261115-G7H8I9', 3, 3, '2026-11-15 11:30:00', '2026-11-15 12:00:00', 'Dermatitis alérgica y resequedad cutánea', 'ATENDIDA', 'Se prescribe crema emoliente con corticoides tópicos leves por 7 días.', NULL, 0, NOW(), 'INIT_SCRIPT'),
(4, 'CIT-20261124-J1K2L3', 2, 4, '2026-11-24 08:30:00', '2026-11-24 09:00:00', 'Chequeo preventivo de rutina y análisis de laboratorio', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(5, 'CIT-20261124-M4N5O6', 4, 5, '2026-11-24 10:00:00', '2026-11-24 10:30:00', 'Dolor persistente en rodilla derecha post actividad física', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(6, 'CIT-20261125-P7Q8R9', 5, 6, '2026-11-25 11:00:00', '2026-11-25 11:30:00', 'Palpitaciones ocasionales y mareos leves', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(7, 'CIT-20261125-S1T2U3', 6, 7, '2026-11-25 09:30:00', '2026-11-25 10:00:00', 'Fiebre moderada y congestión nasal en niño de 5 años', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(8, 'CIT-20261126-V4W5X6', 3, 1, '2026-11-26 12:00:00', '2026-11-26 12:30:00', 'Revisión de resultados de ecocardiograma', 'PENDIENTE', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(9, 'CIT-20261126-Y7Z8A9', 1, 3, '2026-11-26 09:00:00', '2026-11-26 09:30:00', 'Evaluación de manchas solares en espalda', 'PENDIENTE', NULL, NULL, 0, NOW(), 'INIT_SCRIPT'),
(10, 'CIT-20261127-B1C2D3', 4, 4, '2026-11-27 13:00:00', '2026-11-27 13:30:00', 'Molestias digestivas y acidez estomacal', 'CANCELADA', NULL, 'Paciente reprogramó su viaje de negocios', 0, NOW(), 'INIT_SCRIPT');
