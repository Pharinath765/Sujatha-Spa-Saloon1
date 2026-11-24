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

	public ApiController(SalonService s, org.springframework.jdbc.core.JdbcTemplate db) {
		service = s;
		visitDb = db;
	}

	@GetMapping("/health")
	public Map health() {
		return Map.of("status", "UP", "application", "Sujatha Spa & Saloon");
	}

	@GetMapping("/content")
	public Map content() {
		return service.content();
	}

	@PostMapping("/visits/increment")
	public Map visit() {
		visitDb.update("UPDATE salon_visits SET total=total+1 WHERE id=1");
		Long total = visitDb.queryForObject("SELECT total FROM salon_visits WHERE id=1", Long.class);
		return Map.of("total", total == null ? 0L : total);
	}

	@PostMapping("/bookings")
	public Map submit(@RequestBody Map p) {
		return service.submit(p);
	}

	@PostMapping("/bookings/status")
	public Map status(@RequestBody Map p) {
		return service.bookingStatus(String.valueOf(p.getOrDefault("bookingId", "")),
				String.valueOf(p.getOrDefault("phone", "")));
	}

	@PostMapping("/admin/login")
	public Map login(@RequestBody Map p, HttpSession session) {
		String email = System.getenv().getOrDefault("SALON_ADMIN_EMAIL", "pharinath777@gmail.com"),
				pass = System.getenv("SALON_ADMIN_PASSWORD");
		if (pass == null || pass.isBlank())
			throw new org.springframework.web.server.ResponseStatusException(
					org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "Admin password is not configured.");
		if (!email.equalsIgnoreCase(String.valueOf(p.get("email"))) || !pass.equals(String.valueOf(p.get("password"))))
			throw new org.springframework.web.server.ResponseStatusException(
					org.springframework.http.HttpStatus.UNAUTHORIZED, "Invalid email or password.");
		session.setAttribute("salonAdmin", true);
		return Map.of("authenticated", true);
	}

	private void auth(HttpSession s) {
		if (!Boolean.TRUE.equals(s.getAttribute("salonAdmin")))
			throw new org.springframework.web.server.ResponseStatusException(
					org.springframework.http.HttpStatus.UNAUTHORIZED, "Admin login required.");
	}

	@GetMapping("/admin/session")
	public Map session(HttpSession s) {
		auth(s);
		return Map.of("authenticated", true);
	}

	@PostMapping("/admin/logout")
	public Map logout(HttpSession s) {
		s.invalidate();
		return Map.of("loggedOut", true);
	}

	@GetMapping("/admin/content")
	public Map adminContent(HttpSession s) {
		auth(s);
		return service.content();
	}

	@PutMapping("/admin/content")
	public Map save(@RequestBody Map p, HttpSession s) {
		auth(s);
		service.merge(p);
		return Map.of("saved", true);
	}

	@GetMapping("/admin/bookings")
	public List<Map<String, Object>> bookings(HttpSession s) {
		auth(s);
		return service.bookings();
	}

	@PatchMapping("/admin/bookings/{id}")
	public List<Map> update(@PathVariable String id, @RequestBody Map p, HttpSession s) {
		auth(s);
		service.updateBooking(id, String.valueOf(p.get("status")));
		return List.of(Map.of("booking_id", id, "status", p.get("status")));
	}
}
