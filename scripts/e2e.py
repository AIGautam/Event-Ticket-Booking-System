"""Browser check of the user and admin flows against the built app, using a throwaway database.

Optional (not needed to run the app):  pip install playwright && python -m playwright install chromium
Usage:  npm run build && python scripts/e2e.py [--screenshots docs/screenshots]
"""
import argparse
import os
import secrets
import shutil
import sqlite3
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = 3999
BASE = f"http://localhost:{PORT}"

args = argparse.ArgumentParser()
args.add_argument("--screenshots")
shots = args.parse_args().screenshots

work = Path(tempfile.mkdtemp())
db_file = work / "e2e.db"
admin_password = secrets.token_urlsafe(12)
env = {
    **os.environ,
    "JWT_SECRET": secrets.token_hex(32),
    "PORT": str(PORT),
    "DATABASE_PATH": str(db_file),
    "ADMIN_EMAIL": "admin@example.com",
    "ADMIN_PASSWORD": admin_password,
}
passed = 0


def ok(text):
    global passed
    passed += 1
    print(f"PASS  {text}")


def start_server():
    process = subprocess.Popen(["node", "dist/server.js"], cwd=ROOT / "backend", env=env, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            urllib.request.urlopen(BASE, timeout=1)
            return process
        except OSError:
            time.sleep(0.2)
    process.kill()
    raise SystemExit("server did not start")


def shot(page, name):
    if shots:
        Path(ROOT / shots).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=ROOT / shots / f"{name}.png", full_page=True)


def log_in(page, email, password):
    page.get_by_label("Email").fill(email)
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Log in").click()
    expect(page.get_by_role("heading", name="Upcoming events")).to_be_visible()


def notice(page, role, text):
    expect(page.get_by_role(role)).to_contain_text(text)
    page.get_by_role("button", name="Dismiss message").click()


def card(page, name):
    return page.locator("article", has=page.get_by_role("heading", name=name))


def row(page, name):
    return page.locator("li", has=page.get_by_role("heading", name=name))


npm = shutil.which("npm")
subprocess.run([npm, "run", "seed"], cwd=ROOT, env=env, check=True, stdout=subprocess.DEVNULL,
               stderr=subprocess.DEVNULL)
server = start_server()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        crashes = []
        page.on("pageerror", lambda error: crashes.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())

        # ---- user flows ----
        page.goto(BASE)
        expect(page.get_by_role("heading", name="Log in")).to_be_visible()
        shot(page, "01-login")
        page.get_by_role("link", name="Register").click()
        page.get_by_label("Name").fill("Asha Rao")
        page.get_by_label("Email").fill("asha@example.com")
        page.get_by_label("Password").fill("password123")
        page.get_by_role("button", name="Create account").click()
        notice(page, "status", "Account created")
        expect(page.locator("article")).to_have_count(6)
        expect(page.get_by_role("link", name="Admin")).to_have_count(0)
        ok("register, then see six upcoming events and no Admin link")
        expect(card(page, "Stand-up Saturday").get_by_role("button", name="Sold out")).to_be_disabled()
        ok("sold-out event has booking disabled")
        shot(page, "02-events")

        search = page.get_by_role("form", name="Search events")
        search.get_by_label("Venue").fill("blue")
        search.get_by_label("Max price").fill("700")
        search.get_by_role("button", name="Search").click()
        expect(page.locator("article")).to_have_count(1)
        expect(card(page, "Stand-up Saturday")).to_be_visible()
        shot(page, "03-search")
        search.get_by_role("button", name="Clear").click()
        expect(page.locator("article")).to_have_count(6)
        ok("search by venue and price, then clear")

        jazz = card(page, "Rooftop Jazz Evening")
        jazz.get_by_label("Tickets").fill("41")
        jazz.get_by_role("button", name="Book").click()
        notice(page, "alert", "from 1 to 40")
        expect(jazz).to_contain_text("40 seats left")
        ok("too many tickets is refused and seats are unchanged")
        jazz.get_by_label("Tickets").fill("3")
        jazz.get_by_role("button", name="Book").click()
        expect(page.get_by_role("status")).to_contain_text("Booked 3 tickets")
        expect(jazz).to_contain_text("37 seats left")
        shot(page, "04-booked")
        page.get_by_role("button", name="Dismiss message").click()
        ok("booking 3 tickets reduces seats from 40 to 37")

        page.get_by_role("link", name="My Bookings").click()
        booking = row(page, "Rooftop Jazz Evening")
        expect(booking).to_contain_text("₹2,400.00")
        expect(booking).to_contain_text("confirmed")
        shot(page, "05-my-bookings")
        booking.get_by_role("button", name="Cancel").click()
        notice(page, "status", "Booking cancelled")
        expect(booking).to_contain_text("cancelled")
        expect(booking.get_by_role("button", name="Cancel")).to_have_count(0)
        page.get_by_role("link", name="Events", exact=True).click()
        expect(card(page, "Rooftop Jazz Evening")).to_contain_text("40 seats left")
        ok("cancel restores seats and removes the Cancel button")

        # keep one confirmed booking so the admin deletion guard can be checked
        card(page, "Monsoon Rock Night").get_by_role("button", name="Book").click()
        notice(page, "status", "Booked 1 ticket ")

        page.goto(f"{BASE}/admin")
        expect(page.get_by_role("heading", name="Upcoming events")).to_be_visible()
        ok("a normal user visiting /admin is redirected")
        page.get_by_role("button", name="Log out").click()

        # ---- admin flows ----
        log_in(page, "admin@example.com", admin_password)
        page.get_by_role("link", name="Admin").click()
        form = page.get_by_role("form", name="Event details")

        def fill(code, name):
            form.get_by_label("Event code").fill(code)
            form.get_by_label("Name").fill(name)
            form.get_by_label("Venue").fill("Town Hall")
            form.get_by_label("Category").fill("Talk")
            form.get_by_label("Date and time").fill("2031-05-20T18:30")
            form.get_by_label("Ticket price").fill("350")
            form.get_by_label("Available seats").fill("25")
            form.get_by_role("button", name="Create event").click()

        fill("talk-07", "Evening Talk")
        notice(page, "status", "Event created")
        talk = row(page, "Evening Talk")
        expect(talk).to_contain_text("TALK-07")
        ok("admin creates an event")
        shot(page, "06-admin")

        fill("ROCK-01", "Copycat")
        notice(page, "alert", "already in use")
        expect(row(page, "Copycat")).to_have_count(0)
        ok("duplicate event code on create is refused")

        talk.get_by_role("button", name="Edit").click()
        form.get_by_label("Event code").fill("JAZZ-02")
        form.get_by_role("button", name="Save changes").click()
        notice(page, "alert", "already in use")
        ok("duplicate event code on update is refused")
        form.get_by_label("Event code").fill("TALK-07")
        form.get_by_label("Name").fill("Late Evening Talk")
        form.get_by_role("button", name="Save changes").click()
        notice(page, "status", "Event updated")
        talk = row(page, "Late Evening Talk")
        expect(talk).to_contain_text("25 seats available")
        expect(talk).to_contain_text("6:30")
        ok("admin edits an event; seats and time are preserved")

        talk.get_by_label("Seats to add").fill("50")
        talk.get_by_role("button", name="Add seats").click()
        notice(page, "status", "Added 50 seats")
        expect(talk).to_contain_text("75 seats available")
        ok("admin adds 50 seats")

        talk.get_by_role("button", name="Delete").click()
        notice(page, "status", "Event deleted")
        expect(row(page, "Late Evening Talk")).to_have_count(0)
        ok("admin deletes an event")
        row(page, "Monsoon Rock Night").get_by_role("button", name="Delete").click()
        notice(page, "alert", "confirmed bookings")
        expect(row(page, "Monsoon Rock Night")).to_have_count(1)
        ok("an upcoming event with a confirmed booking cannot be deleted")

        # ---- started events (inserted directly, because the API refuses past dates) ----
        db = sqlite3.connect(db_file)
        db.execute("INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, available_seats) "
                   "VALUES ('OLD-1', 'Yesterday Gig', 'City Arena', 'Music', '2020-01-01T10:00:00.000Z', 100, 9)")
        db.commit()
        db.close()
        page.get_by_role("link", name="Events", exact=True).click()
        expect(page.get_by_role("heading", name="Yesterday Gig")).to_have_count(0)
        page.get_by_label("Show started events").check()
        page.get_by_role("button", name="Search").click()
        expect(card(page, "Yesterday Gig").get_by_role("button", name="Started")).to_be_disabled()
        ok("started events are hidden by default and cannot be booked when shown")

        # ---- persistence ----
        server.terminate()
        server.wait()
        server = start_server()
        page.reload()
        page.get_by_role("link", name="My Bookings").click()
        page.get_by_role("link", name="Events", exact=True).click()
        expect(page.get_by_role("heading", name="Monsoon Rock Night")).to_be_visible()
        expect(card(page, "Monsoon Rock Night")).to_contain_text("119 seats left")
        ok("data and login survive a server restart")

        # ---- phone width ----
        page.set_viewport_size({"width": 375, "height": 740})
        for link, heading, name in [("Events", "Upcoming events", "07-mobile-events"),
                                    ("My Bookings", "My Bookings", None),
                                    ("Admin", "Manage events", "08-mobile-admin")]:
            page.get_by_role("link", name=link, exact=True).click()
            # wait for the new page and its data before measuring or capturing it
            expect(page.get_by_role("heading", name=heading, level=1)).to_be_visible()
            page.wait_for_load_state("networkidle")
            expect(page.get_by_text("Loading")).to_have_count(0)
            width = page.evaluate("document.documentElement.scrollWidth")
            assert width <= 375, f"{link} scrolls horizontally: {width}px"
            if name:
                shot(page, name)
        ok("no horizontal scrolling at 375px width")

        assert not crashes, crashes
        ok("no uncaught JavaScript errors")
        browser.close()
finally:
    server.terminate()
    server.wait()
    shutil.rmtree(work, ignore_errors=True)

print(f"\n{passed} checks passed")
