// Em que aparelho e navegador a pessoa está, para ensinar o jeito certo de pôr o app na tela.
// Só lê o texto que o navegador manda (e se a tela é de toque); não guarda nada.

export type Aparelho = "iphone" | "ipad" | "android" | "computador";
export type Navegador = "safari" | "chrome" | "edge" | "firefox" | "samsung" | "embutido" | "outro";

export interface Onde {
  aparelho: Aparelho;
  navegador: Navegador;
  /** computador da Apple: no Safari de lá o app vai para o Dock */
  mac: boolean;
}

const EMBUTIDO = /Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|Bytedance|Line\/|Snapchat|Pinterest|LinkedInApp|; wv\)/i;

/** `toques`: quantos dedos a tela aceita (o iPad se apresenta como computador da Apple, mas tem tela de toque). */
export function ondeEstou(ua: string | null | undefined, toques = 0): Onde {
  const u = ua ?? "";
  const mac = /Macintosh/i.test(u);
  const aparelho: Aparelho = /iPhone|iPod/i.test(u) ? "iphone" : /iPad/i.test(u) || (mac && toques > 1) ? "ipad" : /Android/i.test(u) ? "android" : "computador";
  const navegador: Navegador = EMBUTIDO.test(u)
    ? "embutido"
    : /SamsungBrowser/i.test(u)
      ? "samsung"
      : /EdgiOS|EdgA|Edg\//i.test(u)
        ? "edge"
        : /FxiOS|Firefox/i.test(u)
          ? "firefox"
          : /CriOS|Chrome\//i.test(u)
            ? "chrome"
            : /Safari/i.test(u)
              ? "safari"
              : "outro";
  return { aparelho, navegador, mac: mac && aparelho === "computador" };
}

export type Desenho = "compartilhar" | "mais" | "pontos" | "tracos" | "instalar" | "abrir" | "icone";
export interface Passo {
  desenho: Desenho;
  texto: string;
}
export interface Receita {
  titulo: string;
  /** quando o navegador deixa instalar com um toque, o botão aparece no lugar dos passos */
  botao: boolean;
  passos: Passo[];
}

const NOME: Record<Aparelho, string> = { iphone: "No seu iPhone", ipad: "No seu iPad", android: "No seu Android", computador: "No seu computador" };
const FIM: Passo = { desenho: "icone", texto: "Pronto. Abra sempre pelo ícone do Meu Banqueiro." };

/** O passo a passo para o aparelho e o navegador da pessoa. */
export function receita(o: Onde): Receita {
  const titulo = NOME[o.aparelho];
  const apple = o.aparelho === "iphone" || o.aparelho === "ipad";
  if (o.navegador === "embutido")
    return {
      titulo,
      botao: false,
      passos: [
        { desenho: "pontos", texto: "Você abriu por dentro de outro aplicativo. Toque nos três pontinhos, no alto da tela." },
        { desenho: "abrir", texto: apple ? "Escolha “Abrir no Safari” (ou “Abrir no navegador”)." : "Escolha “Abrir no Chrome” (ou “Abrir no navegador”)." },
        { desenho: "icone", texto: "Lá, esta página mostra como colocar o app na tela." },
      ],
    };
  if (apple) {
    const lugar = o.navegador !== "safari" ? "no alto, ao lado do endereço" : o.aparelho === "ipad" ? "no alto da tela, à direita" : "na barra de baixo";
    return {
      titulo,
      botao: false,
      passos: [
        { desenho: "compartilhar", texto: `Toque em Compartilhar, ${lugar}. Se não aparecer, toque antes nos três pontinhos.` },
        { desenho: "mais", texto: "Role a lista e toque em “Adicionar à Tela de Início”." },
        { desenho: "icone", texto: "Toque em “Adicionar”. Pronto: abra sempre pelo ícone do Meu Banqueiro." },
      ],
    };
  }
  if (o.aparelho === "android") {
    if (o.navegador === "samsung")
      return { titulo, botao: true, passos: [{ desenho: "tracos", texto: "Toque nos três tracinhos, embaixo à direita." }, { desenho: "mais", texto: "Toque em “Adicionar à” e depois em “Tela inicial”." }, FIM] };
    if (o.navegador === "firefox")
      return { titulo, botao: false, passos: [{ desenho: "pontos", texto: "Toque nos três pontinhos do navegador." }, { desenho: "instalar", texto: "Toque em “Instalar” (ou “Adicionar à tela inicial”)." }, FIM] };
    return { titulo, botao: true, passos: [{ desenho: "pontos", texto: "Toque nos três pontinhos, no alto à direita." }, { desenho: "instalar", texto: "Toque em “Adicionar à tela inicial” e depois em “Instalar”." }, FIM] };
  }
  if (o.navegador === "safari")
    return { titulo, botao: false, passos: [{ desenho: "compartilhar", texto: "Clique em Compartilhar, no alto da janela (ou no menu Arquivo)." }, { desenho: "mais", texto: "Escolha “Adicionar ao Dock”." }, { desenho: "icone", texto: "Pronto. O Meu Banqueiro fica no Dock, como um aplicativo." }] };
  if (o.navegador === "firefox")
    return { titulo, botao: false, passos: [{ desenho: "abrir", texto: "Este navegador não instala aplicativos. Abra meubanqueiro.com no Chrome ou no Edge." }, { desenho: "instalar", texto: "Lá, clique no ícone de instalar, no fim da barra de endereço." }, { desenho: "icone", texto: "Se preferir ficar aqui, guarde esta página nos favoritos." }] };
  return { titulo, botao: true, passos: [{ desenho: "instalar", texto: "Clique no ícone de instalar, no fim da barra de endereço (ou no menu do navegador, em “Instalar Meu Banqueiro”)." }, { desenho: "icone", texto: "Confirme em “Instalar”. O app abre numa janela só dele e ganha um ícone no computador." }] };
}

/** A versão do Safari (o iOS 26 congela a do sistema no texto do navegador, mas a do Safari segue: "Version/26.0"). */
export function versaoSafari(ua: string | null | undefined): number {
  const m = /Version\/(\d+)/.exec(ua ?? "");
  return m ? Number(m[1]) : 0;
}

/**
 * Onde fica, na tela, o botão que começa a instalação no iPhone, no iPad e no Mac (a Apple não deixa o site instalar sozinho).
 * - "pontos-baixo": os três pontinhos ⋯ do Safari, embaixo à direita (iOS 26, barra compacta, a que vem de fábrica)
 * - "compartilhar-baixo": Compartilhar no meio da barra de baixo (iOS 18 ou antes, e iOS 26 com a barra "Embaixo" ou "No alto")
 * - "compartilhar-alto": Compartilhar no alto, à direita (iPad, iPhone deitado, Chrome do iPhone)
 * - "menu-alto": o menu Arquivo, na barra do alto da tela do Mac
 */
export type Lugar = "pontos-baixo" | "compartilhar-baixo" | "compartilhar-alto" | "menu-alto";

export interface Guia {
  /** o primeiro é o mais provável; "Mostrar outro lugar" passa para o próximo */
  lugares: Lugar[];
  /** o nome do botão: no Mac, o app vai para o Dock */
  botao: string;
  /** distância da seta até a borda direita, quando o botão fica no alto (px) */
  direita: number;
}

/** O guia com a seta para quem está num aparelho da Apple; null quando o melhor é a lista de passos (ou o botão de verdade). */
export function guiaApple(o: Onde, ua: string | null | undefined, deitado = false): Guia | null {
  if (o.navegador === "embutido") return null;
  const v = versaoSafari(ua);
  if (o.aparelho === "iphone") {
    if (o.navegador === "safari") {
      const novo = v >= 26;
      const lugares: Lugar[] = deitado
        ? novo ? ["compartilhar-alto", "pontos-baixo", "compartilhar-baixo"] : ["compartilhar-alto", "compartilhar-baixo"]
        : novo ? ["pontos-baixo", "compartilhar-baixo", "compartilhar-alto"] : ["compartilhar-baixo", "compartilhar-alto"];
      return { lugares, botao: "Instalar o app", direita: deitado ? 96 : 30 };
    }
    if (o.navegador === "chrome") return { lugares: ["compartilhar-alto", "pontos-baixo"], botao: "Instalar o app", direita: 30 };
    return null;
  }
  if (o.aparelho === "ipad") {
    if (o.navegador === "safari" || o.navegador === "chrome") return { lugares: ["compartilhar-alto"], botao: "Instalar o app", direita: o.navegador === "chrome" ? 30 : 104 };
    return null;
  }
  if (o.mac && o.navegador === "safari" && v >= 17) return { lugares: ["menu-alto"], botao: "Adicionar ao Dock", direita: 0 };
  return null;
}
