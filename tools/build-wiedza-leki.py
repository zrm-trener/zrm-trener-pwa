#!/usr/bin/env python3
"""Buduje content/leki-wiedza.json z pliku Doktora House (tresci-medyczne/leki-wiedza-v3.json).

Do aplikacji trafiają TYLKO pola karty leku. Pola redakcyjne i dawki (dawkowanie_debrief, source, chpl_*, opis_zrodlo,
pytania, opis) zostają poza paczką PWA: Prawnik dopuszcza dawki wyłącznie w omówieniu scenariusza, a pliki PWA są publiczne.
Teksty o lekach są kopiowane bez zmian; jedyne pole wyliczone to nazwa_wyswietlana (wielka litera nazwy polskiej,
dla Lp. 20, 21, 36, 37 ze stężeniem z pola 'nazwa' wg makiety v2 pkt 4; PL-2 otwarte).
Użycie: python3 tools/build-wiedza-leki.py [ścieżka do leki-wiedza-v3.json]"""
import hashlib, json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/workspace/zrm-trener/tresci-medyczne/leki-wiedza-v3.json")
raw = src.read_bytes()
d = json.loads(raw)
# Nadpisania tytułów scenariuszy widocznych w zakładce Wiedza (tylko Wiedza; plik karty 06 się nie zmienia).
# decyzja House'a 15.12, tytuł w karcie 06 zmieni House po zgodzie Pawła.
TYTULY_WIEDZA = {"06": "Pediatria – NZK u dziecka, VF"}
CONC = {"20": "Glukoza", "21": "Glukoza", "36": "Sodu chlorek", "37": "Sodu wodorowęglan"}
def display(x):
    if x["lp"] in CONC:
        m = re.search(r"(\d+(?:,\d+)?)\s*%", x["nazwa"])
        if m: return f"{CONC[x['lp']]} {m.group(1)}%"
    n = x["nazwa_pl"].strip()
    return n[:1].upper() + n[1:]
KEEP = ["id", "lp", "nazwa_pl", "postac", "warunek", "scenariusze", "torba_wyboru", "status", "wskazania", "przeciwwskazania", "source_public"]
drugs = []
for x in d["drugs"]:
    y = {k: x[k] for k in KEEP}
    y["nazwa_wyswietlana"] = display(x)
    drugs.append(y)
out = {
    "version": d["version"], "date": d["date"], "source": d["source"],
    "zrodlo_plik": "tresci-medyczne/leki-wiedza-v3.json", "zrodlo_md5": hashlib.md5(raw).hexdigest(),
    "uwaga": "Kopia pól karty leku z pliku Doktora House. Bez dawek i pól redakcyjnych. Treść do weryfikacji przez Pawła.",
    "karty": {k: {"scenariusz_id": v["scenariusz_id"], "tytul": TYTULY_WIEDZA.get(k, v["tytul"])} for k, v in d["karty"].items()},
    "drugs": drugs,
}
(root / "content/leki-wiedza.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf8")
# Z content/wiedza.json znikają pozycje-makiety leków (zastępuje je leki-wiedza.json); Algorytmy i Do druku zostają.
w = json.loads((root / "content/wiedza.json").read_text(encoding="utf8"))
w["items"] = [i for i in w["items"] if not i.get("drug")]
(root / "content/wiedza.json").write_text(json.dumps(w, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
print("leki:", len(drugs), "md5 źródła:", out["zrodlo_md5"], "| pozycje wiedza.json:", len(w["items"]))
