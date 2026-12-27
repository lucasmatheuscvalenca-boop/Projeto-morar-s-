// O pedido de ajuda de quem está chegando, do jeito que as pessoas escrevem: "oq vc faz?", "como faço pra usar?", "o que eu
// mando?". Vale no WhatsApp e no app. Só a mensagem inteira: "como funciona o cartão?" e "ajuda gastos" têm resposta própria.
import { fold } from "./text";

const PEDE_AJUDA = /^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite)[\s,!.]+)?(?:(?:me )?ajuda(?: (?:aqui|ai|por favor|pfv))?|preciso de ajuda|menu|help|comandos|como (?:isso |isto |e que )?funciona(?: (?:isso|isto|aqui))?|\?|(?:ver )?exemplos|(?:o que|oq|oque|q) (?:que )?(?:voce|vc|tu|voces|vcs) (?:faz|fazem|sabe fazer|consegue fazer|pode fazer)|pra que (?:voce |vc |isso |isto )?serve(?: isso| isto)?|(?:o que|oq|oque) (?:eu )?(?:posso|devo|tenho que|preciso) (?:fazer|mandar|escrever|falar|pedir|te mandar)(?: aqui)?|(?:o que|oq|oque) (?:eu )?(?:mando|faco|escrevo)(?: aqui| agora)?|(?:e )?como (?:e que )?(?:(?:eu )?(?:faco|faz) (?:pra|para) )?(?:eu )?(?:uso|usa|usar|comeco|comecar|anoto|anotar|mexo|mexer)(?: (?:isso|isto|aqui|o app|o aplicativo|o meu banqueiro|com isso|nisso|voce|vc|um gasto|os gastos|meus gastos|gastos))?|(?:nao )?(?:sei|entendi)(?: como)? (?:usar|como usa|como funciona|como usar)|quem (?:e|eh) (?:voce|vc)|ver tudo|ver tudo que (?:voce|vc) faz|ver tudo que eu faco)[\s!.?]*$/;

/** "Oi, quem é você?" no WhatsApp: quer saber quem fala, e não escolher um assunto num menu. */
const QUEM_E = /^(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite)[\s,!.]+)?(?:(?:mas )?quem (?:e|eh) (?:voce|vc|tu)|(?:voce|vc) (?:e|eh) quem)(?: mesmo)?[\s!.?]*$/;
export const perguntaQuemE = (texto: string): boolean => QUEM_E.test(fold(texto).replace(/\s+/g, " ").trim());
export const QUEM_SOU = "Sou o Meu Banqueiro. Você me conta o que gasta e recebe, e eu te digo quanto ainda dá para gastar.\nExperimente mandar: *mercado 45*.";

export const pedeAjuda = (texto: string): boolean => PEDE_AJUDA.test(fold(texto).replace(/\s+/g, " ").trim());
