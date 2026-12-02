// Página pública exigida pela Meta para publicar o app do WhatsApp (modo "Ao vivo").
export const metadata = { title: "Privacidade · Meu Banqueiro" };

export default function Privacidade() {
  return (
    <main className="stack" style={{ maxWidth: 640, margin: "0 auto", padding: "32px 16px 48px", lineHeight: 1.55 }}>
      <h1 style={{ margin: 0, fontSize: 26, textTransform: "uppercase" }}>Política de privacidade</h1>
      <p className="muted small" style={{ margin: 0 }}>Meu Banqueiro · app de uso pessoal</p>

      <h2 style={{ fontSize: 18, marginBottom: 0 }}>Quem usa</h2>
      <p style={{ margin: 0 }}>Este app é de uso pessoal e atende uma única pessoa, o próprio dono. Não é oferecido ao público, não tem cadastro e só abre com senha.</p>

      <h2 style={{ fontSize: 18, marginBottom: 0 }}>O que é guardado</h2>
      <p style={{ margin: 0 }}>Os lançamentos financeiros que o dono faz pelo app ou pelo WhatsApp (valores, descrições e datas). As mensagens do WhatsApp são lidas só para fazer esses lançamentos. Mensagens de qualquer outro número são ignoradas e não são guardadas.</p>

      <h2 style={{ fontSize: 18, marginBottom: 0 }}>Onde fica e com quem é compartilhado</h2>
      <p style={{ margin: 0 }}>Os dados ficam num banco de dados privado (Upstash), ligado à hospedagem do app (Vercel), com chaves de acesso criptografadas. Nada é vendido nem compartilhado. Quando o dono liga o Claude no WhatsApp, o texto da mensagem é enviado à API da Anthropic apenas para ser interpretado.</p>

      <h2 id="exclusao" style={{ fontSize: 18, marginBottom: 0 }}>Exclusão de dados</h2>
      <p style={{ margin: 0 }}>O dono pode exportar ou substituir todos os dados em Ajustes → Backup e apagar o armazenamento a qualquer momento no painel da hospedagem. Como o app não coleta dados de outras pessoas, não há dados de terceiros a excluir.</p>
      <h2 style={{ fontSize: 18, marginBottom: 0 }}>Marcas e créditos</h2>
      <p style={{ margin: 0 }}>Os desenhos das marcas que aparecem nos lançamentos servem só para reconhecer cada gasto; as marcas pertencem aos seus donos. Os desenhos vêm das coleções Simple Icons (CC0) e Arcticons (CC BY-SA 4.0).</p>
    </main>
  );
}
