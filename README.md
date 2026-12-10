# University Library Booking System

The library website lets students book a study room or reserve a study book from the catalog. A student chooses a date, enters their group size, and selects a free one-hour slot between 09:00 and 17:00 Cairo time. Each student can book one slot per day and cancel before it starts. Staff record check-ins and mark no-shows after 15 minutes. A second student can book the remaining time after a no-show. Each catalog entry represents one physical copy. Staff enter a due date at pickup and mark the copy available when it is returned.

## Run locally on Windows

Clone the frontend into a sibling folder named "WEB_TECH_CW-frontend". The two folders should sit beside each other. If the frontend is elsewhere, set FRONTEND_DIR in the backend .env to its absolute folder path.

1. Start your MySQL Server (8.4 recommended). In MySQL Workbench, connect as a database administrator and run the following once. Choose your own password.

   ```sql
   CREATE DATABASE IF NOT EXISTS library;
   CREATE USER 'library_app'@'localhost' IDENTIFIED BY 'choose-your-own-password';
   GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES ON library.* TO 'library_app'@'localhost';
   ```

2. From the backend repository, open PowerShell and run:

   ```powershell
   npm.cmd ci
   Copy-Item .env.example .env
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Open `.env`. Set `DB_PASSWORD` to the password you chose and paste the generated secret as `JWT_SECRET`. Match `DB_HOST` and `DB_PORT` to MySQL. Keep the file local so GitHub never receives your password or secret.
4. From the backend repository, run `npm.cmd start`. Open [the library website](http://127.0.0.1:5000). The server creates the tables and sample rooms and books on startup. It also serves the frontend, so a second web server is unnecessary.

## Try both roles

The website uses accounts created by the library operator. Existing accounts can sign in as usual. To create demo accounts, start the server once so it creates the tables. Open another PowerShell in the backend repository and run:

```powershell
Read-Host 'Choose a student password' -MaskInput | node create-user.js "Demo Student" student@example.com user
Read-Host 'Choose a staff password' -MaskInput | node create-user.js "Demo Staff" staff@example.com admin
```

Use at least eight characters, including uppercase, lowercase, a number, and a special character. Sign in with the email and password you chose for each account.

Separate browser profiles let you use the two accounts simultaneously. For a booking demo, reserve a future slot and sign in as a second student to try the same slot. For a borrowing demo, reserve a book, confirm pickup with a due date as staff, and record its return.

## Code and dependencies

- The frontend repository contains the HTML pages, CSS, and JavaScript. It sends and reads JSON with `fetch`.
- `routes/` maps API paths to controllers. Authentication middleware checks the signed cookie and staff role before protected actions.
- `db.js` uses a MySQL connection pool and creates tables on startup. Unique indexes prevent concurrent requests from booking the same slot, exceeding the daily limit, or reserving the same copy twice. Controllers use parameterized queries.
- Third-party packages used are Express, mysql2, dotenv, cookie-parser, bcrypt, jsonwebtoken, and express-rate-limit.
- The local demo uses loopback HTTP. When serving behind HTTPS, set `COOKIE_SECURE=true` so the browser only sends the session cookie over HTTPS. The cookie uses `HttpOnly`, `SameSite=Lax`, and a one-hour lifetime.

Course references are the [backend starter](https://github.com/TKH-EH27/web-backend-base) and the [frontend starter](https://github.com/TKH-EH27/frontend-base).

