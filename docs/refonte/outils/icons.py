"""Lucium icon set: one family, 16 px grid, 1.5 stroke, round caps.

Usage:
  python3 icons.py svg OUT_DIR        -> one SVG file per icon
  python3 icons.py inject FILE...     -> replace <!--SPRITE--> in artboards
"""
import os
import sys

# name: (label, inner svg markup on a 16x16 grid)
ICONS = {
    "archive": ("Archives", '<rect x="1.75" y="2.75" width="12.5" height="3" rx="1"/><path d="M3 5.75v6.75a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5.75M6.5 8.75h3"/>'),
    "history": ("Historique", '<path d="M2.75 8a5.25 5.25 0 1 0 1.54-3.71M2.75 2.5v2.25H5M8 5.25V8l1.9 1.4"/>'),
    "library": ("Bibliothèque", '<rect x="2" y="2.75" width="3" height="10.5" rx=".75"/><rect x="6.5" y="2.75" width="3" height="10.5" rx=".75"/><path d="m10.6 3.55 2.4-.65 2.2 9.95-2.4.65z"/>'),
    "download": ("Téléchargement — repos", '<path d="M8 2.25v7.5M5 6.9 8 9.9l3-3M2.75 13.25h10.5"/>'),
    "download-progress": ("Téléchargement — en cours (62 %)", '<path d="M8 2.25v7.5M5 6.9 8 9.9l3-3"/><path d="M2.75 13.25h10.5" opacity=".3"/><path d="M2.75 13.25h6.5"/>'),
    "download-done": ("Téléchargement — terminé", '<path d="m4.75 6.75 2.25 2.25 4.25-4.5M2.75 13.25h10.5"/>'),
    "download-failed": ("Téléchargement — échec", '<path d="M8 2.75v5M2.75 13.25h10.5"/><circle cx="8" cy="10.4" r=".9" fill="currentColor" stroke="none"/>'),
    "plus": ("Nouvel onglet", '<path d="M8 3v10M3 8h10"/>'),
    "space-new": ("Nouvel espace", '<rect x="2" y="2" width="12" height="12" rx="3" stroke-dasharray="2.2 2"/><path d="M8 5.5v5M5.5 8h5"/>'),
    "close": ("Fermer", '<path d="m4.5 4.5 7 7m0-7-7 7"/>'),
    "search": ("Rechercher", '<circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3 3"/>'),
    "folder": ("Dossier", '<path d="M1.75 4.5a1 1 0 0 1 1-1h3.2l1.5 1.5h5.8a1 1 0 0 1 1 1v6.25a1 1 0 0 1-1 1H2.75a1 1 0 0 1-1-1z"/>'),
    "pin": ("Épingler", '<path d="M6 2.25h4l-.6 3.75 2.35 2.5h-7.5L6.6 6zM8 8.5v5.25"/>'),
    "star": ("Favori", '<path d="m8 2.25 1.75 3.6 3.95.55-2.85 2.8.7 3.95L8 11.3l-3.55 1.85.7-3.95L2.3 6.4l3.95-.55z"/>'),
    "sound": ("Son en cours — couper", '<path d="M2.5 6.25h2.25L8 3.5v9L4.75 9.75H2.5z"/><path d="M10.5 6.1a2.6 2.6 0 0 1 0 3.8M12.4 4.3a5.2 5.2 0 0 1 0 7.4"/>'),
    "muted": ("Son coupé — rétablir", '<path d="M2.5 6.25h2.25L8 3.5v9L4.75 9.75H2.5z"/><path d="m10.75 6.25 3.5 3.5m0-3.5-3.5 3.5"/>'),
    "pip": ("Vidéo flottante", '<rect x="1.75" y="3" width="12.5" height="10" rx="1.75"/><rect x="8.25" y="8" width="4" height="3" rx=".6"/>'),
    "sleep": ("En veille", '<path d="M13 9.6A5.25 5.25 0 0 1 6.4 3a5.25 5.25 0 1 0 6.6 6.6z"/>'),
    "split": ("Vue scindée", '<rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5"/><path d="M8 2.75v10.5"/>'),
    "share": ("Partager", '<path d="M8 9.5V2.25M5.25 5 8 2.25 10.75 5M5 7.25H3.75a1 1 0 0 0-1 1v4.5a1 1 0 0 0 1 1h8.5a1 1 0 0 0 1-1v-4.5a1 1 0 0 0-1-1H11"/>'),
    "link": ("Lien", '<path d="M6.75 9.25a2.5 2.5 0 0 0 3.5 0l2.25-2.25a2.5 2.5 0 0 0-3.5-3.5l-.75.75M9.25 6.75a2.5 2.5 0 0 0-3.5 0L3.5 9a2.5 2.5 0 0 0 3.5 3.5l.75-.75"/>'),
    "copy": ("Copier", '<rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.5"/><path d="M10.75 5.25V3.75a1.5 1.5 0 0 0-1.5-1.5h-5.5a1.5 1.5 0 0 0-1.5 1.5v5.5a1.5 1.5 0 0 0 1.5 1.5h1.5"/>'),
    "trash": ("Supprimer", '<path d="M2.75 4.25h10.5M6.25 4.25v-1.5h3.5v1.5M4 4.25l.65 8.6a1 1 0 0 0 1 .9h4.7a1 1 0 0 0 1-.9l.65-8.6"/>'),
    "lock": ("Verrouiller", '<rect x="3" y="7" width="10" height="6.75" rx="1.5"/><path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2"/>'),
    "chevron": ("Ouvrir le menu", '<path d="m4.5 6.25 3.5 3.5 3.5-3.5"/>'),
    "home": ("Espace — maison", '<path d="M2.75 7.25 8 3l5.25 4.25v5.5a.75.75 0 0 1-.75.75h-9a.75.75 0 0 1-.75-.75zM6.5 13.5V10h3v3.5"/>'),
    "work": ("Espace — travail", '<rect x="1.75" y="4.75" width="12.5" height="8.5" rx="1.5"/><path d="M5.75 4.75v-1.5h4.5v1.5M1.75 8.5h12.5"/>'),
    "coin": ("Espace — finances", '<circle cx="8" cy="8" r="5.75"/><path d="M9.75 6.2c-.35-.45-.95-.7-1.75-.7-1 0-1.65.5-1.65 1.15 0 1.6 3.4.85 3.4 2.55 0 .7-.75 1.2-1.8 1.2-.8 0-1.45-.3-1.85-.8M8 4.6v6.8"/>'),
    "mail": ("Espace — courrier", '<rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5"/><path d="m2.5 4.25 5.5 4.25 5.5-4.25"/>'),
}

try:
    from icons_more import MORE
    ICONS.update(MORE)
except ImportError:
    pass

ATTRS = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'


def closed(markup):
    """Self-closing tags -> explicit close (the artboard format needs it)."""
    import re
    return re.sub(r'<(\w+)([^<>]*?)\s*/>', r'<\1\2></\1>', markup)


def sprite():
    out = ['<svg width="0" height="0" style="position: absolute" aria-hidden="true"><defs>']
    for name, (_, inner) in ICONS.items():
        out.append(f'<symbol id="i-{name}" viewBox="0 0 16 16">{closed(inner)}</symbol>')
    out.append('</defs></svg>')
    return "\n".join(out)


def main():
    cmd = sys.argv[1]
    if cmd == "svg":
        out = sys.argv[2]
        os.makedirs(out, exist_ok=True)
        for name, (label, inner) in ICONS.items():
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" {ATTRS}>'
                   f'<title>{label}</title>{inner}</svg>\n')
            with open(os.path.join(out, f"lucium-{name}.svg"), "w", encoding="utf-8") as f:
                f.write(svg)
        print(len(ICONS), "icons")
    elif cmd == "inject":
        sp = sprite()
        for p in sys.argv[2:]:
            s = open(p, encoding="utf-8").read()
            if "<!--SPRITE-->" in s:
                open(p, "w", encoding="utf-8").write(s.replace("<!--SPRITE-->", sp))
                print("injected", p)


if __name__ == "__main__":
    main()
