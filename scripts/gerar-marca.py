"""A marca do Meu Banqueiro: "a vírgula com olhos" (aprovada em 21/12).

A vírgula separa os reais dos centavos, chama alguém ("Meu banqueiro, dá pra gastar?") e parece um balão de conversa.
Ela sai de três círculos (1 : 1,618 : 1) e fala só com os olhos: nunca tem boca.
No nome, a cabeça da vírgula tem a altura do "u" e o rabinho desce até onde desce a perna do "q".

Este roteiro faz tudo a partir de uma fonte só:
  src/components/marcaGeometria.ts            a vírgula, os olhos de cada humor e o nome em curvas (usados pelo app)
  public/favicon.svg e public/marca/{icone,simbolo*,logo-*}.svg
  scripts/icon.html                           o molde dos ícones PNG (depois: node scripts/gerar-icones.mjs)

Uso: pip install fonttools uharfbuzz brotli && python3 scripts/gerar-marca.py
(o nome é escrito em Geist, a letra do app, que já vem no node_modules)
"""
import io
import json
import math
import pathlib

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTE = RAIZ / "node_modules/@fontsource/geist-sans/files"
n = lambda v: f"{v:.2f}".rstrip("0").rstrip(".") or "0"

# ───────────── a vírgula (numa caixa de 100 x 100) ─────────────
CX, CY, R = 50, 42, 32  # a cabeça


def cruza(c1, r1, c2, r2):
    (x1, y1), (x2, y2) = c1, c2
    d = math.hypot(x2 - x1, y2 - y1)
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
    h = math.sqrt(r1 * r1 - a * a)
    xm, ym = x1 + a * (x2 - x1) / d, y1 + a * (y2 - y1) / d
    return [(xm + h * (y2 - y1) / d, ym - h * (x2 - x1) / d), (xm - h * (y2 - y1) / d, ym + h * (x2 - x1) / d)]


def rumo(c, p, r):
    d = math.hypot(p[0] - c[0], p[1] - c[1])
    return (c[0] + (p[0] - c[0]) * r / d, c[1] + (p[1] - c[1]) * r / d)


def virgula(k=1.618, dentro=((22, 62), 32), f1=2.5, f2=3):
    """cabeça + círculo de fora (1,618 vez a cabeça, encostado à direita) + círculo de dentro; f1 e f2 arredondam os cantos"""
    cab, fora, ri = (CX, CY), (CX + R - k * R, CY), dentro[1]
    c1 = max(cruza(cab, R + f1, dentro[0], ri - f1), key=lambda p: p[0])
    c2 = max(cruza(fora, k * R - f2, dentro[0], ri + f2), key=lambda p: p[1])
    a1, b1 = rumo(cab, c1, R), rumo(dentro[0], c1, ri)
    a2, b2 = rumo(dentro[0], c2, ri), rumo(fora, c2, k * R)
    p = lambda q: f"{n(q[0])} {n(q[1])}"
    return (
        f"M{p((CX + R, CY))}A{R} {R} 0 1 0 {p(a1)}A{n(f1)} {n(f1)} 0 0 1 {p(b1)}A{n(ri)} {n(ri)} 0 0 1 {p(a2)}"
        f"A{n(f2)} {n(f2)} 0 0 0 {p(b2)}A{n(k * R)} {n(k * R)} 0 0 0 {p((CX + R, CY))}Z"
    )


VIRGULA = virgula()
CAIXA = "16 8 68 86"  # a vírgula com uma folga pequena em volta


def pil(lado, h=17, w=8, y=CY, giro=0):
    return {"x": round(CX + lado * 8.5 - w / 2, 2), "y": round(y - h / 2, 2), "w": w, "h": h, "giro": giro}


HUMORES = {
    "feliz": {"olhos": [pil(-1), pil(1)]},
    "atento": {"olhos": [pil(-1, 21, 8.6), pil(1, 21, 8.6)]},
    "preocupado": {"olhos": [pil(-1, 13, 8, 45, -14), pil(1, 13, 8, 45, 14)]},
    "comemorando": {"arcos": [f"M{n(CX + s * 10.1 - 5.5)} 45Q{n(CX + s * 10.1)} 34 {n(CX + s * 10.1 + 5.5)} 45" for s in (-1, 1)]},
}
TRACO_OLHO = 5.6


# ───────────── o nome em curvas ─────────────
def nome(peso, texto="meu banqueiro", aperto=-28):
    f = TTFont(str(FONTE / f"geist-sans-latin-{peso}-normal.woff2"))
    f.flavor = None
    b = io.BytesIO()
    f.save(b)
    fonte, buf = hb.Font(hb.Face(b.getvalue())), hb.Buffer()
    buf.add_str(texto)
    buf.guess_segment_properties()
    hb.shape(fonte, buf, {"kern": True, "liga": False})
    gs, ordem, x = f.getGlyphSet(), f.getGlyphOrder(), 0
    pen, caixa = SVGPathPen(gs, ntos=lambda v: str(round(v))), BoundsPen(gs)
    for i, p in zip(buf.glyph_infos, buf.glyph_positions):
        t = (1, 0, 0, -1, x + p.x_offset, 0)
        gs[ordem[i.codepoint]].draw(TransformPen(pen, t))
        gs[ordem[i.codepoint]].draw(TransformPen(caixa, t))
        x += p.x_advance + aperto
    return pen.getCommands(), caixa.bounds


ALTURA_X, VAO = 530, 84  # a cabeça da vírgula tem a altura do "u"; o vão entre o "o" e ela
K = ALTURA_X / (2 * R)


def logo(peso):
    d, (x0, y0, x1, _) = nome(peso)
    vx = x1 + VAO
    return {
        "nome": d,
        "vb": f"{round(x0)} {round(y0)} {round(vx + ALTURA_X - x0)} {round(150 - y0)}",
        "virgula": f"translate({n(vx - (CX - R) * K)} {n(-(CY + R) * K)}) scale({K:.5f})",
    }


FINO, NORMAL = logo(300), logo(400)

# ───────────── o que o app usa ─────────────
js = lambda o: json.dumps(o, ensure_ascii=False, separators=(", ", ": "))
(RAIZ / "src/components/marcaGeometria.ts").write_text(
    "// Gerado por scripts/gerar-marca.py. Não edite à mão.\n"
    "// A marca do Meu Banqueiro: a vírgula com olhos, numa caixa de 100 x 100, e o nome em curvas (Geist).\n"
    'export type Humor = "feliz" | "atento" | "preocupado" | "comemorando";\n'
    "export type Olho = { x: number; y: number; w: number; h: number; giro: number };\n"
    "/** Olhos de pé (pílulas) ou fechadinhos de alegria (dois arcos, em traço). Nunca tem boca. */\n"
    "export type Olhar = { olhos?: Olho[]; arcos?: string[] };\n"
    f"export const VIRGULA = {js(VIRGULA)};\n"
    "/** A caixa justa da vírgula (mais alta que larga). */\n"
    f"export const VIRGULA_CAIXA = {js(CAIXA)};\n"
    f"export const TRACO_OLHO = {TRACO_OLHO};\n"
    "export const OLHAR: Record<Humor, Olhar> = {\n" + "".join(f"  {k}: {js(v)},\n" for k, v in HUMORES.items()) + "};\n"
    "/** O nome com a vírgula no fim: fino (títulos grandes) e normal (tamanhos pequenos, em que a letra fina some). */\n"
    "export const LOGO: Record<\"fino\" | \"normal\", { nome: string; vb: string; virgula: string }> = {\n"
    f"  fino: {js(FINO)},\n  normal: {js(NORMAL)},\n}};\n"
)

# ───────────── os arquivos de imagem ─────────────
NOITE, BRANCO = "#0A0B0D", "#FFFFFF"
AURORA = (
    '<linearGradient id="mb-au" gradientUnits="userSpaceOnUse" x1="24" y1="10" x2="70" y2="96">'
    '<stop offset="0" stop-color="#A6F5E4"/><stop offset="0.42" stop-color="#3CCFB8"/><stop offset="1" stop-color="#2C78CF"/></linearGradient>'
)
BRILHOS = (
    '<radialGradient id="mb-b1" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="72"><stop offset="0" stop-color="#10807F" stop-opacity="0.85"/><stop offset="1" stop-color="#10807F" stop-opacity="0"/></radialGradient>'
    '<radialGradient id="mb-b2" gradientUnits="userSpaceOnUse" cx="98" cy="0" r="72"><stop offset="0" stop-color="#1B6CB8" stop-opacity="0.75"/><stop offset="1" stop-color="#1B6CB8" stop-opacity="0"/></radialGradient>'
)
olhos = lambda cor: "".join(f'<rect x="{n(o["x"])}" y="{n(o["y"])}" width="{o["w"]}" height="{o["h"]}" rx="{n(o["w"] / 2)}" fill="{cor}"/>' for o in HUMORES["feliz"]["olhos"])
simbolo = lambda corpo, olho: f'<path d="{VIRGULA}" fill="{corpo}"/>{olhos(olho)}'
svg = lambda vb, dentro: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" role="img" aria-label="Meu Banqueiro">{dentro}</svg>\n'
fundo = lambda r: "".join(f'<rect width="100" height="100" rx="{r}" fill="{c}"/>' for c in (NOITE, "url(#mb-b1)", "url(#mb-b2)"))
NO_ICONE = "translate(50.6 51.5) scale({s}) translate(-50 -51)"  # o rabinho pesa para a direita e para baixo: o centro é o do olho
icone = lambda r: f"<defs>{AURORA}{BRILHOS}</defs>{fundo(r)}<g transform=\"{NO_ICONE.format(s=0.76)}\">{simbolo('url(#mb-au)', NOITE)}</g>"
lockup = lambda l, tinta, corpo, olho: f"<defs>{AURORA}</defs><path d=\"{l['nome']}\" fill=\"{tinta}\"/><g transform=\"{l['virgula']}\">{simbolo(corpo, olho)}</g>"

marca = RAIZ / "public/marca"
(RAIZ / "public/favicon.svg").write_text(svg("0 0 100 100", icone(22.4)).strip())
(marca / "icone.svg").write_text(svg("0 0 100 100", icone(22.4)))
(marca / "simbolo.svg").write_text(svg(CAIXA, f"<defs>{AURORA}</defs>" + simbolo("url(#mb-au)", NOITE)))
(marca / "simbolo-preto.svg").write_text(svg(CAIXA, simbolo(NOITE, BRANCO)))
(marca / "simbolo-branco.svg").write_text(svg(CAIXA, simbolo(BRANCO, NOITE)))
(marca / "logo-claro.svg").write_text(svg(NORMAL["vb"], lockup(NORMAL, NOITE, "url(#mb-au)", BRANCO)))
(marca / "logo-escuro.svg").write_text(svg(NORMAL["vb"], lockup(NORMAL, BRANCO, "url(#mb-au)", NOITE)))
(marca / "logo-branco.svg").write_text(svg(NORMAL["vb"], lockup(NORMAL, BRANCO, BRANCO, NOITE)))

# o molde dos ícones PNG: __S__ é o tamanho da vírgula, __R__ o canto; "aviso" é só a silhueta branca com os olhos vazados
(RAIZ / "scripts/icon.html").write_text(
    f"""<!doctype html><html><body style="margin:0;background:transparent">
<!-- Ícone do Meu Banqueiro: a vírgula com olhos (gerado por scripts/gerar-marca.py; os PNG saem de scripts/gerar-icones.mjs). -->
<svg id="s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">
  <defs>{AURORA}{BRILHOS}<mask id="mb-furo"><rect width="100" height="100" fill="#fff"/>{olhos("#000")}</mask></defs>
  <g data-so="icone">{fundo("__R__")}<g transform="{NO_ICONE.format(s="__S__")}">{simbolo("url(#mb-au)", NOITE)}</g></g>
  <g data-so="aviso"><g transform="{NO_ICONE.format(s="__S__")}"><path d="{VIRGULA}" fill="#fff" mask="url(#mb-furo)"/></g></g>
</svg></body></html>
"""
)
print("marca gerada:", FINO["vb"], "|", NORMAL["vb"], "| nome", len(FINO["nome"]), len(NORMAL["nome"]))
