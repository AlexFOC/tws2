package com.centromedico.citas_backend.configuracion;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * Deserializador flexible para LocalDateTime que tolera segundos duplicados (:00:00),
 * formatos sin segundos (YYYY-MM-DDTHH:mm), y sufijo Z o espacio.
 */
public class FlexibleLocalDateTimeDeserializer extends JsonDeserializer<LocalDateTime> {

    @Override
    public LocalDateTime deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        String text = p.getText();
        if (text == null || text.isBlank()) {
            return null;
        }
        text = text.trim().replace(" ", "T");

        if (text.endsWith("Z")) {
            text = text.substring(0, text.length() - 1);
        }

        // Si contiene segundos duplicados ej. "2026-11-23T09:30:00:00"
        if (text.length() > 19 && text.indexOf('T') == 10 && text.charAt(19) == ':') {
            text = text.substring(0, 19);
        }

        // Si no tiene segundos ej. "2026-11-23T09:30"
        if (text.length() == 16) {
            text = text + ":00";
        }

        return LocalDateTime.parse(text, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
    }
}
