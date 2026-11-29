"""Gera a marca do Meu Banqueiro (anel dos 30% + nome) a partir de uma fonte só.

Saídas:
  src/components/marcaGeometria.ts  caminhos do anel e do nome (em curvas, não depende de fonte instalada)
  public/marca/*.svg                símbolo, logo horizontal claro/escuro e ícone do app

Uso: python3 scripts/gerar-marca.py caminho/para/Inter-SemiBold.ttf
(a Inter é livre: fonts.google.com/specimen/Inter)
"""
import pathlib
import sys

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTE = pathlib.Path(sys.argv[1])
NOME = "Meu Banqueiro"

# Cores da marca
VERDE = "#1C7A4B"        # fundo do ícone
VERDE_FUNDO = "#176A41"  # anel (70%) na versão clara
VERDE_MEDIO = "#45A574"  # anel (30%) na versão clara: 3:1 no branco
MENTA = "#A9DFC0"        # anel (30%) sobre o verde do ícone
VERDE_CLARO = "#3FAE73"  # anel (30%) na versão escura
TINTA = "#0F1A14"

# Anel: raio 31, traço 13 numa caixa de 100. 70% e 30% (com as pontas redondas e a mesma folga dos dois lados).
ANEL_70 = "M50 19A31 31 0 1 1 32.66 75.7"
ANEL_30 = "M21.26 61.61A31 31 0 0 1 32.66 24.3"
TRACO = 13

# Logo horizontal: anel de 54 px e o nome em 29 px, com 12 px entre eles (o desenho aprovado).
ALT = 54
TAM = 29
ESPACO_LETRAS = -0.02  # em
X_NOME = ALT + 12
BASE = 37.5            # linha de base do nome, centrando a altura das maiúsculas no anel


def nome_em_curvas() -> tuple[str, float]:
    dados = FONTE.read_bytes()
    face = hb.Face(dados)
    fonte_hb = hb.Font(face)
    buf = hb.Buffer()
    buf.add_str(NOME)
    buf.guess_segment_properties()
    hb.shape(fonte_hb, buf, {"kern": True, "liga": True})
    tt = TTFont(str(FONTE))
    upm = tt["head"].unitsPerEm
    glyphs = tt.getGlyphSet()
    ordem = tt.getGlyphOrder()
    s = TAM / upm
    extra = ESPACO_LETRAS * upm
    x = 0.0
    partes = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        nome = ordem[info.codepoint]
        caneta = SVGPathPen(glyphs)
        # fonte: y para cima; SVG: y para baixo
        glyphs[nome].draw(TransformPen(caneta, (s, 0, 0, -s, X_NOME + (x + pos.x_offset) * s, BASE - pos.y_offset * s)))
        d = caneta.getCommands()
        if d:
            partes.append(d)
        x += pos.x_advance + extra
    largura = (x - extra) * s
    return " ".join(partes), largura


def arred(d: str) -> str:
    out = []
    for tok in d.replace("M", " M ").replace("L", " L ").replace("Q", " Q ").replace("C", " C ").replace("Z", " Z ").split():
        try:
            out.append(f"{float(tok):.2f}".rstrip("0").rstrip("."))
        except ValueError:
            out.append(tok)
    return " ".join(out).replace(" M ", "M").replace(" L ", "L").replace(" Q ", "Q").replace(" C ", "C").replace(" Z", "Z")


d_nome, larg = nome_em_curvas()
d_nome = arred(d_nome)
fim = X_NOME + larg
# o anel fica de 6,75 a 47,25 (raio 16,74 + metade do traço)
vb = f"6 6 {fim + 2 - 6:.2f} 42"
escala = ALT / 100


def anel(c70: str, c30: str) -> str:
    return (
        f'<g transform="scale({escala})" fill="none" stroke-width="{TRACO}" stroke-linecap="round">'
        f'<path d="{ANEL_70}" stroke="{c70}"/><path d="{ANEL_30}" stroke="{c30}"/></g>'
    )


def svg(vbox: str, corpo: str, titulo: str) -> str:
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vbox}" role="img" aria-label="{titulo}">{corpo}</svg>\n'


pasta = RAIZ / "public" / "marca"
pasta.mkdir(parents=True, exist_ok=True)
(pasta / "logo-claro.svg").write_text(svg(vb, anel(VERDE_FUNDO, VERDE_MEDIO) + f'<path d="{d_nome}" fill="{TINTA}"/>', NOME))
(pasta / "logo-escuro.svg").write_text(svg(vb, anel("#FFFFFF", VERDE_CLARO) + f'<path d="{d_nome}" fill="#FFFFFF"/>', NOME))
(pasta / "logo-branco.svg").write_text(svg(vb, anel("#FFFFFF", MENTA) + f'<path d="{d_nome}" fill="#FFFFFF"/>', NOME))
simb = lambda c70, c30: f'<g fill="none" stroke-width="{TRACO}" stroke-linecap="round"><path d="{ANEL_70}" stroke="{c70}"/><path d="{ANEL_30}" stroke="{c30}"/></g>'
(pasta / "simbolo-claro.svg").write_text(svg("12 12 76 76", simb(VERDE_FUNDO, VERDE_MEDIO), NOME))
(pasta / "simbolo-escuro.svg").write_text(svg("12 12 76 76", simb("#FFFFFF", VERDE_CLARO), NOME))
(pasta / "icone.svg").write_text(svg("0 0 100 100", f'<rect width="100" height="100" rx="22.4" fill="{VERDE}"/>' + simb("#FFFFFF", MENTA), NOME))

(RAIZ / "src" / "components" / "marcaGeometria.ts").write_text(
    "// Gerado por scripts/gerar-marca.py. Não edite à mão.\n"
    f'export const ANEL_70 = "{ANEL_70}";\n'
    f'export const ANEL_30 = "{ANEL_30}";\n'
    f"export const TRACO = {TRACO};\n"
    "/** Logo horizontal: anel em escala 0,54 e o nome em curvas (Inter SemiBold). */\n"
    f'export const LOGO_VIEWBOX = "{vb}";\n'
    f"export const LOGO_ESCALA_ANEL = {escala};\n"
    f'export const NOME_EM_CURVAS = "{d_nome}";\n'
)
print("ok", vb, round(larg, 1), len(d_nome))
