SUJATHA SPA & SALOON — JAVA FULL-STACK PROJECT
================================================

IMPORTANT UI PROMISE
The original customer website pages, HTML structure, CSS, images, fonts, colours and layout are copied into Spring Boot's static folder. The main website continues to use the original HTML/CSS/JavaScript so its appearance is preserved. Bootstrap 5 and React are included as a separate optional React client in /react-client; applying Bootstrap globally to the existing pages could change their appearance, so it is deliberately not injected into the original design.

TECH STACK
- Original frontend: HTML5, CSS3, JavaScript
- Additional React client: React 19 + Bootstrap 5 + Vite
- Backend: Java 21+ / Spring Boot 3.5.6 / REST APIs
- Database: MySQL 8+

PROJECT FOLDERS
backend/       Spring Boot app and original website in src/main/resources/static
database/      MySQL database creation script
react-client/  Optional React + Bootstrap 5 client (API connectivity example)

RUN IN ECLIPSE
1. Install JDK 21 or later, MySQL Server and Eclipse IDE for Enterprise Java.
2. Extract this ZIP to a simple folder such as D:\SujathaSalonJava.
3. Open MySQL Workbench and run database/create_database.sql.
4. Open backend/src/main/resources/application.properties.
   Set spring.datasource.username and spring.datasource.password to your MySQL credentials.
5. In Eclipse: File > Import > Maven > Existing Maven Projects.
6. Select the extracted backend folder and finish.
7. Wait for Maven dependencies to download.
8. Right-click SalonApplication.java > Run As > Java Application.
9. Open http://localhost:8082/ for the customer website.
10. Open http://localhost:8082/admin.html for the admin dashboard.

ADMIN LOGIN
Set SALON_ADMIN_EMAIL and SALON_ADMIN_PASSWORD environment variables before running or deploying.
No default admin password is embedded in the source code.

BOOKING FEATURES
- Makeup request form creates a booking ID and stores booking details in MySQL.
- Booking status page checks the booking ID together with the phone number.
- Admin dashboard lists requests and can approve/reject them.
- Booking rows are not exposed publicly except through the booking ID + phone status check.

CONTENT MANAGEMENT
The existing admin dashboard can update salon settings, service categories, portfolio sections and media URL metadata. Images/videos are still referenced by public HTTPS URLs; this version does not upload media files to the server.

VISITOR COUNTER
The existing visitor count increments and reads a total stored in the salon_visits MySQL table.

REACT + BOOTSTRAP 5
The React client is a separate starter that proves the React app can fetch the Spring Boot content API. It is not a replacement for the preserved original website pages.
To run:
  cd react-client
  npm install
  npm run dev
Then open the Vite URL shown in the terminal. The backend must already be running on port 8082.

API ENDPOINTS
GET    /api/health
GET    /api/content
POST   /api/bookings
POST   /api/bookings/status
POST   /api/admin/login
GET    /api/admin/session
GET    /api/admin/content
PUT    /api/admin/content
GET    /api/admin/bookings
PATCH  /api/admin/bookings/{bookingId}

NOTE
This package has been assembled from the uploaded source. Maven compilation and a live MySQL integration test have not been run in this environment. If Eclipse reports an error, share the complete Problems tab or Console output so it can be fixed against your setup.
