package com.sentinella.drm.api;

import com.sentinella.drm.security.auth.OperatorJwtService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final OperatorJwtService jwtService;

    public AuthController(OperatorJwtService jwtService) {
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody LoginRequest request) {
        return jwtService.authenticateCredentials(request.email(), request.password())
                .map(principal -> ResponseEntity.ok(Map.<String, Object>of(
                        "token", jwtService.issueToken(principal),
                        "email", principal.email(),
                        "role", principal.role(),
                        "expiresInSeconds", 3600
                )))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of(
                        "errorCode", "INVALID_OPERATOR_CREDENTIALS",
                        "message", "Invalid SecOps operator credentials"
                )));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(Authentication authentication) {
        if (authentication == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        String role = authentication.getAuthorities().stream()
                .findFirst()
                .map(a -> a.getAuthority().replace("ROLE_", ""))
                .orElse("UNKNOWN");
        return ResponseEntity.ok(Map.of(
                "email", authentication.getName(),
                "role", role
        ));
    }

    public record LoginRequest(String email, String password) {}
}
