#!/usr/bin/env python3
"""Builds the live mock-up: the real app, with samples in place of Telegram and the bot's server.

    python3 tools/mockup/build.py <folder>                            the mock-up
    python3 tools/mockup/build.py <folder> tools/poster/samples.js    the app with the poster's samples

<folder> gets index.html (the page around the phone), phone.html (the app) and their files.
Use a folder outside this project, for example in /tmp.
"""
import base64, hashlib, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(os.path.dirname(HERE))
APP = f"{PROJECT}/app"
if len(sys.argv) < 2:
    sys.exit(__doc__)
OUT = os.path.abspath(sys.argv[1])
SAMPLES = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else f"{HERE}/samples.js")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def once(text, old, new):
    if text.count(old) != 1:
        sys.exit(f"The app has changed, so this script has to change too. Not found once: {old!r}")
    return text.replace(old, new)


os.makedirs(OUT, exist_ok=True)
with tempfile.TemporaryDirectory() as work:
    app = f"{work}/client"
    shutil.copytree(f"{APP}/client", app)
    shutil.copytree(f"{APP}/shared", f"{work}/shared")
    shutil.copy(f"{HERE}/api.js", app)
    write(f"{app}/samples.js", f'export * from "{SAMPLES}";\n')
    # With new samples, a browser that has kept changes to the earlier ones starts afresh.
    edition = hashlib.sha256(read(SAMPLES).encode()).hexdigest()[:8]
    # The other device in the mock-up has a place of its own for what it keeps, and starts with an empty form.
    draft = once(read(f"{app}/draft.js"), '"site-report"', f'addressed("continue") ? "mock-up {edition} there" : "mock-up {edition}"')
    write(f"{app}/draft.js", once(draft, "export const loadDraft", "const savedDraft")
          + 'import { keepsChanges, report } from "./samples.js";\n'
          + "export const loadDraft = async () => addressed('continue') ? undefined : (keepsChanges && (await savedDraft())) || report;\n")
    main = once(read(f"{app}/app.js"), "function changed() {\n", 'function changed() {\n  window.dispatchEvent(new Event("mock-change"));\n')
    main = once(main, "new URLSearchParams(location.search).get(name)", "addressed(name)")
    write(f"{app}/app.js", main + read(f"{HERE}/live.js"))
    font = once(read(f"{app}/font.js"), """  const res = await fetch(`/fonts/google-sans-${style}.ttf`);
  if (!res.ok) throw new Error(`font not loaded: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
""", "  return FILES[style];\n")
    for name in ("regular", "bold"):
        shutil.copy(f"{APP}/public/fonts/google-sans-{name}.ttf", f"{app}/{name}.ttf")
    write(f"{app}/font.js", 'import regular from "./regular.ttf";\nimport bold from "./bold.ttf";\nconst FILES = { regular, bold };\n' + font)
    subprocess.run([f"{PROJECT}/node_modules/.bin/esbuild", f"{app}/app.js", "--bundle", "--minify", "--target=es2020",
                    "--loader:.jpg=binary", "--loader:.png=binary", "--loader:.ttf=binary", "--log-level=warning",
                    f"--outfile={OUT}/app.js", "--allow-overwrite"],
                   check=True, env={**os.environ, "NODE_PATH": f"{PROJECT}/node_modules"})


def inline_font(match):
    with open(f"{APP}/public/fonts/{match[1]}.woff2", "rb") as f:
        return f"url(data:font/woff2;base64,{base64.b64encode(f.read()).decode()})"


write(f"{OUT}/style.css", re.sub(r"url\(/fonts/([\w-]+)\.woff2\)", inline_font, read(f"{APP}/public/style.css")) + """
/* Mock-up only: Telegram's question box. */
.ask { max-width: 300px; margin: auto; padding: 20px; border: 0; border-radius: 22px; background: var(--panel); color: var(--text); }
.ask::backdrop { background: rgb(0 0 0 / .5); }
.ask p { margin: 0 0 16px; } .ask div { display: flex; justify-content: flex-end; gap: 8px; }
.ask button { min-height: 44px; padding: 0 18px; border: 0; border-radius: 22px; background: var(--soft); color: inherit; font: inherit; font-weight: 600; }
""")
page = re.sub(r'<link rel="preload"[^>]*>\n', "", read(f"{APP}/public/index.html"))
for old, new in (
    ('<script src="https://telegram.org/js/telegram-web-app.js"></script>', '<script src="telegram.js"></script>'),
    ('href="/style.css"', 'href="style.css"'), ('src="/app.js"', 'src="app.js"'), (", viewport-fit=cover", ""),
):
    page = once(page, old, new)
write(f"{OUT}/phone.html", page)
for name in ("index.html", "telegram.js"):
    shutil.copy(f"{HERE}/{name}", OUT)
print({name: os.path.getsize(f"{OUT}/{name}") for name in sorted(os.listdir(OUT))})
