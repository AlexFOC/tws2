package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.dto.AuthDTOs.AuthResponse;
import com.centromedico.citas_backend.dto.AuthDTOs.LoginRequest;
import com.centromedico.citas_backend.dto.AuthDTOs.RegistroUsuarioRequest;
import com.centromedico.citas_backend.dto.AuthDTOs.UsuarioResponse;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.Usuario;
import com.centromedico.citas_backend.repositorio.UsuarioRepository;
import com.centromedico.citas_backend.seguridad.JwtTokenProvider;
import com.centromedico.citas_backend.seguridad.UserDetailsImpl;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

        private final UsuarioRepository usuarioRepository;
        private final PasswordEncoder passwordEncoder;
        private final AuthenticationManager authenticationManager;
        private final JwtTokenProvider tokenProvider;

        @Transactional
        public UsuarioResponse registrarUsuario(RegistroUsuarioRequest req) {
                String email = req.getEmail().trim().toLowerCase();
                if (usuarioRepository.existsByEmail(email)) {
                        throw new ReglaNegocioException("Ya existe una cuenta registrada con el email: " + email);
                }

                Usuario usuario = Usuario.builder()
                                .nombre(req.getNombre().trim())
                                .apellido(req.getApellido().trim())
                                .email(email)
                                .passwordHash(passwordEncoder.encode(req.getPassword()))
                                .rol(req.getRol())
                                .activo(true)
                                .build();

                Usuario guardado = usuarioRepository.save(usuario);

                return UsuarioResponse.builder()
                                .id(guardado.getId())
                                .nombre(guardado.getNombre())
                                .apellido(guardado.getApellido())
                                .email(guardado.getEmail())
                                .rol(guardado.getRol())
                                .activo(guardado.getActivo())
                                .build();
        }

        public AuthResponse autenticar(LoginRequest req) {
                Authentication authentication = authenticationManager.authenticate(
                                new UsernamePasswordAuthenticationToken(req.getEmail().trim().toLowerCase(),
                                                req.getPassword()));

                SecurityContextHolder.getContext().setAuthentication(authentication);
                String jwt = tokenProvider.generarToken(authentication);
                UserDetailsImpl userDetails = (UserDetailsImpl) authentication.getPrincipal();

                Usuario usuario = usuarioRepository.findByEmail(userDetails.getEmail())
                                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "email",
                                                userDetails.getEmail()));

                return AuthResponse.builder()
                                .token(jwt)
                                .tipoToken("Bearer")
                                .id(usuario.getId())
                                .email(usuario.getEmail())
                                .nombreCompleto(usuario.getNombre() + " " + usuario.getApellido())
                                .rol(usuario.getRol())
                                .expiracionEn(System.currentTimeMillis() + tokenProvider.getExpirationMs())
                                .build();
        }

        @Transactional(readOnly = true)
        public UsuarioResponse obtenerPerfil(String email) {
                Usuario usuario = usuarioRepository.findByEmail(email)
                                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "email", email));

                return UsuarioResponse.builder()
                                .id(usuario.getId())
                                .nombre(usuario.getNombre())
                                .apellido(usuario.getApellido())
                                .email(usuario.getEmail())
                                .rol(usuario.getRol())
                                .activo(usuario.getActivo())
                                .build();
        }
}
