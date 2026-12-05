#!/usr/bin/env python3
"""Generuje css/themes.css z tokens-motywy-v1.json (Projektant). Uruchom po zmianie tokenów."""
import json, re, pathlib
SRC = pathlib.Path(__file__).resolve().parents[2] / "projekt/03-szkic-aplikacji/tokens-motywy-v1.json"
OUT = pathlib.Path(__file__).resolve().parents[1] / "css/themes.css"
d = json.loads(SRC.read_text())
def kebab(s): return re.sub(r'([A-Z])', lambda m: '-' + m.group(1).lower(), s)
lines = ["/* WYGENEROWANE przez tools/gen-themes.py z tokens-motywy-v1.json — nie edytuj ręcznie. */"]
order = ["karetka", "granat", "morski", "indygo", "grafit"]
for mode in ("light", "dark"):
    st = d["stale"][mode]
    sem = []
    for k, v in st.items():
        for kk, vv in v.items():
            sem.append(f"  --{k}-{kebab(kk)}: {vv};")
    for kk, vv in d["stale"]["error"][mode].items():
        sem.append(f"  --{kebab(kk)}: {vv};")
    lines.append(f':root[data-mode="{mode}"] {{\n' + "\n".join(sem) + "\n}")
for name in order:
    t = d["motywy"][name]
    for mode in ("light", "dark"):
        roles = t[mode]["roles"]
        body = "\n".join(f"  --{kebab(k)}: {v};" for k, v in roles.items() if not k.startswith("error") and not k.startswith("onError"))
        lines.append(f':root[data-accent="{name}"][data-mode="{mode}"] {{\n{body}\n}}')
mon = d["stale"]["monitor"]
lines.append(":root {\n" + "\n".join(f"  --mon-{kebab(k)}: {v};" for k, v in mon.items()) + "\n}")
# próbki do ekranu Wygląd
sw = {n: {"nazwa": d["motywy"][n]["nazwa"], "light": d["motywy"][n]["light"]["roles"]["primary"], "dark": d["motywy"][n]["dark"]["roles"]["primary"], "lightC": d["motywy"][n]["light"]["roles"].get("primaryContainer"), "surfL": d["motywy"][n]["light"]["roles"]["surface"], "surfD": d["motywy"][n]["dark"]["roles"]["surface"]} for n in order}
OUT.write_text("\n".join(lines) + "\n")
(OUT.parent.parent / "js/theme-swatches.js").write_text("// WYGENEROWANE przez tools/gen-themes.py\nexport const THEME_SWATCHES = " + json.dumps(sw, ensure_ascii=False, indent=2) + ";\n")
print("ok", OUT)
