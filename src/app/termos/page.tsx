// Termos de uso, em português simples. Página aberta.
import Link from "next/link";
import { Logo } from "@/components/Marca";
import { precoTexto, vitrine } from "@/lib/vitrine";
import "../site.css";

export const metadata = { title: "Termos de uso · Meu Banqueiro", robots: { index: true, follow: true } };
export const dynamic = "force-dynamic";

export default async function Termos() {
  const { preco, renova, diasGratis, contato } = await vitrine();
  return (
    <div className="site">
      <main className="s-texto">
        <Link href="/conheca" aria-label="Meu Banqueiro"><Logo altura={28} /></Link>
        <h1>Termos de uso</h1>
        <p>Versão de 27 de dezembro de 2026.</p>

        <h2>O que é o Meu Banqueiro</h2>
        <p>É um caderno de finanças pessoais: você anota o que ganha e gasta, pelo WhatsApp ou pelo app, e ele organiza e faz as contas. O Meu Banqueiro <b>não é banco nem instituição financeira</b>: não guarda dinheiro, não faz pagamentos, não se liga à sua conta bancária e não recomenda investimentos.</p>

        <h2>Sua conta</h2>
        <ul>
          <li>Você entra com o seu número de WhatsApp e uma senha. Cuide da senha: quem tem ela vê os seus dados.</li>
          <li>A conta é pessoal. Use o seu próprio número.</li>
          <li>É preciso ter 18 anos ou mais.</li>
        </ul>

        <h2>Período grátis e mensalidade</h2>
        <ul>
          {diasGratis > 0 && <li>Quem entra ganha {diasGratis} dias grátis, contados a partir da liberação do acesso.</li>}
          <li>{diasGratis > 0 ? "Depois, a" : "A"} mensalidade é de R$&nbsp;{precoTexto(preco)}. {renova ? "O plano anual e o pagamento de um mês só não renovam sozinhos: você só paga de novo se quiser continuar. O mensal só renova sozinho para quem escolhe assim, e pode ser cancelado quando quiser." : "Nada é cobrado sozinho: você só paga se quiser continuar."}</li>
          <li>Quem entra com um cupom de presente ou um convite ganha o período grátis que vem com ele.</li>
          <li>Se o preço mudar, avisamos antes. O período já pago não muda.</li>
        </ul>

        <h2>Cancelar e desistir</h2>
        <ul>
          <li>Você cancela quando quiser, sem multa, pelo app (Ajustes, em Minha conta) ou por mensagem no WhatsApp do Meu Banqueiro. O acesso segue até o fim do período pago.</li>
          <li>Pela lei do consumidor, quem paga pela internet pode desistir em até 7 dias e receber o valor de volta. É só pedir no Suporte do app ou pelo mesmo WhatsApp.</li>
          <li>Ao cancelar, você pode pedir para apagar todos os seus dados.</li>
        </ul>

        <h2>O que esperar do serviço</h2>
        <ul>
          <li>As contas dependem do que você informa. Confira os números antes de tomar decisões importantes.</li>
          <li>A leitura de mensagens, áudios e fotos é feita com inteligência artificial e pode errar. Você sempre pode corrigir ou apagar um lançamento.</li>
          <li>O serviço pode ficar fora do ar por pouco tempo para manutenção ou por falha de terceiros (WhatsApp,{"\u00a0"}hospedagem).</li>
        </ul>

        <h2>Uso correto</h2>
        <p>Não use o serviço para atividades ilegais, para tentar acessar dados de outras pessoas ou para sobrecarregar o sistema. Nesses casos a conta pode ser encerrada.</p>

        <h2>Seus dados</h2>
        <p>Como tratamos os seus dados está na <Link href="/privacidade">política de privacidade</Link>.</p>

        <h2>Mudanças nestes termos</h2>
        <p>Se algo importante mudar, avisamos pelo app ou pelo WhatsApp antes de valer.</p>

        <h2>Fale com a gente</h2>
        <p>O serviço é oferecido pelo Meu Banqueiro. Fale com a gente pelo próprio WhatsApp do Meu Banqueiro, pelo app{contato ? <> ou por <b>{contato}</b></> : null}.</p>
      </main>
    </div>
  );
}
