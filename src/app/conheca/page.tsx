// O site do Meu Banqueiro: o que vê quem ainda não tem conta. Todos os números e conversas são inventados.
import type { Metadata } from "next";
import Link from "next/link";
import { Anel, Logo } from "@/components/Marca";
import { Carteira } from "@/components/Carteira";
import { precoTexto, vitrine } from "@/lib/vitrine";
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
  openGraph: { title: "Meu Banqueiro · Quanto dá para gastar hoje?", description: DESCRICAO, url: "https://meubanqueiro.com/conheca", siteName: "Meu Banqueiro", locale: "pt_BR", type: "website" },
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
  const { preco, diasGratis } = await vitrine();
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
            <a href="#conta">A conta</a>
            <a href="#como">Como funciona</a>
            <a href="#app">O app</a>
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
            <div className="s-abre-texto">
            <span className="s-selo"><i />Pelo WhatsApp, do seu jeito</span>
            <h1>Quanto dá para <em>gastar hoje?</em></h1>
            <p className="sub">Você conta o que gastou, por texto, áudio ou foto. O Meu Banqueiro tira as contas do mês, guarda a sua parte e responde com um número só.</p>
            <div className="acoes">
              <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
              <a href="#como" className="s-btn claro">Ver como funciona</a>
            </div>
            <p className="nota">{temGratis ? `${gratis}. Sem cartão. Sem pedir a senha do seu banco.` : `R$ ${precoTexto(preco)} por mês. 7 dias para desistir. Sem pedir a senha do seu banco.`}</p>
            </div>
            <div className="s-palco" aria-hidden="true">
              <Fone nome="mes" alt="" />
              <div className="s-flut a"><small>Livre por dia</small><b className="s-num verde">R$ <span data-conta="84">84</span></b></div>
              <div className="s-flut b">gastei 42 no mercado</div>
              <div className="s-flut c"><Anel tamanho={38} /><div><small>Meta de guardar</small><b className="s-num"><span data-conta="30">30</span>%</b></div></div>
            </div>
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
              <div><span>Contas e cartão</span><i /><b className="s-num">− 1.260,00</b></div>
              <div className="guarda"><span>Para guardar (30%)</span><i /><b className="s-num">− 1.260,00</b></div>
              <div className="soma"><span>Livre no mês</span><i /><b className="s-num">1.680,00</b></div>
              <div><span>Dias que faltam no mês</span><i /><b className="s-num">÷ 20</b></div>
              <div className="fim"><span>Dá para gastar por dia</span><strong className="s-num">R$ <span data-conta="84">84</span></strong></div>
            </div>
          </div>
        </section>

        <section className="s-sec cinza" id="como">
          <div className="s-dentro">
            <div data-ver><h2>Um dia normal, com a conta sempre feita.</h2>
            <p className="lead">Você manda do seu jeito, por texto, áudio ou foto. Ele anota e já devolve quanto ainda dá para gastar.</p></div>
            <Dia />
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
                <ul className="s-tem"><li>Vários cartões</li><li>Parcelas mês a mês</li><li>Fatura do mês que vem</li></ul>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu" data-passo>tênis 539,40 em 6x no cartão</div>
                <div className="s-bolha ele" data-passo="1300"><span className="certo">✓ Anotado</span><br />Entra na fatura de janeiro, em 6 parcelas.</div>
                <dl className="s-prova" data-passo="1100">
                  <div data-passo="500"><dt>Fatura de janeiro</dt><i /><dd className="s-num">R$ 1.240,00</dd></div>
                  <div data-passo="700"><dt>Tênis · 1 de 6</dt><i /><dd className="s-num">R$ 89,90</dd></div>
                  <div data-passo="700"><dt>Fevereiro a junho</dt><i /><dd className="s-num">R$ 89,90 por mês</dd></div>
                </dl>
              </Cena>
            </div>

            <div className="s-feito vira" data-ver>
              <div>
                <h3>Guardar vem primeiro.</h3>
                <p>Você escolhe quanto quer guardar. Essa parte sai da conta antes de virar gasto. O anel da marca é isso: uma parte para viver, outra guardada.</p>
                <ul className="s-tem"><li>Meta de guardar</li><li>Reserva</li><li>Planos: viagem, casa, carro</li></ul>
              </div>
              <Cena className="s-mostra s-guarda">
                <div className="s-anel" data-passo><Anel tamanho={150} /></div>
                <dl className="s-prova" data-passo="900">
                  <div data-passo="500"><dt>Guardado este mês</dt><i /><dd className="s-num verde">R$ 1.260,00</dd></div>
                  <div data-passo="700"><dt>Reserva</dt><i /><dd className="s-num verde">R$ 3.540,00</dd></div>
                  <div data-passo="700"><dt>Para viver</dt><i /><dd className="s-num">R$ 1.680,00</dd></div>
                </dl>
              </Cena>
            </div>

            <div className="s-feito" data-ver>
              <div>
                <h3>Avisa antes de vencer.</h3>
                <p>As contas do mês ficam numa lista só. Na véspera chega um aviso no celular, e para dar baixa é só dizer que pagou.</p>
                <ul className="s-tem"><li>Contas do mês</li><li>Aviso no celular</li><li>No seu calendário</li></ul>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha ele" data-passo>Amanhã vence a internet, <b>R$ 99,90</b>.</div>
                <div className="s-bolha eu" data-passo="1500">paguei a internet</div>
                <div className="s-bolha ele" data-passo="1300"><span className="certo">✓ Internet paga</span><br />Falta o aluguel, que vence dia 10.</div>
                <dl className="s-prova" data-passo="1100">
                  <div data-passo="500"><dt>Internet</dt><i /><dd className="verde">pago</dd></div>
                  <div data-passo="700"><dt>Aluguel</dt><i /><dd className="av">vence dia 10</dd></div>
                </dl>
              </Cena>
            </div>

            <div className="s-feito vira" data-ver>
              <div>
                <h3>Lê o extrato do banco.</h3>
                <p>Mande o extrato e ele cadastra o que você recebe e paga todo mês. Você só confere. Não pedimos a senha do banco nem ligamos na sua conta.</p>
                <ul className="s-tem"><li>PDF</li><li>Foto</li><li>Arquivo do banco</li></ul>
              </div>
              <Cena className="s-mostra">
                <div className="s-bolha eu arquivo" data-passo><span>PDF</span>extrato-novembro.pdf</div>
                <div className="s-bolha ele" data-passo="1500">Achei <b>2 ganhos</b> e <b>7 contas</b> que se repetem todo mês. Confere a lista?</div>
                <dl className="s-prova" data-passo="1100">
                  <div data-passo="500"><dt>Salário</dt><i /><dd className="s-num verde">R$ 4.200,00</dd></div>
                  <div data-passo="600"><dt>Aluguel</dt><i /><dd className="s-num">R$ 1.100,00</dd></div>
                  <div data-passo="600"><dt>Internet</dt><i /><dd className="s-num">R$ 99,90</dd></div>
                </dl>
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
              <li data-ver style={{ ["--i" as string]: 2 }}><b>Conte o seu mês</b><span>Ele faz 4 perguntas: o que você recebe e o que paga. Dali em diante é só anotar o dia a dia.</span></li>
            </ol>
          </div>
        </section>

        <section className="s-sec s-confia">
          <div className="s-dentro">
            <div data-ver><h2>Feito para você confiar.</h2>
            <p className="lead">Ele sabe só o que você conta. O dinheiro continua no seu banco.</p></div>
            <ul className="s-garantias" data-ver>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="10" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg></i><b>Sem a senha do banco</b><span>Ele não se liga à sua conta. Você anota, ou manda o extrato se quiser.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></svg></i><b>Não mexe no seu dinheiro</b><span>Não faz Pix, não paga conta e não guarda valor. Só faz as contas.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.2-4 4.2-6 8-6s6.8 2 8 6" /></svg></i><b>Seus dados são só seus</b><span>Cada pessoa tem os dados separados. Nada é vendido e não tem anúncio.</span></li>
              <li><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4v4h4" /></svg></i><b>7 dias para desistir</b><span>Não gostou, é só pedir pelo suporte e o dinheiro volta.</span></li>
            </ul>
          </div>
        </section>

        <section className="s-sec cinza" id="preco">
          <div className="s-dentro">
            <div className="s-preco-um">
              <div data-ver><h2>Um app, tudo dentro. Um preço só.</h2>
              <p className="lead">{temGratis ? `Você começa com ${diasGratis} dias grátis, sem cartão. Só paga se quiser continuar.` : "Sem taxa escondida e sem fidelidade. Você tem 7 dias para desistir com o dinheiro de volta."}</p></div>
              <div className="s-cartao-preco" data-ver>
                <b>Meu Banqueiro completo</b>
                <strong className="s-num">R$ {precoTexto(preco)}<small> por mês</small></strong>
                <ul className="s-inclui">
                  <li>WhatsApp por texto, áudio e foto</li>
                  <li>App no celular e no computador</li>
                  <li>Cartões, parcelas e contas do mês</li>
                  <li>Avisos antes do vencimento</li>
                  <li>Leitura do extrato do banco</li>
                  <li>Sem anúncio e sem venda de dados</li>
                </ul>
                <Link href="/comecar" className="s-btn cheio">{chamar}</Link>
                <p>{temGratis ? "Sem cartão para começar." : "7 dias para testar. Não gostou, devolvemos o dinheiro."}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="s-sec" id="duvidas">
          <div className="s-dentro s-duas">
            <div data-ver><h2>Dúvidas comuns</h2></div>
            <div className="s-duvidas" data-ver>
              <details><summary>Preciso dar a senha do meu banco?</summary><p>Não. O Meu Banqueiro não se liga à sua conta do banco. Ele sabe só o que você conta para ele, ou o extrato que você mesmo decide mandar.</p></details>
              <details><summary>Ele mexe no meu dinheiro?</summary><p>Não. Ele não faz Pix, não paga conta e não guarda dinheiro. É um caderno que faz as contas por você. Também não indica investimento.</p></details>
              {temGratis ? (<details><summary>O que acontece quando os dias grátis acabam?</summary><p>Nada é cobrado sozinho, porque não pedimos cartão no cadastro. Se quiser continuar, você paga a mensalidade. Se não quiser, o acesso fecha e você pode pedir para apagar tudo.</p></details>) : (<><details><summary>Como funciona o pagamento?</summary><p>Você cria a conta e, na hora de pagar, escolhe entre mensal e anual (o anual sai mais barato), por Pix ou cartão. Nada é renovado sozinho: perto do fim, o app avisa e você decide se continua. Quem recebe um cupom de presente começa com um mês grátis.</p></details>
              <details><summary>E se eu esquecer a senha?</summary><p>Você pede pelo próprio WhatsApp. O banqueiro confirma que é você e manda um link para criar a senha nova.</p></details></>)}
              <details><summary>Como eu cancelo?</summary><p>Por uma mensagem no próprio WhatsApp do Meu Banqueiro ou pelo app, sem multa. Pela lei, compra feita pela internet pode ser desfeita em até 7 dias com o dinheiro de volta.</p></details>
              <details><summary>Quem vê os meus dados?</summary><p>Só você. Cada pessoa tem os dados separados. As mensagens são lidas por um serviço de inteligência artificial apenas para entender o que anotar. Nada é vendido e não tem anúncio.</p></details>
              <details><summary>Funciona no iPhone e no Android?</summary><p>Sim. O WhatsApp funciona em qualquer celular. O app abre no navegador e pode ser colocado na tela de início, como um aplicativo.</p></details>
            </div>
          </div>
        </section>

        <section className="s-fecho" data-rola>
          <h2 data-ver>Seu dinheiro em boas mãos.</h2>
          <p data-ver>Comece hoje e descubra, ainda esta semana, quanto dá para gastar por dia.</p>
          <Link href="/comecar" className="s-btn branco">{chamar}</Link>
          <Carteira className="cart" />
        </section>
      </main>

      <div className="s-barra" data-barra>
        <span><b>R$ {precoTexto(preco)}</b> por mês · 7 dias para desistir</span>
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
