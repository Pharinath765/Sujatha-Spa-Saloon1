
package in.sujathasalon.api;

import in.sujathasalon.service.SalonService;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
public class ApiController {

    private final SalonService service;
    private final org.springframework.jdbc.core.JdbcTemplate visitDb;

    public ApiController(
            SalonService s,
            org.springframework.jdbc.core.JdbcTemplate db) {
        service = s;
        visitDb = db;
    }

    // =========================
    // HEALTH CHECK
    // =========================
    @GetMapping("/health")
    public Map health() {
        return Map.of(
                "status", "UP",
                "application", "Sujatha Spa & Saloon"
        );
    }

    // =========================
    // CUSTOMER CONTENT
    // =========================
    @GetMapping("/content")
    public Map content() {
        return service.content();
    }

    // =========================
    // VISIT COUNTER
    // =========================
    @PostMapping("/visits/increment")
    public Map visit() {

        visitDb.update(
                "UPDATE salon_visits SET total=total+1 WHERE id=1"
        );

        Long total = visitDb.queryForObject(
                "SELECT total FROM salon_visits WHERE id=1",
                Long.class
        );

        return Map.of("total", total == null ? 0L : total);
    }

    // =========================
    // CUSTOMER BOOKINGS
    // =========================
    @PostMapping("/bookings")
    public Map submit(@RequestBody Map p) {
        return service.submit(p);
    }

    // =========================
    // BOOKING STATUS
    // =========================
    @PostMapping("/bookings/status")
    public Map status(@RequestBody Map p) {

        return service.bookingStatus(
                String.valueOf(p.getOrDefault("bookingId", "")),
                String.valueOf(p.getOrDefault("phone", ""))
        );
    }

    // =========================
    // ADMIN LOGIN
    // =========================
    @PostMapping("/admin/login")
    public Map login(
            @RequestBody Map p,
            HttpSession session) {

        String configuredEmail =
                System.getenv("SALON_ADMIN_EMAIL");

        String configuredPassword =
                System.getenv("SALON_ADMIN_PASSWORD");

        String email = configuredEmail == null
                ? "pharinath777@gmail.com"
                : configuredEmail.trim();

        String password = configuredPassword;

        String enteredEmail =
                String.valueOf(p.get("email")).trim();

        String enteredPassword =
                String.valueOf(p.get("password"));

        // Verify server configuration
        if (password == null || password.isBlank()) {

            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "Admin password is not configured."
            );
        }

        boolean emailMatches =
                email.equalsIgnoreCase(enteredEmail);

        boolean passwordMatches =
                password.equals(enteredPassword);

        // Debug login failure safely
        if (!emailMatches || !passwordMatches) {

            System.out.println("========== ADMIN LOGIN DEBUG ==========");
            System.out.println("Configured email: [" + email + "]");
            System.out.println("Entered email: [" + enteredEmail + "]");
            System.out.println("Email matches: " + emailMatches);
            System.out.println("Password matches: " + passwordMatches);
            System.out.println("======================================");

            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Invalid email or password."
            );
        }

        // Successful login
        session.setAttribute("salonAdmin", true);

        System.out.println("ADMIN LOGIN SUCCESSFUL");

        return Map.of("authenticated", true);
    }

    // =========================
    // ADMIN AUTHENTICATION
    // =========================
    private void auth(HttpSession s) {

        if (!Boolean.TRUE.equals(s.getAttribute("salonAdmin"))) {

            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Admin login required."
            );
        }
    }

    // =========================
    // ADMIN SESSION CHECK
    // =========================
    @GetMapping("/admin/session")
    public Map session(HttpSession s) {

        auth(s);

        return Map.of("authenticated", true);
    }

    // =========================
    // ADMIN LOGOUT
    // =========================
    @PostMapping("/admin/logout")
    public Map logout(HttpSession s) {

        s.invalidate();

        return Map.of("loggedOut", true);
    }

    // =========================
    // ADMIN CONTENT
    // =========================
    @GetMapping("/admin/content")
    public Map adminContent(HttpSession s) {

        auth(s);

        return service.content();
    }

    // =========================
    // SAVE ADMIN CONTENT
    // =========================
    @PutMapping("/admin/content")
    public Map save(
            @RequestBody Map p,
            HttpSession s) {

        auth(s);

        service.merge(p);

        return Map.of("saved", true);
    }

    // =========================
    // ADMIN BOOKINGS
    // =========================
    @GetMapping("/admin/bookings")
    public List<Map<String, Object>> bookings(HttpSession s) {

        auth(s);

        return service.bookings();
    }

    // =========================
    // UPDATE BOOKING STATUS
    // =========================
    @PatchMapping("/admin/bookings/{id}")
    public List<Map> update(
            @PathVariable String id,
            @RequestBody Map p,
            HttpSession s) {

        auth(s);

        service.updateBooking(
                id,
                String.valueOf(p.get("status"))
        );

        return List.of(
                Map.of(
                        "booking_id", id,
                        "status", p.get("status")
                )
        );
    }
}
