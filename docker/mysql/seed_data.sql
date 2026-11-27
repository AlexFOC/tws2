-- Datos de prueba para Centro Médico
USE centro_medico_db;

-- 1. Actualizar usuarios existentes para cumplir con la convención <nombre>@centromedico.com
UPDATE usuarios SET email = 'carlos@centromedico.com' WHERE email = 'medico@centromedico.com';
UPDATE usuarios SET email = 'juan@centromedico.com' WHERE email = 'paciente@centromedico.com';
UPDATE usuarios SET email = 'ana@centromedico.com' WHERE email = 'recepcion@centromedico.com';

-- 2. Asegurar que las especialidades estén completas
INSERT IGNORE INTO especialidades (id, nombre, descripcion, activa, fecha_creacion, creado_por) VALUES
(1, 'Cardiología', 'Diagnóstico y tratamiento de afecciones cardíacas', 1, NOW(), 'SISTEMA'),
(2, 'Pediatría', 'Atención médica integral para niños y adolescentes', 1, NOW(), 'SISTEMA'),
(3, 'Dermatología', 'Especialidad dedicada al cuidado de la piel', 1, NOW(), 'SISTEMA'),
(4, 'Medicina General', 'Atención primaria preventiva y diagnóstico general', 1, NOW(), 'SISTEMA'),
(5, 'Traumatología', 'Tratamiento de lesiones óseas y articulares', 1, NOW(), 'SISTEMA');

-- Contraseña para todos: ClaveSegura123
-- Hash: $2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6

-- 3. Nuevos Usuarios Médicos
INSERT INTO usuarios (nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
('Elena', 'Vargas', 'elena@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'SISTEMA'),
('Roberto', 'Sánchez', 'roberto@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'SISTEMA'),
('Fernando', 'Torres', 'fernando@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'SISTEMA'),
('Sofía', 'Morales', 'sofia@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'SISTEMA'),
('Lucía', 'Ramírez', 'lucia@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_MEDICO', 1, NOW(), 'SISTEMA')
ON DUPLICATE KEY UPDATE nombre=VALUES(nombre);

-- 4. Registrar perfiles de Médicos asociados
-- Elena Vargas -> Dermatología (id: 3)
INSERT INTO medicos (usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por)
SELECT id, 3, 'CMP-33441', 30, 'Cons-301', 1, NOW(), 'SISTEMA' FROM usuarios WHERE email = 'elena@centromedico.com'
ON DUPLICATE KEY UPDATE numero_colegiatura=VALUES(numero_colegiatura);

-- Roberto Sánchez -> Medicina General (id: 4)
INSERT INTO medicos (usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por)
SELECT id, 4, 'CMP-44552', 30, 'Cons-104', 1, NOW(), 'SISTEMA' FROM usuarios WHERE email = 'roberto@centromedico.com'
ON DUPLICATE KEY UPDATE numero_colegiatura=VALUES(numero_colegiatura);

-- Fernando Torres -> Traumatología (id: 5)
INSERT INTO medicos (usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por)
SELECT id, 5, 'CMP-55663', 30, 'Cons-205', 1, NOW(), 'SISTEMA' FROM usuarios WHERE email = 'fernando@centromedico.com'
ON DUPLICATE KEY UPDATE numero_colegiatura=VALUES(numero_colegiatura);

-- Sofía Morales -> Cardiología (id: 1)
INSERT INTO medicos (usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por)
SELECT id, 1, 'CMP-66774', 30, 'Cons-102', 1, NOW(), 'SISTEMA' FROM usuarios WHERE email = 'sofia@centromedico.com'
ON DUPLICATE KEY UPDATE numero_colegiatura=VALUES(numero_colegiatura);

-- Lucía Ramírez -> Pediatría (id: 2)
INSERT INTO medicos (usuario_id, especialidad_id, numero_colegiatura, duracion_cita_minutos, consultorio, activo, fecha_creacion, creado_por)
SELECT id, 2, 'CMP-77885', 30, 'Cons-203', 1, NOW(), 'SISTEMA' FROM usuarios WHERE email = 'lucia@centromedico.com'
ON DUPLICATE KEY UPDATE numero_colegiatura=VALUES(numero_colegiatura);

-- 5. Horarios de atención para todos los médicos (Lunes a Viernes 08:00 a 14:00)
INSERT INTO horarios_medicos (medico_id, dia_semana, hora_inicio, hora_fin, activo, fecha_creacion, creado_por)
SELECT m.id, d.dia, '08:00:00', '14:00:00', 1, NOW(), 'SISTEMA'
FROM medicos m
CROSS JOIN (
    SELECT 'MONDAY' AS dia UNION ALL
    SELECT 'TUESDAY' UNION ALL
    SELECT 'WEDNESDAY' UNION ALL
    SELECT 'THURSDAY' UNION ALL
    SELECT 'FRIDAY'
) d
WHERE NOT EXISTS (
    SELECT 1 FROM horarios_medicos h 
    WHERE h.medico_id = m.id AND h.dia_semana = d.dia AND h.activo = 1
);

-- 6. Nuevos Usuarios Pacientes
INSERT INTO usuarios (nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
('Valentina', 'Ríos', 'valentina@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'SISTEMA'),
('Lucas', 'Mendoza', 'lucas@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'SISTEMA'),
('Camila', 'Castro', 'camila@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'SISTEMA'),
('Mateo', 'Fernández', 'mateo@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'SISTEMA'),
('Gabriela', 'Ruíz', 'gabriela@centromedico.com', '$2a$10$ohhrnfzZNxMcYwFNL8DT6.D.ioIFLMQFgCMqWDyVNpLqoWOxzrlJ6', 'ROLE_PACIENTE', 1, NOW(), 'SISTEMA')
ON DUPLICATE KEY UPDATE nombre=VALUES(nombre);

-- 7. Registrar perfiles en tabla pacientes
INSERT INTO pacientes (usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por)
SELECT id, '71234567', '+51 981122334', '1995-04-12', 'Calle Los Pinos 123, Miraflores', 'HC-00000002', 1, NOW(), 'SISTEMA'
FROM usuarios WHERE email = 'valentina@centromedico.com'
ON DUPLICATE KEY UPDATE dni=VALUES(dni);

INSERT INTO pacientes (usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por)
SELECT id, '72345678', '+51 982233445', '1988-11-25', 'Av. Arequipa 1450, Lince', 'HC-00000003', 1, NOW(), 'SISTEMA'
FROM usuarios WHERE email = 'lucas@centromedico.com'
ON DUPLICATE KEY UPDATE dni=VALUES(dni);

INSERT INTO pacientes (usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por)
SELECT id, '73456789', '+51 983344556', '2001-09-15', 'Jr. San Martín 340, Surco', 'HC-00000004', 1, NOW(), 'SISTEMA'
FROM usuarios WHERE email = 'camila@centromedico.com'
ON DUPLICATE KEY UPDATE dni=VALUES(dni);

INSERT INTO pacientes (usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por)
SELECT id, '74567890', '+51 984455667', '1992-06-30', 'Av. Brasil 890, Jesús María', 'HC-00000005', 1, NOW(), 'SISTEMA'
FROM usuarios WHERE email = 'mateo@centromedico.com'
ON DUPLICATE KEY UPDATE dni=VALUES(dni);

INSERT INTO pacientes (usuario_id, dni, telefono, fecha_nacimiento, direccion, numero_historial_clinico, activo, fecha_creacion, creado_por)
SELECT id, '75678901', '+51 985566778', '1985-02-18', 'Av. Javier Prado 2100, San Isidro', 'HC-00000006', 1, NOW(), 'SISTEMA'
FROM usuarios WHERE email = 'gabriela@centromedico.com'
ON DUPLICATE KEY UPDATE dni=VALUES(dni);

-- 8. Citas Médicas de prueba (Variedad de estados, médicos y pacientes)
INSERT INTO citas_medicas (codigo_cita, paciente_id, medico_id, fecha_hora_inicio, fecha_hora_fin, motivo, estado, notas_diagnostico, motivo_cancelacion, version, fecha_creacion, creado_por)
VALUES
-- Citas Pasadas ATENDIDAS
('CIT-20261110-A1B2C3', 1, 1, '2026-11-10 09:00:00', '2026-11-10 09:30:00', 'Evaluación periódica de presión arterial y arritmia', 'ATENDIDA', 'Paciente presenta presión 120/80 mmHg. Electrocardiograma normal. Se mantiene tratamiento preventivo.', NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261112-D4E5F6', 2, 2, '2026-11-12 10:00:00', '2026-11-12 10:30:00', 'Control de crecimiento y vacunas de infante', 'ATENDIDA', 'Peso y talla dentro de percentiles esperados. Se aplicó vacuna de refuerzo sin efectos adversos.', NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261115-G7H8I9', 3, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='elena@centromedico.com')), '2026-11-15 11:30:00', '2026-11-15 12:00:00', 'Dermatitis alérgica y resequedad cutánea', 'ATENDIDA', 'Se prescribe crema emoliente con corticoides tópicos leves por 7 días.', NULL, 0, NOW(), 'SISTEMA'),

-- Citas Futuras CONFIRMADAS
('CIT-20261124-J1K2L3', 2, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='roberto@centromedico.com')), '2026-11-24 08:30:00', '2026-11-24 09:00:00', 'Chequeo preventivo de rutina y análisis de laboratorio', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261124-M4N5O6', 4, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='fernando@centromedico.com')), '2026-11-24 10:00:00', '2026-11-24 10:30:00', 'Dolor persistente en rodilla derecha post actividad física', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261125-P7Q8R9', 5, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='sofia@centromedico.com')), '2026-11-25 11:00:00', '2026-11-25 11:30:00', 'Palpitaciones ocasionales y mareos leves', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261125-S1T2U3', 6, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='lucia@centromedico.com')), '2026-11-25 09:30:00', '2026-11-25 10:00:00', 'Fiebre moderada y congestión nasal en niño de 5 años', 'CONFIRMADA', NULL, NULL, 0, NOW(), 'SISTEMA'),

-- Citas PENDIENTES
('CIT-20261126-V4W5X6', 3, 1, '2026-11-26 12:00:00', '2026-11-26 12:30:00', 'Revisión de resultados de ecocardiograma', 'PENDIENTE', NULL, NULL, 0, NOW(), 'SISTEMA'),
('CIT-20261126-Y7Z8A9', 1, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='elena@centromedico.com')), '2026-11-26 09:00:00', '2026-11-26 09:30:00', 'Evaluación de manchas solares en espalda', 'PENDIENTE', NULL, NULL, 0, NOW(), 'SISTEMA'),

-- Citas CANCELADAS
('CIT-20261127-B1C2D3', 4, (SELECT id FROM medicos WHERE usuario_id = (SELECT id FROM usuarios WHERE email='roberto@centromedico.com')), '2026-11-27 13:00:00', '2026-11-27 13:30:00', 'Molestias digestivas y acidez estomacal', 'CANCELADA', NULL, 'Paciente reprogramó su viaje de negocios', 0, NOW(), 'SISTEMA')
ON DUPLICATE KEY UPDATE motivo=VALUES(motivo);
