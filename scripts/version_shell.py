#!/usr/bin/env python3
"""Version the assembled site's app shell (publish.yml runs this on _site/ before uploading).

1. The shell hash (index.html, manifest, assets/* and every .js/.css under assets/'s subfolders: rooms/, palace/,
   bailing/) names the service worker's cache, so sw.js changes only when the shell does — and also when only a room
   changed (宮殿穿堂 接力單 四、1, 收尾清單 2).
2. Every module import and the app.js / style.css links get `?v=<hash>`. GitHub Pages lets browsers reuse each file
   for ten minutes; without versioned URLs a browser not yet under the service worker could pair a new app.js with a
   cached old spotify.js, and a missing export stops the whole app on its loading line. "Every import" means the
   static `from "./x.js"`, `from "../x.js"`, `from "./sub/x.js"` and the literal dynamic `import("./x.js")`, in every
   .js under assets/ (a module loaded once versioned and once not is two copies with two states). A relative import
   left without a version fails the run.

Usage: python3 scripts/version_shell.py _site
"""
import glob
import hashlib
import os
import re
import sys

SPEC = r'\.{1,2}/(?:[\w.-]+/)*[\w.-]+\.js'                      # ./x.js  ../x.js  ./sub/x.js  ./a.b.js
IMPORT = re.compile(r'(\bfrom\s+"' + SPEC + r')(")')              # import … from "./x.js"
DYNAMIC = re.compile(r'(\bimport\s*\(\s*"' + SPEC + r')(")')      # import("./x.js")
SIDE = re.compile(r'(\bimport\s+"' + SPEC + r')(")')              # import "./x.js"
LEFT = re.compile(r'\b(?:from\s+|import\s*\(\s*|import\s+)"\.{1,2}/[^"?\n]*"')  # any relative import still without ?v= (wider than SPEC on purpose)
LINKS = [(re.compile(r'(src="assets/app\.js)(")'), "app.js"), (re.compile(r'(href="assets/style\.css)(")'), "style.css"),
         (re.compile(r'(href="assets/jiabao\.css)(")'), "jiabao.css")]


def main(site):
    shell = [os.path.join(site, "index.html"), os.path.join(site, "manifest.webmanifest")]
    shell += sorted(p for p in glob.glob(os.path.join(site, "assets", "*")) if os.path.isfile(p))
    # the rooms' code (assets/rooms/, palace/, bailing/ …) is part of the shell too: a deploy that changes only a room
    # must change the cache name, or an installed app keeps the old room code and the old suite.js (pictures are not
    # hashed: they carry their own hash in their names)
    shell += sorted(p for p in glob.glob(os.path.join(site, "assets", "**", "*"), recursive=True)
                    if os.path.isfile(p) and p.endswith((".js", ".css")) and os.path.dirname(p) != os.path.join(site, "assets"))
    # every file sw.js precaches is part of the shell, whatever its type: bailing/species.json and the garden's sky
    # pictures are precached but are neither .js/.css nor hash-named, so a deploy that changed only them kept the old
    # cache name and installed apps kept the old copies (GitHub搬家_1216 總單 5)
    sw_text = open(os.path.join(site, "sw.js"), encoding="utf-8").read()
    listed = re.search(r"const SHELL = \[(.*?)\];", sw_text, re.S)
    if listed:
        have = set(shell)
        shell += sorted(q for q in (os.path.join(site, x) for x in re.findall(r'"([^"]+)"', listed.group(1)))
                        if q not in have and os.path.isfile(q))
    h = hashlib.sha256()
    for p in shell:
        with open(p, "rb") as f:
            h.update(f.read())
    v = h.hexdigest()[:12]

    sw = os.path.join(site, "sw.js")
    text = open(sw, encoding="utf-8").read()
    if "__SHELL_HASH__" not in text:
        sys.exit("sw.js has no __SHELL_HASH__ placeholder")
    open(sw, "w", encoding="utf-8").write(text.replace("__SHELL_HASH__", v))

    for p in sorted(glob.glob(os.path.join(site, "assets", "**", "*.js"), recursive=True)):
        text = open(p, encoding="utf-8").read()
        new = text
        for rx in (IMPORT, DYNAMIC, SIDE):
            new = rx.sub(r"\1?v=%s\2" % v, new)
        if LEFT.search(new):
            sys.exit("%s: an import was left unversioned" % p)
        if new != text:
            open(p, "w", encoding="utf-8").write(new)

    index = os.path.join(site, "index.html")
    text = open(index, encoding="utf-8").read()
    for rx, name in LINKS:
        text, n = rx.subn(r"\1?v=%s\2" % v, text)
        if n != 1:
            sys.exit("index.html: expected one link to %s, found %d" % (name, n))
    open(index, "w", encoding="utf-8").write(text)
    print("shell version", v)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "_site")
