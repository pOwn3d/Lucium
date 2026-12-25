"""Lucium colour tokens: build tokens.css / tokens.json and check every contrast pair.

Usage: python3 tokens.py OUT_DIR
Exits non-zero if a required contrast fails.
"""
import colorsys
import json
import os
import sys

# --- helpers -----------------------------------------------------------------

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def rgb_to_hex(rgb):
    return "#" + "".join(f"{round(max(0, min(1, c)) * 255):02X}" for c in rgb)


def lum(h):
    def ch(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in hex_to_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def mix(fg, bg, t):
    """t = share of fg."""
    f, b = hex_to_rgb(fg), hex_to_rgb(bg)
    return rgb_to_hex(tuple(t * x + (1 - t) * y for x, y in zip(f, b)))


def with_lightness(h, l):
    r, g, b = hex_to_rgb(h)
    hh, _, s = colorsys.rgb_to_hls(r, g, b)
    return rgb_to_hex(colorsys.hls_to_rgb(hh, l, s))


def lightness(h):
    r, g, b = hex_to_rgb(h)
    return colorsys.rgb_to_hls(r, g, b)[1]


def adjust_until(h, against, target, darker):
    """Move lightness until contrast(h, against) >= target."""
    l = lightness(h)
    step = -0.01 if darker else 0.01
    cur = h
    for _ in range(100):
        if contrast(cur, against) >= target:
            return cur
        l = max(0, min(1, l + step))
        cur = with_lightness(h, l)
    return cur

# --- role tokens -------------------------------------------------------------
# name: (light, dark, role)
ROLES = {
    "fenetre":         ("#F5F4F8", "#1E1E25", "Fond de fenêtre, de panneau, de Réglages"),
    "surface":         ("#FFFFFF", "#2A2A33", "Feuilles, popovers, menus, champs, cartes"),
    "surface-2":       ("#EFEEF4", "#34343E", "Rail des sélecteurs segmentés, boutons secondaires"),
    "ligne":           ("#E4E2EA", "#3A3A44", "Séparateurs, contour des surfaces (décor)"),
    "ligne-forte":     ("#8A8698", "#807E90", "Contour des champs, interrupteur éteint (≥ 3:1)"),
    "voile":           ("rgba(20,18,40,.32)", "rgba(0,0,0,.50)", "Fond derrière une feuille ou un dialogue"),
    "survol":          ("rgba(30,28,60,.07)", "rgba(255,255,255,.08)", "Survol d'une ligne ou d'un bouton"),
    "presse":          ("rgba(30,28,60,.12)", "rgba(255,255,255,.14)", "Bouton enfoncé, ligne cliquée"),
    "texte":           ("#1B1A24", "#F2F2F6", "Texte principal"),
    "texte-2":         ("#4A4757", "#CFCDDA", "Texte secondaire, icônes"),
    "texte-3":         ("#68657A", "#A9A7B7", "Aides, domaines, heures"),
    "texte-inverse":   ("#F2F2F6", "#1B1A24", "Texte des messages (surface inversée)"),
    "inverse":         ("#1F1E27", "#F2F2F6", "Fond des messages et info-bulles"),
    "accent":          ("#3D2BD0", "#A193F8", "Action principale, lien, ligne choisie"),
    "sur-accent":      ("#FFFFFF", "#16141F", "Texte et icône sur l'accent"),
    "accent-doux":     ("#ECE9FB", "#2F2B50", "Fond de la ligne choisie, étiquette « Modifié »"),
    "focus":           ("#3B2FC9", "#9DB2FF", "Contour clavier, 2 px"),
    "danger":          ("#B3261E", "#FF8F87", "Destruction, échec"),
    "sur-danger":      ("#FFFFFF", "#2A0E0B", "Texte du bouton danger"),
    "danger-doux":     ("#FBE4E2", "#4A2A2E", "Bannière de destruction"),
    "attention":       ("#8A5300", "#F2C14E", "Avertissement"),
    "attention-doux":  ("#FCEBD2", "#4A3B1E", "Bannière d'attention"),
    "succes":          ("#17703A", "#6EE7A8", "Terminé, vérifié"),
    "succes-doux":     ("#DDF3E4", "#1E3D2C", "Bannière de réussite"),
    "info":            ("#1F5E9E", "#8CC2FF", "Information"),
    "info-doux":       ("#DCEAFB", "#1E3047", "Bannière d'information"),
}

# required pairs: (fg, bg, minimum, why)
PAIRS = [
    ("texte", "fenetre", 4.5, "texte"), ("texte", "surface", 4.5, "texte"),
    ("texte-2", "fenetre", 4.5, "texte"), ("texte-2", "surface", 4.5, "texte"), ("texte-2", "surface-2", 4.5, "texte"),
    ("texte-3", "fenetre", 4.5, "texte"), ("texte-3", "surface", 4.5, "texte"),
    ("texte-inverse", "inverse", 4.5, "texte"),
    ("accent", "surface", 4.5, "lien"), ("accent", "fenetre", 4.5, "lien"),
    ("sur-accent", "accent", 4.5, "texte sur bouton"),
    ("texte", "accent-doux", 4.5, "texte"), ("accent", "accent-doux", 4.5, "étiquette"),
    ("focus", "surface", 3.0, "focus"), ("focus", "fenetre", 3.0, "focus"),
    ("ligne-forte", "surface", 3.0, "contour de champ"),
    ("danger", "surface", 4.5, "texte"), ("danger", "danger-doux", 4.5, "texte"), ("sur-danger", "danger", 4.5, "bouton danger"),
    ("attention", "surface", 4.5, "texte"), ("attention", "attention-doux", 4.5, "texte"),
    ("succes", "surface", 4.5, "texte"), ("succes", "succes-doux", 4.5, "texte"),
    ("info", "surface", 4.5, "texte"), ("info", "info-doux", 4.5, "texte"),
    ("texte", "danger-doux", 4.5, "texte"), ("texte", "attention-doux", 4.5, "texte"),
    ("texte", "info-doux", 4.5, "texte"), ("texte", "succes-doux", 4.5, "texte"),
]

# --- space colours (from Lucium 1.1.20) --------------------------------------
SPACES = {
    "sable": "#ECE7DF", "rose": "#F4A7BB", "lavande": "#B48BC9", "corail": "#E05D5D",
    "orange": "#F39C4A", "jaune": "#F3C84A", "vert": "#5FBE72", "turquoise": "#4AB7C9",
    "bleu": "#4B6BD6", "nuit": "#2B2F4A",
}
BASE = {"light": "#F7F6FB", "dark": "#1A1A24"}
TINT = {"light": 0.22, "dark": 0.16}


def space_tokens(color, theme):
    espace = mix(color, BASE[theme], TINT[theme])
    # glyph: >= 3:1 on the tinted sidebar
    glyphe = adjust_until(color, espace, 3.0, darker=(theme == "light"))
    # solid: the active space; its icon must reach 3:1 with white or near-black
    plein = color
    best = None
    for on in ("#FFFFFF", "#1B1A24"):
        cand = adjust_until(color, on, 3.0, darker=(on == "#FFFFFF"))
        drift = abs(lightness(cand) - lightness(color))
        if best is None or drift < best[0]:
            best = (drift, cand, on)
    _, plein, sur = best
    # text on the tinted sidebar
    texte = BASE_TEXT[theme]
    return {"espace": espace, "espace-glyphe": glyphe, "espace-plein": plein,
            "sur-espace-plein": sur}


BASE_TEXT = {"light": ROLES["texte"][0], "dark": ROLES["texte"][1]}


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    fails, report = [], []
    for i, theme in enumerate(("light", "dark")):
        vals = {k: v[i] for k, v in ROLES.items()}
        for fg, bg, need, why in PAIRS:
            c = contrast(vals[fg], vals[bg])
            report.append(f"{theme:5} {fg:15} sur {bg:15} {c:5.2f}:1 (min {need}) {'OK' if c >= need else 'ÉCHEC'}")
            if c < need:
                fails.append(report[-1])
    spaces = {}
    for name, color in SPACES.items():
        spaces[name] = {"source": color}
        for theme in ("light", "dark"):
            t = space_tokens(color, theme)
            spaces[name][theme] = t
            checks = [
                (BASE_TEXT[theme], t["espace"], 4.5, "texte sur la barre"),
                (ROLES["texte-2"][0 if theme == "light" else 1], t["espace"], 4.5, "texte-2 sur la barre"),
                (t["espace-glyphe"], t["espace"], 3.0, "glyphe d'espace"),
                (t["sur-espace-plein"], t["espace-plein"], 3.0, "icône sur l'espace actif"),
            ]
            for fg, bg, need, why in checks:
                c = contrast(fg, bg)
                line = f"{theme:5} espace {name:10} {why:26} {c:5.2f}:1 (min {need}) {'OK' if c >= need else 'ÉCHEC'}"
                report.append(line)
                if c < need:
                    fails.append(line)

    # CSS
    css = ["/* Lucium — jetons de couleur, générés par tokens.py. Ne pas éditer à la main. */",
           ":root {", "  color-scheme: light dark;"]
    for k, (l, d, role) in ROLES.items():
        css.append(f"  --{k}: light-dark({l}, {d}); /* {role} */")
    css.append("  /* Couleur de l'espace : la classe .espace-<nom> sur la fenêtre pose ces quatre jetons. */")
    css.append("}")
    for name, s in spaces.items():
        css.append(f".espace-{name} {{")
        for k in ("espace", "espace-glyphe", "espace-plein", "sur-espace-plein"):
            css.append(f"  --{k}: light-dark({s['light'][k]}, {s['dark'][k]});")
        css.append("}")
    css += [
        "",
        "/* Échelle, formes, mouvement */",
        ":root {",
        "  --police: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI Variable', 'Segoe UI', Cantarell, 'Noto Sans', system-ui, sans-serif;",
        "  --police-code: 'SF Mono', ui-monospace, 'Cascadia Mono', 'DejaVu Sans Mono', monospace;",
        "  --t-etiquette: 11px; /* 600, étiquettes et touches seulement */",
        "  --t-aide: 12px;      /* 400 aide, 600 titre de groupe */",
        "  --t-texte: 13px;     /* tout texte lu : lignes, menus, réglages */",
        "  --t-dialogue: 15px;  /* 600, titre de dialogue et de feuille */",
        "  --t-section: 17px;   /* 600 */",
        "  --t-page: 22px;      /* 600 */",
        "  --g-normal: 400; --g-fort: 600;",
        "  --e-1: 4px; --e-2: 8px; --e-3: 12px; --e-4: 16px; --e-5: 20px; --e-6: 24px;",
        "  --r-petit: 6px;  /* boutons-icônes, étiquettes, lignes de menu */",
        "  --r-moyen: 8px;  /* lignes de la barre, champs, boutons */",
        "  --r-grand: 12px; /* popovers, menus, cartes */",
        "  --r-feuille: 14px;",
        "  --ligne-barre: 32px; --ligne-barre-compacte: 28px; --ligne-liste: 40px; --ligne-menu: 26px;",
        "  --cible: 24px; /* zone cliquable minimale d'un bouton-icône (la ligne fait 32) */",
        "  --icone: 16px; --trait: 1.5px; --focus-largeur: 2px;",
        "  --ombre-petite: 0 1px 3px light-dark(rgb(10 14 30 / .18), rgb(0 0 0 / .4));",
        "  --ombre: 0 12px 32px light-dark(rgb(10 14 30 / .18), rgb(0 0 0 / .5)), 0 0 0 1px var(--ligne);",
        "  --duree-courte: 120ms; --duree: 180ms; --duree-longue: 240ms;",
        "  --courbe: cubic-bezier(.2, 0, 0, 1);",
        "}",
        "@media (prefers-reduced-motion: reduce) { :root { --duree-courte: 0ms; --duree: 0ms; --duree-longue: 0ms; } }",
        "",
    ]
    with open(os.path.join(out, "tokens.css"), "w", encoding="utf-8") as f:
        f.write("\n".join(css))
    with open(os.path.join(out, "tokens.json"), "w", encoding="utf-8") as f:
        json.dump({"roles": {k: {"light": l, "dark": d, "role": r} for k, (l, d, r) in ROLES.items()},
                   "espaces": spaces}, f, ensure_ascii=False, indent=2)
    with open(os.path.join(out, "contrastes.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(report) + "\n")
    print(f"{len(report)} paires vérifiées, {len(fails)} échec(s)")
    for x in fails:
        print(x)
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
