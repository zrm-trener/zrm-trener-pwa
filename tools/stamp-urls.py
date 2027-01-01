#!/usr/bin/env python3
"""Dopisuje ?v=<wersja>-<build> do adresów modułów JS i CSS w index.html oraz generuje import map.

Po co: po aktualizacji WebKit (iPhone) potrafił po przeładowaniu podać stare moduły z własnej pamięci,
choć nowa wersja leżała już w cache workera. Adres z numerem builda jest dla przeglądarki nowym zasobem,
a import map przenosi ten numer na wszystkie importy między modułami. Worker ignoruje parametr (ignoreSearch).
Wywołuje go tools/bump-version.sh; można też uruchomić ręcznie."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
cfg = (root / "js/config.js").read_text(encoding="utf8")
ver = re.search(r'APP_VERSION = "([^"]+)"', cfg).group(1)
build = re.search(r'APP_BUILD = "(\d+)"', cfg).group(1)
v = f"{ver}-{build}"
nauka = re.search(r'export const NAUKA_FILE = "(\./content/[^"]+)"', cfg)
if nauka:
    target = nauka.group(1)
    if not (root / target[2:]).is_file():
        raise SystemExit(f"Brak pliku Nauki: {target}")
    sw_path = root / "sw.js"
    sw = sw_path.read_text(encoding="utf8")
    sw, count = re.subn(r'"\./content/nauka-urazy-v[0-9]+(?:\.[0-9]+){0,2}\.json"', lambda m: '"' + target + '"', sw)
    if count != 1:
        raise SystemExit(f"Oczekiwano jednego pliku Nauki w sw.js, znaleziono: {count}")
    sw_path.write_text(sw, encoding="utf8")

html = (root / "index.html").read_text(encoding="utf8")
files = sorted(str(p.relative_to(root)).replace("\\", "/") for p in (root / "js").rglob("*.js"))
imap = ",\n".join(f'        "./{f}": "./{f}?v={v}"' for f in files if f != "js/app.js")
block = f'<!-- importmap:begin -->\n    <script type="importmap">\n    {{\n      "imports": {{\n{imap}\n      }}\n    }}\n    </script>\n    <!-- importmap:end -->'
if "<!-- importmap:begin -->" in html:
    html = re.sub(r"<!-- importmap:begin -->.*?<!-- importmap:end -->", lambda m: block, html, flags=re.S)
else:
    html = html.replace('    <link rel="stylesheet" href="./css/themes.css"', "    " + block + '\n    <link rel="stylesheet" href="./css/themes.css"', 1)
html = re.sub(r'(href|src)="(\./(?:js|css)/[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"', lambda m: f'{m.group(1)}="{m.group(2)}?v={v}"', html)
(root / "index.html").write_text(html, encoding="utf8")
print(f"URL-e zasobów: ?v={v}")
