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

export default async function Conheca() {
  const { preco, anual, diasGratis } = await vitrine();
  // a ancoragem: o anual dividido por 12, ao lado do mensal cheio
  const porMesNoAnual = Math.floor((anual / 12) * 100) / 100;
  const desconto = Math.floor((1 - anual / (preco * 12)) * 100);
  const gratis = diasGratis > 0 ? `${diasGratis} dias grátis` : "Comece hoje";
  const temGratis = diasGratis > 0;
  const chamar = temGratis ? "Começar grátis" : "Criar minha conta";
  return (
    <div className="site">
      <Movimento />
      <header className="s-topo">
        <div className="s-dentro">
          <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={30} className="logo" /></Link>
          <nav aria-label="Seções">
            <a href="#como">Como funciona</a>
            <a href="#conta">A conta</a>
            <a href="#preco">Preço</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <Link href="/login" className="entrar">Entrar</Link>
          <Link href="/comecar" className="s-btn cheio pequeno">{chamar}</Link>
        </div>
      </header>

      <main>
        <section className="s-abre" data-rola>
          <div className="s-dentro">
            <span className="s-selo"><i />Pelo WhatsApp, do seu jeito</span>
            <h1>Quanto dá para <em>gastar hoje?</em></h1>
            <p className="sub">Você conta o que gastou, por texto, áudio ou foto. O Meu Banqueiro tira as contas do mês, guarda a sua parte e responde com um número só.</p>
            <div className="acoes">
              <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
              <a href="#como" className="s-btn claro">Ver como funciona</a>
            </div>
            <p className="nota">{temGratis ? `${gratis}. Sem cartão. Sem pedir a senha do seu banco.` : "Sem fidelidade. Sem pedir a senha do seu banco."}</p>
            <div className="s-palco" aria-hidden="true">
              <Fone nome="mes" alt="" />
              <div className="s-flut a"><small>Livre por dia</small><b className="s-num verde">R$ <span data-conta="250">250</span></b></div>
              <div className="s-flut b">gastei 42 no mercado</div>
              <div className="s-flut c"><Anel tamanho={38} /><div><small>Meta de guardar</small><b className="s-num"><span data-conta="30">30</span>%</b></div></div>
            </div>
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
                      <div className="s-bolha eu" data-de="1" data-b="1">gastei 42 no mercado</div>
                      <div className="s-bolha ele" data-de="1" data-b="2"><span className="certo">✓ Anotado</span><br />Mercado · <b>R$ 42,00</b><br />Livre hoje: <b>R$ 42</b></div>
                      <div className="s-bolha eu audio" data-de="2" data-b="3"><span className="tri" /><span className="s-onda">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>0:06</div>
                      <div className="s-bolha ele" data-de="2" data-b="4">Ouvi: “uber 18 e almoço 27”<br /><span className="certo">✓ 2 gastos anotados</span></div>
                      <div className="s-bolha eu foto" data-de="3" data-b="5"><div className="s-nota">FARMÁCIA BOA<u />1x dipirona 9,90<br />1x protetor 39,90<u /><b><span>TOTAL</span><span>49,80</span></b></div></div>
                      <div className="s-bolha ele" data-de="3" data-b="6"><span className="certo">✓ Anotado</span><br />Farmácia · <b>R$ 49,80</b></div>
                      <div className="s-bolha eu" data-de="4" data-b="7">quanto posso gastar hoje?</div>
                      <div className="s-bolha ele" data-de="4" data-b="8">Hoje dá <b>R$ 84</b>.<br />Até o salário, dia 5, são <b>R$ 1.680</b> livres.</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="trilho" aria-hidden="true"><i /></div>
          </div>
        </section>

        <section className="s-sec">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">O que ele cuida</div>
            <h2>Menos susto no fim do mês.</h2></div>
            <div className="s-cuida">
              <div className="s-item" data-ver>
                <h3>Cartão no mês certo</h3>
                <div>
                  <p>A compra de hoje entra na fatura em que ela vai ser paga. E as parcelas somem sozinhas quando acabam.</p>
                  <dl className="s-prova"><div><dt>Fatura de janeiro</dt><i /><dd className="s-num">R$ 1.240</dd></div><div><dt>Tênis · 3 de 6</dt><i /><dd className="s-num">R$ 89,90</dd></div></dl>
                </div>
              </div>
              <div className="s-item" data-ver>
                <h3>Guardar vem primeiro</h3>
                <div>
                  <p>Você escolhe quanto quer guardar. Essa parte sai da conta antes de virar gasto. O anel da marca é isso: uma parte para viver, outra guardada.</p>
                  <dl className="s-prova"><div><dt>Reserva</dt><i /><dd className="s-num verde">R$ 3.540</dd></div></dl>
                </div>
              </div>
              <div className="s-item" data-ver>
                <h3>Avisa antes de vencer</h3>
                <div>
                  <p>As contas do mês numa lista só, com aviso no celular antes do vencimento.</p>
                  <dl className="s-prova"><div><dt>Internet</dt><i /><dd className="av">vence amanhã</dd></div><div><dt>Aluguel</dt><i /><dd className="verde">pago</dd></div></dl>
                </div>
              </div>
              <div className="s-item" data-ver>
                <h3>Lê o extrato do banco</h3>
                <div><p>Mande o PDF do extrato e ele cadastra o que você recebe e paga todo mês. Você só confere.</p></div>
              </div>
              <div className="s-item" data-ver>
                <h3>Seus dados são só seus</h3>
                <div><p>Não pedimos a senha do banco nem ligamos na sua conta. Você apaga tudo quando quiser.</p></div>
              </div>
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
              <li data-ver style={{ ["--i" as string]: 0 }}><b>Crie sua conta</b><span>{temGratis ? "Nome, WhatsApp e uma senha. Não pedimos cartão." : "Nome, WhatsApp e uma senha. Depois você escolhe o plano, mensal ou anual."}</span><small>1 minuto</small></li>
              <li data-ver style={{ ["--i" as string]: 1 }}><b>Ligue o seu WhatsApp</b><span>Um toque abre a conversa com o código pronto para enviar.</span><small>1 toque</small></li>
              <li data-ver style={{ ["--i" as string]: 2 }}><b>Conte o seu mês</b><span>Ele pergunta o que você recebe e paga. Dali em diante é só anotar o dia a dia.</span><small>4 perguntas</small></li>
            </ol>
          </div>
        </section>

        <section className="s-sec s-centro" id="preco">
          <div className="s-dentro">
            <div data-ver><div className="s-olho">Preço</div>
            <h2>Tudo dentro. Você escolhe como pagar.</h2></div>
            <div className="s-preco" data-ver="escala">
              {diasGratis > 0 && <span className="tag">{diasGratis} dias grátis</span>}
              <div className="s-dois">
                <div className="s-plano escolhido">
                  {desconto > 0 && <em>{desconto}% de desconto</em>}
                  <b>Anual</b>
                  <s>R$ {precoTexto(preco)} por mês</s>
                  <strong className="s-num">R$ {precoTexto(porMesNoAnual)} <small>por mês</small></strong>
                  <span>R$ {precoTexto(anual)} por ano, em até 12x ou à vista no Pix</span>
                </div>
                <div className="s-plano">
                  <b>Mensal</b>
                  <strong className="s-num">R$ {precoTexto(preco)} <small>por mês</small></strong>
                  <span>paga mês a mês, para quando quiser</span>
                </div>
              </div>
              <ul>
                <li>WhatsApp por texto, áudio e foto</li>
                <li>App no celular e no computador</li>
                <li>Cartões, parcelas e contas do mês</li>
                <li>Avisos antes do vencimento</li>
                <li>Cancele quando quiser, sem multa</li>
              </ul>
              <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
              <p className="miudo">{temGratis ? "Sem cartão para começar. Você só paga se quiser continuar." : "Mensal ou anual com desconto. Recebeu um cupom de presente? Use no cadastro."}</p>
            </div>
          </div>
        </section>

        <section className="s-sec cinza s-centro" id="duvidas">
          <div className="s-dentro">
            <div data-ver><h2>Dúvidas comuns</h2></div>
            <div className="s-duvidas" data-ver>
              <details><summary>Preciso dar a senha do meu banco?</summary><p>Não. O Meu Banqueiro não se liga à sua conta do banco. Ele sabe só o que você conta para ele, ou o extrato que você mesmo decide mandar.</p></details>
              <details><summary>Ele mexe no meu dinheiro?</summary><p>Não. Ele não faz Pix, não paga conta e não guarda dinheiro. É um caderno que faz as contas por você. Também não indica investimento.</p></details>
              {temGratis ? (<details><summary>O que acontece quando os dias grátis acabam?</summary><p>Nada é cobrado sozinho, porque não pedimos cartão no cadastro. Se quiser continuar, você paga a mensalidade. Se não quiser, o acesso fecha e você pode pedir para apagar tudo.</p></details>) : (<details><summary>Como funciona o pagamento?</summary><p>Você cria a conta e escolhe o plano: mensal, ou anual com desconto, por Pix ou cartão. Nada é renovado sozinho. Quem recebe um cupom de presente começa com um mês grátis.</p></details>)}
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
          <Link href="/comecar" className="s-btn branco">{chamar}</Link>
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
