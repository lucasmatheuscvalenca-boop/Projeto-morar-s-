// Roda dentro da página (page.evaluate). Procura defeitos de desenho que a vista pega e o resto da auditoria não:
//  - SOBREPOSTO: dois textos de lugares diferentes um em cima do outro (ou o número do gráfico em cima de outro número)
//  - ENCOSTADO: dois textos de blocos diferentes colados na mesma linha (menos de 3 px entre eles)
//  - BARRA: número do gráfico em cima de uma barra
//  - BORDA: texto a menos de 4 px de uma linha de borda de uma caixa em volta dele
//  - TELA: texto passando da borda da tela (a página não rola para o lado: o resto some)
//  - SAI: texto passando para fora da caixa (com fundo ou borda) em que ele está
//  - QUEBRA: rótulo curto (até 3 palavras) quebrado em duas linhas
//  - CORTADO: texto cortado sem reticências (escondido pela caixa)
//  - RETICENCIAS: cortado com "…" sobrando quase nada, ou sem o fim de um valor ou data
//  - VAZA: o fundo de trás da linha que desliza (o "Apagar" vermelho) aparecendo com a linha parada
//  - SOZINHA: a última linha de um bloco ficou com um pedaço de 1 ou 2 letras (o "8" de "dia 8" descendo sozinho)
//  - PALAVRA: a última linha de um texto de 3 palavras ou mais ficou com uma palavra só (o "dia ›" do convite, 19/12)
//  - CODIGO: pedaço de código aparecendo na tela ("cai na\u00a0conta", "undefined", "NaN", "[object Object]", 20/12)
//  - SEPARADO: "R$" no fim de uma linha e o número na outra (22/12)
// Devolve uma lista de achados { tipo, a, b?, detalhe }.
module.exports = function colisoes(seletorRaiz) {
  const achados = [];
  const sy = window.scrollY, sx = window.scrollX;
  const onde = (...rs) => { const l = Math.min(...rs.map((r) => r.l)), t = Math.min(...rs.map((r) => r.t)), r2 = Math.max(...rs.map((r) => r.r)), b = Math.max(...rs.map((r) => r.b)); return { x: l + sx, y: t + sy, w: r2 - l, h: b - t }; };
  const R = (q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom });
  // a largura que a pessoa vê. No celular, quando algo passa da largura, o innerWidth cresce junto (o navegador afasta
  // a tela para caber) e esconderia o defeito: a largura da página (clientWidth) continua a do aparelho
  const W = document.documentElement.clientWidth || window.innerWidth;
  // dá para medir só dentro de uma parte (uma folha aberta: colisoes('dialog[open]'))
  const raiz = (seletorRaiz && document.querySelector(seletorRaiz)) || document.body;
  const vis = (el) => {
    // o "Apagar" atrás da linha que desliza só aparece com a linha deslizada (se a cor de trás vaza, quem acusa é o VAZA)
    const sa = el.closest && el.closest('.swipe-acao');
    if (sa) { const f = sa.parentElement && sa.parentElement.querySelector(':scope > .swipe-frente'); if (f && !f.style.transform) return false; }
    // dentro de um <details> fechado (fora do <summary>) nada aparece, mas o navegador ainda devolve as caixas
    for (let d = el.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) {
      const sum = d.querySelector(':scope > summary');
      if (!sum || !sum.contains(el)) return false;
    }
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (cs.clipPath && cs.clipPath !== 'none' && /inset\(50%|circle\(0/.test(cs.clipPath)) return false;
      if (cs.clip && cs.clip !== 'auto') return false;
    }
    return true;
  };
  const fixo = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return e; } return null; };
  const blocoDe = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const d = getComputedStyle(e).display; if (!/^inline($|-block)|^contents/.test(d) || e.tagName === 'svg') return e; } return document.body; };
  // a área visível: o retângulo cortado pelas caixas com overflow escondido acima dele
  // so=true: só as caixas que escondem de vez (overflow hidden/clip); a que rola (auto/scroll) mostra o resto ao rolar
  const cortes = (el, so) => {
    let r = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
    // a folha aberta (dialog) fica por cima de tudo: as caixas em volta dela no código não cortam o que está dentro
    // dentro de um carrossel (rola para o lado), a caixa escondida em volta dele não corta: a pessoa arrasta e vê
    let rolaX = false;
    for (let e = el, parar = false; e && e !== document.documentElement && !parar; parar = e.tagName === 'DIALOG', e = e.parentElement) {
      const cs = getComputedStyle(e);
      const ox = so ? /hidden|clip/.test(cs.overflowX) : cs.overflowX !== 'visible', oy = so ? /hidden|clip/.test(cs.overflowY) : cs.overflowY !== 'visible';
      if (ox || oy) {
        const q = e.getBoundingClientRect();
        if (ox && !rolaX) { r.l = Math.max(r.l, q.left); r.r = Math.min(r.r, q.right); }
        if (oy) { r.t = Math.max(r.t, q.top); r.b = Math.min(r.b, q.bottom); }
      }
      if (so && /auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1) rolaX = true;
    }
    return r;
  };
  const corta = (q, c) => ({ l: Math.max(q.left, c.l), t: Math.max(q.top, c.t), r: Math.min(q.right, c.r), b: Math.min(q.bottom, c.b) });
  const nome = (el) => {
    const t = (el.getAttribute && (el.getAttribute('class') || '')).toString().split(' ').filter(Boolean).slice(0, 2).join('.');
    return `${el.tagName.toLowerCase()}${t ? '.' + t : ''}`;
  };
  const caixas = [];
  // 1) textos do HTML (cada nó de texto, linha por linha)
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() && n.parentElement && !n.parentElement.closest('svg, script, style, noscript, title, option, template') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const rng = document.createRange();
  let n;
  const cacheVis = new Map();
  const blocosVistos = new Set();
  while ((n = it.nextNode())) {
    const el = n.parentElement;
    let v = cacheVis.get(el); if (v === undefined) { v = vis(el); cacheVis.set(el, v); }
    if (!v) continue;
    // mede só o texto, sem os espaços das pontas (o espaço antes de um botão não é "encostar")
    { const tx = n.textContent; const ini = tx.length - tx.trimStart().length; const fim = tx.trimEnd().length;
      rng.setStart(n, ini); rng.setEnd(n, Math.max(ini, fim)); }
    const rs = [...rng.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5);
    if (!rs.length) continue;
    const c = cortes(el);
    const txt = n.textContent.trim().replace(/\s+/g, ' ');
    const cs = getComputedStyle(el);
    // QUEBRA: rótulo curto que ocupou duas linhas
    const linhas = new Set(rs.map((q) => Math.round(q.top)));
    const palavras = txt.split(' ').length;
    const doBloco = (blocoDe(el).textContent || '').trim().replace(/\s+/g, ' ');
    if (linhas.size > 1 && palavras <= 3 && txt.length <= 22 && doBloco.length <= 24 && cs.whiteSpace !== 'pre-line' && !el.closest('p, li > p, .cf-fins, dialog, textarea')) achados.push({ tipo: 'QUEBRA', a: `${nome(el)} "${txt}"`, detalhe: `${linhas.size} linhas`, onde: onde(...rs.map(R)) });
    // SOZINHA: a última linha do bloco ficou com um pedaço de 1 ou 2 letras (ex.: o "8" de "dia 8" descendo sozinho).
    // Mede a linha inteira do bloco (todos os pedaços de texto dela), não só este pedaço.
    if (!el.closest('textarea')) {
      const bl = blocoDe(el);
      const tw = document.createTreeWalker(bl, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
      const nos = []; let t; while ((t = tw.nextNode())) nos.push(t);
      if (nos[nos.length - 1] === n && (bl.textContent || '').trim().length > 3) {
        const r2 = document.createRange(); const todos = [];
        for (const t2 of nos) {
          const tx = t2.textContent; const a = tx.length - tx.trimStart().length; const b = tx.trimEnd().length;
          r2.setStart(t2, a); r2.setEnd(t2, Math.max(a, b));
          for (const q of r2.getClientRects()) if (q.width > 0.5 && q.height > 0.5) todos.push(q);
        }
        const fs = parseFloat(cs.fontSize) || 14;
        const ultBase = Math.max(...todos.map((q) => q.bottom));
        const naUltima = todos.filter((q) => q.bottom > ultBase - fs * 0.6);
        const tops = new Set(todos.map((q) => Math.round(q.bottom / (fs * 0.6))));
        const w = naUltima.reduce((x, q) => x + q.width, 0);
        if (tops.size > 1 && todos.length > naUltima.length && w < fs * 1.4 && !el.closest('dialog')) achados.push({ tipo: 'SOZINHA', a: `${nome(el)} "${(bl.textContent || '').trim().slice(0, 40)}"`, detalhe: `a última linha ficou só com ${Math.round(w)}px de texto`, onde: onde(...naUltima.map(R)) });
      }
    }
    // PALAVRA: um texto de 4 palavras ou mais com uma palavra só na última linha (o "dia ›" do convite, 19/12).
    // Mede cada bloco uma vez, só com o texto dele (um bloco de dentro, como o "30%" embaixo do rótulo, é outra linha
    // de propósito). Símbolos ("›") não contam como palavra; quebra de propósito (<br>, texto em linhas) não entra.
    // Rótulo de 3 palavras quebrado fica com o QUEBRA (aviso): ali não tem jeito melhor de quebrar.
    if (!el.closest('textarea')) {
      const bl = blocoDe(el);
      if (!blocosVistos.has(bl)) {
        blocosVistos.add(bl);
        const real = (x) => /[\p{L}\p{N}]/u.test(x);
        const tw2 = document.createTreeWalker(bl, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.textContent.trim() && t.parentElement && blocoDe(t.parentElement) === bl && !t.parentElement.closest('svg') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
        const nosB = []; let t3; while ((t3 = tw2.nextNode())) nosB.push(t3);
        const so = nosB.map((x) => x.textContent).join('');
        const total = so.split(/\s+/).filter(real).length;
        if (total >= 4 && !bl.querySelector('br') && !/^pre/.test(getComputedStyle(bl).whiteSpace)) {
          const r3 = document.createRange();
          const pal = [];
          for (let i = nosB.length - 1; i >= 0 && pal.length < 8; i--) {
            const ms = [...nosB[i].textContent.matchAll(/\S+/g)];
            for (let j = ms.length - 1; j >= 0 && pal.length < 8; j--) if (real(ms[j][0])) pal.push({ no: nosB[i], a: ms[j].index, b: ms[j].index + ms[j][0].length, s: ms[j][0] });
          }
          const caixasDe = (x) => { r3.setStart(x.no, x.a); r3.setEnd(x.no, x.b); return [...r3.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5); };
          if (pal.length >= 2 && vis(pal[0].no.parentElement)) {
            const q0 = caixasDe(pal[0]), q1 = caixasDe(pal[1]);
            const fs2 = parseFloat(getComputedStyle(pal[0].no.parentElement).fontSize) || 14;
            // a outra palavra está numa linha de cima (e não é a mesma linha com outra altura de letra)
            if (q0.length && q1.length && q1[q1.length - 1].bottom < q0[0].top + fs2 * 0.4) achados.push({ tipo: 'PALAVRA', a: `${nome(bl)} "${so.trim().replace(/\s+/g, ' ').slice(-50)}"`, detalhe: `"${pal[0].s}" sozinha na última linha`, onde: onde(...q0.map(R)) });
          }
        }
      }
    }
    // SEPARADO: "R$" numa linha e o número na outra (regra do Lucas; 22/12, no site e nos balões)
    for (const k of n.textContent.matchAll(/R\$\s\d/g)) {
      const r4 = document.createRange(); r4.setStart(n, k.index); r4.setEnd(n, k.index + 2); const a4 = r4.getBoundingClientRect();
      r4.setStart(n, k.index + 3); r4.setEnd(n, k.index + 4); const b4 = r4.getBoundingClientRect();
      if (a4.width && b4.width && b4.top > a4.bottom - 2) { achados.push({ tipo: 'SEPARADO', a: `${nome(el)} "${n.textContent.slice(Math.max(0, k.index - 20), k.index + 14).trim()}"`, detalhe: 'R$ numa linha e o número na outra', onde: onde(R(a4), R(b4)) }); break; }
    }
    // CORTADO: texto que passa da caixa e é escondido sem reticências (perde o fim do número)
    const larg = Math.max(...rs.map((q) => q.right)), ini = Math.min(...rs.map((q) => q.left));
    const cs2 = cortes(el, true);
    if ((larg > cs2.r + 1.5 || ini < cs2.l - 1.5) && cs.textOverflow !== 'ellipsis' && /[\d\p{L}]/u.test(txt) && parseFloat(cs.fontSize) > 0) {
      let pai = el; while (pai && getComputedStyle(pai).textOverflow !== 'ellipsis' && pai !== document.body) pai = pai.parentElement;
      if (!pai || pai === document.body) achados.push({ tipo: 'CORTADO', a: `${nome(el)} "${txt.slice(0, 30)}"`, detalhe: `passa ${Math.round(Math.max(larg - cs2.r, cs2.l - ini))}px`, onde: onde(...rs.map(R)) });
    }
    // RETICENCIAS: o texto termina em "…" e o que sobrou não diz nada ("i…" no lugar de "iPhone"), ou some o fim de um
    // valor, porcentagem ou data (26/12, Ajustes no Android pequeno). Nome comprido com o fim em "…" continua valendo.
    // Nos quadradinhos do calendário (.agm-nomes) o corte é aceito: tocar no dia mostra o nome inteiro ao lado.
    const ret = (() => { let x = el; while (x && x !== document.body && getComputedStyle(x).textOverflow !== 'ellipsis') x = x.parentElement; return x === document.body ? null : x; })();
    if (ret && !ret.closest('.agm-nomes') && ret.clientWidth > 0 && ret.scrollWidth > ret.clientWidth + 1 && !achados.some((x) => x.tipo === 'RETICENCIAS' && x.no === ret)) {
      const tudo = ret.textContent.trim().replace(/\s+/g, ' ');
      if (ret.clientWidth < ret.scrollWidth * 0.6 || /(?:R\$\s?[\d.,]+|\d%|\d\/\d+)$/.test(tudo)) {
        achados.push({ tipo: 'RETICENCIAS', a: `${nome(ret)} "${tudo.slice(0, 40)}"`, detalhe: `cabem ${ret.clientWidth} de ${ret.scrollWidth}px`, onde: onde(R(ret.getBoundingClientRect())) });
        Object.defineProperty(achados[achados.length - 1], 'no', { value: ret, enumerable: false });
      }
    }
    // TELA: texto passando da borda da tela. A página não rola para o lado, então o resto some (o código do boleto
    // numa linha só, 18/12). Num carrossel (caixa que rola ou corta) o texto fica dentro dela e não conta.
    // O app esconde o que passa da largura da página (overflow na página toda): isso não segura o texto, só some com ele.
    if ((larg > W + 1 && ini < W - 1) || (ini < -1 && larg > 1)) {
      let dir = larg > W + 1 && ini < W - 1, esq = ini < -1 && larg > 1;
      for (let e = el, parar = false; e && e !== document.body && (dir || esq) && !parar; parar = e.tagName === 'DIALOG', e = e.parentElement) {
        const ox = getComputedStyle(e).overflowX;
        if (ox === 'visible') continue;
        if (/auto|scroll/.test(ox)) { dir = esq = false; break; }
        const q = e.getBoundingClientRect();
        if (q.right < W - 1) dir = false; // corta antes da borda da tela: aí é o CORTADO
        if (q.left > 1) esq = false;
      }
      const passaDir = dir, passaEsq = esq;
      if (passaDir || passaEsq) achados.push({ tipo: 'TELA', a: `${nome(el)} "${txt.slice(0, 30)}"`, detalhe: `passa ${Math.round(passaDir ? larg - W : -ini)}px da borda da tela`, onde: onde(...rs.map(R)) });
    }
    for (const q of rs) {
      const r = corta(q, c);
      if (r.r - r.l < 1 || r.b - r.t < 1) continue;
      caixas.push({ r, el, no: n, txt, fixo: fixo(el), bloco: blocoDe(el), svg: false });
    }
  }
  // 2) números e textos dos gráficos (SVG)
  raiz.querySelectorAll('svg text').forEach((t) => {
    if (!vis(t) || !t.textContent.trim()) return;
    const q = t.getBoundingClientRect(); if (q.width < 0.5) return;
    caixas.push({ r: { l: q.left, t: q.top, r: q.right, b: q.bottom }, el: t, no: t, txt: t.textContent.trim(), fixo: fixo(t), bloco: t.closest('svg'), svg: true });
    // BARRA: número em cima de uma barra do mesmo gráfico (retângulos com cor)
    const svg = t.closest('svg');
    // a caixa do SVG inclui o espaço da fonte acima e abaixo do algarismo: aperta 22% em cima e 8% embaixo
    const h = q.bottom - q.top, tq = { l: q.left + 0.5, r: q.right - 0.5, t: q.top + h * 0.22, b: q.bottom - h * 0.08 };
    svg.querySelectorAll('rect, path, circle').forEach((f) => {
      const cs = getComputedStyle(f);
      if (cs.fill === 'none' || cs.fill === 'transparent' || /rgba\(.*,\s*0\)$/.test(cs.fill) || Number(cs.fillOpacity) === 0 || Number(cs.opacity) === 0) return;
      if (f.tagName !== 'rect') return;
      // faixa de fundo bem clarinha (ex.: os dias no vermelho do saldo) não é barra: o texto em cima continua legível
      if (Number(cs.opacity) * Number(cs.fillOpacity || 1) < 0.2) return;
      const b = f.getBoundingClientRect(); if (b.width < 1 || b.height < 1) return;
      const iw = Math.min(tq.r, b.right) - Math.max(tq.l, b.left), ih = Math.min(tq.b, b.bottom) - Math.max(tq.t, b.top);
      if (iw > 1 && ih > 1) achados.push({ tipo: 'BARRA', a: `"${t.textContent.trim()}"`, detalhe: `em cima de uma barra (${Math.round(iw)}x${Math.round(ih)}px)`, onde: onde(R(q), R(b)) });
    });
  });
  // 3) pares: sobreposto ou encostado
  const ja = new Set();
  for (let i = 0; i < caixas.length; i++) {
    const A = caixas[i];
    for (let j = i + 1; j < caixas.length; j++) {
      const B = caixas[j];
      if (A.no === B.no) continue;
      if (A.fixo !== B.fixo) continue; // a barra de baixo passando por cima do conteúdo rolado não conta
      const iw = Math.min(A.r.r, B.r.r) - Math.max(A.r.l, B.r.l);
      const ih = Math.min(A.r.b, B.r.b) - Math.max(A.r.t, B.r.t);
      const hA = A.r.b - A.r.t, hB = B.r.b - B.r.t;
      // a caixa da linha inclui o espaço da fonte: só conta quando entram mais de 30% da altura do menor
      if (iw > 1.5 && ih > Math.min(hA, hB) * 0.3) {
        const k = `S${A.txt}|${B.txt}`; if (ja.has(k)) continue; ja.add(k);
        achados.push({ tipo: 'SOBREPOSTO', a: `${nome(A.el)} "${A.txt.slice(0, 24)}"`, b: `${nome(B.el)} "${B.txt.slice(0, 24)}"`, detalhe: `${Math.round(iw)}x${Math.round(ih)}px`, onde: onde(A.r, B.r) });
        continue;
      }
      // encostado: mesma linha, blocos diferentes, menos de 3 px entre os dois (e pelo menos um é número)
      if (ih > Math.min(hA, hB) * 0.6 && A.bloco !== B.bloco && (/\d/.test(A.txt) || /\d/.test(B.txt))) {
        const vao = Math.max(A.r.l, B.r.l) - Math.min(A.r.r, B.r.r);
        if (vao >= -1.5 && vao < 3) {
          const k = `E${A.txt}|${B.txt}`; if (ja.has(k)) continue; ja.add(k);
          achados.push({ tipo: 'ENCOSTADO', a: `${nome(A.el)} "${A.txt.slice(0, 24)}"`, b: `${nome(B.el)} "${B.txt.slice(0, 24)}"`, detalhe: `${vao.toFixed(1)}px`, onde: onde(A.r, B.r) });
        }
      }
    }
  }
  // 4) texto colado numa linha de borda, ou saindo da caixa
  const bordas = new Map();
  const bordaDe = (e) => {
    if (bordas.has(e)) return bordas.get(e);
    const cs = getComputedStyle(e);
    const lado = (w, s, c) => parseFloat(w) > 0 && s !== 'none' && s !== 'hidden' && !/rgba\(.*,\s*0\)$|transparent/.test(c);
    const b = { t: lado(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor), r: lado(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor), b: lado(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor), l: lado(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor) };
    const fundo = !/rgba\(.*,\s*0\)$|transparent/.test(cs.backgroundColor);
    const v = { ...b, algum: b.t || b.r || b.b || b.l, fundo, raio: parseFloat(cs.borderTopLeftRadius) || 0, q: e.getBoundingClientRect(), bw: { t: parseFloat(cs.borderTopWidth), r: parseFloat(cs.borderRightWidth), b: parseFloat(cs.borderBottomWidth), l: parseFloat(cs.borderLeftWidth) } };
    bordas.set(e, v); return v;
  };
  const vistos = new Set();
  for (const A of caixas) {
    if (A.svg) continue;
    // a folha (dialog) fica por cima de tudo: as caixas em volta dela no código não estão em volta dela na tela
    for (let e = A.el, parar = false; e && e !== document.body && !parar; parar = e.tagName === 'DIALOG', e = e.parentElement) {
      const b = bordaDe(e);
      if (!b.algum && !b.fundo) continue;
      const q = b.q;
      // só as caixas de verdade (não a página inteira nem um campo de texto)
      if (q.width >= W - 2 && !b.algum) continue;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) break;
      const d = { l: A.r.l - (q.left + b.bw.l), r: (q.right - b.bw.r) - A.r.r, t: A.r.t - (q.top + b.bw.t), b: (q.bottom - b.bw.b) - A.r.b };
      const dentroV = A.r.b > q.top + 2 && A.r.t < q.bottom - 2, dentroH = A.r.r > q.left + 2 && A.r.l < q.right - 2;
      const perto = [];
      // linhas de cima e de baixo: a caixa da linha de texto já tem respiro da fonte, então 0 px ainda não encosta
      if (b.l && dentroV && d.l < 4) perto.push(`esquerda ${d.l.toFixed(1)}px`);
      if (b.r && dentroV && d.r < 4) perto.push(`direita ${d.r.toFixed(1)}px`);
      if (b.t && dentroH && d.t < 0) perto.push(`em cima ${d.t.toFixed(1)}px`);
      if (b.b && dentroH && d.b < 0) perto.push(`embaixo ${d.b.toFixed(1)}px`);
      // botões e chips pequenos têm a borda colada de propósito (o próprio botão): só caixas maiores que uma linha
      const caixaGrande = q.height > (A.r.b - A.r.t) * 1.9 || q.width > 160;
      if (perto.length && caixaGrande) {
        const k = `B${nome(e)}|${A.txt}`; if (!vistos.has(k)) { vistos.add(k); achados.push({ tipo: 'BORDA', a: `${nome(A.el)} "${A.txt.slice(0, 24)}"`, b: nome(e), detalhe: perto.join(', '), onde: onde(A.r, R(q)) }); }
      }
      const sai = Math.max(-d.l, -d.r);
      if (sai > 1.5 && (b.algum || b.fundo) && caixaGrande && getComputedStyle(e).overflowX === 'visible') {
        const k = `O${nome(e)}|${A.txt}`; if (!vistos.has(k)) { vistos.add(k); achados.push({ tipo: 'SAI', a: `${nome(A.el)} "${A.txt.slice(0, 24)}"`, b: nome(e), detalhe: `${sai.toFixed(1)}px para fora`, onde: onde(A.r, R(q)) }); }
      }
      break; // só a caixa mais próxima
    }
  }
  // 5) VAZA: a ação de trás da linha que desliza (o "Apagar" vermelho) aparecendo por fora da linha parada (18/12)
  raiz.querySelectorAll('.swipe-row').forEach((row) => {
    const a = row.querySelector(':scope > .swipe-acao'), f = row.querySelector(':scope > .swipe-frente');
    if (!a || !f || f.style.transform || !vis(row)) return;
    const qa = a.getBoundingClientRect(), qf = f.getBoundingClientRect();
    if (qa.height < 1 || qa.width < 1) return;
    const sobra = Math.max(qf.top - qa.top, qa.bottom - qf.bottom);
    if (sobra > 0.5) achados.push({ tipo: 'VAZA', a: `${nome(row)} "${(f.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`, detalhe: `o fundo de trás aparece ${sobra.toFixed(1)}px`, onde: onde(R(qa), R(qf)) });
  });
  // 6) CODIGO: texto que deveria ter virado espaço, número ou nome e apareceu cru para a pessoa (20/12: o "\u00a0"
  //    escrito direto no meio do texto da tela, onde ele não vira espaço)
  const cru = /\\u[0-9a-fA-F]{4}|\bundefined\b|\bNaN\b|\[object Object\]/;
  const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const jaCru = new Set();
  for (let n = andar.nextNode(); n; n = andar.nextNode()) {
    const t = n.nodeValue || '';
    const m = t.match(cru);
    const el = n.parentElement;
    if (!m || !el || el.closest('script, style, noscript, textarea, code, pre') || !vis(el)) continue;
    const k = `${nome(el)}|${m[0]}`;
    if (jaCru.has(k)) continue;
    jaCru.add(k);
    achados.push({ tipo: 'CODIGO', a: `${nome(el)} "${t.trim().slice(0, 40)}"`, detalhe: `"${m[0]}" aparecendo na tela`, onde: onde(R(el.getBoundingClientRect())) });
  }
  return achados;
};
