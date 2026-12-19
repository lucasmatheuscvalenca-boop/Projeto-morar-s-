// Quais telas têm o menu e a barra de baixo (a "casca"): usado pelo layout (servidor) e pelo CascaCerta (aparelho).

/** As telas que nunca têm menu. */
export const SEM_CASCA = /^\/(conheca|comecar|termos|bem-vindo|assinar)$/;
/** `pode`: entrou e está liberado. */
export const precisaCasca = (pode: boolean, caminho: string) => pode && !SEM_CASCA.test(caminho) && !caminho.startsWith("/presente/");
