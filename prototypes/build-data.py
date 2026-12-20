"""PROTOTYPE helper, throwaway. Fills the prototype page with Data Dragon data and downloads its icons.

Usage: python build-data.py <dir with tft-champion/item/augments/trait.json from Data Dragon 16.24.1>
Writes the DD subset into flowchart-picker.prototype.html and icons into icons/{u,i,a,t}/.
"""
import json, re, sys, urllib.request
from pathlib import Path

VERSION = "16.24.1"
HERE = Path(__file__).parent
PAGE = HERE / "flowchart-picker.prototype.html"
src = Path(sys.argv[1])
load = lambda f: json.loads((src / f).read_text(encoding="utf-8"))["data"]
units, items, augs, traits = (load(f"tft-{f}.json") for f in ("champion", "item", "augments", "trait"))

html = PAGE.read_text(encoding="utf-8")
ids = set(re.findall(r'"(DA_[A-Za-z0-9_]+)"', html))
by = lambda table: {v["id"]: v for v in table.values()}
units, items, augs, traits = by(units), by(items), by(augs), by(traits)
missing = sorted(i for i in ids if not any(i in t for t in (units, items, augs, traits)))
if missing:
    sys.exit(f"Not in Data Dragon {VERSION}: {missing}")

strip = lambda s: re.sub(r"<[^>]+>", " ", s).replace("  ", " ").strip()
dd = {
    "units": {i: {"name": units[i]["name"], "cost": units[i]["cost"]} for i in ids if i in units},
    "items": {i: items[i]["name"] for i in ids if i in items},
    "augs": {i: {"name": augs[i]["name"], "desc": strip(augs[i]["description"])} for i in ids if i in augs},
}
html = re.sub(r"/\*DD\*/.*?/\*DD\*/", lambda m: "/*DD*/" + json.dumps(dd, ensure_ascii=False, sort_keys=True) + "/*DD*/", html, flags=re.S)
PAGE.write_text(html, encoding="utf-8")

base = f"https://ddragon.leagueoflegends.com/cdn/{VERSION}/img"
jobs = [("u", "tft-champion", units, "icon"), ("i", "tft-item", items, "full"), ("a", "tft-augment", augs, "full"), ("t", "tft-trait", traits, "full")]
for folder, group, table, field in jobs:
    (HERE / "icons" / folder).mkdir(parents=True, exist_ok=True)
    for i in sorted(ids & table.keys()):
        dest = HERE / "icons" / folder / f"{i}.png"
        if not dest.exists():
            urllib.request.urlretrieve(f"{base}/{group}/{table[i]['image'][field]}", dest)
print(f"{len(dd['units'])} units, {len(dd['items'])} items, {len(dd['augs'])} augments; icons in {HERE / 'icons'}")
