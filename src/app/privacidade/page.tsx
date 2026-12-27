// Política de privacidade (página aberta; a Meta exige uma para o app do WhatsApp).
import Link from "next/link";
import { Logo } from "@/components/Marca";
import { vitrine } from "@/lib/vitrine";
import "../site.css";

export const metadata = { title: "Privacidade · Meu Banqueiro", robots: { index: true, follow: true } };

export const dynamic = "force-dynamic";

export default async function Privacidade() {
  const { contato } = await vitrine();
  return (
    <div className="site">
      <main className="s-texto">
        <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={28} /></Link>
        <h1>Política de privacidade</h1>
        <p>Versão de 27 de dezembro de 2026.</p>

        <h2>O que guardamos</h2>
        <ul>
          <li><b>Do cadastro:</b> seu nome, seu número de WhatsApp e a senha (guardada embaralhada, ninguém consegue ler).</li>
          <li><b>Se você entrar com o Google:</b> o nome da conta e o identificador que o Google nos dá para reconhecer você. Não guardamos o seu e-mail e não vemos mais nada da sua conta do Google.</li>
          <li><b>Do uso:</b> os ganhos, gastos, contas, cartões e saldos que você informa, as últimas mensagens trocadas com o banqueiro e o que você contar sobre como recebe e como vive, para ele aconselhar melhor. Para ver, mande “o que você sabe de mim?”; para apagar, “esquece tudo que você sabe de mim”.</li>
          <li><b>Do aparelho:</b> o necessário para mandar avisos no celular, se você ativar.</li>
          <li><b>Do Instagram:</b> se você comentar nas nossas publicações ou escrever no nosso direct, o seu nome de perfil e o que você escreveu, por até 30 dias, para responder. Parte das respostas é automática.</li>
        </ul>
        <p>Não pedimos senha de banco nem guardamos número de cartão: o pagamento é feito na página do Asaas. O seu CPF só é pedido para pagar: vai para o Asaas e não fica no app. Se você cadastrar a sua chave Pix para receber de alguém, ela fica guardada com os seus dados. Mensagens de números sem conta são ignoradas e não ficam guardadas.</p>

        <h2>Para que usamos</h2>
        <p>Só para o serviço funcionar: anotar o que você manda, fazer as contas, mostrar o seu mês e avisar de vencimentos. A base é o contrato com você (os termos de uso). Não vendemos dados, não mostramos anúncios e não mandamos propaganda.</p>

        <h2>Quem vê</h2>
        <p>Os dados de cada pessoa ficam separados, e outras pessoas que usam o app não veem os seus. Para funcionar, usamos estes serviços, que recebem apenas o necessário:</p>
        <ul>
          <li><b>Meta (WhatsApp e Instagram):</b> entrega as mensagens.</li>
          <li><b>Google:</b> confirma quem é você, só se você escolher entrar com o Google.</li>
          <li><b>Anthropic (Claude):</b> lê o texto da mensagem, a foto ou o extrato para entender o que anotar. Para responder às suas perguntas, recebe junto o resumo do seu mês (o que entra, as contas, os últimos gastos, as metas e as dívidas que você anotou), o que você contou sobre como recebe e sobre você, e as últimas mensagens da conversa. Para ver o que está guardado, mande <i>o que você sabe de mim?</i>; para apagar, <i>esquece tudo que você sabe de mim</i>.</li>
          <li><b>Serviço de transcrição (Groq ou OpenAI):</b> transforma o áudio em texto.</li>
          <li><b>Asaas:</b> recebe o pagamento do seu plano, com o seu nome e os dados que você informa para pagar, como o CPF.</li>
          <li><b>Vercel e Upstash:</b> hospedagem e banco de dados.</li>
        </ul>
        <p>Alguns desses serviços ficam fora do Brasil.</p>

        <h2>Por quanto tempo</h2>
        <p>Enquanto a sua conta existir. Se você cancelar e pedir, apagamos os seus dados e tudo que você anotou. Quando a conta é apagada, fica só o registro dos pagamentos (plano, valor e datas), sem o seu nome. O Asaas guarda os dados do pagamento pelas regras dele. As cópias de segurança de cada dia ficam guardadas por até 120 dias. Quando a conta é apagada, as que ainda existirem somem sozinhas nesse mesmo prazo.</p>

        <h2 id="exclusao">Seus direitos e a exclusão dos dados</h2>
        <p>Você pode pedir para ver, corrigir, levar ou apagar os seus dados a qualquer momento, por mensagem no WhatsApp do Meu Banqueiro ou pelo app (em Suporte; a sua cópia você baixa em Ajustes). Respondemos em até 15 dias. No app, você também pode apagar lançamentos e começar do zero sozinho.</p>

        <h2>Quem responde pelos dados</h2>
        <p>O Meu Banqueiro é o responsável pelos dados que você anota aqui. Para pedir uma cópia, corrigir ou apagar, fale pelo WhatsApp do Meu Banqueiro, pelo app{contato ? <> ou por <b>{contato}</b></> : null}.</p>

        <h2>Segurança</h2>
        <p>A conexão é protegida, as chaves ficam cifradas e o acesso é por senha, Face ID ou digital. Se acontecer um incidente que possa te afetar, avisamos você e a autoridade de proteção de dados.</p>

        <h2>Marcas e créditos</h2>
        <p>Os desenhos das marcas que aparecem nos lançamentos servem só para reconhecer cada gasto; as marcas pertencem aos seus donos. Os desenhos vêm das coleções Simple Icons (CC0) e Arcticons (CC BY-SA 4.0).</p>

        <p><Link href="/termos">Termos de uso</Link></p>
      </main>
    </div>
  );
}
