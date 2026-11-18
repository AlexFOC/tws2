-- Script de inicialización de la Base de Datos para el Centro Médico
CREATE DATABASE IF NOT EXISTS centro_medico_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE centro_medico_db;

-- Inserción de Especialidades por defecto si no existen
INSERT IGNORE INTO especialidades (id, nombre, descripcion, activa, fecha_creacion, creado_por) VALUES
(1, 'Cardiología', 'Diagnóstico y tratamiento de enfermedades del corazón y sistema circulatorio', true, NOW(), 'INIT_SCRIPT'),
(2, 'Pediatría', 'Atención integral de salud para niños y adolescentes', true, NOW(), 'INIT_SCRIPT'),
(3, 'Dermatología', 'Cuidado de la piel, cabello y uñas', true, NOW(), 'INIT_SCRIPT'),
(4, 'Medicina General', 'Atención primaria y medicina preventiva', true, NOW(), 'INIT_SCRIPT'),
(5, 'Traumatología', 'Tratamiento de lesiones óseas, articulares y musculares', true, NOW(), 'INIT_SCRIPT');

-- Usuario Administrador por defecto (Password: Admin123!)
-- Hash BCrypt: $2a$10$wT5g2X2h9Ua/l7M3vO5xkeC7e4k8P1w3p1Q9l0d0j5q3b7n1m2y3z (o generado por Spring Security)
INSERT IGNORE INTO usuarios (id, nombre, apellido, email, password_hash, rol, activo, fecha_creacion, creado_por) VALUES
(1, 'Administrador', 'Sistema', 'admin@centromedico.com', '$2a$10$e8pA.yD0bV7Wn0Hq7L7HleN8fUv7j8bNq2y9o3k4m5l6p7q8r9s0t', 'ROLE_ADMIN', true, NOW(), 'INIT_SCRIPT');
