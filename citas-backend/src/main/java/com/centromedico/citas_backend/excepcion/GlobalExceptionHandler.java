package com.centromedico.citas_backend.excepcion;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Interceptor global de excepciones para todos los controladores REST.
 * Centraliza la captura y devuelve respuestas estandarizadas bajo el formato
 * RFC 7807.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

        private static final java.util.concurrent.ConcurrentLinkedDeque<com.centromedico.citas_backend.dto.DashboardDTOs.ErrorLogDTO> bufferErrores = new java.util.concurrent.ConcurrentLinkedDeque<>();
        private static final java.util.concurrent.atomic.AtomicInteger contadorTotalErrores = new java.util.concurrent.atomic.AtomicInteger(0);

        public static List<com.centromedico.citas_backend.dto.DashboardDTOs.ErrorLogDTO> obtenerUltimosErrores() {
                return new ArrayList<>(bufferErrores);
        }

        public static int obtenerTotalErrores() {
                return contadorTotalErrores.get();
        }

        @ExceptionHandler(RecursoNoEncontradoException.class)
        public ResponseEntity<ErrorResponse> manejarRecursoNoEncontrado(
                        RecursoNoEncontradoException ex, HttpServletRequest request) {
                log.warn("Recurso no encontrado en {}: {}", request.getRequestURI(), ex.getMessage());
                return construirRespuesta(HttpStatus.NOT_FOUND, ex.getMessage(), request.getRequestURI(), null);
        }

        @ExceptionHandler(ConflictoHorarioException.class)
        public ResponseEntity<ErrorResponse> manejarConflictoHorario(
                        ConflictoHorarioException ex, HttpServletRequest request) {
                log.warn("Conflicto de horario en {}: {}", request.getRequestURI(), ex.getMessage());
                return construirRespuesta(HttpStatus.CONFLICT, ex.getMessage(), request.getRequestURI(), null);
        }

        @ExceptionHandler(ReglaNegocioException.class)
        public ResponseEntity<ErrorResponse> manejarReglaNegocio(
                        ReglaNegocioException ex, HttpServletRequest request) {
                log.warn("Violación de regla de negocio en {}: {}", request.getRequestURI(), ex.getMessage());
                return construirRespuesta(HttpStatus.BAD_REQUEST, ex.getMessage(), request.getRequestURI(), null);
        }

        @ExceptionHandler(OperacionNoPermitidaException.class)
        public ResponseEntity<ErrorResponse> manejarOperacionNoPermitida(
                        OperacionNoPermitidaException ex, HttpServletRequest request) {
                log.warn("Operación no permitida en {}: {}", request.getRequestURI(), ex.getMessage());
                return construirRespuesta(HttpStatus.FORBIDDEN, ex.getMessage(), request.getRequestURI(), null);
        }

        @ExceptionHandler(MethodArgumentNotValidException.class)
        public ResponseEntity<ErrorResponse> manejarValidacionCampos(
                        MethodArgumentNotValidException ex, HttpServletRequest request) {
                List<ErrorCampo> errores = new ArrayList<>();
                for (FieldError error : ex.getBindingResult().getFieldErrors()) {
                        errores.add(ErrorCampo.builder()
                                        .campo(error.getField())
                                        .mensaje(error.getDefaultMessage())
                                        .valorRechazado(error.getRejectedValue())
                                        .build());
                }
                log.warn("Error de validación en {} ({} campos inválidos)", request.getRequestURI(), errores.size());
                String mensaje = errores.stream()
                                .map(ErrorCampo::getMensaje)
                                .reduce((a, b) -> a + ". " + b)
                                .orElse("Existen errores en los datos enviados.");
                return construirRespuesta(
                                HttpStatus.BAD_REQUEST,
                                mensaje,
                                request.getRequestURI(),
                                errores);
        }

        @ExceptionHandler(ConstraintViolationException.class)
        public ResponseEntity<ErrorResponse> manejarConstraintViolation(
                        ConstraintViolationException ex, HttpServletRequest request) {
                List<ErrorCampo> errores = ex.getConstraintViolations().stream()
                                .map(cv -> ErrorCampo.builder()
                                                .campo(cv.getPropertyPath().toString())
                                                .mensaje(cv.getMessage())
                                                .valorRechazado(cv.getInvalidValue())
                                                .build())
                                .toList();

                return construirRespuesta(
                                HttpStatus.BAD_REQUEST,
                                "Restricciones de validación no cumplidas.",
                                request.getRequestURI(),
                                errores);
        }

        @ExceptionHandler(HttpMessageNotReadableException.class)
        public ResponseEntity<ErrorResponse> manejarMensajeNoLegible(
                        HttpMessageNotReadableException ex, HttpServletRequest request) {
                log.warn("JSON malformado o error de deserialización en {}: {}", request.getRequestURI(),
                                ex.getMessage());
                return construirRespuesta(
                                HttpStatus.BAD_REQUEST,
                                "El cuerpo de la solicitud no tiene un formato JSON válido o contiene tipos de datos incompatibles.",
                                request.getRequestURI(),
                                null);
        }

        @ExceptionHandler(MethodArgumentTypeMismatchException.class)
        public ResponseEntity<ErrorResponse> manejarTipoParametroInvalido(
                        MethodArgumentTypeMismatchException ex, HttpServletRequest request) {
                String mensaje = String.format("El parámetro '%s' debe ser de tipo '%s'",
                                ex.getName(),
                                ex.getRequiredType() != null ? ex.getRequiredType().getSimpleName() : "desconocido");
                return construirRespuesta(HttpStatus.BAD_REQUEST, mensaje, request.getRequestURI(), null);
        }

        @ExceptionHandler(OptimisticLockingFailureException.class)
        public ResponseEntity<ErrorResponse> manejarBloqueoOptimista(
                        OptimisticLockingFailureException ex, HttpServletRequest request) {
                log.warn("Colisión de concurrencia optimista en {}", request.getRequestURI());
                return construirRespuesta(
                                HttpStatus.CONFLICT,
                                "El registro fue modificado simultáneamente por otra operación. Por favor recarga los datos e intenta nuevamente.",
                                request.getRequestURI(),
                                null);
        }

        @ExceptionHandler(Exception.class)
        public ResponseEntity<ErrorResponse> manejarExcepcionGeneral(
                        Exception ex, HttpServletRequest request) {
                log.error("Error interno no controlado en {}: ", request.getRequestURI(), ex);
                return construirRespuesta(
                                HttpStatus.INTERNAL_SERVER_ERROR,
                                "Ocurrió un error interno en el servidor. Por favor contacta al administrador.",
                                request.getRequestURI(),
                                null);
        }

        private ResponseEntity<ErrorResponse> construirRespuesta(
                        HttpStatus status, String mensaje, String path, List<ErrorCampo> erroresValidacion) {
                contadorTotalErrores.incrementAndGet();
                bufferErrores.addFirst(com.centromedico.citas_backend.dto.DashboardDTOs.ErrorLogDTO.builder()
                                .timestamp(LocalDateTime.now().toString())
                                .status(status.value())
                                .error(status.getReasonPhrase())
                                .path(path)
                                .mensaje(mensaje)
                                .build());
                while (bufferErrores.size() > 50) {
                        bufferErrores.pollLast();
                }

                ErrorResponse respuesta = ErrorResponse.builder()
                                .timestamp(LocalDateTime.now())
                                .status(status.value())
                                .error(status.getReasonPhrase())
                                .mensaje(mensaje)
                                .path(path)
                                .erroresValidacion(erroresValidacion)
                                .build();
                return ResponseEntity.status(status).body(respuesta);
        }
}
