"""Test de bout en bout de l'appli dans Chrome, en émulation iPhone 13.

Sert le dossier du projet en local, puis joue un parcours complet avec les vraies API
(AniList, TVmaze) : ajouts, +1, fiche, sorties, stats, sauvegarde, hors ligne, mode sombre.
Captures d'écran dans tests/captures/.

Usage : pip install playwright   puis   python tests/e2e.py   (Google Chrome installé)
"""
import functools
import json
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "captures"
OUT.mkdir(exist_ok=True)


class Quiet(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript"}

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


httpd = ThreadingHTTPServer(("127.0.0.1", 8765), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = "http://localhost:8765/"

errors, checks = [], []


def check(name, cond, detail=""):
    checks.append((name, bool(cond), detail))
    print(("OK   " if cond else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    dev = {k: v for k, v in p.devices["iPhone 13"].items() if k != "default_browser_type"}
    ctx = browser.new_context(**dev, locale="fr-FR", timezone_id="Europe/Paris", accept_downloads=True)
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

    def shot(name, full=False):
        page.wait_for_timeout(350)
        page.screenshot(path=str(OUT / f"{name}.png"), full_page=full)

    def card(text):
        return page.locator("#view .card").filter(has_text=text).first

    def add_title(typ, q, idx=0, fill=None, status=None, season=None, want=None):
        page.click("#fab")
        page.wait_for_selector(".overlay.open #add-q")
        page.click(f'.add-types button[data-v="{typ}"]')
        page.fill("#add-q", q)
        page.wait_for_selector("#add-body .res", timeout=20000)
        titles = page.locator("#add-body .res .res-title").all_inner_texts()
        print(f"   résultats « {q} » :", titles[:5], flush=True)
        if want:
            idx = next(i for i, t in enumerate(titles) if want.lower() in t.lower())
        page.locator("#add-body .res").nth(idx).click()
        page.wait_for_selector('#add-body [data-action="confirm-add"]', timeout=20000)
        if status:
            page.click(f'#add-body [data-action="fstatus"][data-v="{status}"]')
        if season is not None:
            page.select_option("#f-ps", str(season))
        for sel, val in (fill or {}).items():
            page.fill(sel, str(val))
        page.click('#add-body [data-action="confirm-add"]')
        page.wait_for_selector(".overlay", state="detached")
        return titles[idx]

    # 1. Premier lancement
    page.goto(URL)
    page.wait_for_selector("#view .empty")
    check("état vide affiché", page.locator("#view .empty h2").inner_text() == "Bienvenue !")
    check("bandeau d'installation iPhone", page.locator(".banner").filter(has_text="Installe l'appli").count() == 1)
    shot("01-vide")

    # 2. Ajouts réels via AniList / TVmaze
    page.click("#fab")
    page.wait_for_selector(".overlay.open #add-q")
    page.fill("#add-q", "frieren")
    page.wait_for_selector("#add-body .res", timeout=20000)
    shot("02-recherche")
    page.locator("#add-body .res").first.click()
    page.wait_for_selector('#add-body [data-action="confirm-add"]')
    page.fill("#f-p", "26")
    shot("03-ajout-progression")
    page.click('#add-body [data-action="confirm-add"]')
    page.wait_for_selector(".overlay", state="detached")
    check("Frieren ajouté à 26/28", "26 / 28" in card("Frieren").locator(".card-progress").inner_text(), card("Frieren").locator(".card-progress").inner_text())

    add_title("anime", "Kusuriya no Hitorigoto 3rd Season", fill={"#f-p": 5})
    add_title("serie", "bureau des legendes", season=1, fill={"#f-pe": 9})
    add_title("serie", "the simpsons", want="Simpsons", season=37, fill={"#f-pe": 1})
    add_title("scan", "one piece", fill={"#f-p": 1100})
    add_title("scan", "solo leveling", status="planned")
    # ajout à la main
    page.click("#fab")
    page.wait_for_selector(".overlay.open #add-q")
    page.click('.add-types button[data-v="scan"]')
    page.fill("#add-q", "Mon webtoon perso")
    page.click('#add-body [data-action="manual"]')
    page.fill("#f-total", "40")
    page.fill("#f-p", "12")
    page.click('#add-body [data-action="confirm-add"]')
    page.wait_for_selector(".overlay", state="detached")
    check("ajout à la main", "Ch. 12 / 40" in card("Mon webtoon perso").inner_text())
    check("6 titres en cours", page.locator("#view .card").count() == 6, str(page.locator("#view .card").count()))
    shot("04-en-cours", full=True)

    # 3. +1, annuler, passage de saison, fin
    c = card("Bureau")
    check("série : S1 · É9 / 10", "S1 · É9 / 10" in c.locator(".card-progress").inner_text(), c.locator(".card-progress").inner_text())
    c.locator(".step").click()
    check("+1 série → S1 · É10", "S1 · É10" in card("Bureau").locator(".card-progress").inner_text())
    card("Bureau").locator(".step").click()
    check("+1 série → S2 · É1 (saison suivante)", "S2 · É1" in card("Bureau").locator(".card-progress").inner_text(), card("Bureau").locator(".card-progress").inner_text())
    check("toast +1", "S2 · É1 vu" in page.inner_text("#toast-msg"), page.inner_text("#toast-msg"))
    page.click("#toast-btn")
    check("annuler → S1 · É10", "S1 · É10" in card("Bureau").locator(".card-progress").inner_text(), card("Bureau").locator(".card-progress").inner_text())

    card("One Piece").locator(".step").click()
    op = card("One Piece").locator(".card-progress").inner_text().replace(" ", " ").replace("\xa0", " ")
    check("+1 scan → Ch. 1 101", "Ch. 1 101" in op, op)

    card("Bureau").click()
    page.wait_for_selector(".overlay.open #d-ps")
    page.click('.sheet [data-action="sinc"]')
    check("fiche : saison suivante → S2, É0", (page.input_value("#d-ps"), page.input_value("#d-pe")) == ("2", "0"))
    page.click('.sheet [data-action="sdec"]')
    check("fiche : saison précédente → S1, É10", (page.input_value("#d-ps"), page.input_value("#d-pe")) == ("1", "10"))
    page.keyboard.press("Escape")
    page.wait_for_selector(".overlay", state="detached")

    card("Frieren").locator(".step").click()
    card("Frieren").locator(".step").click()
    page.wait_for_selector(".dialog-wrap .dialog")
    shot("05-fin")
    page.click('.dialog [data-action="rate"][data-v="9"]')
    page.click('.dialog [data-action="done"]')
    check("Frieren terminé (sorti d'En cours)", card("Frieren").count() == 0)

    # 4. Fiche d'un titre
    card("Apothecary").click()
    page.wait_for_selector(".overlay.open .detail-top")
    shot("06-fiche")
    page.click('.sheet [data-action="rate"][data-v="8"]')
    check("note 8", page.locator(".sheet .rate.on").inner_text() == "8")
    page.click('.sheet [data-action="inc"]')
    check("+ depuis la fiche", page.input_value("#d-p") == "6", page.input_value("#d-p"))
    page.fill("#d-note", "Maomao <3")
    page.fill("#d-title", "Les Carnets de l'apothicaire S3")
    page.keyboard.press("Escape")
    page.wait_for_selector(".overlay", state="detached")
    check("titre renommé", card("Carnets").count() == 1)

    # 5. Ma liste, Sorties, Stats
    page.click('.tab[data-tab="library"]')
    page.wait_for_selector("#lib-q")
    check("Ma liste : 7 titres", page.locator("#view .card").count() == 7, str(page.locator("#view .card").count()))
    page.fill("#lib-q", "solo")
    check("recherche dans la liste", page.locator("#view .card").count() == 1)
    page.fill("#lib-q", "")
    page.click('[data-action="lstatus"][data-v="completed"]')
    check("filtre Terminés", page.locator("#view .card").count() == 1)
    page.click('[data-action="lstatus"][data-v="all"]')
    shot("07-liste", full=True)

    page.click('.tab[data-tab="releases"]')
    page.wait_for_timeout(800)
    shot("08-sorties", full=True)
    rel_text = page.inner_text("#view")
    check("Sorties : section prochains épisodes", "Prochains épisodes" in rel_text)
    print("   badge sorties :", page.locator("#badge-releases").is_visible(), page.inner_text("#badge-releases"), flush=True)

    page.click('.tab[data-tab="stats"]')
    page.wait_for_selector(".hero-v")
    page.locator('.col[data-chart="ep"]').last.click()
    shot("09-stats", full=True)
    check("stats : lecture du jour", "Animés" in page.locator(".readout").first.inner_text(), page.locator(".readout").first.inner_text())

    # 6. Sauvegarde puis réimport
    page.click("#btn-settings")
    page.wait_for_selector(".overlay.open [data-action='export']")
    page.evaluate("Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true })")
    with page.expect_download() as dl:
        page.click(".sheet [data-action='export']")
    path = OUT / dl.value.suggested_filename
    dl.value.save_as(path)
    data = json.loads(path.read_text(encoding="utf-8"))
    check("export : 7 titres", len(data["items"]) == 7, dl.value.suggested_filename)
    shot("10-reglages")
    page.keyboard.press("Escape")
    page.wait_for_selector(".overlay", state="detached")

    page.evaluate("localStorage.clear()")
    page.reload()
    page.wait_for_selector("#view .empty")
    page.click("#btn-settings")
    page.wait_for_selector(".overlay.open [data-action='import']")
    page.set_input_files("#imp", str(path))
    page.wait_for_selector(".overlay", state="detached")
    page.click('.tab[data-tab="library"]')
    check("réimport : 7 titres", page.locator("#view .card").count() == 7)

    # 7. Persistance + hors ligne
    page.reload()
    page.click('.tab[data-tab="library"]')
    check("après rechargement : 7 titres", page.locator("#view .card").count() == 7)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(1500)
    ctx.set_offline(True)
    page.reload()
    page.wait_for_selector("#view .card")
    check("hors ligne : l'appli s'ouvre", page.locator("#view .card").count() >= 1)
    ctx.set_offline(False)

    # 8. Mode sombre
    page.emulate_media(color_scheme="dark")
    page.click('.tab[data-tab="current"]')
    shot("11-sombre")
    card("Carnets").click()
    page.wait_for_selector(".overlay.open .detail-top")
    shot("12-fiche-sombre")
    page.keyboard.press("Escape")
    page.wait_for_selector(".overlay", state="detached")

    # 9. Bandeau d'installation masqué, puis tout effacer
    page.click('[data-action="dismiss-install"]')
    check("bandeau d'installation masqué", page.locator(".banner").filter(has_text="Installe l'appli").count() == 0)
    page.click("#btn-settings")
    page.wait_for_selector(".overlay.open [data-action='wipe']")
    page.click(".sheet [data-action='wipe']")
    page.locator(".dialog .btn.danger").click()
    page.wait_for_selector("#view .empty")
    check("tout effacer → liste vide", page.locator("#view .card").count() == 0)

    browser.close()

httpd.shutdown()
print("\nErreurs console :", *errors, sep="\n  ") if errors else print("\nAucune erreur console.")
failed = [c for c in checks if not c[1]]
print(f"{len(checks) - len(failed)}/{len(checks)} vérifications OK")
sys.exit(1 if failed or errors else 0)
