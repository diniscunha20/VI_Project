"""Generate the Ludoteca mockups as an Excalidraw file (+ SVG/PNG preview).

Collection-first flow with conventional UI patterns (top navigation, filter sidebar,
data tables, master-detail, modal). Charts use the real BGG export:
- the "owned" collection is a stand-in: the 187 most-rated games;
- demand numbers on the Stock screen are illustrative.

    python3 scripts/mockups.py     # writes mockups/ludoteca.excalidraw + .svg
"""
import json
import math
import random
from collections import Counter
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "mockups"
random.seed(7)

# ================================================================ data
ALL = json.load(open(ROOT / "frontend/public/data/games.json"))
ALL = [g for g in ALL if g["t"] and g["w"] and g["r"] and g["p0"] and g["p1"]]
ALL.sort(key=lambda g: -g["v"])
OWNED = ALL[:187]
OWNED_IDS = {g["id"] for g in OWNED}
CAPACITY = 250


def has(g, cats):
    return any(c in cats for c in g["c"])


def short(name, n=28):
    return name if len(name) <= n else name[: n - 1] + "…"


LISTS = [
    {"name": "Noite de Halloween", "date": "31 out", "color": "#7048e8",
     "games": sorted([g for g in OWNED if has(g, ["Horror", "Zombies", "Deduction", "Bluffing", "Murder/Mystery"])
                      and g["t"] <= 90 and g["p1"] >= 4], key=lambda g: -g["r"])[:10]},
    {"name": "Queima das Fitas", "date": "maio", "color": "#2f9e44",
     "games": sorted([g for g in OWNED if has(g, ["Party Game", "Humor", "Word Game"])], key=lambda g: -g["r"])[:8]},
    {"name": "Sexta rápida", "date": "semanal", "color": "#0c8599",
     "games": sorted([g for g in OWNED if g["t"] <= 30 and g["w"] <= 2], key=lambda g: -g["r"])[:12]},
    {"name": "Domingo em família", "date": "semanal", "color": "#d6336c",
     "games": sorted([g for g in OWNED if g["w"] <= 1.8 and g["p1"] >= 4], key=lambda g: -g["r"])[:9]},
]
IN_LISTS = {}
for L in LISTS:
    for g in L["games"]:
        IN_LISTS.setdefault(g["id"], []).append(L)
HAL = LISTS[0]
HG = HAL["games"]
DETAIL = next(g for g in OWNED if g["n"] == "Mysterium")

PCOUNTS = ["1", "2", "3", "4", "5", "6", "7", "8+"]
DUR = [(0, 30, "≤ 30"), (30, 60, "30–60"), (60, 90, "60–90"), (90, 120, "90–120"), (120, 9999, "> 120")]


def dclass(t):
    for i, (a, b, _) in enumerate(DUR):
        if t <= b:
            return i
    return len(DUR) - 1


def good(g, k):
    return bool(g.get("b")) and g["b"][k] in (1, 2)


def best_with(g):
    b = g.get("b") or []
    ks = [PCOUNTS[k] for k in range(8) if k < len(b) and b[k] == 2]
    if not ks:
        return "–"
    return ks[0] if len(ks) == 1 else f"{ks[0]}–{ks[-1]}"


def fmt(x, d=1):
    return f"{x:.{d}f}".replace(".", ",")


def fint(x):
    return f"{int(x):,}".replace(",", " ")


# ================================================================ style
INK = "#212529"
TXT2 = "#495057"
MUTED = "#868e96"
FAINT = "#ced4da"
RULE = "#dee2e6"
BG2 = "#f8f9fa"
ACC = "#e8590c"       # one accent: current selection / limits
ACC_BG = "#fff4e6"
BEST, REC, NOT = "#1864ab", "#74c0fc", "#e9ecef"
SEQ = ["#ffffff", "#d0ebff", "#74c0fc", "#339af0", "#1864ab"]

# ================================================================ primitives
ELS = []


def rect(x, y, w, h, stroke=RULE, fill="transparent", sw=1, dash=False, r=False, op=100):
    ELS.append(dict(k="rect", x=x, y=y, w=w, h=h, stroke=stroke, fill=fill, sw=sw, dash=dash, r=r, op=op))


def dot(cx, cy, d, color, stroke=None):
    ELS.append(dict(k="ellipse", x=cx - d / 2, y=cy - d / 2, w=d, h=d, stroke=stroke or color, fill=color, sw=1, op=100))


def line(pts, stroke=RULE, sw=1, dash=False, arrow=False):
    ELS.append(dict(k="line", pts=pts, stroke=stroke, sw=sw, dash=dash, arrow=arrow, op=100))


def hline(x1, x2, y, c=RULE, sw=1):
    line([(x1, y), (x2, y)], c, sw)


def text(x, y, s, size=13, color=INK, align="left"):
    s = str(s)
    lines = s.split("\n")
    w = max(len(l) for l in lines) * size * 0.55
    if align == "right":
        x -= w
    elif align == "center":
        x -= w / 2
    ELS.append(dict(k="text", x=x, y=y, w=w, h=len(lines) * size * 1.25, s=s, size=size, color=color, align=align, op=100))


def frame(x, y, w, h, name):
    ELS.append(dict(k="frame", x=x, y=y, w=w, h=h, name=name))


# ---------------------------------------------------------------- controls
def btn(x, y, label, kind="secondary", w=None):
    w = w or len(label) * 7.2 + 28
    fill = {"primary": INK, "secondary": "#ffffff", "ghost": "transparent"}[kind]
    stroke = {"primary": INK, "secondary": FAINT, "ghost": "transparent"}[kind]
    rect(x, y, w, 32, stroke=stroke, fill=fill, r=True)
    text(x + w / 2, y + 9, label, 13, "#ffffff" if kind == "primary" else INK, "center")
    return w


def field(x, y, w, label, value, caret=True, placeholder=False):
    if label:
        text(x, y, label, 12, TXT2)
        y += 18
    rect(x, y, w, 32, stroke=FAINT, fill="#ffffff", r=True)
    text(x + 10, y + 9, value, 13, MUTED if placeholder else INK)
    if caret:
        line([(x + w - 20, y + 13), (x + w - 15, y + 19), (x + w - 10, y + 13)], TXT2, 1.3)


def checkbox(x, y, on, label=None, count=None, color=INK):
    rect(x, y, 14, 14, stroke=INK if on else FAINT, fill=INK if on else "#ffffff", r=True)
    if on:
        line([(x + 3, y + 7), (x + 6, y + 10), (x + 11, y + 4)], "#ffffff", 1.6)
    if label:
        text(x + 22, y, label, 13, color)
    if count is not None:
        text(x + 236, y, count, 12, MUTED, "right")


def link(x, y, s, size=13, align="left"):
    text(x, y, s, size, "#1c7ed6", align)


def section(x, y, title, sub=None):
    text(x, y, title, 15, INK)
    if sub:
        text(x, y + 22, sub, 12, MUTED)


def hist_slider(x, y, w, label, values, lo, hi, nb, sel, unit_fmt, value_label):
    """Range filter with a histogram of the current pool above the track (common e-commerce pattern)."""
    text(x, y, label, 13, INK)
    text(x + w, y, value_label, 12, TXT2, "right")
    counts = [0] * nb
    for v in values:
        i = min(nb - 1, max(0, int((v - lo) / (hi - lo) * nb)))
        counts[i] += 1
    m = max(counts) or 1
    bw = w / nb
    by = y + 24
    for i, c in enumerate(counts):
        h = 34 * c / m
        v0 = lo + i * (hi - lo) / nb
        on = sel[0] <= v0 < sel[1]
        if h:
            rect(x + i * bw + 0.5, by + 34 - h, bw - 1, h, stroke=TXT2 if on else FAINT, fill=TXT2 if on else FAINT)
    ty = by + 42
    hline(x, x + w, ty, FAINT, 2)
    sx0 = x + (sel[0] - lo) / (hi - lo) * w
    sx1 = x + (min(sel[1], hi) - lo) / (hi - lo) * w
    hline(sx0, sx1, ty, INK, 2)
    for sx in (sx0, sx1):
        dot(sx, ty, 14, "#ffffff", INK)
    text(x, ty + 10, unit_fmt(lo), 11, MUTED)
    text(x + w, ty + 10, unit_fmt(hi), 11, MUTED, "right")


def players_toggle(x, y, on):
    text(x, y, "Jogadores (bom com)", 13)
    for i, p in enumerate(PCOUNTS):
        sel = p in on
        rect(x + i * 31, y + 22, 29, 28, stroke=INK if sel else FAINT, fill=INK if sel else "#ffffff", r=True)
        text(x + i * 31 + 14.5, y + 29, p, 12, "#ffffff" if sel else INK, "center")


def table(x, y, cols, rows, rh=36, header_bg=True):
    """cols: list of (label, width, align). rows: list of list of cells (str or callable(x, y, w))."""
    W = sum(c[1] for c in cols)
    if header_bg:
        rect(x, y, W, 32, stroke=BG2, fill=BG2)
    cx = x
    for label, w, al in cols:
        tx = cx + (w - 12 if al == "right" else 12)
        text(tx, y + 9, label, 12, TXT2, "right" if al == "right" else "left")
        cx += w
    hline(x, x + W, y + 32, RULE)
    for ri, row in enumerate(rows):
        ry = y + 32 + ri * rh
        cx = x
        for (label, w, al), cell in zip(cols, row):
            if callable(cell):
                cell(cx, ry, w)
            elif cell is not None:
                if isinstance(cell, tuple):
                    s, col = cell
                else:
                    s, col = cell, INK
                tx = cx + (w - 12 if al == "right" else 12)
                text(tx, ry + rh / 2 - 8, s, 13, col, "right" if al == "right" else "left")
            cx += w
        hline(x, x + W, ry + rh, RULE)
    return y + 32 + len(rows) * rh


def poll_row(x, y, g, cw=30, ch=20, gap=2, hi=()):
    b = g.get("b") or [None] * 8
    for k in range(8):
        v = b[k] if k < len(b) else None
        fill = {2: BEST, 1: REC, 0: NOT}.get(v, "#ffffff")
        rect(x + k * (cw + gap), y, cw, ch, stroke=fill if v is not None else RULE, fill=fill)


def poll_legend(x, y):
    for i, (c, l) in enumerate([(BEST, "melhor"), (REC, "recomendado"), (NOT, "não recomendado"), ("#ffffff", "fora do intervalo")]):
        rect(x, y, 12, 12, stroke=RULE if c == "#ffffff" else c, fill=c)
        text(x + 18, y - 1, l, 12, TXT2)
        x += 34 + len(l) * 6.6


# ---------------------------------------------------------------- page chrome
FW, FH = 1600, 1000
TABS = [("colecao", "Coleção"), ("listas", "Listas"), ("catalogo", "Catálogo BGG"), ("stock", "Stock")]
L = 32           # page left
R = FW - 32      # page right


def page(ox, oy, active, title, question, crumbs=None, actions=()):
    rect(ox, oy, FW, FH, stroke=RULE, fill="#ffffff")
    # header
    hline(ox, ox + FW, oy + 56, RULE)
    text(ox + L, oy + 17, "Ludoteca", 18, INK)
    x = ox + 180
    for key, label in TABS:
        on = key == active
        text(x, oy + 20, label, 14, INK if on else TXT2)
        if on:
            hline(x, x + len(label) * 7.7, oy + 55, INK, 2.5)
        x += len(label) * 7.7 + 36
    used = len(OWNED)
    text(ox + R - 230, oy + 13, f"Prateleira  {used} / {CAPACITY}", 12, TXT2)
    rect(ox + R - 230, oy + 33, 150, 5, stroke=RULE, fill=RULE)
    rect(ox + R - 230, oy + 33, 150 * used / CAPACITY, 5, stroke=TXT2, fill=TXT2)
    dot(ox + R - 18, oy + 28, 32, BG2, RULE)
    text(ox + R - 18, oy + 20, "CM", 12, TXT2, "center")
    # title row
    y = oy + 80
    if crumbs:
        text(ox + L, y, crumbs, 12, MUTED)
        y += 22
    text(ox + L, y, title, 24, INK)
    text(ox + L, y + 36, question, 13, MUTED)
    ax = ox + R
    for label, kind in reversed(actions):
        w = len(label) * 7.2 + 28
        ax -= w
        btn(ax, y + 2, label, kind, w)
        ax -= 8
    return y + 72


def note(x, y, s):
    text(x, y, s, 11, MUTED)


# ================================================================ shared filter sidebar
def filter_sidebar(x, y, pool, catalogue=False):
    text(x, y, "Filtros", 15)
    link(x + 260, y + 2, "Limpar", 12, "right")
    y += 34
    field(x, y, 260, None, "Pesquisar por nome", caret=False, placeholder=True)
    y += 52
    players_toggle(x, y, {"4", "5", "6"})
    y += 76
    hist_slider(x, y, 260, "Duração", [g["t"] for g in pool], 0, 180, 18, (0, 60), lambda v: f"{v:.0f}", "até 60 min")
    y += 104
    hist_slider(x, y, 260, "Complexidade", [g["w"] for g in pool], 1, 5, 16, (1, 2.5), lambda v: f"{v:.0f}", "1 – 2,5")
    y += 104
    hist_slider(x, y, 260, "Nota BGG", [g["r"] for g in pool], 5, 9, 16, (6.5, 9), lambda v: f"{v:.0f}", "≥ 6,5")
    y += 104
    text(x, y, "Temas BGG", 13)
    y += 24
    cnt = Counter(c for g in pool for c in g["c"]).most_common(6)
    for i, (c, n) in enumerate(cnt):
        checkbox(x, y, c in ("Deduction",), c, fint(n))
        y += 24
    link(x, y, f"Mostrar todos ({len(Counter(c for g in pool for c in g['c']))})", 12)
    y += 30
    if catalogue:
        text(x, y, "Mostrar", 13)
        y += 24
        checkbox(x, y, True, "Esconder jogos que já tenho")
        y += 24
        checkbox(x, y, True, "Só com ≥ 500 votos")
    else:
        text(x, y, "Listas", 13)
        y += 24
        for Lx in LISTS[:3]:
            checkbox(x, y, False, Lx["name"], len(Lx["games"]))
            y += 24
        checkbox(x, y, False, "Em nenhuma lista", sum(1 for g in OWNED if g["id"] not in IN_LISTS))


def fits(g, t=60, w=2.5):
    return g["t"] <= t and g["w"] <= w


# ================================================================ 00 · site map
def s0(ox, oy):
    rect(ox, oy, FW, FH, stroke=RULE, fill="#ffffff")
    text(ox + 64, oy + 56, "Ludoteca — mapa do site", 26)
    text(ox + 64, oy + 96, "A coleção é a lista principal. As listas temáticas são criadas pelo Carlos e só contêm jogos da coleção.", 14, MUTED)
    boxes = {
        "colecao": (64, 200, "Coleção", "jogos que tenho\n+ cobertura"),
        "catalogo": (64, 420, "Catálogo BGG", "procurar e adicionar\njogos à coleção"),
        "listas": (464, 200, "Listas", "lista ↔ planeamento\nda noite"),
        "nova": (464, 420, "Nova lista (modal)", "nome, data e jogos\nescolhidos da coleção"),
        "detalhe": (864, 200, "Jogo", "detalhe + semelhantes"),
        "stock": (864, 420, "Stock", "comprar / retirar"),
    }
    for k, (x, y, t, s) in boxes.items():
        rect(ox + x, oy + y, 280, 110, stroke=INK if k in ("colecao", "listas") else FAINT, fill="#ffffff", sw=1.5 if k in ("colecao", "listas") else 1, r=True)
        text(ox + x + 20, oy + y + 20, t, 17)
        text(ox + x + 20, oy + y + 52, s, 13, MUTED)
    A = lambda p: [(ox + a, oy + b) for a, b in p]
    line(A([(204, 420), (204, 316)]), TXT2, 1.2, arrow=True)
    text(ox + 214, oy + 360, "+ Adicionar", 12, MUTED)
    line(A([(350, 255), (458, 255)]), TXT2, 1.2, arrow=True)
    text(ox + 360, oy + 232, "jogos → lista", 12, MUTED)
    line(A([(604, 316), (604, 414)]), TXT2, 1.2, arrow=True)
    line(A([(750, 255), (858, 255)]), TXT2, 1.2, arrow=True)
    text(ox + 760, oy + 232, "clicar num jogo", 12, MUTED)
    line(A([(1004, 316), (1004, 414)]), TXT2, 1.2, dash=True, arrow=True)
    line(A([(350, 475), (350, 540), (1004, 540), (1004, 536)]), TXT2, 1.2, dash=True)
    text(ox + 560, oy + 548, "falhas da cobertura → catálogo já filtrado · stock → catálogo", 12, MUTED)

    x0 = ox + 1220
    text(x0, oy + 200, "Preocupações do Carlos", 17)
    concerns = [
        ("1", "O que ponho nas mesas numa noite\ntemática? (tempo, nº de pessoas,\nregras fáceis de explicar)"),
        ("2", "A coleção cobre os grupos que\naparecem? Onde estão as falhas?"),
        ("3", "Só tenho 250 lugares: o que comprar\ne o que retirar?"),
        ("4", "Um cliente gostou de X — o que\nrecomendo a seguir?"),
    ]
    for i, (n, s) in enumerate(concerns):
        text(x0, oy + 240 + i * 82, n, 15, ACC)
        text(x0 + 22, oy + 240 + i * 82, s, 13, TXT2)

    text(ox + 64, oy + 660, "Convenções de interface", 17)
    rules = [
        "Navegação no topo; filtros sempre à esquerda; resultados numa tabela ordenável e paginada.",
        "Os gráficos servem de filtro: histogramas nos filtros, células da cobertura, seleção no gráfico de densidade.",
        "Uma só cor de destaque (laranja) para os limites da noite e a seleção atual; azul só para o voto de jogadores.",
        "Nunca se desenham 13 866 pontos: o catálogo é agregado em células; pontos só para a coleção (≤ 250).",
        "Ações destrutivas (remover da coleção / lista) pedem confirmação; adicionar é imediato com \"Anular\".",
    ]
    for i, s in enumerate(rules):
        text(ox + 64, oy + 700 + i * 30, "—  " + s, 14, TXT2)


# ================================================================ 01 · coleção
def s1(ox, oy):
    y0 = page(ox, oy, "colecao", "Coleção", "O que tenho na prateleira, e para que grupos me faltam jogos?",
              actions=[("Exportar", "secondary"), ("Adicionar jogos", "primary")])
    filter_sidebar(ox + L, y0, OWNED)
    # table
    X = ox + 320
    W = 870
    pool = [g for g in OWNED if fits(g)]
    text(X, y0 + 6, f"{len(OWNED)} jogos  ·  a mostrar todos", 13, TXT2)
    field(X + W - 330, y0, 180, None, "Ordenar: Nota ↓")
    btn(X + W - 140, y0, "Adicionar à lista…", "secondary", 140)
    rows = []
    for i, g in enumerate(sorted(OWNED, key=lambda g: -g["r"])[:17]):
        sel = i in (4, 9)
        lists = ", ".join(l["name"] for l in IN_LISTS.get(g["id"], [])) or "—"
        rows.append([
            (lambda gx: lambda x, y, w: checkbox(x + 12, y + 11, gx))(sel),
            short(g["n"], 30),
            f"{g['p0']}–{g['p1']}",
            best_with(g),
            f"{g['t']} min",
            fmt(g["w"]),
            fmt(g["r"]),
            (short(lists, 24), TXT2 if lists != "—" else FAINT),
        ])
    end = table(X, y0 + 48, [("", 40, "l"), ("Jogo", 260, "l"), ("Jogadores", 90, "r"), ("Melhor com", 100, "r"),
                              ("Duração", 80, "r"), ("Complex.", 80, "r"), ("Nota", 60, "r"), ("Listas", 160, "l")], rows)
    text(X, end + 14, f"1–17 de {len(OWNED)}", 12, MUTED)
    text(X + W, end + 14, "‹  1   2   3   …   11  ›", 12, TXT2, "right")
    rect(X, end + 44, 380, 36, stroke=INK, fill=INK, r=True)
    text(X + 14, end + 54, "2 selecionados   ·   Adicionar à lista ▾   ·   Remover da coleção", 12, "#ffffff")

    # coverage
    CX = ox + 1224
    section(CX, y0, "Cobertura", "Jogos da coleção recomendados\npara N jogadores, por duração")
    gx, gy, cw, ch = CX + 46, y0 + 84, 58, 30
    for j, (_, _, l) in enumerate(DUR):
        text(gx + j * cw + cw / 2, gy - 20, l, 11, MUTED, "center")
    gaps = []
    for k, pl in enumerate(PCOUNTS):
        text(gx - 10, gy + k * ch + 8, pl, 12, TXT2, "right")
        for j in range(len(DUR)):
            n = sum(1 for g in OWNED if good(g, k) and dclass(g["t"]) == j)
            lvl = 0 if n == 0 else 1 if n < 4 else 2 if n < 10 else 3 if n < 25 else 4
            gap = n < 2 and j < 3
            if gap:
                gaps.append((pl, DUR[j][2], n))
            rect(gx + j * cw, gy + k * ch, cw - 2, ch - 2, stroke=ACC if gap else SEQ[lvl] if lvl else RULE, fill=SEQ[lvl], sw=2 if gap else 1)
            text(gx + j * cw + cw / 2 - 1, gy + k * ch + 7, n, 12, "#ffffff" if lvl >= 3 else INK, "center")
    text(gx - 40, gy + 8 * ch + 8, "jog.", 11, MUTED)
    text(gx + 5 * cw / 2, gy + 8 * ch + 8, "duração (min)", 11, MUTED, "center")
    y = gy + 8 * ch + 40
    text(CX, y, "Falhas (< 2 jogos, até 90 min)", 13)
    y += 26
    for pl, d, n in gaps[:4]:
        text(CX, y, f"{pl} jogadores · {d} min", 13, TXT2)
        text(CX + 240, y, f"{n}", 13, ACC, "right")
        link(CX + 340, y, "Procurar →", 12, "right")
        y += 26
    note(CX, y + 8, "Clicar numa célula filtra a tabela.\n“Procurar” abre o catálogo com esses filtros.")


# ================================================================ 02 · catálogo
def s2(ox, oy):
    y0 = page(ox, oy, "catalogo", "Catálogo BGG", "Que jogos fazem falta? Escolher para os lugares livres da prateleira.",
              crumbs="Coleção  /  Adicionar jogos")
    cat = [g for g in ALL if g["v"] >= 500]
    filter_sidebar(ox + L, y0, cat, catalogue=True)
    X = ox + 320
    W = 870
    # density plot
    section(X, y0, "Complexidade × nota", f"{fint(len(cat))} jogos agregados em células · pontos pretos = a tua coleção · arrasta para selecionar")
    px, py, pw, ph = X + 40, y0 + 56, W - 60, 250
    nx, ny = 32, 14
    xr, yr = (1, 5), (5, 8.5)
    grid = [[0] * nx for _ in range(ny)]
    for g in cat:
        i = int((g["w"] - xr[0]) / (xr[1] - xr[0]) * nx)
        j = int((g["r"] - yr[0]) / (yr[1] - yr[0]) * ny)
        if 0 <= i < nx and 0 <= j < ny:
            grid[j][i] += 1
    mx = max(max(r) for r in grid)
    cw, ch = pw / nx, ph / ny
    for j in range(ny):
        for i in range(nx):
            n = grid[j][i]
            if n:
                t = math.sqrt(n / mx)
                lvl = 1 if t < .2 else 2 if t < .45 else 3 if t < .7 else 4
                rect(px + i * cw, py + ph - (j + 1) * ch, cw, ch, stroke="#ffffff", fill=["#fff", "#e9ecef", "#ced4da", "#adb5bd", "#868e96"][lvl])
    sx = lambda v: px + (v - xr[0]) / (xr[1] - xr[0]) * pw
    sy = lambda v: py + ph - (v - yr[0]) / (yr[1] - yr[0]) * ph
    for g in OWNED:
        if xr[0] <= g["w"] <= xr[1] and yr[0] <= g["r"] <= yr[1]:
            dot(sx(g["w"]), sy(g["r"]), 4, INK)
    line([(px, py), (px, py + ph), (px + pw, py + ph)], TXT2)
    for v in range(1, 6):
        text(sx(v), py + ph + 6, v, 11, MUTED, "center")
    for v in (6, 7, 8):
        text(px - 8, sy(v) - 7, f"{v}", 11, MUTED, "right")
    text(px + pw, py + ph + 22, "complexidade →", 11, MUTED, "right")
    text(px - 36, py - 14, "nota ↑", 11, MUTED)
    rect(sx(1.25), sy(7.75), sx(2.5) - sx(1.25), sy(6.75) - sy(7.75), stroke=ACC, fill=ACC, op=12)
    rect(sx(1.25), sy(7.75), sx(2.5) - sx(1.25), sy(6.75) - sy(7.75), stroke=ACC, sw=1.5)
    # density legend
    lx = X + W - 200
    text(lx, y0 + 22, "jogos por célula", 11, MUTED)
    for i, c in enumerate(["#e9ecef", "#ced4da", "#adb5bd", "#868e96"]):
        rect(lx + 96 + i * 20, y0 + 22, 18, 12, stroke=c, fill=c)

    # results table
    ty = py + ph + 46
    res = sorted([g for g in cat if g["id"] not in OWNED_IDS and 1.25 <= g["w"] <= 2.5 and 6.75 <= g["r"] <= 7.75
                  and g["t"] <= 60 and (good(g, 3) or good(g, 4) or good(g, 5))], key=lambda g: -g["r"])
    text(X, ty + 6, f"{len(res)} jogos na seleção que não tens", 13, TXT2)
    field(X + W - 180, ty, 180, None, "Ordenar: Nota ↓")
    rows = []
    for i, g in enumerate(res[:9]):
        added = i == 1
        rows.append([
            short(g["n"], 32), f"{g['p0']}–{g['p1']}", best_with(g), f"{g['t']} min", fmt(g["w"]), fmt(g["r"]), fint(g["v"]),
            (lambda a: lambda x, y, w: (text(x + w - 12, y + 10, "Adicionado ✓", 12, "#2b8a3e", "right") if a
                                       else btn(x + w - 100, y + 4, "Adicionar", "secondary", 88)))(added),
        ])
    end = table(X, ty + 44, [("Jogo", 280, "l"), ("Jogadores", 90, "r"), ("Melhor com", 100, "r"), ("Duração", 80, "r"),
                             ("Complex.", 80, "r"), ("Nota", 60, "r"), ("Votos", 70, "r"), ("", 110, "r")], rows, rh=38)
    text(X, end + 12, f"1–9 de {len(res)}", 12, MUTED)
    text(X + W, end + 12, "‹  1   2   3  ›", 12, TXT2, "right")

    # shopping list
    CX = ox + 1224
    section(CX, y0, "Para encomendar (3)", "Fica guardado até encomendares")
    picks = [res[1], res[4], res[7]] if len(res) > 7 else res[:3]
    y = y0 + 56
    for g in picks:
        hline(CX, CX + 344, y - 8)
        text(CX, y, short(g["n"], 30), 13)
        text(CX, y + 20, f"{g['p0']}–{g['p1']} jog. · {g['t']} min · {fmt(g['w'])}", 12, MUTED)
        link(CX + 344, y, "Remover", 12, "right")
        y += 52
    hline(CX, CX + 344, y - 8)
    text(CX, y + 4, "Prateleira depois de encomendar", 12, TXT2)
    text(CX + 344, y + 4, f"{len(OWNED) + 3} / {CAPACITY}", 12, INK, "right")
    rect(CX, y + 26, 344, 6, stroke=RULE, fill=RULE)
    rect(CX, y + 26, 344 * len(OWNED) / CAPACITY, 6, stroke=TXT2, fill=TXT2)
    rect(CX + 344 * len(OWNED) / CAPACITY, y + 26, 344 * 3 / CAPACITY, 6, stroke=ACC, fill=ACC)
    btn(CX, y + 50, "Marcar como na coleção", "primary", 344)
    note(CX, y + 96, "Também aparece em Stock → “Para encomendar”.")


# ================================================================ 03 · listas (master-detail + planning)
LIM_T, LIM_W, TABLE = 60, 2.5, (4, 6)


def lists_master(ox, y0, active=0):
    x = ox + L
    text(x, y0, "As minhas listas", 15)
    y = y0 + 34
    for i, Lx in enumerate(LISTS):
        on = i == active
        if on:
            rect(x - 8, y - 8, 252, 52, stroke=BG2, fill=BG2, r=True)
        dot(x + 5, y + 7, 9, Lx["color"])
        text(x + 18, y, Lx["name"], 14, INK)
        text(x + 18, y + 20, f"{len(Lx['games'])} jogos · {Lx['date']}", 12, MUTED)
        y += 56
    btn(x, y + 4, "+ Nova lista", "secondary", 236)
    note(x, y + 52, "As listas só têm jogos da\ncoleção. Um jogo pode estar\nem várias listas.")


def s3(ox, oy, dim=False):
    y0 = page(ox, oy, "listas", "Listas", "Esta lista funciona para a noite? Para quantos, quanto tempo, quão difícil?")
    lists_master(ox, y0)
    X = ox + 320
    W = R - 320
    # detail header
    text(X, y0, HAL["name"], 20)
    text(X, y0 + 30, f"{len(HG)} jogos  ·  31 out 2026  ·  Terror, dedução e bluff", 13, MUTED)
    bx = ox + R
    for label, kind in reversed([("Editar", "secondary"), ("Adicionar jogos", "secondary"), ("Imprimir", "secondary")]):
        w = len(label) * 7.2 + 28
        bx -= w
        btn(bx, y0, label, kind, w)
        bx -= 8
    # night conditions bar
    cy = y0 + 64
    rect(X, cy, W, 56, stroke=RULE, fill=BG2, r=True)
    text(X + 16, cy + 19, "Condições da noite", 13, TXT2)
    for i, (l, v) in enumerate([("Pessoas por mesa", "4–6"), ("Duração máx.", "60 min"), ("Complexidade máx.", "2,5")]):
        xx = X + 170 + i * 250
        text(xx, cy + 19, l, 12, TXT2)
        rect(xx + len(l) * 6.6 + 10, cy + 12, 70, 30, stroke=FAINT, fill="#ffffff", r=True)
        text(xx + len(l) * 6.6 + 20, cy + 19, v, 13)
    nf = sum(1 for g in HG if fits(g))
    text(X + W - 16, cy + 19, f"{nf} de {len(HG)} jogos cabem nestas condições", 13, ACC, "right")

    # main: list table = heatmap
    ty = cy + 84
    section(X, ty, "Jogos e jogadores ideais", "Voto BGG por nº de jogadores · colunas a laranja = pessoas por mesa")
    TW = 760
    cols = [("Jogo", 250, "l"), ("Duração", 76, "r"), ("Complex.", 76, "r")] + [(p, 42, "c") for p in PCOUNTS] + [("", 22, "r")]
    hx = X + 250 + 76 + 76
    for k in range(TABLE[0] - 1, TABLE[1]):
        rect(hx + k * 42, ty + 48, 42, 32 + len(HG) * 32 + 34, stroke=ACC_BG, fill=ACC_BG)
    rows = []
    for g in HG:
        f = fits(g)
        cells = [
            (short(g["n"], 30), INK),
            (f"{g['t']} min", INK if g["t"] <= LIM_T else ACC),
            (fmt(g["w"]), INK if g["w"] <= LIM_W else ACC),
        ]
        b = g.get("b") or [None] * 8
        for k in range(8):
            v = b[k] if k < len(b) else None
            cells.append((lambda v: lambda x, y, w: rect(x + 5, y + 6, w - 10, 20,
                                                         stroke={2: BEST, 1: REC, 0: NOT}.get(v, RULE),
                                                         fill={2: BEST, 1: REC, 0: NOT}.get(v, "#ffffff")))(v))
        cells.append(("⋯", MUTED))
        rows.append(cells)
    # headers centered for player cols
    end = table(X, ty + 48, [(c[0] if c[2] != "c" else "", c[1], c[2]) for c in cols], rows, rh=32)
    for k, p in enumerate(PCOUNTS):
        text(hx + k * 42 + 21, ty + 57, p, 12, ACC if TABLE[0] <= k + 1 <= TABLE[1] else TXT2, "center")
    # summary row
    text(X + 12, end + 10, "Jogos bons para N", 13, TXT2)
    for k in range(8):
        n = sum(1 for g in HG if good(g, k))
        text(hx + k * 42 + 21, end + 10, n, 13, ACC if n < 2 else INK, "center")
    hline(X, X + TW, end + 34, RULE)
    poll_legend(X, end + 48)
    note(X, end + 70, "Duração / complexidade a laranja = acima do limite da noite (o jogo fica na lista; só é assinalado).")
    # suggestions from the collection
    sy = end + 104
    hg_ids = {g["id"] for g in HG}
    sug = sorted([g for g in OWNED if g["id"] not in hg_ids and has(g, ["Horror", "Deduction", "Bluffing", "Zombies", "Murder/Mystery"])
                  and fits(g, 90, 3) and any(good(g, k) for k in range(3, 6))], key=lambda g: -g["r"])[:3]
    section(X, sy, "Sugestões da coleção", "Jogos que tens, com temas parecidos, bons para 4–6 e até 90 min — ainda não estão na lista")
    srows = [[short(g["n"], 30), f"{g['t']} min", fmt(g["w"]), best_with(g),
              (lambda gg: lambda x, y, w: poll_row(x + 10, y + 8, gg, cw=16, ch=14))(g),
              lambda x, y, w: link(x + w - 12, y + 7, "Adicionar", 13, "right")] for g in sug]
    table(X, sy + 48, [("Jogo", 250, "l"), ("Duração", 76, "r"), ("Complex.", 76, "r"), ("Melhor com", 100, "r"),
                       ("Voto 1 … 8+", 160, "l"), ("", TW - 662, "r")], srows, rh=30)

    # side charts
    SX = X + TW + 40
    SW = ox + R - SX
    section(SX, ty, "Duração", "Jogos da lista por duração · linha = limite")
    bx, by, bw, bh = SX + 24, ty + 60, SW - 30, 110
    nb = len(DUR)
    cnts = [sum(1 for g in HG if dclass(g["t"]) == j) for j in range(nb)]
    m = max(cnts) or 1
    cw = bw / nb
    for j, n in enumerate(cnts):
        h = bh * n / m
        col = TXT2 if DUR[j][1] <= LIM_T else FAINT
        if n:
            rect(bx + j * cw + 6, by + bh - h, cw - 12, h, stroke=col, fill=col)
        text(bx + j * cw + cw / 2, by + bh - h - 16, n, 11, TXT2, "center")
        text(bx + j * cw + cw / 2, by + bh + 6, DUR[j][2], 11, MUTED, "center")
    hline(bx, bx + bw, by + bh, TXT2)
    lx = bx + 2 * cw
    line([(lx, by - 8), (lx, by + bh)], ACC, 1.5, dash=True)
    text(lx + 4, by - 12, "60 min", 11, ACC)

    sy0 = by + bh + 50
    section(SX, sy0, "Complexidade × nota", "Lista (cor da lista) sobre a coleção (cinzento)")
    px, py, pw, ph = SX + 30, sy0 + 60, SW - 40, 200
    sxf = lambda v: px + (v - 1) / 4 * pw
    syf = lambda v: py + ph - (v - 5.5) / 3 * ph
    rect(px, py, sxf(LIM_W) - px, ph, stroke=ACC_BG, fill=ACC_BG)
    for g in OWNED:
        if 5.5 <= g["r"] <= 8.5:
            dot(sxf(g["w"]), syf(g["r"]), 4, FAINT)
    for g in HG:
        dot(sxf(g["w"]), syf(g["r"]), 8, HAL["color"])
    line([(px, py), (px, py + ph), (px + pw, py + ph)], TXT2)
    line([(sxf(LIM_W), py), (sxf(LIM_W), py + ph)], ACC, 1.5, dash=True)
    text(sxf(LIM_W) + 4, py + 2, "2,5", 11, ACC)
    for v in range(1, 6):
        text(sxf(v), py + ph + 6, v, 11, MUTED, "center")
    for v in (6, 7, 8):
        text(px - 8, syf(v) - 7, v, 11, MUTED, "right")
    note(SX, py + ph + 28, "Passar o rato realça o jogo na tabela.")

    if dim:
        rect(ox, oy, FW, FH, stroke="#000000", fill="#000000", op=40)


# ================================================================ 04 · nova lista (modal)
def s4(ox, oy):
    s3(ox, oy, dim=True)
    MW, MH = 820, 820
    mx, my = ox + (FW - MW) / 2, oy + 90
    rect(mx, my, MW, MH, stroke=RULE, fill="#ffffff", r=True)
    text(mx + 32, my + 28, "Nova lista", 20)
    text(mx + MW - 32, my + 28, "✕", 16, TXT2, "right")
    field(mx + 32, my + 76, 460, "Nome", "Noite de mistério", caret=False)
    field(mx + 512, my + 76, 276, "Data ou frequência (opcional)", "14 fev 2027", caret=False)
    field(mx + 32, my + 140, 756, "Descrição (opcional)", "Dedução e investigação, grupos de 4 a 6", caret=False)
    hline(mx, mx + MW, my + 210)
    text(mx + 32, my + 230, "Jogos da coleção", 15)
    text(mx + 32, my + 252, "Os filtros só ajudam a encontrar jogos — és tu que escolhes quais entram.", 12, MUTED)
    field(mx + 32, my + 280, 250, "Temas BGG", "Deduction, Murder/Mystery")
    field(mx + 298, my + 280, 140, "Bom com", "4–6 jogadores")
    field(mx + 454, my + 280, 140, "Duração máx.", "90 min")
    field(mx + 610, my + 280, 178, "Complexidade máx.", "2,5")
    sug = sorted([g for g in OWNED if has(g, ["Deduction", "Murder/Mystery"]) and g["t"] <= 90 and g["w"] <= 2.5],
                 key=lambda g: -g["r"])[:10]
    rows = []
    for i, g in enumerate(sug):
        on = i not in (3, 7)
        rows.append([
            (lambda o: lambda x, y, w: checkbox(x + 12, y + 9, o))(on),
            short(g["n"], 32), f"{g['t']} min", fmt(g["w"]), best_with(g),
            (lambda gg: lambda x, y, w: poll_row(x + 10, y + 8, gg, cw=16, ch=16))(g),
            (str(len(IN_LISTS.get(g["id"], []))) if g["id"] in IN_LISTS else "—", MUTED),
        ])
    end = table(mx + 32, my + 344, [("", 40, "l"), ("Jogo", 250, "l"), ("Duração", 80, "r"), ("Complex.", 80, "r"),
                                    ("Melhor com", 96, "r"), ("Voto 1 … 8+", 150, "l"), ("Noutras listas", 60, "r")], rows, rh=32)
    text(mx + 32, end + 14, f"{len(sug) - 2} de {len(sug)} selecionados", 13, TXT2)
    link(mx + 220, end + 14, "Selecionar todos", 13)
    hline(mx, mx + MW, my + MH - 72)
    btn(mx + MW - 32 - 120, my + MH - 52, "Criar lista", "primary", 120)
    btn(mx + MW - 32 - 120 - 8 - 100, my + MH - 52, "Cancelar", "secondary", 100)


# ================================================================ 05 · jogo
def s5(ox, oy):
    g = DETAIL
    y0 = page(ox, oy, "colecao", g["n"], f"{g['y']}  ·  {g['p0']}–{g['p1']} jogadores  ·  {g['t']} min  ·  complexidade {fmt(g['w'])}  ·  nota {fmt(g['r'])} ({fint(g['v'])} votos)",
              crumbs="Coleção  /  " + g["n"], actions=[("Ver no BGG ↗", "ghost"), ("Adicionar a lista ▾", "secondary")])
    X = ox + L
    text(X, y0 - 14, "Temas: " + ", ".join(g["c"]), 12, TXT2)
    text(ox + R, y0 - 14, "Na coleção  ·  em " + ", ".join(l["name"] for l in IN_LISTS.get(g["id"], [])), 12, TXT2, "right")
    hline(X, ox + R, y0 + 12)
    y = y0 + 36
    # players
    section(X, y, "Com quantos jogadores?", "Voto mais frequente no BGG para cada nº de jogadores")
    b = g.get("b") or []
    for k, p in enumerate(PCOUNTS):
        v = b[k] if k < len(b) else None
        yy = y + 56 + k * 30
        text(X + 22, yy + 3, p, 13, TXT2, "right")
        w = {2: 260, 1: 170, 0: 60}.get(v, 0)
        c = {2: BEST, 1: REC, 0: NOT}.get(v)
        if w:
            rect(X + 34, yy, w, 22, stroke=c, fill=c)
        text(X + 42 + w, yy + 3, {2: "melhor", 1: "recomendado", 0: "não recomendado"}.get(v, "fora do intervalo"), 12, MUTED)
    # strips
    SX = X + 470
    SW = ox + R - SX
    section(SX, y, "Comparado com a tua coleção", f"Cada ponto é um dos {len(OWNED)} jogos que tens · laranja = {g['n']}")
    strips = [("Duração", "t", 0, 180, lambda v: f"{v:.0f} min"), ("Complexidade", "w", 1, 5, lambda v: fmt(v)),
              ("Nota BGG", "r", 5.5, 8.5, lambda v: fmt(v))]
    for i, (l, key, a, bb, f) in enumerate(strips):
        yy = y + 70 + i * 70
        x0, w = SX + 120, SW - 140
        text(SX, yy + 4, l, 13, TXT2)
        hline(x0, x0 + w, yy + 30, RULE)
        text(x0, yy + 36, f(a), 11, MUTED)
        text(x0 + w, yy + 36, f(bb), 11, MUTED, "right")
        for o in OWNED:
            v = min(max(o[key], a), bb)
            dot(x0 + (v - a) / (bb - a) * w, yy + 14 + random.uniform(-8, 8), 5, FAINT)
        v = min(max(g[key], a), bb)
        dot(x0 + (v - a) / (bb - a) * w, yy + 14, 12, ACC, "#ffffff")
        pct = round(sum(1 for o in OWNED if o[key] < g[key]) / len(OWNED) * 100)
        text(x0 + (v - a) / (bb - a) * w + 12, yy - 6, f"{f(g[key])} — {pct}% da coleção abaixo", 12, ACC)
        if key == "w":
            line([(x0 + (LIM_W - a) / (bb - a) * w, yy - 2), (x0 + (LIM_W - a) / (bb - a) * w, yy + 30)], ACC, 1, dash=True)
    # similar
    ty = y + 330
    hline(X, ox + R, ty - 16)

    def dist(o):
        return (abs(o["t"] - g["t"]) / 60 + abs(o["w"] - g["w"]) + abs(o["r"] - g["r"]) + abs(o["p1"] - g["p1"]) / 3
                - 0.6 * len(set(o["c"]) & set(g["c"])))
    pool = [o for o in ALL[:3000] if o["id"] != g["id"] and o["v"] >= 300]
    sim = sorted(pool, key=dist)[:7]
    section(X, ty, "Jogos semelhantes", "Temas em comum, duração, complexidade e nº de jogadores parecidos · útil para recomendar ao balcão")
    W = ox + R - X

    def bar(val, mx, ref):
        def draw(x, y, w):
            bw = w - 70
            rect(x + 12, y + 13, bw * min(val, mx) / mx, 10, stroke=FAINT, fill=FAINT)
            rx = x + 12 + bw * min(ref, mx) / mx
            line([(rx, y + 8), (rx, y + 28)], ACC, 1.5)
            text(x + w - 12, y + 10, (f"{val:.0f}" if mx > 10 else fmt(val)), 12, INK, "right")
        return draw
    rows = []
    for o in sim:
        own = o["id"] in OWNED_IDS
        rows.append([
            short(o["n"], 34), ("Sim" if own else "Não", INK if own else MUTED), f"{o['p0']}–{o['p1']}",
            bar(o["t"], 120, g["t"]), bar(o["w"], 5, g["w"]), bar(o["r"], 9, g["r"]),
            (short(", ".join(set(o["c"]) & set(g["c"])) or "—", 30), TXT2),
            (lambda own: lambda x, y, w: link(x + w - 12, y + 10, "Abrir" if own else "Adicionar", 13, "right"))(own),
        ])
    table(X, ty + 50, [("Jogo", 270, "l"), ("Tenho", 70, "l"), ("Jogadores", 96, "r"), ("Duração (min)", 200, "l"),
                        ("Complexidade", 200, "l"), ("Nota", 200, "l"), ("Temas em comum", 300, "l"), ("", W - 1336, "r")], rows, rh=36)
    note(X, ty + 50 + 32 + 7 * 36 + 12, f"Traço laranja em cada barra = valor de {g['n']}.")


# ================================================================ 06 · stock
def s6(ox, oy):
    y0 = page(ox, oy, "stock", "Stock", "Com 250 lugares: o que comprar e o que retirar da prateleira?",
              actions=[("Exportar CSV", "secondary")])
    X = ox + L
    # tabs
    for i, (t, on) in enumerate([("Rever coleção", True), ("Para encomendar (3)", False)]):
        tx = X + i * 170
        text(tx, y0, t, 14, INK if on else TXT2)
        if on:
            hline(tx, tx + len(t) * 7.6, y0 + 26, INK, 2.5)
    hline(X, ox + R, y0 + 27)
    y = y0 + 56
    top = ALL[:1500]
    ref = Counter(c for g in top for c in g["c"])
    mine = Counter(c for g in OWNED for c in g["c"])
    cats = [c for c, _ in ref.most_common(11)]
    section(X, y, "Temas: coleção vs. referência", f"Barra = jogos que tens · traço = proporção nos 1500 jogos mais votados, para {CAPACITY} lugares")
    bx = X + 150
    mx = max(max(mine[c] for c in cats), max(ref[c] / len(top) * CAPACITY for c in cats))
    for i, c in enumerate(cats):
        yy = y + 60 + i * 26
        r = ref[c] / len(top) * CAPACITY
        m = mine[c]
        under = m < r * 0.75
        text(bx - 10, yy + 2, c, 12, INK, "right")
        rect(bx, yy + 2, 400 * m / mx, 16, stroke=FAINT, fill=FAINT)
        line([(bx + 400 * r / mx, yy - 1), (bx + 400 * r / mx, yy + 21)], INK, 2)
        text(bx + 400 * max(m, r) / mx + 10, yy + 3, f"{m} / {r:.0f}", 11, ACC if under else MUTED)
    note(X, y + 60 + 11 * 26 + 8, "Valor a laranja = abaixo de 75% da referência.")

    # demand
    DX = X + 760
    DW = ox + R - DX
    section(DX, y, "Procura × posse", "Utilizadores BGG que têm (○) vs. que querem (●) · escala log")
    rows = []
    for g in OWNED[:60]:
        rows.append((g, g["v"] * random.uniform(1.2, 2.2), g["v"] * random.uniform(0.05, 0.9)))
    rows.sort(key=lambda r: -r[2] / r[1])
    rows = rows[:5] + rows[-5:]
    lx, lw = DX + 330, DW - 350
    sxl = lambda v: lx + (math.log10(v) - 2.5) / 2.7 * lw
    for t in (1000, 10000, 100000):
        line([(sxl(t), y + 52), (sxl(t), y + 60 + 10 * 28 + 4)], BG2)
        text(sxl(t), y + 60 + 10 * 28 + 8, fint(t), 11, MUTED, "center")
    for i, (g, hv, wv) in enumerate(rows):
        yy = y + 60 + i * 28 + (12 if i >= 5 else 0)
        text(DX, yy + 2, short(g["n"], 26), 12, INK)
        hline(sxl(wv), sxl(hv), yy + 9, FAINT, 1.5)
        dot(sxl(hv), yy + 9, 10, "#ffffff", TXT2)
        dot(sxl(wv), yy + 9, 10, TXT2)
    text(lx - 10, y + 62, "mais procurados ↑", 11, MUTED, "right")
    text(lx - 10, y + 60 + 9 * 28 + 12, "menos procurados ↓", 11, MUTED, "right")

    # retire table
    ty = y + 400
    hline(X, ox + R, ty - 14)
    never = sorted([g for g in OWNED if g["id"] not in IN_LISTS], key=lambda g: g["r"])[:7]
    section(X, ty, f"Candidatos a retirar ({sum(1 for g in OWNED if g['id'] not in IN_LISTS)} jogos sem lista)",
            "Jogos que não estão em nenhuma lista, ordenados pela nota · a decisão é sempre do Carlos")
    rows = []
    for g in never:
        why = "> 120 min, não cabe numa noite" if g["t"] > 120 else "nota baixa (< 6)" if g["r"] < 6 else "pouco procurado"
        rows.append([
            short(g["n"], 34), fmt(g["r"]), f"{g['t']} min", f"{g['p0']}–{g['p1']}", (why, TXT2),
            lambda x, y, w: (link(x + w - 110, y + 10, "Adicionar a lista", 13, "right"), link(x + w - 12, y + 10, "Retirar", 13, "right")),
        ])
    table(X, ty + 50, [("Jogo", 340, "l"), ("Nota", 80, "r"), ("Duração", 100, "r"), ("Jogadores", 100, "r"),
                        ("Motivo", 500, "l"), ("", ox + R - X - 1120, "r")], rows, rh=34)


# ================================================================ build
GAP = 160
LAYOUT = [(s0, "00 · Mapa do site"), (s1, "01 · Coleção"), (s2, "02 · Catálogo BGG"), (s3, "03 · Listas"),
          (s4, "04 · Nova lista (modal)"), (s5, "05 · Jogo"), (s6, "06 · Stock")]
frames = []
for i, (fn, nm) in enumerate(LAYOUT):
    ox, oy = (i % 2) * (FW + GAP), (i // 2) * (FH + GAP)
    start = len(ELS)
    frame(ox, oy, FW, FH, nm)
    fn(ox, oy)
    frames.append((start, len(ELS)))


def to_excalidraw():
    out, seed = [], 1

    def base(e, typ, i, fid):
        nonlocal seed
        seed += 1
        return {"id": f"e{i}", "type": typ, "x": round(e["x"], 2), "y": round(e["y"], 2),
                "width": round(e["w"], 2), "height": round(e["h"], 2), "angle": 0,
                "strokeColor": e.get("stroke", INK), "backgroundColor": e.get("fill", "transparent"),
                "fillStyle": "solid", "strokeWidth": e.get("sw", 1),
                "strokeStyle": "dashed" if e.get("dash") else "solid", "roughness": 0, "opacity": e.get("op", 100),
                "groupIds": [], "frameId": fid, "roundness": {"type": 3} if e.get("r") else None,
                "seed": seed, "version": 1, "versionNonce": seed * 7, "isDeleted": False,
                "boundElements": None, "updated": 1, "link": None, "locked": False}

    for a, b in frames:
        fid = f"e{a}"
        fe = ELS[a]
        fel = base(fe, "frame", a, None)
        fel.update(name=fe["name"], strokeColor="#bbbbbb", backgroundColor="transparent")
        for i in range(a + 1, b):
            e = ELS[i]
            if e["k"] == "rect":
                el = base(e, "rectangle", i, fid)
            elif e["k"] == "ellipse":
                el = base(e, "ellipse", i, fid)
            elif e["k"] == "line":
                xs, ys = [p[0] for p in e["pts"]], [p[1] for p in e["pts"]]
                el = base(dict(e, x=e["pts"][0][0], y=e["pts"][0][1], w=max(xs) - min(xs), h=max(ys) - min(ys)),
                          "arrow" if e["arrow"] else "line", i, fid)
                el.update(points=[[round(px - e["pts"][0][0], 2), round(py - e["pts"][0][1], 2)] for px, py in e["pts"]],
                          lastCommittedPoint=None, startBinding=None, endBinding=None, startArrowhead=None,
                          endArrowhead="arrow" if e["arrow"] else None, backgroundColor="transparent")
            else:
                el = base(e, "text", i, fid)
                el.update(strokeColor=e["color"], backgroundColor="transparent", text=e["s"], originalText=e["s"],
                          fontSize=e["size"], fontFamily=2, textAlign=e["align"], verticalAlign="top",
                          containerId=None, lineHeight=1.25, autoResize=True)
            out.append(el)
        out.append(fel)
    return {"type": "excalidraw", "version": 2, "source": "https://excalidraw.com", "elements": out,
            "appState": {"viewBackgroundColor": "#f1f3f5", "gridSize": None}, "files": {}}


def to_svg():
    W, H = 2 * FW + GAP, 4 * FH + 3 * GAP
    p = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -40 {W + 40} {H + 60}" width="{(W + 40) // 2}" '
         f'font-family="Helvetica, Arial, sans-serif"><rect x="-20" y="-40" width="{W + 40}" height="{H + 60}" fill="#e9ecef"/>']
    for e in ELS:
        dash = ' stroke-dasharray="5 4"' if e.get("dash") else ""
        op = f' opacity="{e["op"] / 100}"' if e.get("op", 100) != 100 else ""
        if e["k"] == "frame":
            p.append(f'<text x="{e["x"]}" y="{e["y"] - 12}" font-size="18" fill="#495057">{escape(e["name"])}</text>')
        elif e["k"] == "rect":
            fill = "none" if e["fill"] == "transparent" else e["fill"]
            stroke = "none" if e["stroke"] == "transparent" else e["stroke"]
            p.append(f'<rect x="{e["x"]:.1f}" y="{e["y"]:.1f}" width="{e["w"]:.1f}" height="{e["h"]:.1f}" rx="{5 if e["r"] else 0}" '
                     f'fill="{fill}" stroke="{stroke}" stroke-width="{e["sw"]}"{dash}{op}/>')
        elif e["k"] == "ellipse":
            p.append(f'<circle cx="{e["x"] + e["w"] / 2:.1f}" cy="{e["y"] + e["h"] / 2:.1f}" r="{e["w"] / 2:.1f}" fill="{e["fill"]}" stroke="{e["stroke"]}"/>')
        elif e["k"] == "line":
            pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in e["pts"])
            p.append(f'<polyline points="{pts}" fill="none" stroke="{e["stroke"]}" stroke-width="{e["sw"]}"{dash}/>')
            if e["arrow"]:
                (x1, y1), (x2, y2) = e["pts"][-2], e["pts"][-1]
                a = math.atan2(y2 - y1, x2 - x1)
                tri = [(x2, y2), (x2 - 10 * math.cos(a - .4), y2 - 10 * math.sin(a - .4)), (x2 - 10 * math.cos(a + .4), y2 - 10 * math.sin(a + .4))]
                p.append(f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in tri)}" fill="{e["stroke"]}"/>')
        else:
            anchor = {"left": "start", "center": "middle", "right": "end"}[e["align"]]
            x = e["x"] + {"left": 0, "center": e["w"] / 2, "right": e["w"]}[e["align"]]
            for li, l in enumerate(e["s"].split("\n")):
                p.append(f'<text x="{x:.1f}" y="{e["y"] + e["size"] * (1 + li * 1.25):.1f}" font-size="{e["size"]}" fill="{e["color"]}" text-anchor="{anchor}">{escape(l)}</text>')
    p.append("</svg>")
    return "\n".join(p)


OUT.mkdir(exist_ok=True)
(OUT / "ludoteca.excalidraw").write_text(json.dumps(to_excalidraw(), ensure_ascii=False))
(OUT / "ludoteca.svg").write_text(to_svg())
print(f"{len(ELS)} elements → {OUT / 'ludoteca.excalidraw'}")
