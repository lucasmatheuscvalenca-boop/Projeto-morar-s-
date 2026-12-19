"""Gera o nome do Meu Banqueiro em curvas (para o logo) a partir da fonte.

Saída:
  src/components/marcaGeometria.ts  o nome em curvas (não depende de fonte instalada) e a caixa do logo horizontal

O rosto (o anel que sorri), os SVG de public/marca e o molde dos ícones saem de scripts/gerar-rosto.mjs:
rode-o depois deste.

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

# Logo horizontal: rosto de 54 px e o nome em 29 px, com 12 px entre eles (o desenho aprovado).
ALT = 54
TAM = 29
ESPACO_LETRAS = -0.02  # em
X_NOME = ALT + 12
BASE = 37.5            # linha de base do nome, centrando a altura das maiúsculas no rosto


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
# o rosto fica de 7 a 47 (raio 32 + metade do traço, na escala do logo)
vb = f"6 6 {fim + 2 - 6:.2f} 42"
escala = ALT / 100


(RAIZ / "src" / "components" / "marcaGeometria.ts").write_text(
    "// Gerado por scripts/gerar-marca.py. Não edite à mão.\n"
    "/** Logo horizontal: o rosto em escala 0,54 e o nome em curvas (Inter SemiBold). */\n"
    f'export const LOGO_VIEWBOX = "{vb}";\n'
    f"export const LOGO_ESCALA_ANEL = {escala};\n"
    f'export const NOME_EM_CURVAS = "{d_nome}";\n'
)
print("ok", vb, round(larg, 1), len(d_nome))
