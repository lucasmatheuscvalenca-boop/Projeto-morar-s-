// O site do Meu Banqueiro: o que vê quem ainda não tem conta. Todos os números e conversas são inventados.
import { marcaDe } from "@/lib/marcas";
import type { Metadata } from "next";
import Link from "next/link";
import { Simbolo, Logo } from "@/components/Marca";
import { precoTexto, vitrine } from "@/lib/vitrine";
import { COR_ESCURO } from "@/lib/themes";
import { Oferta } from "./Oferta";
import { Dia } from "./Dia";
import { Cena } from "./Cena";
import { Movimento } from "./Movimento";
import "../site.css";

const DESCRICAO = "Anote seus gastos pelo WhatsApp, por texto, áudio ou foto. O Meu Banqueiro faz a conta e diz quanto dá para gastar por dia.";
export const metadata: Metadata = {
  title: "Meu Banqueiro · Quanto dá para gastar hoje?",
  description: DESCRICAO,
  robots: { index: true, follow: true },
  alternates: { canonical: "https://meubanqueiro.com/conheca" },
  openGraph: { title: "Meu Banqueiro · Quanto dá para gastar hoje?", description: DESCRICAO, url: "https://meubanqueiro.com/conheca", siteName: "Meu Banqueiro", locale: "pt_BR", type: "website", images: [{ url: "/marca/compartilhar.jpg?v=1", width: 1200, height: 630, alt: "Meu banqueiro, dá pra gastar?" }] },
};
// o site é sempre no escuro do app, igual à entrada e ao cadastro
export const viewport = { themeColor: COR_ESCURO };
export const dynamic = "force-dynamic";

function Fone({ nome, alt }: { nome: string; alt: string }) {
  return (
    <div className="s-fone">
      <div className="tela">
        <img src={`/lp/${nome}-escuro.jpg`} alt={alt} loading="lazy" decoding="async" />
      </div>
    </div>
  );
}

// ícones de traço para as etiquetas de cada recurso
const TRACOS = {
  cartao: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zM3 10h18",
  lista: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  calendario: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4",
  alvo: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  escudo: "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z",
  bandeira: "M5 21V4M5 4h11l-2 4 2 4H5",
  sino: "M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0",
  arquivo: "M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5",
  foto: "M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  banco: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  cadeado: "M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3",
  certo: "M5 12.5l4.5 4.5L19 7.5",
  texto: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  audio: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
} as const;
/** A marca conhecida (Uber, iFood, Smart Fit…) com o desenho e a cor dela, igual ao app. */
function Marca({ nome }: { nome: string }) {
  const m = marcaDe(nome);
  if (!m) return <i className="a">{nome[0]}</i>;
  return <i className="marca" style={{ background: m.cor, color: m.tinta ?? (m.escura ? "#111" : "#fff") }}>{m.logo ? <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`/marca/logos.svg?v=1#m-${m.logo}`} /></svg> : m.letra}</i>;
}
function Ic({ n }: { n: keyof typeof TRACOS }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACOS[n]} /></svg>;
}
function Etiquetas({ itens }: { itens: [keyof typeof TRACOS, string][] }) {
  return <ul className="s-tem">{itens.map(([n, t]) => <li key={t}><Ic n={n} />{t}</li>)}</ul>;
}
const Seguro = ({ children }: { children: React.ReactNode }) => <p className="s-seguro"><Ic n="cadeado" />{children}</p>;

/** O jeito de perguntar (a frase da marca: "Meu banqueiro, dá pra gastar?"). As respostas são as do app, na conta do exemplo da abertura (conferidas em tests/promessas-do-site.test.ts). */
const PERGUNTAS = [
  ["dá pra pedir uma pizza de 40 hoje?", "Dá.", "Ainda sobram R$\u00A04,10 para hoje."],
  ["dá pra jantar fora por 120?", "Hoje não cabe:", "ainda dá R$\u00A044,10."],
  ["dá pra comprar um tênis de 539,40?", "Cabe:", "pode comprar à vista hoje."],
] as const;

export default async function Conheca() {
  const { preco, anual, desconto, renova, diasGratis } = await vitrine();
  const gratis = diasGratis > 0 ? `${diasGratis} dias grátis` : "Comece hoje";
  const temGratis = diasGratis > 0;
  const chamar = temGratis ? "Começar grátis" : "Criar minha conta";
  return (
    <div className="site noite">
      <Movimento />
      <header className="s-topo">
        <div className="s-dentro">
          <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={30} className="logo" /></Link>
          <nav aria-label="Seções">
            <a href="#conta">A conta</a>
            <a href="#como">Como funciona</a>
            <a href="#app">O app</a>
            <a href="#preco">Preço</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <Link href="/login" className="entrar">Entrar</Link>
          <Link href="/comecar" className="s-btn cheio pequeno"><span className="so-largo">{chamar}</span><span className="so-fino">Começar</span></Link>
        </div>
      </header>

      <main>
        <section className="s-abre" data-rola>
          <div className="s-dentro">
            <div className="s-abre-texto">
            <span className="s-selo"><i />Pelo WhatsApp, do seu jeito</span>
            <h1>Meu banqueiro, <em>dá{"\u00a0"}pra{"\u00a0"}gastar?</em></h1>
            <p className="sub">Você pergunta no WhatsApp e ele responde com um número só. É só ir contando o que gastou, por texto, áudio ou foto: ele tira as contas do mês e guarda a sua parte.</p>
            <div className="acoes">
              <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
              <a href="#como" className="s-btn claro">Ver como funciona</a>
            </div>
            <p className="nota">{temGratis ? `${gratis}. Sem cartão. Sem pedir a senha do seu banco.` : `R$\u00A0${precoTexto(preco)} por mês. 7 dias para desistir. Sem pedir a senha do seu banco.`}</p>
            <div className="s-jeito"><span>Mande do seu jeito</span><ul><li><Ic n="texto" />Texto</li><li><Ic n="audio" />Áudio</li><li><Ic n="foto" />Foto</li><li><Ic n="arquivo" />PDF</li></ul></div>
            </div>
            <div className="s-palco" aria-hidden="true">
              <Fone nome="mes" alt="" />
              <div className="s-flut a"><small>Hoje ainda dá</small><b className="s-num verde">R$ <span data-conta="44">44</span></b></div>
              <div className="s-flut b">gastei 42 no mercado</div>
              <div className="s-flut c"><Simbolo tamanho={38} /><div><small>Meta de guardar</small><b className="s-num"><span data-conta="30">30</span>%</b></div></div>
            </div>
          </div>
        </section>

        <section className="s-voz">
          <div className="s-dentro">
            <h2 data-ver>As pessoas não procuram “controle financeiro”. <em>Elas perguntam se dá.</em></h2>
            <div className="s-perguntas">
              {PERGUNTAS.map(([p, r1, r2]) => (
                <div key={p} data-ver>
                  <p className="s-bolha eu">{p}</p>
                  <p className="s-bolha ele"><b>{r1}</b> {r2}</p>
                </div>
              ))}
            </div>
            <span className="s-voz-vg" data-ver="escala"><Simbolo tamanho={300} /></span>
          </div>
        </section>

        <section className="s-sec" id="conta">
          <div className="s-dentro s-duas">
            <div data-ver>
              <h2>O mês inteiro vira um número por dia.</h2>
              <p className="lead">Do que entra, ele separa as contas e o que você decidiu guardar. O que sobra é dividido pelos dias que faltam no mês. Cada gasto que você anota refaz a conta.</p>
            </div>
            <div className="s-papel" data-ver>
              <div><span>Entrou no mês</span><i /><b className="s-num">4.200,00</b></div>
              <div><span>Contas e cartão</span><i /><b className="s-num">− 1.218,00</b></div>
              <div className="guarda"><span>Para guardar (30%)</span><i /><b className="s-num">− 1.260,00</b></div>
              <div className="soma"><span>Livre no mês</span><i /><b className="s-num">1.722,00</b></div>
              <div><span>Dias que faltam no mês</span><i /><b className="s-num">÷ 20</b></div>
              <div className="fim"><span>Dá para gastar por dia</span><strong className="s-num">R$&nbsp;<span data-conta="86.1" data-casas="2">86,10</span></strong></div>
            </div>
          </div>
        </section>

        <section className="s-sec cinza" id="como">
          <div className="s-dentro">
            <Dia>
              <h2>Um dia normal, com a conta sempre feita.</h2>
              <p className="lead">Você manda do seu jeito, por texto, áudio ou foto. Ele anota e já devolve quanto ainda dá para gastar, no celular, no iPad e no computador.</p>
            </Dia>
          </div>
        </section>

        <section className="s-sec s-feitos">
          <div className="s-dentro">
            <div data-ver><h2>Menos susto no fim do mês.</h2>
            <p className="lead">Ele cuida das partes do dinheiro que dão trabalho de acompanhar. Você só conversa.</p></div>

            <div className="s-feito" data-ver>
              <div>
                <h3>Cartão no mês certo.</h3>
                <p>A compra de hoje entra na fatura em que ela vai ser paga. As parcelas aparecem nos meses seguintes e somem sozinhas quando acabam.</p>
                <Etiquetas itens={[["cartao", "Vários cartões"], ["lista", "Parcelas mês a mês"], ["calendario", "Fatura do mês que vem"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
                <Seguro>Você anota a compra. Não ligamos no seu cartão nem no seu banco.</Seguro>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu" data-passo>tênis da Nike 539,40 em 6x no cartão</div>
                <div className="s-bolha ele" data-passo="900" data-digita="Anotando…|Dividindo em 6 parcelas…"><span className="certo">✓ Anotado</span><br />6x de <b>R$ 89,90</b>. A primeira cai em janeiro.</div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-fat">
                    <div><small>Fatura de janeiro</small><b className="s-num">R$ 1.240,00</b></div>
                    <span className="s-cc" />
                  </div>
                  <div className="s-item" data-passo="500"><Marca nome="nike" /><div>Nike<small>tênis · parcela 1 de 6</small></div><b className="s-num">R$ 89,90</b></div>
                  <div className="s-item" data-passo="450"><Marca nome="ifood" /><div>iFood<small>à vista</small></div><b className="s-num">R$ 42,50</b></div>
                  <div className="s-item" data-passo="450"><Marca nome="uber" /><div>Uber<small>à vista</small></div><b className="s-num">R$ 18,90</b></div>
                  <div className="s-meses" data-passo="700"><small>Parcelas do tênis</small><span><i className="on">jan</i><i>fev</i><i>mar</i><i>abr</i><i>mai</i><i>jun</i></span></div>
                </div>
              </Cena>
            </div>

            <div className="s-feito vira" data-ver>
              <div>
                <h3>Guardar vem primeiro.</h3>
                <p>Você escolhe quanto quer guardar. Essa parte sai da conta antes de virar gasto, e o valor do dia já aparece sem ela.</p>
                <Etiquetas itens={[["alvo", "Meta de guardar"], ["escudo", "Reserva"], ["bandeira", "Metas: viagem, casa, carro"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
              </div>
              <Cena className="s-mostra s-guarda">
                <div className="s-guardado" data-passo>
                  <div className="s-anel"><Simbolo tamanho={96} humor="comemorando" /></div>
                  <div><small>Guardado este mês</small><b className="s-num">R$ 1.260,00</b><span className="s-etq ok">meta de 30% batida</span></div>
                </div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-junta" data-passo="500"><div><span>Viagem</span><b className="s-num">R$ 2.400 de R$ 6.000</b></div><u><em /></u></div>
                  <div className="s-item" data-passo="900"><i className="c"><Ic n="escudo" /></i><div>Reserva<small>para imprevistos</small></div><b className="s-num verde">R$ 3.540,00</b></div>
                  <div className="s-item" data-passo="600"><i className="a"><Ic n="certo" /></i><div>Para viver<small>livre no mês</small></div><b className="s-num">R$ 1.722,00</b></div>
                </div>
              </Cena>
            </div>

            <div className="s-feito" data-ver>
              <div>
                <h3>Também é a sua agenda.</h3>
                <p>Fale o compromisso por áudio e ele marca no dia e na hora. As contas do mês entram na mesma agenda. Ele lembra você 2 dias antes, na véspera e no dia, e para dar baixa numa conta é só dizer que pagou.</p>
                <Etiquetas itens={[["audio", "Marca por áudio"], ["sino", "Lembra antes"], ["lista", "Contas e compromissos juntos"], ["calendario", "No seu calendário"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu audio" data-passo><span className="tri" /><span className="s-onda">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>0:05</div>
                <div className="s-bolha ele" data-passo="900" data-digita="Ouvindo…|Marcando na agenda…"><span className="certo">✓ Marcado</span><br /><b>Dentista</b>, terça, 15/12 às 14h. Te lembro antes.</div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-item" data-passo="450"><span className="s-dnum ag">15</span><div>Dentista<small>terça às 14h</small></div><span className="s-etq ag">compromisso</span></div>
                  <div className="s-item" data-passo="500"><span className="s-dnum sai">15</span><div>Luz<small>vence no mesmo dia</small></div><b className="s-num vermelho">− R$ 160,00</b></div>
                  <div className="s-item" data-passo="500"><span className="s-dnum entra">18</span><div>Freela<small>a receber</small></div><b className="s-num verde">+ R$ 800,00</b></div>
                </div>
                <div className="s-notif" data-passo="1200"><Simbolo tamanho={30} /><div><small>Meu Banqueiro · terça, 13h</small><span>Daqui a pouco: <b>Dentista</b>, hoje às 14h.</span></div></div>
              </Cena>
            </div>

            <div className="s-feito vira" data-ver>
              <div>
                <h3>Lê o extrato do banco.</h3>
                <p>Mande os extratos dos 3 últimos meses, ou do ano inteiro, e ele acha o que você recebe e paga todo mês. Você só confere.</p>
                <Etiquetas itens={[["arquivo", "PDF"], ["foto", "Foto"], ["banco", "Arquivo do banco"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
                <Seguro>Não pedimos a senha do banco nem ligamos na sua conta. O dinheiro continua no seu banco.</Seguro>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu arquivo" data-passo><span>PDF</span>extrato-novembro.pdf</div>
                <div className="s-bolha ele" data-passo="900" data-digita="Lendo o extrato…|Procurando o que se repete…">Achei <b>2 ganhos</b> e <b>7 contas</b> que se repetem todo mês. Confere a lista?</div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-item" data-passo="450"><i className="c"><Ic n="banco" /></i><div>Salário<small>todo dia 5</small></div><b className="s-num verde">+ R$ 4.200,00</b></div>
                  <div className="s-item" data-passo="500"><Marca nome="smart fit" /><div>Smart Fit<small>todo dia 10</small></div><b className="s-num">R$ 119,90</b></div>
                  <div className="s-item" data-passo="450"><Marca nome="spotify" /><div>Spotify<small>todo dia 12</small></div><b className="s-num">R$ 23,90</b></div>
                  <div className="s-item" data-passo="450"><Marca nome="vivo" /><div>Vivo<small>todo dia 20</small></div><b className="s-num">R$ 99,90</b></div>
                  <div className="s-confirma" data-passo="700"><small>e mais 5 itens</small><span>Confirmar tudo</span></div>
                </div>
              </Cena>
            </div>

            <div className="s-feito" data-ver>
              <div>
                <h3>Boleto vira conta. Comprovante vira gasto.</h3>
                <p>Mande a foto ou o PDF do boleto: ele anota a conta com o valor, o vencimento e o código para copiar, e avisa no dia. O comprovante do Pix entra como gasto, e dá para mandar direto do app do banco, pelo Compartilhar.</p>
                <Etiquetas itens={[["foto", "Foto ou PDF"], ["sino", "Avisa no dia"], ["lista", "Código para copiar"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
                <Seguro>Quem paga é você, no seu banco. Ele só deixa tudo pronto.</Seguro>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu arquivo" data-passo><span>PDF</span>boleto-escola.pdf</div>
                <div className="s-bolha ele" data-passo="900" data-digita="Lendo o boleto…|Anotando a conta…"><span className="certo">✓ Conta anotada</span><br />Escola Aurora, <b>R$ 640,00</b>. Vence 10/01 e eu aviso no dia.</div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-item" data-passo="450"><span className="s-dnum sai">10</span><div>Escola Aurora<small>boleto · vence em janeiro</small></div><b className="s-num">R$ 640,00</b></div>
                  <div className="s-confirma" data-passo="600"><small>34191.79001 01043.510047…</small><span>Copiar código</span></div>
                </div>
                <div className="s-notif" data-passo="1200"><Simbolo tamanho={30} /><div><small>Meu Banqueiro · 10/01, 8h</small><span>Hoje vence: <b>Escola Aurora</b>. Toque para copiar o código.</span></div></div>
              </Cena>
            </div>

            <div className="s-feito vira" data-ver>
              <div>
                <h3>À vista ou parcelado? Ele faz a conta.</h3>
                <p>Pergunte antes de comprar. Ele compara o desconto à vista com as parcelas, olha os seus próximos meses e diz em quantas vezes fica melhor, e por quê. Se nada cabe agora, diz quanto guardar e em que mês dá para comprar.</p>
                <Etiquetas itens={[["calendario", "Olha os próximos meses"], ["alvo", "O melhor número de parcelas"], ["escudo", "Não vende crédito"]]} />
                <Link href="/comecar" className="s-seta">{chamar}</Link>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu" data-passo>TV de 3.000 em até 10x sem juros, sem desconto. Parcelo?</div>
                <div className="s-bolha ele" data-passo="900" data-digita="Fazendo a conta…|Olhando os próximos meses…"><span className="certo">Parcele em 7x</span><br />De <b>R$ 428,57</b>. Em 8x ou mais, a parcela chega em agosto, junto do seguro do carro. Em 3x, pesaria em janeiro, com o IPVA.</div>
                <div className="s-quadro" data-passo="1000">
                  <div className="s-item" data-passo="450"><span className="s-dnum ag">3x</span><div>R$ 1.000,00 por&nbsp;mês<small>janeiro fica apertado</small></div><span className="s-etq av">aperta</span></div>
                  <div className="s-item" data-passo="500"><span className="s-dnum ag">7x</span><div>R$ 428,57 por&nbsp;mês<small>cabe com folga em todos os meses</small></div><span className="s-etq ok">melhor</span></div>
                  <div className="s-item" data-passo="450"><span className="s-dnum ag">10x</span><div>R$ 300,00 por&nbsp;mês<small>chega no mês do seguro</small></div><span className="s-etq av">aperta</span></div>
                </div>
              </Cena>
            </div>
          </div>
        </section>

        <section className="s-sec cinza" id="app">
          <div className="s-dentro">
            <div data-ver><h2>Você conversa. Tudo ganha lugar.</h2>
            <p className="lead">O WhatsApp é para anotar. O app é para enxergar o todo: o mês, as contas e para onde o dinheiro está indo.</p></div>
          </div>
          <div className="s-telas" tabIndex={0} role="group" aria-label="Telas do app, com dados de exemplo">
            <figure><Fone nome="mes" alt="Tela do mês com o valor livre por dia, com dados de exemplo" /><figcaption><b>O mês</b>Quanto entrou, o que falta pagar e o livre por dia.</figcaption></figure>
            <figure><Fone nome="plano" alt="Tela do plano dos próximos meses, com dados de exemplo" /><figcaption><b>Os próximos meses</b>As parcelas que acabam e quanto sobra em cada mês.</figcaption></figure>
            <figure><Fone nome="resumo" alt="Tela de resumo com os gastos por categoria, com dados de exemplo" /><figcaption><b>Para onde vai</b>Os gastos por categoria, sem você classificar nada.</figcaption></figure>
          </div>
        </section>

        <section className="s-sec">
          <div className="s-dentro s-duas">
            <div data-ver><h2>Três passos. Uns cinco minutos.</h2>
            <p className="lead">Não precisa instalar nada para começar. O app abre no navegador e a conversa é no WhatsApp que você já usa.</p></div>
            <ol className="s-tres">
              <li data-ver style={{ ["--i" as string]: 0 }}><b>Crie sua conta</b><span>{temGratis ? "Nome, WhatsApp e uma senha. Não pedimos cartão." : "Nome, WhatsApp e uma senha. Depois você escolhe o plano, mensal ou anual."}</span></li>
              <li data-ver style={{ ["--i" as string]: 1 }}><b>Ligue o seu WhatsApp</b><span>Um toque abre a conversa com o código pronto para enviar.</span></li>
              <li data-ver style={{ ["--i" as string]: 2 }}><b>Mande os extratos, ou só anote</b><span>Com os extratos dos 3 últimos meses ele acha sozinho o que você recebe e paga todo mês. Não é obrigatório: se preferir, é só anotar o dia a dia.</span></li>
            </ol>
          </div>
        </section>

        <section className="s-sec s-confia">
          <div className="s-dentro">
            <div data-ver><h2>Feito para você confiar.</h2>
            <p className="lead">Ele sabe só o que você conta. O dinheiro continua no seu banco.</p></div>
            <ul className="s-garantias" data-ver>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="10" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg></i><b>Sem a senha do banco</b><span>Ele não se liga à sua conta. Você anota, ou manda o extrato se quiser.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></svg></i><b>Não mexe no seu dinheiro</b><span>Não faz Pix nem paga conta por você, e não guarda valor. Ele deixa o código pronto e quem paga é você, no seu banco.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.2-4 4.2-6 8-6s6.8 2 8 6" /></svg></i><b>Seus dados são só seus</b><span>Cada pessoa tem os dados separados. Nada é vendido e não tem anúncio.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4h4" /></svg></i><b>7 dias para desistir</b><span>Não gostou, é só pedir pelo suporte e o dinheiro volta.</span></li>
            </ul>
          </div>
        </section>

        <section className="s-sec cinza" id="preco">
          <div className="s-dentro">
            <div className="s-preco-um">
              <div data-ver><h2>{temGratis ? "Um app, tudo dentro. Um preço só." : "Um app, tudo dentro. Você escolhe como pagar."}</h2>
              <p className="lead">{temGratis ? `Você começa com ${diasGratis} dias grátis, sem cartão. Só paga se quiser continuar.` : "Sem taxa escondida e sem fidelidade. Você tem 7 dias para desistir com o dinheiro de volta."}</p></div>
              {temGratis ? (
                <div className="s-cartao-preco" data-ver>
                  <b>Meu Banqueiro completo</b>
                  <strong className="s-num">R$&nbsp;{precoTexto(preco)}<small> por mês</small></strong>
                  <ul className="s-inclui">
                    <li>WhatsApp por texto, áudio e foto</li>
                    <li>App no celular e no computador</li>
                    <li>Cartões, parcelas e contas do mês</li>
                    <li>Boleto com aviso no dia</li>
                    <li>À vista ou parcelado, com a sua conta</li>
                    <li>Leitura do extrato do banco</li>
                    <li>Sem anúncio e sem venda de dados</li>
                  </ul>
                  <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
                  <p>{temGratis ? "Sem cartão para começar." : "7 dias para testar. Não gostou, devolvemos o dinheiro."}</p>
                </div>
              ) : (
                <Oferta mensal={precoTexto(preco)} anual={precoTexto(anual).replace(/,00$/, "")} porMes={precoTexto(Math.floor((anual / 12) * 100) / 100)} desconto={desconto} chamar={chamar} />
              )}
            </div>
          </div>
        </section>

        <section className="s-sec" id="duvidas">
          <div className="s-dentro s-duas">
            <div data-ver><h2>Dúvidas comuns</h2></div>
            <div className="s-duvidas" data-ver>
              <details><summary>Preciso dar a senha do meu banco?</summary><p>Não. O Meu Banqueiro não se liga à sua conta do banco. Ele sabe só o que você conta para ele, ou o extrato que você mesmo decide mandar.</p></details>
              <details><summary>Ele mexe no meu dinheiro?</summary><p>Não. Ele não faz Pix, não paga conta e não guarda dinheiro. Ele deixa pronto o código do boleto e o Pix para cobrar alguém, e quem paga é você, no seu banco. Também não indica investimento nem vende crédito: no “à vista ou parcelado?”, ele só faz a conta com os seus próximos meses.</p></details>
              <details><summary>Por que não liga no meu banco sozinho (Open Finance)?</summary><p>De propósito. A promessa de atualizar tudo sozinho costuma trazer lançamento duplicado, atrasado ou errado, e você acaba corrigindo o que pagou para não fazer. Aqui você anota em segundos, por mensagem, áudio, foto, boleto ou pelo Compartilhar do app do banco, e os números ficam certos. Os outros se preocupam em ter o valor automático da sua conta. O seu banqueiro se preocupa em você ter mais na sua conta.</p></details>
              {temGratis ? (<details><summary>O que acontece quando os dias grátis acabam?</summary><p>Nada é cobrado sozinho, porque não pedimos cartão no cadastro. Se quiser continuar, você paga a mensalidade. Se não quiser, o acesso fecha e você pode pedir para apagar tudo.</p></details>) : (<><details><summary>Como funciona o pagamento?</summary><p>Você cria a conta e, na hora de pagar, escolhe entre mensal e anual (o anual sai mais barato), por Pix ou cartão. Depois do primeiro pagamento, conferimos e liberamos o seu acesso, normalmente no mesmo dia. {renova ? "O anual não renova sozinho: perto do fim, o app avisa e você decide se continua. No mensal, você escolhe: ele renova sozinho, e você cancela quando quiser, ou você paga um mês só." : "Nada é renovado sozinho: perto do fim, o app avisa e você decide se continua."} Quem recebe um cupom de presente ganha um mês grátis.</p></details>
              <details><summary>E se eu esquecer a senha?</summary><p>Você pede pelo próprio WhatsApp. O banqueiro confirma que é você e manda um link para criar a senha nova.</p></details></>)}
              <details><summary>É seguro?</summary><p>Sim. A conexão é protegida e o acesso é por senha, Face ID ou digital. E como ele não se liga ao seu banco, não existe como tirar dinheiro da sua conta por aqui.</p></details>
              <details><summary>Posso usar com outra pessoa?</summary><p>Cada pessoa cria a sua própria conta, com entrada e dados separados. Um não vê o que o outro anota.</p></details>
              <details><summary>Como falo com o suporte?</summary><p>Dentro do app tem uma página de Suporte. Você escolhe o motivo, escreve e acompanha a resposta ali mesmo.</p></details>
              <details><summary>Como eu cancelo?</summary><p>Por uma mensagem no próprio WhatsApp do Meu Banqueiro ou pelo app, sem multa. Pela lei, compra feita pela internet pode ser desfeita em até 7 dias com o dinheiro de volta.</p></details>
              <details><summary>Quem vê os meus dados?</summary><p>Só você. Cada pessoa tem os dados separados. As mensagens são lidas por um serviço de inteligência artificial apenas para entender o que anotar e responder você. Nada é vendido e não tem anúncio.</p></details>
              <details><summary>Funciona no iPhone e no Android?</summary><p>Sim. O WhatsApp funciona em qualquer celular. O app abre no navegador e pode ser colocado na tela de início, como um aplicativo.</p></details>
            </div>
          </div>
        </section>

        <section className="s-fecho" data-rola>
          <h2 data-ver>Antes&nbsp;de&nbsp;gastar, uma&nbsp;vírgula.</h2>
          <p data-ver>Crie sua conta em uns cinco minutos e saiba, ainda hoje, quanto dá para gastar por dia.</p>
          <Link href="/comecar" className="s-btn branco">{chamar}</Link>
          <Simbolo tamanho={300} className="cart" />
        </section>
      </main>

      <div className="s-barra" data-barra>
        <span><b>R$&nbsp;{precoTexto(preco)}</b> por mês · 7 dias para desistir</span>
        <Link href="/comecar" className="s-btn cheio pequeno">{chamar}</Link>
      </div>

      <footer className="s-pe">
        <div className="s-dentro">
          <Logo altura={22} />
          <Link href="/termos">Termos de uso</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link href="/login">Entrar</Link>
          <span className="fim">O Meu Banqueiro não é banco nem instituição financeira. As telas e os valores mostrados são exemplos.</span>
        </div>
      </footer>
    </div>
  );
}
