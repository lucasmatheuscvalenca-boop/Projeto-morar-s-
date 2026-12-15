// O site do Meu Banqueiro: o que vê quem ainda não tem conta. Todos os números e conversas são inventados.
import type { Metadata } from "next";
import Link from "next/link";
import { Anel, Logo } from "@/components/Marca";
import { Carteira } from "@/components/Carteira";
import { precoTexto, vitrine } from "@/lib/vitrine";
import { Movimento } from "./Movimento";
import "../site.css";

export const metadata: Metadata = {
  title: "Meu Banqueiro · Quanto dá para gastar hoje?",
  description: "Anote seus gastos pelo WhatsApp, por texto, áudio ou foto. O Meu Banqueiro faz a conta e diz quanto dá para gastar por dia.",
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

function Fone({ nome, alt }: { nome: string; alt: string }) {
  return (
    <div className="s-fone">
      <div className="tela">
        <img className="so-claro" src={`/lp/${nome}-claro.jpg`} alt={alt} loading="lazy" decoding="async" />
        <img className="so-escuro" src={`/lp/${nome}-escuro.jpg`} alt="" aria-hidden="true" loading="lazy" decoding="async" />
      </div>
    </div>
  );
}

const Ic = ({ d }: { d: string }) => (
  <span className="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></span>
);

export default async function Conheca() {
  const { preco, diasGratis } = await vitrine();
  const gratis = diasGratis > 0 ? `${diasGratis} dias grátis` : "Comece hoje";
  return (
    <div className="site">
      <Movimento />
      <header className="s-topo">
        <div className="s-dentro">
          <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={28} className="logo" /></Link>
          <nav aria-label="Seções">
            <a href="#como">Como funciona</a>
            <a href="#conta">A conta</a>
            <a href="#preco">Preço</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <Link href="/login" className="entrar">Entrar</Link>
          <Link href="/comecar" className="s-btn cheio pequeno">Começar grátis</Link>
        </div>
      </header>

      <main>
        <section className="s-abre" data-rola>
          <div className="s-dentro">
            <span className="s-selo"><i />Pelo WhatsApp, do seu jeito</span>
            <h1>Quanto dá para <em>gastar hoje?</em></h1>
            <p className="sub">Você conta o que gastou, por texto, áudio ou foto. O Meu Banqueiro tira as contas do mês, guarda a sua parte e responde com um número só.</p>
            <div className="acoes">
              <Link href="/comecar" className="s-btn cheio">Começar grátis</Link>
              <a href="#como" className="s-btn claro">Ver como funciona</a>
            </div>
            <p className="nota">{gratis}. Sem cartão. Sem pedir a senha do seu banco.</p>
            <div className="s-palco" aria-hidden="true">
              <Fone nome="mes" alt="" />
              <div className="s-flut a"><small>Livre por dia</small><b className="s-num verde">R$ <span data-conta="250">250</span></b></div>
              <div className="s-flut b">gastei 42 no mercado</div>
              <div className="s-flut c"><Anel tamanho={38} /><div><small>Meta de guardar</small><b className="s-num"><span data-conta="30">30</span>%</b></div></div>
            </div>
          </div>
        </section>

        <section className="s-cena" id="como" data-cena="4">
          <div className="fixo">
            <div className="s-dentro grade">
              <div>
                <div className="s-olho">Como funciona</div>
                <h2>Anote do jeito que você fala.</h2>
                <p className="lead">Sem planilha e sem formulário. É uma conversa: você manda, ele anota e já devolve a conta feita.</p>
                <ul className="s-passos">
                  <li data-liga="1"><b>Escreva</b><span>“gastei 42 no mercado” já basta.</span></li>
                  <li data-liga="2"><b>Fale</b><span>Mande um áudio no meio da correria.</span></li>
                  <li data-liga="3"><b>Fotografe</b><span>A foto do comprovante vira lançamento.</span></li>
                  <li data-liga="4"><b>Pergunte</b><span>“Quanto posso gastar hoje?” e ele responde.</span></li>
                </ul>
              </div>
              <div className="s-fone" role="img" aria-label="Exemplo de conversa com o Meu Banqueiro">
                <div className="tela">
                  <div className="s-chat" aria-hidden="true">
                    <div className="cab"><Anel tamanho={26} /><div>Meu Banqueiro<small>online</small></div></div>
                    <div className="msgs">
                      <div className="s-bolha eu" data-de="1">gastei 42 no mercado</div>
                      <div className="s-bolha ele" data-de="1"><span className="certo">✓ Anotado</span><br />Mercado · <b>R$ 42,00</b><br />Livre hoje: <b>R$ 42</b></div>
                      <div className="s-bolha eu audio" data-de="2"><span className="tri" /><span className="s-onda">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>0:06</div>
                      <div className="s-bolha ele" data-de="2">Ouvi: “uber 18 e almoço 27”<br /><span className="certo">✓ 2 gastos anotados</span></div>
                      <div className="s-bolha eu foto" data-de="3"><div className="s-nota">FARMÁCIA BOA<u />1x dipirona 9,90<br />1x protetor 39,90<u /><b><span>TOTAL</span><span>49,80</span></b></div></div>
                      <div className="s-bolha ele" data-de="3"><span className="certo">✓ Anotado</span><br />Farmácia · <b>R$ 49,80</b></div>
                      <div className="s-bolha eu" data-de="4">quanto posso gastar hoje?</div>
                      <div className="s-bolha ele" data-de="4">Hoje dá <b>R$ 84</b>.<br />Até o salário, dia 5, são <b>R$ 1.680</b> livres.</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="trilho" aria-hidden="true"><i /></div>
          </div>
        </section>

        <section className="s-sec s-centro" id="conta">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">A conta que ninguém faz</div>
            <h2>O mês inteiro vira um número por dia.</h2>
            <p className="lead">Do que entra, ele separa as contas e o que você decidiu guardar. O que sobra é dividido pelos dias até o próximo salário.</p></div>
            <div className="s-conta" data-ver>
              <div className="s-linha" style={{ ["--i" as string]: 0 }}><span>Entrou no mês</span><span className="barra"><i style={{ ["--w" as string]: "100%", ["--cor" as string]: "var(--s-verde)" }} /></span><b className="s-num">R$ 4.200</b></div>
              <div className="s-linha" style={{ ["--i" as string]: 1 }}><span>Contas e cartão</span><span className="barra"><i style={{ ["--w" as string]: "46%" }} /></span><b className="s-num">− R$ 1.930</b></div>
              <div className="s-linha" style={{ ["--i" as string]: 2 }}><span>Para guardar</span><span className="barra"><i style={{ ["--w" as string]: "14%", ["--cor" as string]: "var(--s-violeta)" }} /></span><b className="s-num">− R$ 590</b></div>
              <div className="s-linha" style={{ ["--i" as string]: 3 }}><span>Livre no mês</span><span className="barra"><i style={{ ["--w" as string]: "40%", ["--cor" as string]: "var(--s-verde)" }} /></span><b className="s-num">R$ 1.680</b></div>
            </div>
            <div className="s-resultado" data-ver="escala">
              <div><small>Dividido por 20 dias, dá para gastar</small><strong className="s-num">R$ <span data-conta="84">84</span> por dia</strong></div>
              <Anel tamanho={120} className="anel" />
            </div>
          </div>
        </section>

        <section className="s-sec cinza">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">O que ele cuida</div>
            <h2>Menos susto no fim do mês.</h2></div>
            <div className="s-quadros">
              <article className="s-quadro largo" data-ver style={{ ["--i" as string]: 0 }}>
                <Ic d="M3 8.5h18M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5zM7 15h4" />
                <h3>Cartão no mês certo</h3>
                <p>A compra de hoje entra na fatura em que ela vai ser paga. E as parcelas somem sozinhas quando acabam.</p>
                <div className="s-mini"><div><span>Fatura de janeiro</span><b className="s-num">R$ 1.240</b></div><div><span>Tênis · 3 de 6</span><b className="s-num">R$ 89,90</b></div></div>
              </article>
              <article className="s-quadro largo roxo" data-ver style={{ ["--i" as string]: 1 }}>
                <Ic d="M12 3a9 9 0 1 0 9 9M12 3v9l6.4-6.4" />
                <h3>Guardar vem primeiro</h3>
                <p>Você escolhe quanto quer guardar. Essa parte sai da conta antes de virar gasto. O anel da marca é isso: uma parte para viver, outra guardada.</p>
                <div className="s-mini"><div><span>Reserva</span><b className="s-num">R$ 3.540</b></div></div>
              </article>
              <article className="s-quadro" data-ver style={{ ["--i" as string]: 0 }}>
                <Ic d="M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />
                <h3>Avisa antes de vencer</h3>
                <p>As contas do mês numa lista só, com aviso no celular antes do vencimento.</p>
                <div className="s-mini"><div><span>Internet</span><em className="av">vence amanhã</em></div><div><span>Aluguel</span><em>pago</em></div></div>
              </article>
              <article className="s-quadro" data-ver style={{ ["--i" as string]: 1 }}>
                <Ic d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />
                <h3>Lê o extrato do banco</h3>
                <p>Mande o PDF do extrato e ele cadastra o que você recebe e paga todo mês. Você só confere.</p>
              </article>
              <article className="s-quadro" data-ver style={{ ["--i" as string]: 2 }}>
                <Ic d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6zM9 12l2.2 2.2L15.5 10" />
                <h3>Seus dados são só seus</h3>
                <p>Não pedimos a senha do banco nem ligamos na sua conta. Você apaga tudo quando quiser.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="s-sec s-centro">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">O app</div>
            <h2>Tudo que você mandou, organizado.</h2>
            <p className="lead">O WhatsApp é para anotar. O app é para ver: o mês, as contas e para onde o dinheiro está indo.</p></div>
            <div className="s-telas" data-rola>
              <figure><Fone nome="plano" alt="Tela do plano dos próximos meses, com dados de exemplo" /><figcaption>Os próximos meses</figcaption></figure>
              <figure><Fone nome="mes" alt="Tela do mês com o valor livre por dia, com dados de exemplo" /><figcaption>O mês e o livre por dia</figcaption></figure>
              <figure><Fone nome="resumo" alt="Tela de resumo com os gastos por categoria, com dados de exemplo" /><figcaption>Para onde o dinheiro vai</figcaption></figure>
            </div>
          </div>
        </section>

        <section className="s-sec cinza s-centro">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">Para começar</div>
            <h2>Três passos. Uns cinco minutos.</h2></div>
            <ol className="s-tres">
              <li data-ver style={{ ["--i" as string]: 0 }}><b>Crie sua conta</b><span>Nome, WhatsApp e uma senha. Não pedimos cartão.</span><small>1 minuto</small></li>
              <li data-ver style={{ ["--i" as string]: 1 }}><b>Ligue o seu WhatsApp</b><span>Um toque abre a conversa com o código pronto para enviar.</span><small>1 toque</small></li>
              <li data-ver style={{ ["--i" as string]: 2 }}><b>Conte o seu mês</b><span>Ele pergunta o que você recebe e paga. Dali em diante é só anotar o dia a dia.</span><small>4 perguntas</small></li>
            </ol>
          </div>
        </section>

        <section className="s-sec s-centro" id="preco">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">Preço</div>
            <h2>Um plano só. Tudo dentro.</h2></div>
            <div className="s-preco" data-ver="escala">
              {diasGratis > 0 && <span className="tag">{diasGratis} dias grátis</span>}
              <div className="valor"><strong className="s-num">R$ {precoTexto(preco)}</strong><span>por mês</span></div>
              <ul>
                <li>WhatsApp por texto, áudio e foto</li>
                <li>App no celular e no computador</li>
                <li>Cartões, parcelas e contas do mês</li>
                <li>Avisos antes do vencimento</li>
                <li>Cancele quando quiser, sem multa</li>
              </ul>
              <Link href="/comecar" className="s-btn cheio">Começar grátis</Link>
              <p className="miudo">Sem cartão para começar. Você só paga se quiser continuar.</p>
            </div>
          </div>
        </section>

        <section className="s-sec cinza s-centro" id="duvidas">
          <div className="s-dentro">
            <div data-ver><h2>Dúvidas comuns</h2></div>
            <div className="s-duvidas" data-ver>
              <details><summary>Preciso dar a senha do meu banco?</summary><p>Não. O Meu Banqueiro não se liga à sua conta do banco. Ele sabe só o que você conta para ele, ou o extrato que você mesmo decide mandar.</p></details>
              <details><summary>Ele mexe no meu dinheiro?</summary><p>Não. Ele não faz Pix, não paga conta e não guarda dinheiro. É um caderno que faz as contas por você. Também não indica investimento.</p></details>
              <details><summary>O que acontece quando os dias grátis acabam?</summary><p>Nada é cobrado sozinho, porque não pedimos cartão no cadastro. Se quiser continuar, você paga a mensalidade. Se não quiser, o acesso fecha e você pode pedir para apagar tudo.</p></details>
              <details><summary>Como eu cancelo?</summary><p>Por uma mensagem no próprio WhatsApp do Meu Banqueiro ou pelo app, sem multa. Pela lei, compra feita pela internet pode ser desfeita em até 7 dias com o dinheiro de volta.</p></details>
              <details><summary>Quem vê os meus dados?</summary><p>Só você. Cada pessoa tem os dados separados. As mensagens são lidas por um serviço de inteligência artificial apenas para entender o que anotar. Nada é vendido e não tem anúncio.</p></details>
              <details><summary>Funciona no iPhone e no Android?</summary><p>Sim. O WhatsApp funciona em qualquer celular. O app abre no navegador e pode ser colocado na tela de início, como um aplicativo.</p></details>
            </div>
          </div>
        </section>

        <div style={{ height: "clamp(40px, 6vw, 80px)" }} />
        <section className="s-fecho" data-rola>
          <h2 data-ver>Seu dinheiro em boas mãos.</h2>
          <p data-ver>Comece hoje e descubra, ainda esta semana, quanto dá para gastar por dia.</p>
          <Link href="/comecar" className="s-btn branco">Começar grátis</Link>
          <Carteira className="cart" />
        </section>
      </main>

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
