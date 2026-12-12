# University Library Booking System

The library website lets students book a study room or reserve a study book from the catalog. A student chooses a date, enters their group size, and selects a free one-hour slot between 09:00 and 17:00 Cairo time. Each student can book one slot per day and cancel before it starts. Staff record check-ins and mark no-shows after 15 minutes. A second student can book the remaining time after a no-show. Each catalog entry represents one physical copy. Staff enter a due date at pickup and mark the copy available when it is returned.

## Run locally on Windows

Clone the frontend into a sibling folder named "WEB_TECH_CW-frontend". The two folders should sit beside each other. If the frontend is elsewhere, set FRONTEND_DIR in the backend .env to its absolute folder path.

1. Start your MySQL Server (8.4 recommended). In MySQL Workbench, connect as a database administrator and run the following once. Choose your own password.

   ```sql
   CREATE DATABASE IF NOT EXISTS `library`;
   CREATE USER 'library_app'@'localhost' IDENTIFIED BY 'choose-your-own-password';
   GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES ON `library`.* TO 'library_app'@'localhost';
   ```

2. From the backend repository, open PowerShell and run:

   ```powershell
   npm.cmd ci
   Copy-Item .env.example .env
   ```

3. Open `.env`. Set `DB_PASSWORD` to the password you chose and set `JWT_SECRET` to a private random value of at least 32 characters. Match `DB_HOST` and `DB_PORT` to MySQL. Keep the file local so GitHub never receives your password or secret.
4. From the backend repository, run `npm.cmd start`. Open [the library website](http://127.0.0.1:5000). The server creates the tables and sample rooms and books on startup. It also serves the frontend, so a second web server is unnecessary.

### Upgrade an existing local database

On the first start with an earlier database, the app converts the booking and loan keys to regular columns and preserves their values. If your app account only has the original setup grants, run these statements once in Workbench as the administrator before starting the updated backend.

```sql
GRANT ALTER ON `library`.`bookings` TO 'library_app'@'localhost';
GRANT ALTER ON `library`.`loans` TO 'library_app'@'localhost';
```

After the first successful start you can run the same two statements with `REVOKE ALTER ... FROM` to remove those privileges. The server starts quietly. Open the website to verify it is running.

## Try both roles

The website supports two student accounts and one staff account. To create them, start the server once so it creates the tables. Open another PowerShell in the backend repository and run:

```powershell
Read-Host 'Choose the first student password' -MaskInput | node create-user.js student1 user
Read-Host 'Choose the second student password' -MaskInput | node create-user.js student2 user
Read-Host 'Choose a staff password' -MaskInput | node create-user.js staff admin
```

Choose a nonblank password for each account. Short passwords and digits-only passwords are accepted. Sign in with the username and password you chose for each account.

If you already used the old email-based version, your existing accounts keep their passwords and sign in with the value in the `username` column. The backend upgrades the old table on startup. Grant the application database user `ALTER` on `library.users` temporarily for that upgrade. Back up the database first if the old table contains more than two student accounts or more than one staff account, and decide which accounts to keep before applying the upgrade.

To use different accounts simultaneously, open the sign-in page in separate tabs and sign in to each account. Each tab keeps its own session. For a booking demo, reserve a future slot and try the same slot with the second student account. For a borrowing demo, reserve a book, confirm pickup with a due date as staff, and record its return.

## Code and dependencies

- The frontend repository contains the HTML pages, CSS, and JavaScript. It sends and reads JSON with `fetch`.
- `routes/` maps API paths to controllers. Authentication middleware checks the signed cookie and staff role before protected actions.
- `db.js` uses a MySQL connection pool and creates tables on startup. Unique indexes prevent concurrent requests from booking the same slot, exceeding the daily limit, or reserving the same copy twice. Controllers use parameterized queries.
- Third-party packages used are Express, mysql2, dotenv, cookie-parser, bcrypt, jsonwebtoken, and express-rate-limit.
- The local demo uses loopback HTTP. When serving behind HTTPS, set `COOKIE_SECURE=true` so the browser only sends the session cookie over HTTPS. The cookie uses `HttpOnly`, `SameSite=Lax`, and a one-hour lifetime.

Course references are the [backend starter](https://github.com/TKH-EH27/web-backend-base) and the [frontend starter](https://github.com/TKH-EH27/frontend-base).

