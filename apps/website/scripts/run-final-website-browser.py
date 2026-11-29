"""Customer journeys, public route audit and live/build observations; no messages are sent."""

import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import runpy
from threading import Thread

from playwright.sync_api import expect, sync_playwright


HERE = Path(__file__).parent
PREMIUM = runpy.run_path(str(HERE / "run-premium2-browser.py"))
VENUE = runpy.run_path(str(HERE / "run-room-review-browser.py"))
THEMES = PREMIUM["WORKSHOPS"]["THEMES"]
ROUTES = ("", "unternehmen/", "leistungen/", "coaches/", "coaches/christian-galvano/",
          "coaches/manuela-rodriguez/", "mindforge/", "ueber-uns/", "kalender/",
          "kontakt/", "veranstaltungsorte/", "businesscoaching/", "lifecoaching/",
          "livecoaching/", "qualifizierung/", "seminare/", "impressum/", "datenschutz/",
          *(f"coaches/{coach}/angebote/{key}/" for coach, key, *_ in THEMES))

def visit(page, url, *, ready="load"):
    response = page.goto(url, wait_until=ready)
    assert response and response.status in (200, 304), (url, response.status if response else None)
    return response


@contextmanager
def loopback(base, artifact, production):
    if not artifact or not production:
        with PREMIUM["preview"](base, artifact) as url:
            yield url
        return
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *_args):
            pass
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=artifact)) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            worker.join()


def audit_routes(page, base, *, production, output=None):
    audit = {}
    for route in ROUTES:
        visit(page, base + route, ready="domcontentloaded")
        expect(page.locator("main h1")).to_have_count(1)
        expect(page.locator('meta[name="description"]')).to_have_count(1)
        assert page.title().strip()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), route
        canonical = page.locator('link[rel="canonical"]')
        canonical_url = canonical.get_attribute("href") if canonical.count() else None
        if canonical_url:
            assert canonical_url.startswith("https://competencehub.donner-partner.de/"), route
        if production and route in ("", "unternehmen/", "veranstaltungsorte/"):
            assert canonical_url == "https://competencehub.donner-partner.de/" + route
        if not production:
            expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex, nofollow, noarchive")
        for name, endpoint in (("Impressum", "impressum"), ("Datenschutz", "datenschutz")):
            expect(page.get_by_role("navigation", name="Footer").get_by_role("link", name=name, exact=True)
                   ).to_have_attribute("href", f"https://donner-partner.de/dp/{endpoint}/")
        audit[route or "/"] = {"title": page.title(), "canonical": canonical_url, "width": page.evaluate("innerWidth")}
    if output:
        output.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def polish(page, base, *, keyboard=False, touch=False, shot=None):
    def activate(control):
        expect(control).to_be_visible()
        if keyboard:
            control.focus()
            expect(control).to_be_focused()
            page.keyboard.press("Space" if control.evaluate("node => node.matches('summary, input[type=checkbox]')") else "Enter")
        elif touch:
            control.tap()
        else:
            control.click()

    visit(page, base + "leistungen/#angebotsfinder")
    finder = page.locator("[data-offering-finder]")
    expect(finder.get_by_role("status")).to_have_text("4 passende Angebote")
    assert len(set(finder.locator(".finder-summary-copy").all_text_contents())) == 4
    expect(finder.get_by_label("Coach", exact=True)).to_be_hidden()
    expect(finder.get_by_label("Format", exact=True)).to_be_hidden()
    if shot:
        finder.screenshot(path=shot / "finder.png", animations="disabled")
    finder.get_by_label("Anliegen", exact=True).select_option("fuehrung")
    expect(finder.get_by_role("status")).to_have_text("1 passendes Angebot")
    activate(finder.locator(".finder-offer > summary").filter(has_text="Neuroleadership"))
    expect(finder.get_by_role("link", name="Zum Thema und zur Anfrage")).to_have_attribute(
        "href", re.compile(r"/coaches/christian-galvano/angebote/neuroleadership/$"))
    activate(finder.get_by_role("button", name="Filter zurücksetzen"))
    activate(finder.locator(".finder-topics > summary"))
    expect(finder.get_by_label("Coach", exact=True)).to_be_visible()
    activate(finder.get_by_role("checkbox", name="Rhetorik & Vertrieb"))
    expect(finder.get_by_role("heading", name="Für diese Auswahl ist noch kein Angebot aufgeführt.")).to_be_visible()
    expect(finder.get_by_role("link", name="Bedarf mit Frau Rappelt besprechen")).to_be_visible()
    visit(page, base + "coaches/")
    expect(page.locator("[data-preview-coach]")).to_have_count(2)
    expect(page.locator("[data-directory-refine]")).not_to_have_attribute("open", "")
    activate(page.locator("[data-directory-refine] > summary"))
    page.get_by_role("searchbox", name="Coaches durchsuchen").fill("Galvano")
    expect(page.locator("[data-preview-coach]:visible")).to_have_count(1)
    visit(page, base + "mindforge/")
    activate(page.get_by_role("link", name="Beratung und Preise für Privatpersonen", exact=True))
    expect(page.locator("#privatpersonen").get_by_text("195 €", exact=True)).to_be_visible()
    await_business = page.get_by_role("link", name="Businesscoaching und Preise für Unternehmen", exact=True)
    activate(await_business)
    expect(page.locator("#unternehmen").get_by_text("1.150 €", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", name=re.compile("kein Therapieangebot"))).to_be_visible()
    visit(page, base + "unternehmen/#assessment-center")
    activate(page.get_by_text("Leistungsstufen und Preise", exact=True))
    expect(page.get_by_text("2.500–3.800 €", exact=True)).to_be_visible()
    expect(page.get_by_text("4.500–7.500 €", exact=True)).to_be_visible()
    visit(page, base + "ueber-uns/")
    expect(page.get_by_role("heading", name="Die Menschen hinter dem Competence Hub", exact=True)).to_be_visible()
    expect(page.get_by_role("img", name="Porträt von Frau Rappelt")).to_be_visible()
    visit(page, base + "kalender/")
    expect(page.get_by_text("Derzeit sind keine Termine veröffentlicht.", exact=True)).to_be_visible()
    expect(page.locator(".calendar-theme-list li")).to_have_count(4)
    expect(page.locator(".calendar-orientation").get_by_role("link", name="Mögliche Veranstaltungsorte")).to_be_visible()
    assert page.locator("[data-live-upcoming]").count() == 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--base")
    source.add_argument("--artifact", type=Path)
    parser.add_argument("--production", action="store_true")
    parser.add_argument("--browser", choices=("edge", "firefox"), required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with loopback(args.base, args.artifact, args.production) as base, sync_playwright() as play:
        edge = args.browser == "edge"
        browser = play.chromium.launch(channel="msedge") if edge else play.firefox.launch()
        for width in (390, 1440):
            page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce",
                                    has_touch=edge and width == 390)
            page.set_default_timeout(7500)
            shot = args.output / f"{args.browser}-{width}"
            shot.mkdir(exist_ok=True)
            audit_routes(page, base, production=args.production, output=shot / "annotated-routes.json")
            polish(page, base, keyboard=width == 1440, touch=edge and width == 390, shot=shot)
            PREMIUM["journey"](page, base, keyboard=width == 1440, touch=edge and width == 390)
            VENUE["open_gallery"](page, base, keyboard=width == 1440, touch=edge and width == 390,
                                  shot=shot, production=args.production)
            print(f"{args.browser} {width}px: {len(ROUTES)} routes, finder and customer journeys PASS", flush=True)
            page.close()
        PREMIUM["fallback"](browser, base)
        VENUE["no_js"](browser, base)
        page = browser.new_page(java_script_enabled=False, viewport={"width": 390, "height": 900})
        visit(page, base + "leistungen/#angebotsfinder")
        expect(page.locator("[data-finder-entry]:visible")).to_have_count(4)
        expect(page.locator("[data-finder-form]")).to_be_hidden()
        page.close()
        if edge:
            page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
            visit(page, base)
            PREMIUM["HUB"]["drag_network"](page, base, args.output, "final")
            page.close()
            PREMIUM["lab_samples"](browser, base, args.output / "live-lab.json")
        browser.close()
        if not edge:
            PREMIUM["ZOOM"](play, base, verify=polish)
            print("Firefox native 200%: PASS", flush=True)
        print("Progressive enhancement and request fallback: PASS", flush=True)


if __name__ == "__main__":
    main()
