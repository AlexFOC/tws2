package com.centromedico.citas_backend;

import com.centromedico.citas_backend.dto.AuthDTOs.LoginRequest;
import com.centromedico.citas_backend.dto.AuthDTOs.RegistroUsuarioRequest;
import com.centromedico.citas_backend.modelo.Rol;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AuthControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("Debe registrar un nuevo usuario exitosamente y permitir hacer login")
    void debeRegistrarUsuarioYLoguearse() throws Exception {
        String email = "doctor.test" + System.currentTimeMillis() + "@centromedico.com";

        RegistroUsuarioRequest registro = RegistroUsuarioRequest.builder()
                .nombre("Carlos")
                .apellido("Gomez")
                .email(email)
                .password("ClaveSegura123")
                .rol(Rol.ROLE_MEDICO)
                .build();

        // 1. Registro
        mockMvc.perform(post("/api/v1/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registro)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.rol").value("ROLE_MEDICO"));

        // 2. Login exitoso
        LoginRequest login = LoginRequest.builder()
                .email(email)
                .password("ClaveSegura123")
                .build();

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(login)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.tipoToken").value("Bearer"))
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.nombreCompleto").value("Carlos Gomez"));
    }

    @Test
    @DisplayName("Debe rechazar el registro cuando el formato de email es inválido (Bean Validation)")
    void debeRechazarEmailInvalido() throws Exception {
        RegistroUsuarioRequest registroInvalido = RegistroUsuarioRequest.builder()
                .nombre("Ana")
                .apellido("Perez")
                .email("email-invalido-sin-arroba")
                .password("123456")
                .rol(Rol.ROLE_PACIENTE)
                .build();

        mockMvc.perform(post("/api/v1/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registroInvalido)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.erroresValidacion", hasSize(greaterThanOrEqualTo(1))));
    }

    @Test
    @DisplayName("Debe rechazar el acceso a rutas protegidas sin token JWT")
    void debeBloquearAccesoSinToken() throws Exception {
        mockMvc.perform(get("/api/v1/citas"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.mensaje", containsString("No autorizado")));
    }
}
