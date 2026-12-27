// O site do Meu Banqueiro: o que vê quem ainda não tem conta. É ele quem fala, na primeira pessoa.
// O desenho é "O banqueiro responde" (escolhido pelo Lucas em 26/12). Todos os números e conversas são inventados.
// Cada parte responde a uma dúvida, na ordem em que ela aparece: o que é, como funciona, de onde sai o número,
// se é seguro, o que mais faz, como é o app, quanto custa e como começa.
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Marca";
import { OLHAR, VIRGULA, VIRGULA_CAIXA } from "@/components/marcaGeometria";
import { precoTexto, vitrine } from "@/lib/vitrine";
import { EXEMPLO } from "./exemplo";
import { Movimento } from "./Movimento";
import { Oferta } from "./Oferta";
import "../site.css";
import { CENTAVOS, CIFRA, REAIS } from "./algarismos";
import "./conheca.css";

const DESCRICAO = "Sou o seu banqueiro no WhatsApp. Me conta o que gastou, por texto, áudio ou foto, e eu digo quanto ainda dá hoje.";
const TITULO = "Meu Banqueiro · Antes de gastar, me pergunta.";
export const metadata: Metadata = {
  title: TITULO,
  description: DESCRICAO,
  robots: { index: true, follow: true },
  alternates: { canonical: "https://meubanqueiro.com/conheca" },
  openGraph: { title: TITULO, description: DESCRICAO, url: "https://meubanqueiro.com/conheca", siteName: "Meu Banqueiro", locale: "pt_BR", type: "website", images: [{ url: "/marca/compartilhar-2.jpg", width: 1200, height: 630, alt: "Antes de gastar, me pergunta. O banqueiro de terno, com uma vírgula no lugar da cabeça, aponta para você." }] },
};
// a cor do alto da página, para a barra do celular continuar o verde
export const viewport: Viewport = { themeColor: "#6FE2CD" };
export const dynamic = "force-dynamic";

const NB = "\u00a0";
/** "R$" e o número nunca se separam. */
const rs = (n: number) => `R$${NB}${precoTexto(n)}`;
const Junto = ({ children }: { children: ReactNode }) => <span className="bq-junto">{children}</span>;

/** A cabeça dele: a vírgula da marca no escuro da página, com a beirada de papel. */
function Cabeca({ olhos }: { olhos?: "cima" }) {
  return (
    <>
      <path d={VIRGULA} fill="#04211E" stroke="#F6F3EC" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" />
      <g className="bq-olhos">
        {OLHAR.feliz.olhos!.map((o) => <rect key={o.x} x={o.x} y={olhos === "cima" ? o.y - 5.5 : o.y} width={o.w} height={o.h} rx={o.w / 2} fill="#A6F5E4" />)}
      </g>
    </>
  );
}

/** O homem de terno com a vírgula no lugar da cabeça. A foto e a cabeça usam a mesma régua (1290 x 1480). */
function Banqueiro() {
  return (
    <div className="bq-homem" aria-hidden="true">
      <img src="/lp/banqueiro-720.webp" srcSet="/lp/banqueiro-720.webp 720w, /lp/banqueiro-1224.webp 1224w" sizes="(min-width: 600px) 760px, 380px" width={1224} height={1275} alt="" fetchPriority="high" decoding="sync" />
      <svg viewBox="80 -362 1290 1480"><g transform="translate(417.4 -412.8) scale(6.698)"><Cabeca /></g></svg>
    </div>
  );
}

/** O papel rasgado entre duas partes: "sobe" é o papel que cobre a parte de cima; "cai", o que termina sobre a de baixo. */
const Rasgo = ({ cai = false }: { cai?: boolean }) => <i className={cai ? "bq-rasgo cai" : "bq-rasgo"} aria-hidden="true" />;

/** O número grande com a vírgula da marca separando os reais dos centavos. É um desenho só: nada dele se separa nem é cortado. */
function NumeroGrande({ valor }: { valor: number }) {
  const [reais, centavos] = precoTexto(valor).split(",");
  let x = 0;
  const letras = (texto: string, de: typeof REAIS, corpo: number, pe: number, junta: number) => [...texto].map((l, i) => {
    const em = x;
    x += (de[l][0] - junta) * corpo;
    return <path key={i} data-letra={l} transform={`translate(${em.toFixed(1)} ${pe}) scale(${corpo})`} d={de[l][1]} />;
  });
  const cifra = letras("R$", CIFRA, 0.2, 254, 20);
  x += 36;
  const inteiros = letras(reais, REAIS, 1, 822, 35);
  const virgula = x + 55;
  x += 849;
  const decimais = letras(centavos, CENTAVOS, 0.463, 441, 30);
  return (
    <svg className="bq-numero" role="img" aria-label={rs(valor)} viewBox={`0 0 ${Math.round(x)} 1042`} style={{ ["--letras" as string]: (x / 1000).toFixed(3) }} fill="currentColor">
      <defs><linearGradient id="bq-aurora" gradientUnits="userSpaceOnUse" x1="24" y1="10" x2="70" y2="96"><stop offset="0" stopColor="#6FE6D0" /><stop offset=".42" stopColor="#3CCFB8" /><stop offset="1" stopColor="#2C78CF" /></linearGradient></defs>
      {cifra}{inteiros}
      <svg x={virgula} y={90} width={754} height={954} viewBox={VIRGULA_CAIXA} overflow="visible">
        <path d={VIRGULA} fill="url(#bq-aurora)" />
        <g className="bq-olhos">{OLHAR.feliz.olhos!.map((o) => <rect key={o.x} x={o.x} y={o.y} width={o.w} height={o.h} rx={o.w / 2} fill="#04211E" />)}</g>
      </svg>
      {decimais}
    </svg>
  );
}

const TRACOS = {
  cadeado: "M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3",
  mao: "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM9 12l2 2 4-4",
  pessoa: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.2-4 4.2-6 8-6s6.800 2 8 6",
} as const;
const Traco = ({ n }: { n: keyof typeof TRACOS }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACOS[n]} /></svg>;

/** As barrinhas do áudio (altura de cada uma). */
const ONDA = [11, 8, 15, 12, 5, 5, 7, 18, 5, 11, 18, 5, 18, 8, 5, 5];

const CONFIANCA = [
  ["cadeado", `Não entro no seu${NB}banco`, "Nem peço a senha. Só uso o que você me manda."],
  ["mao", `Não mexo no seu${NB}dinheiro`, `Não faço Pix nem pago conta. Deixo o código pronto, e quem paga é${NB}você.`],
  ["pessoa", "Não vendo os seus dados", `Os dados de cada um ficam separados, e aqui não tem${NB}anúncio.`],
] as const;

const TAMBEM = [
  ["Cartão", `A compra entra na fatura certa, e as parcelas somem quando${NB}acabam.`],
  ["Extrato", `Me mande os 3 últimos meses, e eu separo o que${NB}se${NB}repete.`],
  ["Guardar", `A sua parte fica separada antes de virar${NB}gasto.`],
  ["Agenda", `“Me lembra de renovar a CNH dia${NB}20.” Eu marco e${NB}aviso.`],
] as const;

export default async function Conheca() {
  const { preco, anual, desconto, renova } = await vitrine();
  const x = EXEMPLO;
  const Criar = ({ className = "bq-bt" }: { className?: string }) => <Link href="/comecar" className={className} data-criar>Criar minha conta</Link>;
  return (
    <div className="site noite bq">
      <Movimento />

      <main>
        {/* 1. o que é, para quem e o que fazer: tudo sem rolar */}
        <section className="bq-abre tarde">
          <header className="bq-topo">
            <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={31} semVirgula className="logo" /></Link>
            <nav aria-label="Seções">
              <a href="#conta">A conta</a>
              <a href="#confianca">Confiança</a>
              <a href="#app">O app</a>
              <a href="#preco">Preço</a>
              <a href="#duvidas">Dúvidas</a>
            </nav>
            <Link href="/login" className="entrar">Entrar</Link>
            <Criar className="bq-bt pequeno" />
          </header>
          <h1><span className="um">Antes de gastar,</span> <span className="dois">me pergunta.</span></h1>
          <div className="quadro">
            <Banqueiro />
            <div className="conversa">
              <p className="pergunta">pizza de {x.pizza}?</p>
              <p className="resposta"><span><b>Dá.</b> Ainda sobram<br /><Junto>{rs(x.depoisDaPizza)}</Junto> para hoje.</span><small>valores de exemplo</small></p>
            </div>
          </div>
          <div className="chao papel" aria-hidden="true"><Rasgo /></div>
          <div className="pe papel-letra">
            <p className="sub">Sou o seu banqueiro no WhatsApp. Me conta o{NB}que gastou e{NB}eu digo quanto ainda dá{NB}hoje.</p>
            <Criar />
            <p className="nota"><Junto>{rs(preco)} por mês.</Junto> <Junto>7 dias para desistir.</Junto> <Junto>Não peço a senha do seu banco.</Junto></p>
          </div>
        </section>

        {/* 2. como funciona: o mesmo dia da abertura, com o número descendo */}
        <section className="bq-parte bq-desce noite-fundo" id="como">
          <Rasgo cai />
          <div className="titulo">
            <h2>Gastou, me contou, <Junto>o número mudou.</Junto></h2>
            <p className="lead">Escreva, fale ou mande a foto.</p>
          </div>
          <ol className="linhas" data-ver>
            <li><span>Antes do primeiro gasto</span><strong>{precoTexto(x.porDia)}</strong></li>
            <li>
              <div className="cupom" role="img" aria-label={`Foto da nota do mercado, ${rs(x.mercado)}`}><b>Mercado</b><span>arroz<i>22,90</i></span><span>café<i>19,10</i></span><span className="total">total<i>{precoTexto(x.mercado)}</i></span></div>
              <strong data-de={x.porDia} data-ate={x.depoisDoMercado}>{precoTexto(x.depoisDoMercado)}</strong>
            </li>
            <li>
              <div className="voz"><span className="balao"><i className="toca" /><span className="onda" aria-hidden="true">{ONDA.map((h, i) => <i key={i} style={{ height: h }} />)}</span>0:04</span><small>“pizza, quarenta reais”</small></div>
              <strong data-de={x.depoisDoMercado} data-ate={x.depoisDaPizza}>{precoTexto(x.depoisDaPizza)}</strong>
            </li>
          </ol>
          <div className="fim"><p>Amanhã eu divido de novo o que sobrou e dá <b>{rs(x.amanha)}</b> por{NB}dia.</p><small>Valores de exemplo.</small></div>
        </section>

        {/* 3. de onde sai esse número */}
        <section className="bq-parte bq-conta papel" id="conta">
          <Rasgo />
          <div className="titulo">
            <h2>O mês inteiro vira um número por{NB}dia.</h2>
            <p className="lead">Tiro as contas e o que você quer guardar. O{NB}resto eu divido pelos dias que{NB}faltam.</p>
          </div>
          <div className="bq-cartao" data-ver>
            <dl>
              <div><dt>Entrou no mês</dt><dd>{precoTexto(x.entrou)}</dd></div>
              <div><dt>Contas do mês</dt><dd>−{NB}{precoTexto(x.contas)}</dd></div>
              <div><dt>Para guardar</dt><dd>−{NB}{precoTexto(x.guardar)}</dd></div>
              <div><dt>Livre no mês</dt><dd>{precoTexto(x.livre)}</dd></div>
              <div><dt>Dias que faltam</dt><dd>÷{NB}{x.dias}</dd></div>
            </dl>
            <p className="rotulo">Dá para gastar por dia</p>
            <NumeroGrande valor={x.porDia} />
            <small>Valores de exemplo.</small>
          </div>
        </section>

        {/* 4. posso confiar? */}
        <section className="bq-parte bq-confia tarde" id="confianca">
          <Rasgo cai />
          <h2>Eu só sei o que você me{NB}conta.</h2>
          <ul>
            {CONFIANCA.map(([icone, titulo, texto], i) => <li key={titulo} data-ver style={{ ["--i" as string]: i }}><Traco n={icone} /><b>{titulo}</b><p>{texto}</p></li>)}
          </ul>
        </section>

        {/* 5. e o resto da vida? */}
        <section className="bq-parte bq-resto papel">
          <Rasgo />
          <h2>Pode contar com o resto também.</h2>
          <div className="dois-cartoes">
            <article className="bq-cartao" data-ver>
              <p className="fala">TV de 3.000 em até 10x sem juros, sem desconto. Parcelo?</p>
              <h3>Parcele em 7x.</h3>
              <ul className="opcoes">
                <li><span>6x de <Junto>R${NB}500,00</Junto><small>pesa em janeiro, com o IPVA</small></span><em>aperta</em></li>
                <li><span>7x de <Junto>R${NB}428,57</Junto><small>cabe em todos os meses</small></span><em className="ok">melhor</em></li>
                <li><span>8x de <Junto>R${NB}375,00</Junto><small>chega no seguro do carro</small></span><em>aperta</em></li>
              </ul>
              <small className="exemplo">Valores de exemplo.</small>
            </article>
            <article className="bq-cartao" data-ver style={{ ["--i" as string]: 1 }}>
              <p className="fala arquivo"><b>PDF</b>boleto-escola.pdf</p>
              <h3>Vence dia 10. Eu aviso.</h3>
              <ul className="opcoes">
                <li><span>Escola Aurora<small>vence em 10/01</small></span><b>R${NB}640,00</b></li>
                <li><span>34191.79001…<small>o código fica{NB}guardado</small></span><em className="ok">Copiar código</em></li>
                <li><span>No dia do vencimento<small>você recebe o{NB}lembrete</small></span><em>aviso</em></li>
              </ul>
              <small className="exemplo">Valores de exemplo.</small>
            </article>
          </div>
          <dl className="bq-cartao tambem" data-ver>
            {TAMBEM.map(([nome, texto]) => <div key={nome}><dt>{nome}</dt><dd>{texto}</dd></div>)}
          </dl>
        </section>

        {/* 6. e o app, como é? A tela de hoje, com uma pessoa inventada, saindo de trás do papel */}
        <section className="bq-parte bq-app noite-fundo" id="app">
          <Rasgo cai />
          <div className="titulo">
            <h2><Junto>Abriu o app,</Junto> <Junto>viu o mês.</Junto></h2>
            <p className="lead">Quanto entrou, o que falta pagar e para onde foi. No celular e no computador, sem instalar{NB}nada.</p>
            <small>Tela do app com valores de exemplo.</small>
          </div>
          <div className="aparelho"><img src="/lp/app-mes.webp" width={640} height={1165} alt="Tela do mês no app: hoje dá para gastar R$ 44,10, com dados de exemplo" loading="lazy" decoding="async" /></div>
        </section>

        {/* 7. quanto custa e 8. como começa */}
        <section className="bq-parte bq-preco papel" id="preco">
          <Rasgo />
          <div className="titulo">
            <h2>Um app, <Junto>tudo dentro.</Junto></h2>
            <p className="lead">Você escolhe como pagar. Sem taxa escondida e sem{NB}fidelidade.</p>
          </div>
          <Oferta mensal={precoTexto(preco)} anual={precoTexto(anual).replace(/,00$/, "")} porMes={precoTexto(Math.floor((anual / 12) * 100) / 100)} desconto={desconto} renova={renova} />
        </section>

        <section className="bq-parte bq-passos papel">
          <h2>Três passos <Junto>para começar.</Junto></h2>
          <ol>
            <li data-ver><b>Crie sua conta</b><span>Nome, WhatsApp e uma senha. Depois você escolhe o plano, mensal ou{NB}anual.</span></li>
            <li data-ver style={{ ["--i" as string]: 1 }}><b>Ligue o seu{NB}WhatsApp</b><span>Com o acesso liberado, um toque abre a conversa com o código pronto para{NB}enviar.</span></li>
            <li data-ver style={{ ["--i" as string]: 2 }}><b>Me conte quanto você ganha</b><span>E o que paga todo mês. Depois é só perguntar quanto dá{NB}hoje.</span></li>
          </ol>
        </section>

        <section className="bq-parte bq-duvidas papel" id="duvidas">
          <h2>Dúvidas comuns</h2>
          <div>
            <details open><summary>Você se liga ao meu banco?</summary><p>Não ligo no seu banco, de propósito. Você conta o gasto e já vê quanto sobra hoje. Esqueceu? Manda o{NB}extrato.</p></details>
            <details><summary>Você mexe no meu dinheiro?</summary><p>Não. Não faço Pix, não pago conta e não guardo dinheiro. Deixo pronto o código do boleto e o Pix para cobrar alguém, e quem paga é você, no seu banco. Também não indico investimento nem vendo{NB}crédito.</p></details>
            <details><summary>Como funciona o{NB}pagamento?</summary><p>Você cria a conta e, na hora de pagar, escolhe entre mensal e anual (o anual sai mais barato), por Pix ou cartão. Depois do primeiro pagamento, conferimos e liberamos o seu acesso, normalmente no mesmo dia. {renova ? "O anual não renova sozinho: perto do fim, o app avisa e você decide se continua. No mensal, você escolhe: ele renova sozinho, e você cancela quando quiser, ou você paga um mês só." : "Nada é renovado sozinho: perto do fim, o app avisa e você decide se continua."} Quem recebe um cupom de presente ganha um mês{NB}grátis.</p></details>
            <details><summary>Como eu cancelo?</summary><p>Por uma mensagem no próprio WhatsApp do Meu Banqueiro ou pelo app, sem multa. Pela lei, compra feita pela internet pode ser desfeita em até 7 dias, com o dinheiro de{NB}volta.</p></details>
            <details><summary>Quem vê os meus dados?</summary><p>Quem usa o app não vê os dados dos outros. Para anotar e responder, uso alguns serviços contratados, que recebem só o necessário: a lista está na <Link href="/privacidade">política de privacidade</Link>. Nada é vendido e não tem anúncio. A entrada é por senha, Face ID ou{NB}digital.</p></details>
            <details><summary>Posso usar com outra pessoa?</summary><p>Cada pessoa cria a sua própria conta, com entrada e dados separados. Um não vê o que o outro{NB}anota.</p></details>
            <details><summary>Funciona no iPhone e no Android?</summary><p>Sim. O WhatsApp funciona em qualquer celular. O app abre no navegador e pode ser colocado na tela de início, como um{NB}aplicativo.</p></details>
            <details><summary>Como falo com o suporte?</summary><p>Dentro do app tem uma página de Suporte. Você escolhe o motivo, escreve e acompanha a resposta ali{NB}mesmo.</p></details>
          </div>
        </section>

        <section className="bq-fecho tarde">
          <Rasgo cai />
          <h2>Antes de gastar, <Junto>uma vírgula.</Junto></h2>
          <Criar />
          <svg className="cabeca" viewBox={VIRGULA_CAIXA} aria-hidden="true"><Cabeca olhos="cima" /></svg>
        </section>
      </main>

      <footer className="bq-pe papel">
        <Rasgo />
        <Logo altura={24} semVirgula />
        <nav aria-label="Rodapé">
          <Link href="/termos">Termos de uso</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link href="/login">Entrar</Link>
        </nav>
        <p>O Meu Banqueiro não é banco nem instituição financeira. As telas e os valores mostrados são{NB}exemplos.</p>
      </footer>

      {/* no celular, o botão acompanha a rolagem só quando nenhum outro botão de criar conta está na tela */}
      <div className="bq-barra" data-barra><Criar /></div>
    </div>
  );
}
