# Test report

Real output of every check, produced by `sh scripts/test-report.sh` (2026-12-11 19:19:46 +0530 with Node v22.23.5). Raw logs are in [`docs/test-results/`](test-results).

## Summary

| Check | Result |
|---|---|
| Backend tests (Vitest + Supertest) | Tests  99 passed (99) |
| Frontend tests (Vitest + Testing Library) | Tests  24 passed (24) |
| TypeScript type check | passed |
| Production build | passed |
| `npm audit` | 0 vulnerabilities |
| Browser check (Playwright, `scripts/e2e.py`) | 18 checks passed |

Also run manually on Node 22, 24 and 26 (tests, build and browser check all passed on each), and an install simulated for Windows x64 resolved all Windows native packages. Not verified: running on a real Windows machine, and browsers other than Chromium.

## Test files

Backend:

| File | Tests |
|---|---|
| `auth.test.ts` | 12 |
| `booking.test.ts` | 24 |
| `cancel.test.ts` | 9 |
| `events.test.ts` | 30 |
| `search.test.ts` | 18 |
| `startup.test.ts` | 6 |

Frontend:

| File | Tests |
|---|---|
| `admin.test.tsx` | 6 |
| `auth.test.tsx` | 7 |
| `bookings.test.tsx` | 4 |
| `events.test.tsx` | 7 |


## Required areas

| Area | Where tested |
|---|---|
| Authentication | `auth.test.ts`, `events.test.ts` (forged token, role read from database), `auth.test.tsx` |
| Admin permissions | `events.test.ts`, `booking.test.ts` (add-seats), `admin.test.tsx` |
| Event search | `search.test.ts`, `events.test.tsx` |
| Unique event codes | `events.test.ts`, browser check |
| Invalid ticket quantities | `booking.test.ts`, `events.test.tsx` |
| Insufficient seats / sold out / concurrent requests | `booking.test.ts` |
| Past events | `booking.test.ts`, `cancel.test.ts`, `search.test.ts` |
| Cancellation rules | `cancel.test.ts`, `bookings.test.tsx` |

## Red phase (tests failing before the code existed)

Each log was captured before the matching `feat:` commit.

| Log | Result when run |
|---|---|
| `01-auth-red.txt` | 12 failed |
| `02-events-red.txt` | 29 failed, 13 passed |
| `03-search-red.txt` | 18 failed, 42 passed |
| `04-booking-red.txt` | 20 failed, 64 passed |
| `05-cancel-red.txt` | 9 failed, 84 passed |
| `06-startup-red.txt` | 6 failed, 93 passed |
| `07-ui-auth-events-red.txt` | 13 failed, 1 passed |
| `08-ui-bookings-admin-red.txt` | 9 failed, 15 passed |

## Browser check

```
PASS  register, then see six upcoming events and no Admin link
PASS  sold-out event has booking disabled
PASS  search by venue and price, then clear
PASS  too many tickets is refused and seats are unchanged
PASS  booking 3 tickets reduces seats from 40 to 37
PASS  cancel restores seats and removes the Cancel button
PASS  a normal user visiting /admin is redirected
PASS  admin creates an event
PASS  duplicate event code on create is refused
PASS  duplicate event code on update is refused
PASS  admin edits an event; seats and time are preserved
PASS  admin adds 50 seats
PASS  admin deletes an event
PASS  an upcoming event with a confirmed booking cannot be deleted
PASS  started events are hidden by default and cannot be booked when shown
PASS  data and login survive a server restart
PASS  no horizontal scrolling at 375px width
PASS  no uncaught JavaScript errors

18 checks passed
```

## Problems found and fixed while testing

- The production build failed (Tailwind 4 `@apply` of a component class) although all unit tests passed; fixed in `fix(ui)` commit.
- Phone navigation wrapped to two rows; fixed.
- The first mobile check captured the previous page; the script now waits for each page before measuring.
