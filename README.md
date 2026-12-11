# Marquee — Event Ticket Booking System

A full-stack app where users search upcoming events, book tickets and cancel bookings, and admins manage events and seats.

| Part | Technology |
|---|---|
| Backend | Node.js, TypeScript, Express 5 |
| Database | SQLite file, using Node's built-in `node:sqlite` (no C++ build tools needed) |
| Frontend | React 19, React Router, Tailwind CSS 4, built with Vite |
| Auth | JWT (8-hour expiry), bcrypt password hashes, `user` and `admin` roles |
| Tests | Vitest, Supertest, React Testing Library, plus an optional Playwright browser script |

## Setup on Windows

### 1. Install

- [Node.js](https://nodejs.org) **24 LTS** (22.13 or newer also works). npm is included.
- [Git for Windows](https://git-scm.com/download/win) (only needed to view the history or push).

Open **PowerShell** and check with `node -v`.

> If PowerShell says *"running scripts is disabled on this system"* when you run `npm`, either type `npm.cmd` instead of `npm`, or use **Command Prompt**.

### 2. Get the project ready

Extract the ZIP (right-click → *Extract All*), then open PowerShell in the folder that contains `package.json`:

```powershell
npm ci          # installs backend and frontend dependencies
npm run setup   # creates backend\.env with a random JWT secret and admin password
npm run seed    # creates the database, the admin account and six demo events
```

### 3. Run

Use two PowerShell windows, both in the project folder.

```powershell
# Window 1: backend API on http://localhost:3001
npm run dev:backend
```

```powershell
# Window 2: frontend on http://localhost:5173
npm run dev:frontend
```

Open **http://localhost:5173**.

- **User:** click *Register* and create any account.
- **Admin:** the email is `admin@example.com`; the password is `ADMIN_PASSWORD` in `backend\.env` (`notepad backend\.env`).

An `ExperimentalWarning: SQLite…` message on Node 22 is expected and harmless.

### Production-style run (one server)

```powershell
npm run build
npm start       # API and the built React app on http://localhost:3001
```

### Tests

```powershell
npm test            # backend and frontend tests
npm run typecheck
```

Optional browser check (needs Python 3):

```powershell
pip install playwright
python -m playwright install chromium
npm run build
python scripts/e2e.py
```

### Common problems

| Problem | Fix |
|---|---|
| `JWT_SECRET must be set…` | Run `npm run setup`. |
| Port 3001 already in use | Close the other program. If you change `PORT` in `backend\.env`, also change the proxy target in `frontend\vite.config.ts`. |
| Start again with empty data | Stop the backend, delete `backend\data`, run `npm run seed`. |

On macOS or Linux the same `npm` commands work.

## Features and rules

- Event codes are unique, ignoring case and surrounding spaces (stored in upper case).
- Ticket quantity must be a whole number from 1 up to the available seats. A rejected request changes nothing.
- Booking and cancelling are only possible before the start time. Both run inside a database transaction.
- The total price is stored at booking time, so later price changes do not affect it.
- Only the owner can cancel a booking (not even an admin), and only once.

### Decisions made where the brief was silent

- Public registration always creates a `user`. The admin comes from the seed script.
- `PUT /api/events/:id` replaces the event details. `availableSeats` is optional there; the UI leaves it out and uses *Add seats*, so an edit cannot overwrite seats booked in the meantime.
- An upcoming event with confirmed bookings cannot be deleted (409). Deletion otherwise hides the event but keeps booking history, and frees its code.
- New events, and changed start times, must be in the future.
- `GET /api/events/search?includePast=true` also returns started events (used by the admin page and the *Show started events* box).
- Prices are shown in Indian rupees (change `frontend/src/format.ts` for another currency).

## API

All routes except register and login need `Authorization: Bearer <token>`. Errors look like `{"error": "message"}`.

| Method and path | Access | Body or query |
|---|---|---|
| `POST /api/auth/register` | Public | `{name, email, password}` (password 8–72 characters) |
| `POST /api/auth/login` | Public | `{email, password}` |
| `GET /api/events` | Logged in | |
| `GET /api/events/search` | Logged in | `name, venue, category, from, to, minPrice, maxPrice, includePast` |
| `POST /api/events` | Admin | `{eventCode, name, venue, category, startsAt, price, availableSeats}` |
| `PUT /api/events/:id` | Admin | same; `availableSeats` optional |
| `DELETE /api/events/:id` | Admin | |
| `POST /api/events/:id/add-seats` | Admin | `{"seats": 50}` |
| `POST /api/events/:id/book` | Logged in | `{"tickets": 2}` |
| `GET /api/bookings/me` | Logged in | |
| `POST /api/bookings/:id/cancel` | Booking owner | |

`startsAt` includes a time zone, for example `2027-03-01T18:30:00+05:30`. A date-only `from` or `to` is read as a whole UTC day; the UI sends exact local-day times.

## Screenshots

| Log in | Events |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Events](docs/screenshots/02-events.png) |

| Search and sold out | Booking confirmation |
|---|---|
| ![Search](docs/screenshots/03-search.png) | ![Booked](docs/screenshots/04-booked.png) |

| My Bookings | Admin |
|---|---|
| ![My Bookings](docs/screenshots/05-my-bookings.png) | ![Admin](docs/screenshots/06-admin.png) |

| Phone: events | Phone: admin |
|---|---|
| <img src="docs/screenshots/07-mobile-events.png" width="250" alt="Phone events page"> | <img src="docs/screenshots/08-mobile-admin.png" width="250" alt="Phone admin page"> |

## Project layout

```
backend/src     API (auth, events, bookings, search, validation, database)
backend/tests   API tests
frontend/src    React app
frontend/tests  UI tests
scripts/        environment setup and browser check
docs/           test report, red-phase logs, screenshots
prompts/        AI session history
```

## Testing approach

Features were built test-first: a `test:` commit with failing tests marked *(red)*, then a `feat:` commit marked *(green)*, with a backend `refactor:` step. The saved output of each failing run is in [`docs/tdd/`](docs/tdd). Results are in [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md).

## Known limitations

- No login rate limiting, password reset or token revocation. Logging out only removes the token from the browser.
- The token is kept in `localStorage`, which is simple but readable by any script running on the page.
- No pagination. SQLite with a single server process suits this assessment, not a large deployment.

## My AI Usage

**Tool used:** Claude by Anthropic, in an agentic coding session inside the Claude app (model configured as `claude-sonnet-5-5`).

**How it was used:** I gave Claude the assessment requirements and asked it to complete the project without approving each step. Claude chose the design details, wrote the tests, application code and documentation, made the Git commits, ran the app and the browser checks, and fixed the problems it found. AI-assisted commits carry `Co-authored-by: Claude <AI@users.noreply.github.com>`.

**Reflection** *(drafted by Claude from what happened in the session)*:

- **Speed and breadth.** One session produced the API, the UI, both test suites and the documentation, including edge cases such as overselling, impossible calendar dates and price changes after booking.
- **Passing tests were not enough.** All UI tests passed while the production build was broken by a Tailwind 4 styling error. Only running the build exposed it.
- **Checks need checking.** The first browser script reported no overflow on the phone admin page, but a screenshot showed it had captured the previous page. The script was corrected and rerun.
- **Review still matters.** The AI made the product decisions listed above on my behalf. I am responsible for reviewing them and being able to explain the code.
