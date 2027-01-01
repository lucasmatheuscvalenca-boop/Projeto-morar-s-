// Executa o que a mensagem pediu (do WhatsApp ou do campo rápido do app) e monta a resposta.

import { contaEPergunta, fatoEPergunta, emendaDoCartao, fechouACompra, lerCompraNaDuvida, pagouACompra, semChamar, podeComprar } from "./compraNaDuvida";
import { desistiuDaCompra, eACompraFalada, nomesRecentes, respostaDeQuemDesistiu } from "./compraDesistida";
import { aiExtrato, aiNomes, aiParse, aiPergunta, aiRevisarArquivo, temSenha, type AiContext, type Anexo, type FaturaDoClaude } from "./ai";
import { aplicarFaturas, casarFaturasPagas, receberFaturaCsv, responderCartaoDaFatura, responderFaturaPendente, type RespostaFatura } from "./faturaLida";
import { guardarRetrato, legendaRetrato, parcelasDosGrupos, retratoDe, retratoTexto, type ParcelaRetrato, type RetratoDados } from "./retrato";
import { compararComAnotados, lerExtratoCompleto, mesesDoArquivo, mesesDoExtrato, listaMeses, mesclarExtrato, mesesLidos, NAO_E_GASTO, pareceExtrato, recorrentes, VOLTOU, type GrupoExtrato, type LancamentoExtrato, pagamentosDasFixas } from "./extrato";
import { aiState, MODELO_LEVE, urlDoApp } from "./config";
import { comReserva, estimarDocumento, estimarMensagem, estimarPergunta, SemVaga } from "./gasto";
import { montarExtrato, pedacoDoArquivo, pedacoDosGrupos, type ExtratoMontado, type PedacoLido } from "./extratoLinhas";
import type { ExtratoDeArquivo, NomeLido } from "./extratoArquivo";
import { guardarNoHistorico, mesesDoHistorico, mesesEmPalavras } from "./historico";
import { escolhaDosMeses, faltaEscolherMeses, linhaDosMeses, respostaDosMeses } from "./mesesAntigos";
import { addDays, addMonths, daysBetween, daysInMonth, isoDate, formatDay, hourIn, mesNoAlcance, monthDiff, monthFirst, monthKeyOf, monthLast, monthName, monthShort, parseISO, todayISO, weekday, diaLocal } from "./dates";
import { aindaVem, recurringForMonth, comoEra, entraSemDono, escolheGuardar, fixoDeTodoMes, viveDeSalario, cartaoDaCompra, cartaoDaPrevisao, chaveFaturaPaga, computeAll, datasDoCartaoEstranhas, ehNomeDeFatura, faturaDaCompra, faturaDoMesPorCartao, faturasDaPrevisao, faturasDoCartao, datasNoMes, DEVOLVIDO, diasFechaVence, ehContaDaFatura, contaNoMes, DIAS_SEMANA, listaCartoes, mesDaFatura, NOME_FORMA, pagasNaSemana, textoDaFatura, valorNoMes, vezesNoMes, type Bill, type CartaoCfg, type Computed, type IncomeView, type MonthView, type Recurring } from "./finance";
import { money, pct, r2, parseValor } from "./money";
import { BANCOS_RE, diaOuMesDito, doMesPedido, naoEFechar, numerosDaPergunta, mesMaisProximo, parseMessage, semCumprimento, type Intent } from "./parser";
import { oQueFazerCom, quantoE } from "./quantoE";
import { anualDoMesQueVem, comContaDoAno, contaDoAno, maisUmaParte } from "./contaDoAno";
import { ganhosDitos } from "./qualGanho";
import { adiarConta, lerAdiarConta, acharConta, avisosQueCabem, comOMesDito, contasDoPeriodo, juntarAdiadas, mesDito, mudaAConta, respostaDaConta, separarPagamentos, pagueiSim, repetiuComOutraForma, semNomeDeConta, ultimoAnotado, valorDaContaNoMes, type Adiada } from "./contasConversa";
import { datasetOf, getComputed, mesDoComeco, MesForaDoAlcance, ops } from "./repo";
import { ADMIN, juntarLeituras, listarUsuarios, mutate, noModoTeste, readDoc, readDocDe, usuarioAtual, type Doc, type Recibo, type UndoOp, trimTail } from "./store";
import { bestMatch, capitalize, cortar, faltaDoNome, fold, perguntaPorExtenso, plain, sobraDoNome } from "./text";
import { responderAproximacao, rotuloDoBotao } from "./aproximacao";
import { cartoesDaPista, chaveDoBanco, rotuloCartao } from "./cartoesVisual";
import { faturaPedida, mesMaisPerto } from "./faturaPedida";
import { faturaDeOutraConta, faturaTexto } from "./faturaTexto";
import { perguntaQualCartao, responderQualCartao } from "./qualCartao";
import { responderBotaoConta, rotuloDoAviso } from "./zapAvisos";
import { comAsIrmas, comODia, contaQueMuda, diaDaConta, osDias, qualFoiPaga, type DiaDaConta } from "./contasIguais";
import { acertaALista, listaCerta } from "./linhasDaLista";
import { semOTotal } from "./totalDaLista";
import { CONTA_TODO_MES, contasFaladas, porDia, DESTE_MES, ficouDeFora, listaSemComeco, perguntaAntes, perguntaDasContas, soDesteMes, type ContaFalada } from "./conferir";
import { DIAS_PARA_VOLTAR, diferencaAberta, faltaExplicar, mensagemDeVolta, querVoltar } from "./voltar";
import { diasSemAtualizar } from "./lembretes";
import { comDiaDeUso, comUsos, dicaDaVez, pedidoSobreDicas, usosDaMensagem } from "./dicas";
import { confereOTotal, eDiferenca, faturaAPagar, faturaQueMudou, linhasDoTotal, longeDe, quantoDeuNoTotal, TOTAL_DO_CADASTRO, totalDoBotao, totalMudado, valorDaFatura } from "./totalDaFatura";
import { botoesDaResposta, explicacaoPedida, explicaEmTexto, pedeTudo, type Explica } from "./descobrir";
import { arquivoDoVideo, legendaDaVez, listaEmTexto, pedidoDeVideo, videoDaVez, videoDe, VIDEOS_NO_AR } from "./videos";
import { categoriaDaPergunta, categoriaValida, categorizar, categorizarCom, regraDe, temNoNome, todasCategorias } from "./categorias";
import { computePlano } from "./plano";
import { avisarLimites } from "./limites";
import { avisarRitmo, linhaDoDia, ritmoDoDia, type RitmoCartao } from "./ritmo";
import { disseQueCancelou, FRASE_APAGAR, FRASE_CANCELAR, FRASE_SE_APAGA, fraseDoPedido, juntoDoPedido, lerPedidoDoApp, respostaAoApagar, respostaSemPedido } from "./cancelarApp";
import type { RespostaDoPedido } from "./suporte";
import { conferirSaldo, ENTRADA_LANCADA, diferencaQueFalta, GASTO_LANCADO, guardarSaldo, jaExplicada, mesmoDinheiro, parteSaiu, perguntadas, sobrouDoGanho, tiradasDoSaldo } from "./saldo";
import { exemploDeReceber, perfilDe } from "./perfil";
import { ganhoDeUmaVez, nomeBeneficio, nomeCurto, TREZE, umaVezPorMes } from "./beneficio";
import { PEDE_VR_SEPARADO, separarVr } from "./vr";
import { numerosFalados } from "./falado";
import { contasPelaFrente } from "./agendaDoMes";
import { jaTemEsse } from "./ganhoComDestino";
import { comEscuta, ouvir, ouvirTeto } from "./escuta";
import { itensDela } from "./itens";
import { tirarParaRefazer } from "./contrario";
import { corrigeOUltimo, corrigirPagamento } from "./corrigeUltimo";
import { botaoDaTroca, fraseDaTroca, lerTrocaDeMes, oQueTroca, pagouAsDuas, soOPago, trocaNela, trocarDeMes, desfazATroca } from "./trocaDeMes";
import { comoEsta, desfeitoAgora, FICA_ASSIM, fotoDe, gastosQueSaem, pedeComoEra, queDeVolta, semTotais, voltarAntes, voltarComoEra } from "./voltarAntes";
import { adiadaDaqui } from "./contasPlano";
import { foiEVoltou } from "./contradiz";
import { desceADivida } from "./coordenadorConversa";
import { dividasDela, dividasParaVoltar, jaPagouADivida, separarDividas } from "./dividasPlano";
import { estornoSemValor, executarTudo, gastosDaLista, gastosParaVoltar, pedidoComGastos, segurar, separarGastos } from "./gastosPlano";
import { coisaPerto, comOQueNaoDa, contraAFrase, deQualFala, feitoDaAberta, itensDoPlano, naoSabe, juntarAoPlano, pedidoDoPlano, respostaDoPlano, semORepetido, simDaOferta, simEscrito, TODO_MES, type CaiuAgora } from "./mudancas";
import { falaDoNaoCaiu, naoCaiuNoPlano } from "./naoCaiuNoPlano";
import { comAsPartes } from "./parteNoutroMes";
import { foramDaParte, comAPergunta, parteDaConversa, retomaAParte, semOCerebro, seSumiu, temParte, toqueDaParte, trocaDaParte } from "./parteQueCaiu";
import { contaNoBoleto, contasNoPedido, NAO_ANOTEI_O_QUE_RECEBEU, pedidoNaMensagem, recebeuNoPedido } from "./naoFaz";
import { querEmprestimo } from "./outraHistoria";
import { lerOutraHistoria, salarioDeNovo } from "./outraHistoriaConversa";
import { acharFonte, ehDaFonte, fixoEmDias, fraseDasPartes, lerChegouNaConta, lerMudancaDeRenda, lerPartes, nomeGuardado, mesmaFonte, fontesNoExtrato, fontesParaLeitura, juntarFontes, lerFontesInteiro, lerNaoVem, lerQuemPagaAFonte, linhasDasFontes, NOMES_DE_FONTE, nomePelaFonte, preverFonte, proximaQueda, quedasDoMes, type FonteDita, type PartesDoSalario, type QuedaPrevista } from "./fontes";
import { lerEsqueceGasto } from "./esqueceGasto";
import { esquecer, guardadoContado, guardadoDaPessoa, juntarSobre, LUGARES, mesmoAssunto, ondeAparece, semGuardadoContado, lerSobreMim, limparSobre, respostaDasFontes, textoSobreMim } from "./sobreMim";
import { proximosMovimentos } from "./agendaDinheiro";
import { foraDoDiaADia } from "./destinoDoDono";
import { comoFicaADivida, parcelaPerguntadaAgora } from "./dividaNoMes";
import { corrigiuADivida, disseComoPagou, soOQueVoltou } from "./pagamentoRefeito";
import { soComoPaga } from "./pagaNaLista";
import { contaDaDivida, contaDaParcela, dividaSemConta, fechouPeloPreco, nomeDoPagamento, parcelaPagaNo, partePaga } from "./parcelaPaga";
import { contaQueVaria, continuaDeTodaSemana, disseQueFoiParte, EH_PARCELA, ficouSemResposta, foiParteEMais, foiSoUmaParte, frasesDaParte, jaFoiEsseValor, jaMarcado, jaSaiuDela, lerBotaoDaParte, marcouPorMenos, motivoCurto, oQueFoi, partesDela, ou, perguntaDaParte, quantasSemanas, semanaPaga, soUmaParte, terminaPerguntando, voltaAParte, type PagouQuanto, type Semanas } from "./parteDaConta";
import { daDividaDela, pagouDaDivida, pagouNoCartao, continuaCompra, quantoFalta, porMesDito, precoNovoDaCompra } from "./coordenadorPedido";
import { completarPergunta } from "./consultorPedido";
import { chaveNoMeio, pedidoDeChavePix } from "./cobrar";
import { lerBoleto } from "./boleto";
import { lerComCerteza, nomeEstranho, podeNaoSerDinheiro, valoresDaFrase } from "./anotacaoClara";
import { fraseInteira, perguntaDaMudanca } from "./continuacao";
import { cobrancaAParte, contaDita, eOutraConta, nomeDito, perguntaQualConta, semOQueVemJunto } from "./mesmaConta";
import { contaContada, respostaDaContaDita } from "./contaContada";
import { compraSemPreco, contaDeDividir, contaUmaSituacao, conversaCurta, ehPergunta, numeroQueNaoEDinheiro, perguntaDeOutraPessoa, NAO_CAIU_AINDA, quaisNaoCairam, diaDoEsperado, respostaLivre, soCumprimento, type OQueSei, emReais } from "./conversaLivre";
import { citados, deixaUmDeFora, fraseDeAdiar, lerAdiamento, quaisSao, qualDasDuas, semOMes, type Adiamento } from "./adiado";
import { adiantado, alvo as alvoDe, aMelhor, caiuAntes, caiuNoExtrato, comODestino, chegouMais, daVirada, deQualMes, DO_TRABALHO, donosDasEntradas, entradaAParte, falaDeMes, oQueCaiu, parteDoValor, pedidoDaResposta, respostaDoQueCaiu, semODia, semOsGanhosDela, soUmMes, temONome, type Caindo, type Caiu, type PerguntaDoQueCaiu } from "./caiuQual";
import { lerComONome, semValorDoNome } from "./nomeComNumero";
import { acertoDoCitado, acertoDoUltimo, apagaOUltimo, contasQuePago, ganhosQueVieram, gastoSemValor, guardadoDito, rendaNovaNoDia, semQueixa, vendasDoPeriodo } from "./frasesDoDia";
import { avisoDaRegra, cabeNoSeparado, contarNaMeta, devolverAoLivre, guardadoEmLinha, guardouOuNao, jaGuardou, lerLiberar, liberar, mesmaRegra, nomeDoTipo, paraOndeFoi, pedeContarNaMeta, refazSeparado, separadoEmLinha, tirarDoSeparado, vaiSerSeparado, quandoCair } from "./donoConversa";
import { guardadosPorFora } from "./dinheiroComDono";
import { aplicarSeparacao, comoDivisao, esperaASeparacao, gastoComGrupo, grupoDoUltimo, lerSeparacao, naOrdemDela, perguntaSeSepara, respostaDoGrupo, sabeParaSeparar, textoDaSeparacao } from "./separar";
import { aplicarJeito, estadoDoJeito, lerMeuJeito, linhasDoJeito, semALinha, temJeito } from "./meuJeito";
import { perguntaDoQueFaltou, quaisFaltam, type Falta } from "./absurdo";
import { botaoDaCompra, caiuHoje, comACompra, contasPagasEmLista, disseHoje, doMesQueVirou, fraseCompletada, respostaDasContas, juntarRetorno, pagouEVem, pedidoDeSilencio, precoDaCompra, respostaComMais, respostaDoEsperado, type Esperando } from "./iniciativa";
import { conversaParaConferir, conversaRecente, numerosDitos, quadroDaPessoa, valoresFalados, valorInventado } from "./quadro";
import { soTemCoisaConhecida } from "./secas";
import { semSegredos, semSenha } from "./segredos";
import { comOJeito, gastosDaFrase } from "./comoPagou";
import type { Contexto } from "./comandos";
import { diasAteFim, hojeDoMes, livreDoMes, sobraDoMes, FALTA_GANHO, semGanhoNoMes } from "./diaADia";
import { anotarFalhaClaude, claudeVoltou } from "./saude";
import { bancoDoTexto, nomeBanco } from "./bancos";
import { naJanelaDoComeco, comecoAtivo } from "./comeco";
import { comPergunta, entraPorMes, guardarSaldoLido, perguntaDoComeco, respostaDoComeco } from "./comecoConversa";
import { fecharMes, mesParaFechar } from "./fechar";
import { mudarCompra, type FaturaMantida } from "./compraNaFatura";
import { pedeApagarHoje, perguntarDeHoje, respostaDeHoje } from "./apagarDia";
import { aindaVai, ganhoProtegido, tirouParaPagar } from "./enganos";
import { conferirParcelas } from "./parcelaETotal";
import { lerNaoVemMais, respostaDoNaoVem } from "./naoVem";
import { comDiaNovo, DE_TODO_MES, depoisDoPalpite, diaNovoDoGanho, guardarPrevisto, mesDoDia, oMesmoGanho, previstoQueCaiu, soPrevisto } from "./previsto";
import { entregasTexto, merecoTexto } from "./perguntasCurtas";
import { amanhaTexto } from "./amanha";
import { categoriaMesAMes, comprometido, compararComPassado, maioresGastos, mesCalculado, ondeSegurar, porForma } from "./perguntas";
import { nomeComDuvida, nuncaLancamento, perguntaDoPassado } from "./perguntaLer";
import { PERGUNTAS_POR_MES, responderPergunta } from "./perguntaLivre";
import { explicar } from "./ajuda";
import { abertos, acharEmprestimo, devolver, emAberto, emprestar, quemMeDeveTexto } from "./emprestimos";
import { aindaCombinada, contasAbertasDoMes, ficamNaLista, juntasPorMes, mesesQueContam, nomeComMes, vencidasDeAntes, vencidasParaAvisar, venceEm, type ContaAberta } from "./contasAbertas";
import { refDoGanho, entraAgora, ganhosDeAntes, marcaGanho } from "./ganhosDeAntes";
import { aindaNaoCaiu, diaDoGanho, receberAgora } from "./receberDeAntes";
import { apertoDeHoje, apertoDoMes, diaDeCair, oQuePassouDoDia, paraAFrase, projecaoSaldo, textoProjecao, type Aperto } from "./projecao";
import { acharCompromisso, adicionarCompromisso, agendaTexto, avisoDoLembrete, horaBonita, minutoDoDia, proximosCompromissos, quandoOuRepete, quandoTexto } from "./compromissos";
import { TEXTO_FALHA, tipoDaFalha, type FalhaClaude } from "./ai";
import { comArtigo, comMaiuscula, deQuem, fraseDaPergunta, fraseDasAntigas, fraseDasQueFicam, fraseDasTiradas, fraseDoAcerto, fraseDoQueContei, fraseDoQueNaoCaiu, fraseDoQueSobrou, oNomeDela, semOQueNaoCaiu } from "./coordenador";
import { diferencaLancada, marcarComOSaldo, receberComOSaldo } from "./jaNoSaldo";
import { antesDoTeste } from "./modoTeste";
import { fraseDoQueFicou, lerTiraDoSaldo, tirarDoSaldo } from "./tiraDoSaldo";
import { cabeErrou, ERROU, linhaDaFatura, NO_CARTAO, reciboDoMes, recibosWhatsApp, semLinhasDoRecibo } from "./reciboTexto";
import { dadosResumo, legendaResumo, textoResumo, type ResumoDados } from "./resumoMes";
import { dadosSemana, fimDaSemana, gastosEntre, LEGENDA_SEM_VALORES, legendaSemana, semanaSemValores, textoSemana, textoSemValores, type SemanaDados, type SemanaSemValores } from "./semana";
import { diaDoGasto, gastosDoDia } from "./diaDoGasto";
import { cartaoGastar, cartaoHoje, livreConversa, rodapeConversa, type BotaoConversa, type CartoesConversa } from "./cartaoConversa";

export const AJUDA = `Eu sou o seu banqueiro: anoto tudo no seu controle. Exemplos:

*Gastos*
gastei 45,90 no mercado
uber 23 ontem
comprei tênis 299 no cartão em 3x (vai para a fatura)
quarta vou gastar 200 no mercado (fica previsto para quarta)

*Contas*
paguei o telefone
paguei 670 do cartão

*Ganhos*
recebi 900 do Dr. Silva
fechei contrato de 15 mil com Dr. Fulano (a comissão entra no mês em que cai)
guardei 1000

*Cadastro (cole a lista, uma por linha)*
aluguel 1200 todo dia 5
celular 10x de 300 dia 20
carro 800, faltam 12
salário 3500, cai dia 5

*Perguntas*
resumo · contas · a receber · gastos
quanto gastei esse mês? · quanto gastei com mercado?
quanto gastei hoje? · e a minha meta?
posso gastar 200 num jantar?
quanto gastei com Uber desde outubro? · quantas vezes pedi iFood esse mês?
quais os meus 3 maiores gastos? · compara com o mês passado
quanto já tenho comprometido no mês que vem? · quanto gastei no pix?

*Categorias*
cria a categoria Pet · ração é sempre Pet

*Agenda e lembretes*
marca consulta no dentista dia 15 às 14h
me lembra de ligar pro João amanhã às 10h
o que tenho amanhã? · desmarca o dentista

*Foto ou PDF*
mande a foto do comprovante ou da nota: eu leio o valor, o lugar e os itens
mande o extrato do banco dos 3 últimos meses, ou do ano inteiro (PDF, CSV, print ou o texto colado): eu acho as contas e os ganhos que se repetem e cadastro

*Áudio*
mande um áudio falando o gasto, do seu jeito

*Corrigir o que já está anotado*
apaga o gasto de 30 do mercado
o uber de ontem foi 25, não 32
apaga a conta fixa da academia

*saldo 1090* confere com o saldo do banco (some todas as contas)
*nada hoje* avisa que não gastou nada (e os lembretes param por hoje).
*desfazer* apaga o último lançamento.`;

/** Para quem recebe salário (CLT): sem contrato nem comissão. */
export const AJUDA_CLT = AJUDA.replace(
  "recebi 900 do Dr. Silva\nfechei contrato de 15 mil com Dr. Fulano (a comissão entra no mês em que cai)\nguardei 1000",
  "recebi o salário · recebi o VR 760\nrecebi 300 de um extra (bônus, freela, venda)\nguardei 1000",
).replace("salário 3500, cai dia 5", "salário 3500, cai dia 5\nVR em dinheiro 700, cai dia 3 (o valor e o dia são os seus)");

/** Quem não tem valor fixo: sem salário nem VR nos exemplos. */
export const AJUDA_SEM_FIXO = AJUDA_CLT.replace("recebi o salário · recebi o VR 760\nrecebi 300 de um extra (bônus, freela, venda)", "recebi 300 de um serviço\nvou receber 800 do Carlos dia 20 (fica a receber até cair)").replace("salário 3500, cai dia 5\nVR em dinheiro 700, cai dia 3 (o valor e o dia são os seus)\n", "");
/** Quem escolheu "fixo e comissão" no começo: salário e venda nos exemplos, com nomes comuns. */
export const AJUDA_VENDAS = AJUDA.replace("recebi 900 do Dr. Silva\nfechei contrato de 15 mil com Dr. Fulano (a comissão entra no mês em que cai)", "recebi o salário · recebi 900 do João\nfechei contrato de 15 mil com a Ana (a comissão entra no mês em que cai)");
export const AJUDA_VENDAS_MUDA = AJUDA_VENDAS.replace("(a comissão entra no mês em que cai)", "(você me diz a comissão quando ela cair)");

export interface RunResult {
  reply: string;
  changed: boolean;
  /** Linha curta para a notificação no celular. */
  headline: string;
  intents: Intent[];
  /** pediu só a leitura do cérebro (`soCerebro`), e ele não respondeu: nada foi feito */
  semCerebro?: true;
  /** o que ele diria, para quando nem a leitura do app entender */
  reserva?: string;
  /** a resposta já saiu inteira (com a dica e a pergunta do começo): quem recebe só repassa */
  pronta?: true;
  /** duas coisas numa mensagem só: no WhatsApp vai uma resposta depois da outra, cada uma com o cartão dela */
  partes?: RunResult[];
  /** true quando quem entendeu a mensagem foi o Claude (e não o leitor próprio). */
  claude: boolean;
  /** A resposta para o WhatsApp, quando é diferente (com o cartãozinho em texto no lugar das linhas "Anotado: …"). */
  whatsapp?: string;
  /** O que foi anotado, para o cartão em imagem do WhatsApp. */
  recibos?: Recibo[];
  /** O livre do mês, para a faixa desse cartão: o texto pode dizer só quanto ainda dá hoje. */
  faixa?: { rotulo: string; valor: string };
  /** Como a resposta fecha ("Hoje ainda dá…", "Errou?"): com dois pedidos na mensagem, sai um fecho só (`umaResposta`). */
  fecho?: Fecho & { texto: string };
  /** o fim de `reply`, quando é a pergunta de um plano (mudancas.ts): se a mensagem ainda tem outra parte por fazer, ela passa para depois */
  perguntaDoPlano?: string;
  /** respondeu direto e guardou alguma coisa (a meta de guardar, o que ela já tinha): pode ter mudado a conta */
  gravou?: true;
  /** Pedido de resumo: os números para o cartão em imagem do WhatsApp e a legenda dele. */
  resumo?: { dados: ResumoDados; legenda: string };
  /** O puxão de orelha do ritmo: no WhatsApp vai num card em imagem, depois da resposta (o texto é a reserva). */
  ritmo?: { cartao: RitmoCartao; texto: string };
  /** O retrato (média dos meses passados do extrato): vai num card em imagem, depois da resposta. */
  retrato?: RetratoDados;
  /** A pessoa pediu só o retrato: no WhatsApp vai só o card, sem a resposta em texto antes. */
  soRetrato?: true;
  /** Pedido do fechamento da semana: os números para o cartão em imagem do WhatsApp e a legenda dele. */
  semana?: { dados: SemanaDados; legenda: string };
  /** A semana para compartilhar: o cartão só com porcentagens (nenhum valor em reais). */
  semValores?: { dados: SemanaSemValores; legenda: string };
  /** Vídeo curto de um assunto para mandar no WhatsApp: pedido pela pessoa, ou o da primeira vez que ela usa o assunto. */
  video?: { id: string; pedido: boolean };
  /** A pessoa pediu a lista dos vídeos curtos. */
  videoLista?: true;
  /** "À vista ou parcelado?": o cartão em imagem e os botões do próximo passo (no WhatsApp). */
  consultor?: { cartao?: import("./cartaoConversa").CartaoConsultor; botoes: import("./cartaoConversa").BotaoConversa[] };
  /** o coordenador do mês (meta, dívidas, extra, reserva, posso comprar): o card em imagem e a frase dele, no WhatsApp */
  coordenador?: { cartao: import("./cartaoConversa").CartaoCoordenador; legenda: string };
  /** a cobrança pronta: no WhatsApp a mensagem vai à parte, para encaminhar */
  cobranca?: import("./cartaoConversa").CartaoCobranca;
  /** a dica do dia: no WhatsApp vai na faixa colorida embaixo do cartão em imagem */
  dica?: import("./cartaoConversa").DicaConversa;
  /** os botões embaixo da resposta (no WhatsApp, na mesma mensagem do cartão em imagem) */
  botoes?: import("./cartaoConversa").BotaoConversa[];
  /** "quanto dá para gastar": o cartão do valor do dia em imagem, no WhatsApp, e a linha embaixo dele */
  gastar?: { cartao: import("./cartaoConversa").CartaoGastar; legenda: string };
  /** o card que explica uma coisa (o toque num botão de descobrir, ou numa linha da lista) */
  explica?: Explica;
  /** começo guiado: a próxima pergunta, numa mensagem só dela depois da resposta */
  pergunta?: { texto: string; botoes?: import("./cartaoConversa").BotaoConversa[] };
}

/** O mesmo número da tela do Mês: o livre do mês (ou o previsto, num mês que ainda vem). */
function livreTexto(m: MonthView, hoje = todayISO()): string {
  const l = livreConversa(m, hoje);
  return `${l.rotulo}: *${money(l.valor)}*`;
}

/** "quanto posso gastar", "quanto dá pra gastar hoje": no WhatsApp vai o cartão do valor do dia (o resto, o do resumo). */
/** O mês de uma vista, por extenso e sem o ano ("Dezembro 2026" → "dezembro"). */
const soMes = (m: MonthView) => m.label.split(" ")[0].toLowerCase();
const nomeDoMes = (key: string) => monthName(key).toLowerCase();

/** A conta (ou o ganho) deste mês com dia que já chegou, ou que chega em até 3 dias. */
function venceAgora(dia: number | null | undefined, mes: string, hoje: string): boolean {
  if (dia == null) return false;
  const { y, m } = parseISO(`${mes}-01`);
  return isoDate(y, m, Math.min(Math.max(1, dia), daysInMonth(y, m))) <= addDays(hoje, 3);
}

/** "meu pagamento caiu", "caiu o ordenado": é o salário. */
const ORDENADO = /^\s*(?:o |meu |o meu )?(?:pagamento|ordenado|pgto|pagto|salario)(?: do mes)?\s*$/;
/** O nome com que o salário dela está guardado: "caiu o pagamento" é o "Salário", ou o "Pagamento do dia 15", se é esse o nome. */
function nomeDoSalario(d: Doc, dito: string): string {
  const nomes = d.incomes.filter((i) => !i.auto && i.tipo === "Fixo").map((i) => semODia(i.descricao)).filter((n) => /^(?:salario|pagamento|ordenado)$/.test(n));
  return nomes.find((n) => fold(dito).includes(n)) ?? (nomes.includes("salario") ? "salário" : nomes[0] ?? "salário");
}
const PEDE_GASTAR = /\b(gastar|gasto hoje|quanto (posso|da pra|da para|ainda|resta|sobra|sobrou|tenho))\b/;

/** A frase embaixo do cartão do valor do dia: quantos dias faltam para o mês acabar. */
export function fraseDoFimDoMes(quando: string): string {
  if (/^faltam \d+ dias$/.test(quando)) return `${quando.charAt(0).toUpperCase()}${quando.slice(1)} para o mês acabar.`;
  if (quando === "último dia do mês") return "Hoje é o último dia do mês.";
  return `${quando.charAt(0).toUpperCase()}${quando.slice(1)}.`;
}

/** O valor do dia já vem sem o que passou do dia de cair, sem a conta de um mês que passou e está em aberto, ou que ela marcou depois do saldo: diz qual é, e pergunta. */
const antigasEmLinha = (aperto: Pick<Aperto, "naoCaiu" | "antigas" | "tiradas"> | null | undefined, /** o que passou do dia e segue contado, de quem não marca recebimento (projecao.ts) */ contei: NonNullable<Aperto["naoCaiu"]> = [], /** as que estão na lista e não saíram dele */ ficam: ContaAberta[] = []): string => [contei.length && fraseDoQueContei(contei), aperto?.naoCaiu && fraseDoQueNaoCaiu(aperto.naoCaiu), aperto?.antigas && fraseDasAntigas(aperto.antigas), aperto?.tiradas && fraseDasTiradas(aperto.tiradas), ficam.length && fraseDasQueFicam(juntasPorMes(ficam))].filter(Boolean).join("\n\n");

/** O resumo do mês: o livre em destaque e três linhas (entra, contas e gastos, guardar), como na tela do Mês. */
export function resumoTexto(m: MonthView, metaGuardar = 0.3, hoje = todayISO(), whatsapp = false, aperto: Aperto | null = null): string {
  const dados = dadosResumo(m, metaGuardar, hoje, aperto);
  return textoResumo(dados, whatsapp) + (dados.faltaGanho ? `\n\n${FALTA_GANHO}` : "");
}

/** "De dezembro, em aberto: …": as que ficaram de cada mês que passou vão à parte, fora do total deste mês. */
function deAntesTexto(c: Computed, hoje: string): string {
  const contas = vencidasDeAntes(c, hoje), meses = [...new Set(contas.map((a) => a.mes))];
  if (!contas.length) return "";
  const listas = meses.map((mes) => `*De ${nomeDoMes(mes)}, em aberto*\n${contas.filter((a) => a.mes === mes).map((a) => `${a.nome}: ${money(a.valor)}${a.data ? ` · ${a.data < hoje ? "venceu" : "fica para"} ${ddmm(a.data)}` : ""}`).join("\n")}`);
  return `\n\n${listas.join("\n\n")}\nJá pagou? Mande${contas.length > 1 ? ", por exemplo:" : ""} *paguei ${nomeComMes(contas[0]).toLowerCase()}*.`;
}
/** O mesmo, do que era para ter caído: fora do total, porque ninguém sabe se já veio. */
function semCairDeAntes(c: Computed, hoje: string): string {
  const ganhos = ganhosDeAntes(c, hoje), meses = [...new Set(ganhos.map((i) => i.month))];
  if (!ganhos.length) return "";
  const listas = meses.map((mes) => `*De ${nomeDoMes(mes)}, ainda sem cair*\n${ganhos.filter((i) => i.month === mes).map((i) => `${i.descricao}: ${money(i.falta)}${i.dia ? ` · era para ${String(i.dia).padStart(2, "0")}/${mes.slice(5)}` : ""}`).join("\n")}`);
  return `${listas.join("\n\n")}\nJá caiu? Mande${ganhos.length > 1 ? ", por exemplo:" : ""} *recebi ${ganhos[0].descricao.toLowerCase()}*.`;
}

function contasTexto(m: MonthView): string {
  const abertas = [
    ...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: `${r.recurring.conta}${r.parcela !== "—" ? ` (${r.parcela})` : ""}`, valor: r.valor, status: r.status })),
    // a fatura paga em parte: só o que falta (o total embaixo já conta assim)
    ...m.avulsas.filter((b) => !b.pago).map((b) => ({ nome: b.conta, valor: r2(b.valor - (b.pagoParcial ?? 0)), status: b.status })),
  ];
  if (!m.recorrentes.length && !m.avulsas.length) return `Não tem conta anotada para ${m.label.toLowerCase()}.`;
  if (!abertas.length) return `Todas as contas de ${m.label.toLowerCase()} estão pagas.`;
  const linhas = abertas.map((a) => `${a.nome}: ${money(a.valor)}${a.status === "Vencida" ? " · vencida" : ""}`);
  return `*Contas em aberto · ${m.label}*\n${linhas.join("\n")}\nTotal *${money(m.aPagar)}*\n\nQuando pagar, mande "paguei" e o nome da conta.`;
}

function receberTexto(m: MonthView, d?: Doc, hoje = todayISO()): string {
  const pend = m.incomes.filter((i) => i.falta > 0.004);
  // o que costuma cair neste mês com valor que muda: aparece à parte, fora do total (só conta quando cair)
  const quedas = d ? quedasDoMes(d.fontes, d, m.key, hoje) : [];
  const entraNoLivre = (qs: QuedaPrevista[]) => {
    const fora = [...new Set(qs.filter((q) => d && (foraDoDiaADia(d, m, q.fonte.nome, q.valor ?? 0)?.fora ?? -1) >= (q.valor ?? 0)).map((q) => q.fonte.nome))];
    return !fora.length ? "Entra no livre quando cair." : qs.every((q) => fora.includes(q.fonte.nome)) ? "Não entra no livre: você já me disse para onde vai." : `Entra no livre quando cair, menos ${fora.join(" e ")}, que você já me disse para onde vai.`;
  };
  const lista = (titulo: string, costuma: QuedaPrevista[]) => costuma.length ? `*${titulo}*\n${costuma.map((q) => `${q.fonte.nome}: ${q.semDia ? "" : `dia ${parseISO(q.data).d}, `}${q.valor == null ? "valor que muda" : `uns ${money(q.valor)}`}`).join("\n")}\n${entraNoLivre(costuma)}` : "";
  // passou do dia e ninguém disse que caiu: continua aqui até o mês acabar, como em "quando recebo?"
  const atrasou = d && m.key === monthKeyOf(hoje) ? quedasDoMes(d.fontes, d, m.key, `${m.key}-01`).filter((q) => q.previsto && !q.semDia && q.data < hoje) : [];
  const deCostume = [lista("Costuma cair também", quedas.filter((q) => !q.previsto)), lista("Devia ter entrado", atrasou), lista("Deve entrar", quedas.filter((q) => q.previsto))].filter(Boolean).join("\n\n");
  if (!pend.length) return deCostume || `Nada a receber em ${m.label.toLowerCase()}.`;
  const linhas = pend.map((i) => `${i.descricao}: ${i.dia ? `dia ${i.dia}, ` : ""}${money(i.falta)}${i.status === "Parcial" ? " (parcial)" : ""}`);
  return [`*A receber · ${m.label}*\n${linhas.join("\n")}\nTotal *${money(m.aReceber)}*`, deCostume].filter(Boolean).join("\n\n");
}

/** "recebi 2800", "entrou 2800 na conta": ela não disse de quem é. */
const SEM_DE_QUEM = /^(?:(?:(?:a|o|na|no|minha|meu|um) )*(?:conta|pix|dinheiro|recebimento|ganho|entrada|deposito))?$/;
/** "no Itaú" é onde caiu; "da empresa", "do trabalho" é o salário: também não é o nome de um ganho novo */
const ONDE_CAIU = new RegExp(`^(?:n[oa] )?(?:${BANCOS_RE})$`);
/** A pergunta de caiuQual.ts: nada é anotado até ela dizer que dinheiro é este. */
function perguntarQual(d: Doc, p: PerguntaDoQueCaiu, /** "é pra viagem", dito junto: vale para o ganho que ela escolher */ { para, quer, agora }: Pick<Caiu, "para" | "quer" | "agora">): Step {
  d.esperando = { ...p.espera, ...((para || agora) && p.espera.caiu ? { caiu: { ...p.espera.caiu, ...(para ? { para, ...(quer ? { quer } : {}) } : {}), ...(agora ? { agora } : {}) } } : {}), em: new Date().toISOString() };
  return { line: p.texto, undo: [], botoes: p.botoes };
}

const CHEGOU = String.raw`\b(?:receb(?:i|emos)|ganh(?:ei|amos)|caiu|cairam|entr(?:ou|aram)|cheg(?:ou|aram)|veio|vieram|pag(?:ou|aram)|deposit(?:ou|aram)|mand(?:ou|aram))`;
const CHEGOU_MAIS = new RegExp(String.raw`(?<!\bnao )${CHEGOU}(?: (?!gast|pag|compr)\w+){0,2} mais (?:((?:r\$ ?)?\d|(?:uma?|uns|umas|outr[oa]s?)\b)|(?:d[aeo]s? )?(\w{3,}))`);
/** Sobra no nome: "recebi mais ou menos 2800 de salário", "recebi o salário mais cedo". */
const MAIS_OU_MENOS = /(?:\bmais )?\bou menos\b(?: d[aeo]s?\b)?|\bmais (?:cedo|tarde)\b(?: d[aeo]s?\b)?|^(?:cedo|tarde)\b(?: d[aeo]s?\b)?/gi;
/** ("confirmando de novo, recebi 2800" é a mesma notícia; "recebi 2800 de novo" é mais dinheiro) */
const DE_NOVO = new RegExp(String.raw`\boutr[oa]s? (?!dinheiro|pagamento|salario|parte|metade|vez)|${CHEGOU}\b.*\b(?:de novo|outra vez|novamente)\b`);
/** "recebi mais 200 de faxina", "mais comissão", "outra faxina", "de novo": ela já disse que é mais dinheiro. "Mais ou menos" e "mais cedo", não. */
function chegouMaisUm(texto: string, d: Doc): boolean {
  const f = fold(texto), [, valor, nome] = f.match(CHEGOU_MAIS) ?? [];
  return DE_NOVO.test(f) || Boolean(valor) || Boolean(nome && !/^(?:cedo|tarde|menos)$/.test(nome) && d.incomes.some((i) => fold(i.descricao).split(/\W+/).includes(nome)));
}

/** "Se era o deste mês, mande de novo": o app acabou de dizer, e ela mandou. */
const mandou = (d: Doc, nome: string) => Boolean([...d.conversa].reverse().find((m) => m.de === "banqueiro")?.texto.includes(`Se era o deste mês, mande de novo: *recebi ${nome.toLowerCase()}*`));

/** O mesmo dinheiro, no mês que passou, ainda sem resposta. */
const tambemSemMarcar = (i: IncomeView, prev: MonthView): string => `\nO de ${soMes(prev)} também está sem marcar. Já caiu? Mande: *recebi ${i.descricao.toLowerCase()} de ${soMes(prev)}*.`;
/** Este ganho foi marcado (ou anotado) hoje? */
const marcouHoje = (d: Doc, id: number, today: string): boolean => d.actions.some((a) => !a.undone && diaLocal(a.createdAt) === today && a.undo?.some((u) => (u.op === "restoreIncome" ? u.row.id : u.op === "deleteIncome" ? u.id : null) === id));

/** "Outro dinheiro" tocado de novo: ele já está anotado, e o app não voltou a perguntar depois disso. */
function jaAnotouOutro(d: Doc, valor: number): boolean {
  const feita = [...d.actions].reverse().find((a) => !a.undone && Date.now() - Date.parse(a.createdAt) < 24 * 3600_000
    && a.undo?.some((u) => u.op === "deleteIncome" && d.incomes.some((i) => i.id === u.id && i.tipo === "Outro" && Math.abs((i.ganhoManual ?? 0) - valor) < 0.005)));
  return Boolean(feita) && !d.conversa.some((m) => m.de === "banqueiro" && m.at >= feita!.createdAt && /Ainda não anotei\b/.test(m.texto));
}

/** O dinheiro que caiu sem nome ("recebi 640") perto do dia de uma fonte e com valor parecido: é dela? */
function fonteDoQueCaiu(d: Doc, valor: number, em: string): QuedaPrevista | null {
  const mes = em.slice(0, 7), esperado = previstoQueCaiu(d, valor, mes);
  if (esperado) return esperado;
  const perto = [addMonths(mes, -1), mes, addMonths(mes, 1)]
    .flatMap((k) => quedasDoMes(d.fontes, d, k, `${k}-01`))
    .filter((q) => !q.semDia && Math.abs(Date.parse(q.data) - Date.parse(em)) <= 4 * 86_400_000)
    .filter((q) => {
      const p = preverFonte(q.fonte, d, em);
      return p ? valor >= p.menor * 0.6 && valor <= p.maior * 1.5 : false;
    });
  return new Set(perto.map((q) => q.fonte.id)).size === 1 ? perto[0] : null;
}

function gastosTexto(m: MonthView): string {
  const todos = [...m.avulsas, ...m.comprasCartao].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  if (!todos.length) return `Nenhum gasto lançado em ${m.label.toLowerCase()} ainda.`;
  const linhas = todos.map((b) => `${b.dia ? `${String(b.dia).padStart(2, "0")} · ` : ""}${b.conta}: ${money(b.valor)}${b.noCartao ? " (cartão)" : ""}`);
  return `*Últimos lançamentos · ${m.label}*\n${linhas.join("\n")}`;
}

const barra = (r: number) => {
  const n = Math.max(0, Math.min(10, Math.round(r * 10)));
  return "█".repeat(n) + "░".repeat(10 - n);
};

/** "quanto gastei esse mês?" e "quanto gastei com mercado?" */
function categoriasTexto(m: MonthView, limites: Record<string, number>, filtro?: string, d?: Pick<Doc, "categoriasProprias" | "regrasCategoria" | "separa">): string {
  const mes = m.label.split(" ")[0].toLowerCase();
  // o que ainda está em aberto não foi gasto: a resposta diz as duas coisas (com nada pago, saía "Você gastou R$ 1.715")
  const abertas = [...m.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, cat: r.cat, valor: r.valor })), ...m.avulsas.filter((b) => !b.fatura && !b.pago && !b.noCartao).map((b) => ({ nome: b.conta, cat: b.cat, valor: b.valor }))];
  const emAberto = (xs: typeof abertas) => r2(xs.reduce((a, x) => a + x.valor, 0));
  const lim = (cat: string, total: number) => {
    const l = limites[cat];
    return l && l > 0 ? ` de ${money(l)} (${pct(total / l)})` : "";
  };
  if (filtro) {
    const f = fold(filtro).trim();
    const cat = categoriaDaPergunta(filtro, m.porCategoria.flatMap((g) => g.itens.map((i) => i.nome)), d);
    if (cat) {
      const g = m.porCategoria.find((x) => x.categoria === cat);
      if (!g || g.total <= 0.004) return `Nada em *${cat}* em ${mes} até agora.${limites[cat] ? ` O limite é ${money(limites[cat])}.` : ""}`;
      const itens = [...g.itens].sort((a, b) => b.valor - a.valor).slice(0, 8).map((i) => `${i.nome}: ${money(i.valor)}${i.cartao ? " (cartão)" : ""}`);
      const l = limites[cat];
      const sobra = l && l > 0 ? (g.total <= l ? `\nAinda cabem ${money(l - g.total)} no limite.` : `\nPassou ${money(g.total - l)} do limite.`) : "";
      const soUm = g.itens.length === 1 && fold(g.itens[0].nome) === fold(cat);
      const lista = soUm ? "" : `\n\n${itens.join("\n")}${g.itens.length > 8 ? `\n… e mais ${g.itens.length - 8}` : ""}`;
      const falta = emAberto(abertas.filter((x) => x.cat === cat));
      return `*${cat} · ${mes}*: ${money(g.total)}${lim(cat, g.total)}${l ? `\n${barra(g.total / l)}` : ""}${falta > 0.004 ? `\nDisso, ${money(falta)} ainda ${falta < 2 ? "está" : "estão"} em aberto.` : ""}${lista}${sobra}`;
    }
    // Não é categoria: procura pelo nome do gasto ("quanto gastei com uber")
    const achados = m.porCategoria.flatMap((g) => g.itens).filter((i) => temNoNome(i.nome, f));
    if (achados.length) {
      const total = r2(achados.reduce((a, i) => a + i.valor, 0));
      const falta = emAberto(abertas.filter((x) => temNoNome(x.nome, f)));
      return `*“${filtro}” · ${mes}*: ${money(total)} em ${achados.length} ${achados.length === 1 ? "lançamento" : "lançamentos"}.${falta > 0.004 ? (falta >= total - 0.004 ? " Ainda está em aberto." : ` Disso, ${money(falta)} ainda ${falta < 2 ? "está" : "estão"} em aberto.`) : ""}`;
    }
    return `Não achei gastos com “${filtro}” em ${mes}.`;
  }
  const grupos = m.porCategoria.filter((g) => g.total > 0.004).sort((a, b) => b.total - a.total);
  if (!grupos.length) return `Nenhum gasto em ${mes} ainda.`;
  const total = r2(grupos.reduce((a, g) => a + g.total, 0));
  const falta = emAberto(abertas);
  const abre = `Você gastou *${money(r2(total - falta))}* em ${mes}.${m.totalCartao ? ` (inclui ${money(m.totalCartao)} no cartão, que entra na fatura)` : ""}${falta > 0.004 ? ` Com as contas em aberto (${money(falta)}), o mês fica em *${money(total)}*.` : ""}`;
  const titulo = `Gastos de ${mes} por categoria${falta > 0.004 ? ", com as contas em aberto" : ""}`;
  // quem explicou como separa vê os grupos dela primeiro, e o resto depois
  const dela = d?.separa?.grupos ?? [];
  const emOrdem = naOrdemDela(grupos, d?.separa);
  const meus = emOrdem.filter((g) => dela.includes(g.categoria));
  if (meus.length) {
    const l = (x: typeof grupos) => x.map((g) => `${g.categoria}: ${money(g.total)}${lim(g.categoria, g.total)}`).join("\n");
    const resto = emOrdem.filter((g) => !dela.includes(g.categoria));
    return `${abre}\n\n*Do jeito que você separa*\n${l(meus)}${resto.length ? `\n\n*O resto: ${money(r2(resto.reduce((a, g) => a + g.total, 0)))}*\n${l(resto)}` : ""}\n\nPara ver um: "quanto gastei com ${fold(meus[0].categoria)}?"`;
  }
  const linhas = grupos.map((g) => `${g.categoria}: ${money(g.total)}${lim(g.categoria, g.total)}`);
  return `${abre}\n\n*${titulo}*\n${linhas.join("\n")}\n\nPara ver uma: "quanto gastei com mercado?"`;
}

/** "Quanto gastei ontem / sábado / semana passada (com uber)?": os gastos de um período, do maior para o menor. */
function periodoTexto(c: Computed, de: string, ate: string, today: string, filtro?: string, d?: Pick<Doc, "categoriasProprias" | "regrasCategoria">): string {
  const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const rot = de === ate ? (de === addDays(today, -1) ? `ontem (${dm(de)})` : de === addDays(today, -2) ? `anteontem (${dm(de)})` : `${DIA[weekday(de)]} (${dm(de)})`) : `${dm(de)} a ${dm(ate)}`;
  const todos = gastosEntre(c, de, ate);
  let lista = todos;
  let nome = "";
  if (filtro) {
    const cat = categoriaDaPergunta(filtro, c.months.flatMap((m) => m.porCategoria.flatMap((g) => g.itens.map((i) => i.nome))), d);
    lista = cat ? todos.filter((b) => b.cat === cat) : todos.filter((b) => temNoNome(b.conta, fold(filtro).trim()));
    nome = cat ?? `“${filtro}”`;
  }
  if (!lista.length) {
    const quando = de !== ate ? `de ${rot}` : de >= addDays(today, -2) ? rot : `${weekday(de) % 6 === 0 ? "no" : "na"} ${rot}`;
    return `Nenhum gasto${nome ? ` com ${nome}` : ""} anotado ${quando}.`;
  }
  const total = r2(lista.reduce((a, b) => a + b.valor, 0));
  const linhas = [...lista].sort((a, b) => b.valor - a.valor).slice(0, 8).map((b) => `${b.conta}: ${money(b.valor)}${b.noCartao ? " (cartão)" : ""}${de !== ate ? ` · ${dm(diaDoGasto(b))}` : ""}`);
  const mais = lista.length > 8 ? `\n… e mais ${lista.length - 8}` : "";
  return `*Gastos${nome ? ` com ${nome}` : ""} · ${rot}*: ${money(total)} em ${lista.length} ${lista.length === 1 ? "gasto" : "gastos"}\n\n${linhas.join("\n")}${mais}`;
}

/** "quanto gastei hoje?" */
/** "Quanto gastei hoje?": os gastos do dia contra o limite do dia (a mesma conta do cartão Hoje do app). */
export function hojeTexto(m: MonthView, today: string, aperto: Aperto | null = null): string {
  const h = hojeDoMes(m, today, undefined, aperto);
  const rotulo = (b: MonthView["avulsas"][number]) => (b.noCartao ? " (cartão)" : b.doDono ? (b.doDono.valor > 0.004 ? " (do separado)" : "") : b.previsto ? " (previsto)" : "");
  // sem nenhum ganho anotado não há "valor do dia": mostra o que saiu e pede o ganho (antes: "Livre no mês: -R$ 50")
  if (semGanhoNoMes(m, today)) {
    if (!h.itens.length) return `Nada lançado hoje ainda.\n${FALTA_GANHO}`;
    const itens = h.itens.map((b) => `${b.conta}: ${money(b.valor)}${rotulo(b)}`);
    return `*Hoje*\n${itens.join("\n")}\nSaiu *${money(h.gasto)}*.\n\nContas e gastos do mês: ${money(m.contas)}\n${FALTA_GANHO}`;
  }
  const { livre } = livreDoMes(m), cai = h.entra != null ? diaDeCair(aperto, today) : null;
  const porDia = livre < -0.004 ? "sem folga até o fim do mês" : `${money(h.porDia)} por dia ${cai ? `até o dinheiro cair (dia ${cai})` : "até o fim"}`;
  const semFolga = h.limite <= 0.004;
  // o mês tem livre, mas o que está na conta já tem destino até o dinheiro cair: quem está sem folga é a conta, não o
  // mês (antes saía "o mês está sem folga (livre R$ 2.000,00)", que se contradiz)
  const entra = h.entra ?? aperto?.entra ?? null;
  const soAConta = semFolga && livre > 0.004 && entra != null, aoDia = diaDeCair(aperto, today) ? ` (dia ${diaDeCair(aperto, today)})` : "";
  if (!h.itens.length)
    return soAConta
      ? `Nada lançado hoje ainda. Hoje o ideal é não gastar: ${aperto?.naoCaiu ? `${semOQueNaoCaiu(aperto.naoCaiu)}, não há folga` : `o que está na conta já tem destino até o dinheiro cair${aoDia}`}. O mês tem ${money(livre)} livres, contando com ${aperto?.naoCaiu ? "esse dinheiro" : "ele"}.\nSe não gastou nada, mande "nada hoje".`
      : semFolga
      ? `Nada lançado hoje ainda. Hoje o ideal é não gastar: o mês está sem folga (livre ${money(livre)}).\nSe não gastou nada, mande "nada hoje".`
      : `Nada lançado hoje ainda. Para hoje dá *${money(h.limite)}*.${cai ? ` Até o dinheiro cair (dia ${cai}), conto só o que está na conta.` : ""}\nSe não gastou nada, mande "nada hoje".`;
  const linhas = h.itens.map((b) => `${b.conta}: ${money(b.valor)}${rotulo(b)}`);
  const sobra = r2(h.limite - h.gasto);
  const doSeparado = r2(h.itens.reduce((a, b) => a + (b.noCartao ? 0 : b.doDono?.valor ?? 0), 0)), jaPrevisto = r2(h.previsto - doSeparado);
  const previsto = (doSeparado > 0.004 ? `\n${money(doSeparado)} vieram do que você tinha separado: não contam no de hoje.` : "") + (jaPrevisto > 0.004 ? `\n${money(jaPrevisto)} já estavam previstos: saíram do livre quando você anotou, não contam no de hoje.` : "");
  const conta = soAConta ? (aperto?.naoCaiu ? `${semOQueNaoCaiu(aperto.naoCaiu)}, não há folga` : `a conta está sem folga até o dinheiro cair${aoDia}`) : semFolga ? "o mês está sem folga" : sobra >= -0.004 ? `sobram ${money(sobra)} para hoje` : `passou ${money(-sobra)} do de hoje`;
  const cartao = h.noCartaoDepois > 0.004 ? `\n${money(h.noCartaoDepois)} no cartão vão para a fatura do mês que vem.` : "";
  return `*Hoje*\n${linhas.join("\n")}\nSaiu *${money(h.gasto)}*${semFolga ? "" : ` de ${money(h.limite)}`}: ${conta}.${previsto}${cartao}\n\nLivre no mês: ${money(livre)} · ${porDia}`;
}

/** Primeiro mês começado no fim: não cobra os 30% e mostra o caminho a partir do mês seguinte. */
/** "tirei 50 do guardado", "saquei 200 da poupança": sai do guardado e volta para o dinheiro do mês (antes, somava). */
function tirarDoGuardado(d: Doc, c: Computed, cur: MonthView, valor: number, destino: string | undefined, today: string): Step | string {
  const plano = destino ? bestMatch(destino, d.metas, (m) => m.nome) : null;
  const tem = r2(cur.guardadoAcumulado);
  // primeiro o que foi para lá por fora da meta do mês ("a comissão é para a reserva"): sem ela, volta ao livre
  const havia = r2(guardadoDaPessoa(d, tem)), porFora = guardadosPorFora(c).filter((x) => !plano || x.meta === plano.id).sort((x, y) => Number(x.meta != null) - Number(y.meta != null));
  let falta = valor;
  const undoFora: UndoOp[] = [];
  for (const x of porFora) {
    const v = r2(Math.min(falta, x.valor));
    if (v > 0.004) undoFora.push(...devolverAoLivre(d, falta === valor ? c : computeAll(datasetOf(d), today), cur.key, x, v));
    falta = r2(falta - v);
  }
  if (undoFora.length) {
    const saiu = r2(valor - falta), c2 = computeAll(datasetOf(d), today), cur2 = c2.months.find((m) => m.key === cur.key) ?? cur;
    const resto = falta > 0.004 && r2(guardadoDaPessoa(d, r2(cur2.guardadoAcumulado))) > 0.004 ? tirarDoGuardado(d, c2, cur2, falta, destino, today) : null;
    const todo = resto && typeof resto !== "string" ? Math.min(valor, havia) : saiu;
    const fica = r2(guardadoDaPessoa(d, r2(computeAll(datasetOf(d), today).months.find((m) => m.key === cur.key)?.guardadoAcumulado ?? 0)));
    return { line: `Tirei do guardado: *${money(todo)}*. ${fica > 0.004 ? `Restam ${money(fica)} guardados` : "Não resta mais nada guardado"}${plano ? ` (${money(plano.atual)} no plano ${plano.nome})` : ""}.${valor - todo > 0.004 ? " Só havia isso." : ""}\nSe você gastou esse dinheiro, anote o gasto também.`, undo: [...undoFora, ...(resto && typeof resto !== "string" ? resto.undo : [])], month: cur.key };
  }
  // o que ela contou que já tinha ("tenho 800 guardado") não passou pelos meses: sai de lá, sem mexer no livre
  const fora = plano ? 0 : r2(guardadoDaPessoa(d, tem) - tem);
  if (tem < 0.005 && fora > 0.004) {
    const saiu = Math.min(valor, fora), fica = r2(fora - saiu);
    const undo: UndoOp[] = [{ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [], guardadoBase: d.settings.guardadoBase ?? null }];
    d.sobre = [...semGuardadoContado(d.sobre), ...(fica > 0.004 ? [`tem ${money(fica)} guardados`] : [])];
    d.settings.guardadoBase = tem;
    return { line: `Tirei do que você tinha guardado: *${money(saiu)}*. ${fica > 0.004 ? `Restam ${money(fica)}` : "Não resta mais nada"}.${valor - saiu > 0.004 ? ` Aqui só havia ${money(fora)}.` : ""}\nSe esse dinheiro entrou na sua conta, mande *recebi ${String(saiu).replace(".", ",")} da poupança*. Se você já gastou, anote o gasto também.`, undo, month: cur.key };
  }
  if (tem < 0.005) return `Não tenho nada guardado anotado aqui, então não tirei nada. Se esses ${money(valor)} entraram na sua conta, mande *recebi ${String(valor).replace(".", ",")} da poupança*.`;
  const tirou = Math.min(valor, tem);
  const undo = ops.setGuardado(d, cur.key, r2((cur.guardado ?? 0) - tirou));
  if (plano) {
    undo.push({ op: "setMetaAtual", id: plano.id, value: plano.atual });
    plano.atual = Math.max(0, r2(plano.atual - tirou));
  }
  // o que passa dos meses sai do que ela contou que já tinha
  const deFora = r2(Math.min(valor - tirou, fora));
  if (deFora > 0.004) {
    undo.push({ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [], guardadoBase: d.settings.guardadoBase ?? null });
    const fica = r2(guardadoContado(d) - deFora);
    d.sobre = [...semGuardadoContado(d.sobre), ...(fica > 0.004 ? [`tem ${money(fica)} guardados`] : [])];
  }
  const resto = r2(valor - tirou - deFora);
  const aMais = resto > 0.004 ? `\nAqui só havia ${money(r2(tem + fora))} guardados. Se os outros ${money(resto)} entraram na sua conta, mande *recebi ${String(resto).replace(".", ",")} da poupança*.` : "";
  return { line: `Tirei do guardado: *${money(r2(tirou + deFora))}*. Restam ${money(r2(tem + fora - tirou - deFora))} guardados${plano ? ` (${money(plano.atual)} no plano ${plano.nome})` : ""}.${aMais}\nSe você gastou esse dinheiro, anote o gasto também.`, undo, month: cur.key };
}

function caminhoTexto(c: Computed, m: MonthView, meta: number): string {
  if (!(meta > 0)) return "";
  const prox = c.months.find((v) => v.key === addMonths(m.key, 1));
  const mes = monthName(addMonths(m.key, 1)).toLowerCase();
  return prox && prox.guardadoPrevisto > 0.004
    ? `Os ${pct(meta)} começam em ${mes}: guardar ${money(prox.guardadoPrevisto)}.`
    : `Os ${pct(meta)} começam em ${mes}.`;
}

/** "quanto já guardei?" e "e a minha meta?" */
function guardadoTexto(d: Doc, c: Computed, m: MonthView): string {
  const mes = m.label.split(" ")[0].toLowerCase();
  const g = m.guardado ?? 0;
  const meta = d.settings.metaGuardar;
  const linhas = [
    m.comeco && meta > 0
      ? `*Guardado em ${mes}*: ${money(g)}. Primeiro mês: conta o que você guardou de fato. ${caminhoTexto(c, m, d.settings.metaGuardar)}`
      : m.metaGuardar === 0
      ? `*Guardado em ${mes}*: ${money(g)}. ${meta > 0 ? caminhoTexto(c, m, meta) : "Você não separa um valor todo mês. Se quiser: *quero guardar 10% por mês*."}`
      : `*Guardado em ${mes}*: ${money(g)} de ${money(m.guardadoPrevisto)} (${pct(m.guardadoPrevisto ? g / m.guardadoPrevisto : 0)})`,
    // o que ela contou que já tinha ("tenho 950 guardado") também é dela
    guardadoContado(d) > 0.004
      ? `Guardado até agora, com o que você me contou: ${money(guardadoDaPessoa(d, r2(c.overview.totalGuardado)))}`
      : `Guardado até agora, somando os meses: ${money(c.overview.totalGuardado)}`,
  ];
  const porFora = guardadoEmLinha(m);
  if (porFora) linhas.splice(1, 0, `${porFora}, do dinheiro que você disse que é para isso.`);
  if (c.overview.metaReserva > 0) linhas.push(`Reserva de emergência: ${pct(c.overview.reservaPct ?? 0)} de ${money(c.overview.metaReserva)}`);
  const p = computePlano(datasetOf(d), c, d.metas);
  if (p.metas.length) {
    linhas.push("", "*Metas*");
    for (const mt of p.metas) {
      const estado = mt.pct >= 1 ? "pronta" : mt.atrasada ? "o prazo passou" : `guarde ${money(mt.porMes)} por mês`;
      linhas.push(`${mt.nome}: ${money(mt.atual)} de ${money(mt.alvo)} (${pct(mt.pct)}) · ${estado}`);
    }
  } else linhas.push("", `Você ainda não tem metas. Crie no app, na aba Plano (ex.: morar só).`);
  return linhas.join("\n");
}

interface Step {
  line: string;
  /** a pergunta com o nome, quando outras coisas da mesma mensagem foram anotadas junto */
  comOutras?: string;
  undo: UndoOp[];
  month?: string;
  /** Item de cadastro (conta fixa, parcela, ganho fixo): vai para o resumo do cadastro, não vira uma linha solta. */
  cadastro?: { grupo: "conta" | "ganho"; texto: string; mensal: number; nome: string; /** o dia dela neste mês já passou: o app pergunta se já pagou ou se já caiu */ passou: boolean; dia?: number };
  /** Gasto anotado: o recibo que aparece na conversa do app */
  recibo?: Recibo;
  /** o que ela acabou de anotar, de outro jeito: o "desfazer" traz o de antes de volta */
  refez?: Doc["actions"][number]["refez"];
  /** Compra no cartão sem dizer qual, com mais de um cartão: o id dela, para perguntar "Foi em qual cartão?" */
  qualCartao?: number;
  /** Só guarda o desfazer, com este nome: a resposta sai sozinha, sem o livre do mês (conferência do saldo, meta de guardar) */
  quieto?: string;
  /** O nome curto do que foi feito, para o "Desfeito:" (sem ele, vale a linha inteira) */
  feito?: string;
  /** respostas prontas para tocar */
  botoes?: import("./cartaoConversa").BotaoConversa[];
  /** a conta ficou paga por um pouco menos: o botão "Foi só uma parte", se for a única da mensagem (parteDaConta.ts) */
  porMenos?: import("./cartaoConversa").BotaoConversa;
  /** a conta que mudou de dia (juntarAdiadas) */
  adiou?: Adiada;
  /** a conta paga saiu do último saldo que ela mandou, na dúvida: a resposta conta, uma vez só (jaNoSaldo.ts) */
  tirei?: boolean;
  /** ou não saiu, porque o app tinha perguntado dela: a referência (tiraDoSaldo.ts) */
  ficou?: string | string[];
  /** a mudança de uma coisa só, por um plano: qual (voltarAntes.ts) */
  item?: Doc["actions"][number]["item"];
  troca?: Doc["actions"][number]["troca"];
  /** a pergunta de um plano (mudancas.ts): vai por último na resposta, junto dos botões, depois do que as outras partes da mensagem disseram */
  fim?: string;
}

/** "1.500 em 5x de 350": anota os 1.750 que ela vai pagar, e diz quanto disso são juros. */
const deJuros = (i: { juros?: number }) => (i.juros ? `\nSão ${money(i.juros)} de juros.` : "");
/** O previsto já tinha saído do livre deste mês? No cartão, só se a fatura dele é a deste mês. */
const saiuDoMes = (b: Bill, mes: string, cartoes: CartaoCfg[]) => (b.noCartao ? faturaDaCompra(b, cartoes)?.primeira === mes : b.month === mes);
/**
 * O dia da compra prevista no cartão que ela contou depois, sem dizer quando foi: o previsto, se os dois dias caem na mesma
 * fatura. Se a fatura muda, null: só ela sabe (o de 25/12 contado em 26/12 pulava para a de fevereiro).
 */
function diaDaCompra(b: Bill, it: { data: string; diaDito?: true }, noCartao: boolean, cartoes: CartaoCfg[], today: string): string | null {
  const previsto = diaDoGasto(b);
  if (!aindaVem(b) || !noCartao || it.diaDito || it.data !== today || previsto >= today) return it.data;
  const fatura = (dia: string) => faturaDaCompra({ ...b, month: monthKeyOf(dia), dia: parseISO(dia).d }, cartoes)?.primeira;
  return fatura(previsto) === fatura(today) ? previsto : null;
}
function perguntaODia(d: Doc, b: Bill, it: Extract<Intent, { kind: "gasto" | "pagar" }>, today: string): Step {
  const previsto = diaDoGasto(b), dia = previsto > addDays(today, -28) ? `dia ${parseISO(previsto).d}` : `dia ${ddmm(previsto)}`;
  d.esperando = { nome: b.conta, entrada: false, em: new Date().toISOString(), qualDia: { ...it, daCompra: b.id } };
  return { line: `Foi ${dia} ou hoje?`, comOutras: `*${b.conta}*: foi ${dia} ou hoje?`, undo: [], botoes: [{ titulo: capitalize(dia), texto: dia }, { titulo: "Hoje", texto: "hoje" }] };
}
/**
 * "Paguei oculista 360", antes do dia do previsto, é ele? A conta que ela tinha que pagar, sim, com o valor que ela disser (bem menos que ela,
 * pergunta se foi só uma parte). O gasto que ela ia fazer, só com um valor parecido (35 é outro mercado) e dito pelo nome: "190 no mercado"
 * fica na dúvida, e o app pergunta. Do dia dele em diante, é sempre ele.
 */
function fechaOPrevisto(it: Extract<Intent, { kind: "pagar" }>, b: Bill): "fecha" | "pergunta" | "talvez" | "outro" {
  if (it.valor == null || it.data >= diaDoGasto(b) || it.certa || (it.parte === true && !it.noCartao)) return "fecha";
  const v = it.valor / b.valor, disse = it.parte === false;
  // no crédito, a compra é da fatura: anota no cartão e pergunta se era o previsto
  if (it.noCartao) return b.aPagar || (v >= 0.7 && v <= 1.5) ? "talvez" : "outro";
  if (b.aPagar) return v < 0.7 && !disse ? "pergunta" : "fecha";
  // o do mês que vem pode ser outro igual: "paguei o mercado 190" em 28/12, com os 200 do mercado para 5/1
  return (v < 0.7 || v > 1.5) && !disse ? "outro" : it.noLugar || b.month > monthKeyOf(it.data) ? "talvez" : "fecha";
}
/** O que ela ia comprar virou compra ("paguei tênis", "sim"): com o valor, o dia e o jeito de pagar que ela disse. */
function pagarPrevisto(d: Doc, b: Bill, it: Extract<Intent, { kind: "pagar" }>, today: string): Step {
  const cartoes = listaCartoes(d.settings), noCartao = Boolean(b.noCartao && !it.forma), valor = it.valor ?? b.valor;
  const dia = diaDaCompra(b, it, noCartao, cartoes, today);
  if (!dia) return perguntaODia(d, b, it, today);
  // o de outro mês fica no dia dele, a não ser que ela diga o dia (31/12 pago em 1/1 virava 1/12, em outra fatura)
  const data = monthKeyOf(dia) === b.month || it.diaDito || it.data !== today ? dia : diaDoGasto(b), month = monthKeyOf(data);
  const era = Math.abs(valor - b.valor) > 0.005 ? `era ${money(b.valor)}` : "";
  const de = data !== today && (it.diaDito || month !== monthKeyOf(today)) ? `de ${formatDay(data)}` : "";
  const { undo } = mudarCompra(d, b.id, {
    pago: true, valor, month, dia: parseISO(data).d,
    ...(b.noCartao && it.forma ? { noCartao: false, forma: it.forma } : {}),
    ...(noCartao || saiuDoMes(b, month, cartoes) ? {} : { previsto: false }),
    ...(era ? { previstoValor: b.previstoValor ?? b.valor } : {}),
  });
  const recibo: Recibo = { tipo: "paga", conta: b.conta, valor, cat: b.categoria ?? categorizarCom(b.conta, d.regrasCategoria), data, ...(era || de ? { como: era || de } : {}) };
  return { line: `Paga: *${b.conta}*${de && `, ${de}`} · ${money(valor)}${era && ` (${era})`}`, undo, month, recibo };
}
/** O que falta pagar da fatura no banco: sem o que já foi pago nem o que ela ia comprar e não confirmou (a não ser que só tenha isso). */
const aPagarDela = (b: MonthView["avulsas"][number]) => { const v = r2(b.valor - (b.pagoParcial ?? 0)); return b.porVir && v - b.porVir > 0.004 ? r2(v - b.porVir) : v; };
const ativaNoMes = (r: Recurring, key: string) => contaNoMes(r, key);
/** As contas que ela pode chamar de "a do dia 22": as de todo mês, e as de uma vez só deste mês. */
const asDoMes = (d: Doc, today: string) => [...d.recurring, ...d.bills.filter((b) => b.month === monthKeyOf(today) && b.previsto && b.tipo === "Fixa" && !b.parteDe)];
/**
 * O que o extrato mostra pago bate com o valor da conta fixa? Vale um pagamento ou a soma do mês, perto do valor
 * do mês (ou da semana, nas contas de toda semana): a metade a o dobro, para a conta de luz que muda. Conta sem
 * valor (zero) aceita qualquer um.
 */
function valorDaContaBate(r: Recurring, key: string, valores: number[]): boolean {
  const umaVez = valorNoMes(r, key), { semana, inicio } = comoEra(r, key);
  if (!(umaVez > 0.004) || !valores.length) return true;
  const esperados = semana != null && inicio ? [umaVez, r2(umaVez * vezesNoMes(semana, key, inicio))] : [umaVez];
  const pagos = [...valores, r2(valores.reduce((t, v) => t + v, 0))];
  return esperados.some((e) => pagos.some((v) => Math.abs(v - e) <= 5 || (v >= e * 0.5 && v <= e * 2)));
}

const contaPaga = (d: Pick<Doc, "recurringPaid">, id: number, month: string) => d.recurringPaid.find((x) => x.recurringId === id && x.month === month && x.pago);
/**
 * O pagamento do extrato que é da conta do mês passado: pago em 2/1, com a de dezembro ainda nas `vencidas`, e a de janeiro só no dia 28.
 * O mesmo extrato mandado de novo reconhece o pagamento que já marcou a de dezembro (pelo dia), e não marca a de janeiro com ele.
 */
function pagouADeAntes<O extends { data: string; valor: number }>(d: Doc, r: Recurring, mes: string, ocorrencias: O[], vencidas: ContaAberta[]): O | null {
  const antes = addMonths(mes, -1), paga = contaPaga(d, r.id, antes), { y, m } = parseISO(`${mes}-01`);
  if (r.dia == null || (!paga && !vencidas.some((a) => a.ref === `rec:${r.id}:${antes}`)) || ocorrencias.some((o) => o.data.startsWith(antes))) return null;
  const vence = isoDate(y, m, Math.min(r.dia, daysInMonth(y, m)));
  return ocorrencias.filter((o) => o.data.startsWith(mes) && o.data < vence && valorDaContaBate(r, antes, [o.valor]) && (!paga || (paga.paidAt != null && diaLocal(paga.paidAt) === o.data))).sort((a, b) => a.data.localeCompare(b.data))[0] ?? null;
}

/** " este mês", quando nenhum nome da lista traz outro mês ("Aluguel de dezembro"). */
const doMesDeHoje = (nomes: string[]) => (nomes.some((n) => / de (?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(n)) ? "" : " este mês");

/**
 * O dia do que ela acabou de cadastrar já passou este mês: o app pergunta como gente ("O dinheiro de Ana já caiu? Era para
 * vir no dia 10."), e o "já" responde. `sim`: o pedido que o "já" confirma, quando a pergunta é uma só.
 */
function perguntaDoDia(itens: NonNullable<Step["cadastro"]>[]): { texto: string; sim?: string; um: string[]; botoes: NonNullable<Step["botoes"]> } | null {
  const contas = itens.filter((i) => i.passou && i.grupo === "conta"), ganhos = itens.filter((i) => i.passou && i.grupo === "ganho");
  if (!contas.length && !ganhos.length) return null;
  const lista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0]);
  const nome = (i: (typeof itens)[number]) => comMaiuscula(i.nome.replace(/\s*\(.*\)$/, "").trim());
  const salario = (i: (typeof itens)[number]) => /^sal[aá]rio/i.test(i.nome);
  const recebi = (i: (typeof itens)[number]) => `recebi ${salario(i) ? "o " : ""}${nomeCurto(i.nome)}`;
  const frases: string[] = [], botoes: NonNullable<Step["botoes"]> = [];
  const g = ganhos[0], paguei = `paguei ${lista(contas.map((i) => nomeCurto(i.nome)))}`;
  if (ganhos.length === 1) {
    frases.push(`${salario(g) ? "O seu salário" : `O dinheiro ${deQuem(nome(g))}`} já caiu?${g.dia ? ` Era para vir no dia ${g.dia}.` : ""}`);
    botoes.push({ titulo: "Já caiu", texto: recebi(g) });
  } else if (ganhos.length) {
    frases.push(`Algum destes já caiu? ${ganhos.map((i) => `${nome(i)}${i.dia ? `, dia ${i.dia}` : ""}`).join("; ")}.`);
    botoes.push(...ganhos.slice(0, 3).map((i) => ({ titulo: `Caiu: ${nome(i)}`.slice(0, 20), texto: recebi(i) })));
  }
  if (contas.length) {
    // marca vai sem artigo ("Você já pagou Netflix?"); com mais de uma, o dia de cada uma vai junto do nome
    frases.push(contas.length === 1
      ? `Você já pagou ${comArtigo(nome(contas[0]))}?${contas[0].dia ? ` Venceu no dia ${contas[0].dia}.` : ""}`
      : `Você já pagou ${lista(contas.map((i) => `${comArtigo(nome(i))}${i.dia ? ` (dia ${i.dia})` : ""}`))}? Se foi só uma, mande o nome: *paguei ${nomeCurto(contas[0].nome)}*.`);
    if (botoes.length < 3) botoes.push({ titulo: contas.length > 1 ? "Já paguei todas" : "Já paguei", texto: paguei });
  }
  const sim = ganhos.length && contas.length ? undefined : ganhos.length === 1 ? recebi(g) : contas.length ? paguei : undefined;
  return { texto: frases.join("\n"), ...(sim ? { sim } : {}), um: [...ganhos.map(recebi), ...contas.map((i) => `paguei ${nomeCurto(i.nome)}`)], botoes };
}

/** Junta os itens cadastrados numa resposta só, curta. */
function resumoCadastro(itens: NonNullable<Step["cadastro"]>[]): string {
  const contas = itens.filter((i) => i.grupo === "conta");
  const ganhos = itens.filter((i) => i.grupo === "ganho");
  const blocos: string[] = [];
  if (contas.length) {
    const total = r2(contas.reduce((s, i) => s + i.mensal, 0));
    const titulo = contas.length === 1 ? "*Conta cadastrada*" : `*${contas.length} contas cadastradas* · ${money(total)} por mês`;
    blocos.push(`${titulo}\n${contas.map((i) => i.texto).join("\n")}`);
  }
  if (ganhos.length) {
    const titulo = ganhos.length === 1 ? "*Ganho fixo cadastrado*" : `*${ganhos.length} ganhos fixos* · ${money(r2(ganhos.reduce((s, i) => s + i.mensal, 0)))} por mês`;
    blocos.push(`${titulo}\n${ganhos.map((i) => i.texto).join("\n")}`);
  }
  const passou = perguntaDoDia(itens);
  if (passou) blocos.push(passou.texto);
  if (ganhos.some((g) => nomeBeneficio(g.nome)))
    blocos.push("O VR entrou como dinheiro, em Ganhos. Se preferir deixar o VR separado do dinheiro do mês, mande *VR separado*. O valor pode mudar de um mês para outro: quando cair, mande *recebi o VR* com o valor (ex.: *recebi o VR 760*) e eu acerto o mês."); 
  blocos.push("Para mudar ou apagar depois: ⋯ → Contas fixas.");
  return blocos.join("\n\n");
}

/** O que o extrato cadastrou, numerado, com a pergunta para conferir. */
function resumoRevisao(itens: { n: number; grupo: "conta" | "ganho"; texto: string }[]): string {
  const bloco = (titulo: string, xs: typeof itens) => (xs.length ? `*${titulo}*\n${xs.map((i) => `${i.n}. ${i.texto}`).join("\n")}` : "");
  return [
    bloco("Entra todo mês", itens.filter((i) => i.grupo === "ganho")),
    bloco("Sai todo mês", itens.filter((i) => i.grupo === "conta")),
    "Confere comigo: é tudo fixo, todo mês? Se algum não for, mande *tira o 2* (ou o nome). Se um valor estiver diferente, mande do jeito certo, por exemplo *aluguel 950 dia 10*. Se estiver tudo certo, responda *sim*.",
  ].filter(Boolean).join("\n\n");
}

const CONFIRMA = /^(sim|s|sim,? (?:pode|grava|pode gravar|isso)|(?:pode )?(?:grav|salv|registr)(?:a|ar|e)(?: (?:a[ih]|tudo|isso|tudo isso|tudo ai))?|(?:anota|lanca|bota|manda) (?:ai|tudo|isso)|pode gravar|pode sim|confirma|confirmar|confirmado|manda|manda ver|ta bom|esta bom|isso mesmo|isso ai|show|joia|fechado|isso|ok|certo|ta certo|esta certo|tudo certo|ta tudo certo|esta tudo certo|pode|pode ser|confirmo|perfeito|correto|beleza|blz|tudo fixo|e tudo fixo|sao fixos|todos)[\s!.]*$/;
/** O botão "Cancelar" da lista (ou escrito): não grava nada. "cancela" sozinho é o desfazer. */
const CANCELA_LISTA = /^(cancela|cancelar|cancele|nao|n|nao,? (?:cancela|deixa|obrigad[oa])|deixa|deixa pra la|deixa para la|deixa quieto|para|nenhum|cancelar lista|cancela a lista|nao grava|nao grave|nao precisa gravar|esquece a lista|esquece)[\s!.]*$/;
/** "o 2 é 45,90", "2 = 45", "corrige o 2 para 45": acerta o valor de uma linha da lista que espera o sim. */
const ACERTA_LINHA = /^(?:corrig\w*\s+|muda\s+|troca\s+)?(?:o\s+|a\s+)?(?:numero\s+|linha\s+)?(\d{1,2})\s*(?:e|foi|era|eh|para|pra|=|:)\s*(?:r\$\s*)?(\d[\d.,]*)(?:\s*(?:reais|conto|contos))?[\s!.]*$/;
/** "o uber é 45,90", "farmácia foi 32": acerta pelo nome uma linha da lista que espera o sim. */
const ACERTA_NOME = /^(?:corrig\w*\s+|muda\s+|troca\s+)?(?:o\s+|a\s+)?([a-z][a-z ]{1,30}?)\s+(?:e|foi|era|eh|para|pra|=|:)\s*(?:r\$\s*)?(\d[\d.,]*)(?:\s*(?:reais|conto|contos))?[\s!.]*$/;
/** As linhas da lista com esse nome ("tira a farmácia"): cada palavra dita tem que estar no nome. */
const linhasComNome = (itens: Intent[], nome: string): number[] => {
  const nomeDe = (i: Intent) => fold(i.kind === "gasto" || i.kind === "pagar" || i.kind === "ganhoFixo" ? i.descricao : i.kind === "recebimento" ? i.de : i.kind === "contaFixa" ? i.conta : "");
  const ditas = fold(nome).split(/[^a-z0-9]+/).filter((p) => p.length >= 3 && !/^(tira|tirar|tire|remov\w*|apag\w*|exclu\w*|lista|dela|das|dos|que|nao|fix\w*|sao|por|favor)$/.test(p));
  return ditas.length ? itens.flatMap((i, n) => (ditas.every((p) => new RegExp(`\\b${p}`).test(nomeDe(i))) ? [n + 1] : [])) : [];
};
const TIRA = /\b(tira|tirar|tire|remove|remover|remova|apaga|apagar|apague|exclui|excluir|exclua)\b|\bnao (e|sao) fix/;
/** As palavras de quem só pede para tirar. O que sobra ("e põe 12 de pão") é outro pedido. */
const DE_QUEM_TIRA = /\b(?:tir\w+|remov\w+|apag\w+|exclu\w+|nao (?:e|sao) fix\w*|o|a|os|as|e|de|da|do|das|dos|d?ai|la|lista|numeros?|linhas?|itens|item|tambem|por favor|pfv|favor|isso|ess[ae]s?|ok|blz|beleza|sim|so|pode|quero|queria)\b/g;
/**
 * "tira o 2 e o 3", "tira o uber e a farmácia", "tira o 2 e o mercado é 90": as linhas que saem e a que muda de valor.
 * `sobra`: ela disse mais alguma coisa, que não é daqui.
 */
function tiraDaLista(texto: string, itens: Intent[]): { tirar: number[]; linha?: number; valor?: number; sobra: boolean } | null {
  // o "é" sem acento vira "e", e "o 3 é 40" pareceria "o 3 e o 40"
  const f = fold(texto.replace(/(^|\s)é(?=\s)/gi, "$1eh")).replace(/\s+/g, " ").replace(/[\s.!]+$/, "").trim();
  if (!TIRA.test(f)) return null;
  const m = /^(.*?)(?:,| e) (?:o |a )?(\d{1,2}|[a-z][a-z ]{1,30}?) (eh|foi|era|deu|custou|e|=|:) (?:r\$ ?)?(\d[\d.,]*)(?: reais| contos?)?$/.exec(f);
  const v = m && TIRA.test(m[1]) ? parseValor(m[4]) : null;
  let so = f, linha: number | undefined, valor: number | undefined;
  // com o "e" sem acento, "tira o 1, 2 e 7" são três linhas (mesmo que a 7 não exista), e não o 2 valendo R$ 7
  if (m && v && v > 0 && (m[3] !== "e" || v > Math.max(20, itens.length + 10) || /[.,]/.test(m[4]))) {
    const quais = /^\d/.test(m[2]) ? [Number(m[2])].filter((n) => n >= 1 && n <= itens.length) : linhasComNome(itens, m[2]);
    if (quais.length !== 1) return { tirar: [], sobra: true };
    so = m[1]; linha = quais[0]; valor = v;
  }
  const numeros = [...so.matchAll(/\b(\d{1,2})\b(?!,\d| ?(?:reais|contos?|x\b|%|de\b))/g)].map((x) => Number(x[1])).filter((n) => n >= 1 && n <= itens.length);
  let resto = so.replace(DE_QUEM_TIRA, " ");
  const nomes: number[] = [];
  if (!numeros.length) for (const pedaco of so.split(/,| e /)) {
    const achou = linhasComNome(itens, pedaco);
    // só o nome da linha e as palavras de quem tira: "o mercado eh 90" e "nao tira o uber" dizem outra coisa
    const nomesDe = fold(achou.map((n) => { const i = itens[n - 1]; return "descricao" in i && i.descricao ? i.descricao : "de" in i && typeof i.de === "string" ? i.de : "conta" in i ? String(i.conta) : ""; }).join(" "));
    const eNome = (p: string) => p.length >= 3 && new RegExp(`\\b${p}`).test(nomesDe);
    if (!achou.length || pedaco.replace(DE_QUEM_TIRA, " ").split(/[^a-z0-9]+/).filter(Boolean).some((p) => !eNome(p))) continue;
    nomes.push(...achou);
    resto = pedaco.split(" ").filter(Boolean).reduce((t, p) => t.replace(new RegExp(`\\b${p.replace(/[^a-z0-9]/g, "")}\\b`), " "), resto);
  } else resto = resto.replace(/\b\d{1,2}\b/g, (x) => (numeros.includes(Number(x)) ? " " : x));
  const tirar = [...new Set([...numeros, ...nomes])].filter((n) => n !== linha).sort((a, b) => a - b);
  return { tirar, ...(linha ? { linha, valor } : {}), sobra: /[a-z0-9]/.test(resto) };
}

/**
 * "sim, menos o uber", "pode gravar tudo, só o uber não": as linhas que não entram. Null: ela não tirou nenhuma. Lista
 * vazia: tirou alguma coisa, e não dá para saber qual.
 */
function simMenos(f: string, itens: Intent[]): { antes: string; tirar: number[] } | null {
  const m = /(?<!\b(?:mais ou|pelo|ao|nada a) )\b(?:menos|tirando|exceto|mas (?:sem|tira|nao (?:grav\w+|salv\w+|coloc\w+|bot\w+|inclu\w+)))\s+(.+)$/.exec(f) ?? /\b(?:so|mas)\s+(.+?)\s+nao[\s.!]*$/.exec(f);
  if (!m) return null;
  const quais = m[1].replace(/\b(?:(?:pode )?(?:grav|salv)(?:a|ar|e)(?: (?:o resto|tudo|ai))?|o resto(?: pode)?|obrigad[oa]|valeu|vlw)\b/g, " ");
  const t = tiraDaLista(`tira ${quais}`, itens);
  return { antes: f.slice(0, m.index).replace(/[\s,.;!]+$/, ""), tirar: t && !t.sobra && !t.linha ? t.tirar : [] };
}

/** Um gasto do extrato no formato do Mês (pago, com o dia e a categoria que o Claude deu, se for diferente da do nome). */
function gastoDoExtrato(g: { data: string; descricao: string; valor: number; categoria?: string }, banco?: string) {
  return {
    month: g.data.slice(0, 7), conta: g.descricao, dia: Number(g.data.slice(8, 10)), valor: g.valor, pago: true, origem: "extrato" as const,
    ...(banco ? { banco } : {}),
    ...(g.categoria && g.categoria !== "Outros" && g.categoria !== categorizar(g.descricao) ? { categoria: g.categoria } : {}),
  };
}
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "Padaria R$ 18,50 (01/12), Uber R$ 23,90 (01/12) e mais 3"; ou um por linha. */
function listaGastos(xs: { data: string; descricao: string; valor: number; obs?: string }[], max = 6, linhas = false): string {
  const it = xs.slice(0, max).map((x) => `${x.descricao} ${money(x.valor)} (${ddmm(x.data)})${x.obs ? ` · ${x.obs}` : ""}`);
  const resto = xs.length > max ? `e mais ${xs.length - max}` : "";
  if (linhas) return [...it, resto].filter(Boolean).map((x) => `• ${x}`).join("\n");
  return it.join(", ") + (resto ? ` ${resto}` : "");
}

/** "meu retrato", "ver meu retrato", "quanto gasto em média" */
const PEDE_RETRATO = /^(ver |mostra |mostrar |manda |qual e )?(o )?(meu |seu )?(retrato|perfil de gastos?)[\s?!.]*$|^quanto (eu )?gasto (em media|por mes)[\s?!.]*$/;
const DUV_MESMO = /^(sim|s|isso|e o mesmo|eh o mesmo|sao os mesmos|e mesmo|o mesmo|os mesmos|mesmo|mesmos|ja anotei|ja estava|ja estavam|ok|certo|pode deixar|deixa)[\s!.]*$/;
const DUV_OUTRO = /^(nao|n|nao e|nao e o mesmo|nao sao|nao sao os mesmos|e outro|sao outros|outro|outros|lanca|lancar|lance|pode lancar|lanca todos|lanca tudo|lanca eles|lanca os dois|lanca os tres)[\s!.]*$/;
/** Resposta às dúvidas do extrato: os números a lançar (vazio = eram os mesmos). null = não é sobre isso. */
export function responderDuvidas(text: string, itens: { n: number }[]): { lancar: number[] } | null {
  const f = fold(text).replace(/[,;]/g, " ").replace(/\s+/g, " ").trim();
  if (DUV_MESMO.test(f)) return { lancar: [] };
  if (DUV_OUTRO.test(f)) return { lancar: itens.map((i) => i.n) };
  const nums = [...f.matchAll(/\b(\d{1,2})\b/g)].map((m) => Number(m[1])).filter((n) => itens.some((i) => i.n === n));
  if (!nums.length) return null;
  if (/\b(lanca|lancar|lance|outro|outra|outros|diferente|nao e)\b/.test(f)) return { lancar: [...new Set(nums)] };
  if (/\bmesmo|mesma|mesmos|ja anotei|ja estava\b/.test(f)) return { lancar: itens.map((i) => i.n).filter((n) => !nums.includes(n)) };
  return null;
}

/** Resposta à conferência do extrato: "sim" fecha; "tira o 3" (ou o nome) tira do cadastro. null = não é sobre isso. */
function responderRevisao(text: string, rev: NonNullable<Doc["revisaoExtrato"]>): { tirar: number[] } | { ok: true } | null {
  const f = fold(text).replace(/\s+/g, " ").trim();
  if (CONFIRMA.test(f)) return { ok: true };
  if (!TIRA.test(f)) return null;
  const tirar = new Set<number>();
  for (const m of f.matchAll(/\b(\d{1,2})\b/g)) {
    const n = Number(m[1]);
    if (rev.itens.some((i) => i.n === n)) tirar.add(n);
  }
  for (const i of rev.itens) {
    const palavras = fold(i.nome).split(/\s+/).filter((p) => p.length >= 3);
    if (palavras.length && palavras.some((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(f))) tirar.add(i.n);
  }
  return tirar.size ? { tirar: [...tirar] } : null;
}

function receive(d: Doc, i: IncomeView, valor: number | null): { undo: UndoOp[]; texto: string } {
  const ja = i.recebido;
  let patch: Parameters<typeof ops.updateIncome>[2];
  let texto: string;
  if (valor == null) {
    patch = { status: "Recebido", valorRecebido: null };
    texto = `${money(i.falta)}, agora *recebido*`;
  } else if (nomeBeneficio(i.descricao) && i.recebido < 0.005 && !i.auto) {
    // VR/VA: o valor muda de um mês para outro; o que caiu é o valor do mês
    patch = { status: "Recebido", valorRecebido: null, ganhoManual: valor };
    texto = `${money(valor)}, agora *recebido*${Math.abs(valor - i.ganho) > 0.005 ? ` (este mês veio ${valor > i.ganho ? "mais" : "menos"} que os ${money(i.ganho)} previstos)` : ""}`;
  } else {
    const total = r2(ja + valor);
    if (total >= i.ganho - 0.005) {
      patch = { status: "Recebido", valorRecebido: null };
      if (total > i.ganho + 0.005 && !i.auto) patch.ganhoManual = total;
      texto = `${money(valor)}, agora *recebido*${patch.ganhoManual ? ` (ganho ajustado para ${money(total)})` : ""}`;
    } else {
      patch = { status: "Parcial", valorRecebido: total };
      texto = `${money(valor)}, *parcial* (faltam ${money(i.ganho - total)})`;
    }
  }
  return { undo: ops.updateIncome(d, i.id, patch), texto };
}

/**
 * O aluguel que entrou como gasto solto, quando só o extrato deste mês tinha chegado, e agora é conta fixa: o solto sai,
 * senão conta duas vezes (o extrato mais novo costuma ser o primeiro que a pessoa manda).
 */
function tirarSoltasDasFixas(d: Doc, contas: string[], mes: string): UndoOp[] {
  return pagamentosDasFixas(d.extrato, contas, mes).flatMap((p) => {
    const iguais = d.bills.filter((b) => b.origem === "extrato" && !b.noCartao && b.month === mes && b.dia === Number(p.data.slice(8, 10)) && Math.abs(b.valor - p.valor) < 0.005);
    const b = bestMatch(p.nome, iguais, (x) => x.conta) ?? (iguais.length === 1 ? iguais[0] : null);
    return b ? ops.deleteBill(d, b.id) : [];
  });
}

/** O que se repete e já está cadastrado (outro extrato, lido ao mesmo tempo, cadastrou primeiro). */
function jaDoExtrato(d: Doc, it: Intent, today: string, antes: Set<string>): boolean {
  const mes = monthKeyOf(today);
  if (it.kind === "contaFixa") return Boolean(bestMatch(it.conta, d.recurring.filter((r) => !antes.has(`c${r.id}`) && ativaNoMes(r, mes)), (r) => r.conta));
  if (it.kind === "ganhoFixo") return Boolean(bestMatch(it.descricao, d.incomes.filter((i) => !antes.has(`g${i.id}`) && i.month === mes && i.tipo === "Fixo" && !i.auto), (i) => i.descricao));
  return false;
}

/**
 * Os arquivos chegam em qualquer ordem, e com três meses o app pode achar fixo o que, com o ano inteiro, não é (o cliente
 * que pagou três vezes seguidas). O que um arquivo anterior cadastrou e ninguém conferiu ainda é revisto com tudo que já
 * foi lido: o que não se repete sai, e o que mudou de valor, dia ou parcela sai para entrar de novo do jeito certo.
 */
function reverPorConferir(d: Doc, lista: Intent[], hoje: string): void {
  const rev = d.revisaoExtrato;
  if (!rev?.itens.length || !(Date.now() - Date.parse(rev.em) < 6 * 3600_000)) return;
  const mes = monthKeyOf(hoje);
  rev.itens = rev.itens.filter((x) => {
    const criou = x.undo.find((u) => u.op === (x.grupo === "conta" ? "deleteRecurring" : "deleteIncome"));
    if (!criou || !("id" in criou)) return true; // só atualizou o que a pessoa já tinha
    const conta = x.grupo === "conta" ? d.recurring.find((r) => r.id === criou.id) : undefined;
    const ganho = x.grupo === "ganho" ? d.incomes.find((i) => i.id === criou.id) : undefined;
    // a pessoa já mexeu nele: fica como está
    if (conta ? !x.texto.includes(money(conta.valor)) : !ganho || (ganho.status !== "Recebido" && !x.texto.includes(money(ganho.ganhoManual ?? 0)))) return true;
    const agora = lista.find((i) => (i.kind === "contaFixa" && x.grupo === "conta" && fold(i.conta) === fold(x.nome)) || (i.kind === "ganhoFixo" && x.grupo === "ganho" && fold(i.descricao) === fold(x.nome)));
    if (agora && (agora.kind === "contaFixa" || agora.kind === "ganhoFixo")) {
      const parcela = agora.kind === "contaFixa" && agora.parcelas ? (agora.parcelaAtual ? `parcela ${agora.parcelaAtual} de ${agora.parcelas},` : `${agora.parcelas}x de`) : "";
      if (x.texto.includes(money(agora.valor)) && x.texto.includes(parcela) && (!agora.dia || new RegExp(`dia ${agora.dia}\\b`).test(x.texto))) return true;
    }
    for (const op of [...x.undo].reverse()) ops.applyUndo(d, op);
    if (!agora && x.grupo === "conta") {
      // não é de todo mês, mas saiu este mês: volta a ser um gasto (o Pix para pessoas continua de fora, como os outros)
      const g = d.extrato?.grupos.find((y) => y.tipo === "saida" && fold(y.nome) === fold(x.nome) && ["conta", "assinatura", "parcela", "compra"].includes(y.natureza));
      for (const o of g?.ocorrencias ?? [])
        if (o.data.startsWith(mes) && !d.bills.some((b) => b.month === mes && b.dia === Number(o.data.slice(8, 10)) && Math.abs(b.valor - o.valor) < 0.005))
          ops.addBill(d, gastoDoExtrato({ data: o.data, descricao: g!.nome, valor: o.valor }));
    }
    return false;
  });
  if (!rev.itens.length) delete d.revisaoExtrato;
}

/** Da lista do extrato de antes, o que ainda espera o "sim" e continua como estava (o que a pessoa mudou ou apagou sai). */
function aindaPorConferir(d: Doc, novos: { nome: string }[]): NonNullable<Doc["revisaoExtrato"]>["itens"] {
  const rev = d.revisaoExtrato;
  if (!rev || !(Date.now() - Date.parse(rev.em) < 6 * 3600_000)) return [];
  const ja = new Set(novos.map((x) => fold(x.nome)));
  return rev.itens.filter((x) => {
    if (ja.has(fold(x.nome))) return false;
    const conta = x.undo.find((u) => u.op === "deleteRecurring");
    if (conta && "id" in conta) {
      const r = d.recurring.find((y) => y.id === conta.id);
      return Boolean(r && x.texto.includes(money(r.valor)));
    }
    const ganho = x.undo.find((u) => u.op === "deleteIncome");
    if (ganho && "id" in ganho) return d.incomes.some((y) => y.id === ganho.id && fold(y.descricao) === fold(x.nome));
    return false;
  });
}

/** O que a pessoa disse que faz com este ganho ("a comissão é para a viagem"), depois de ele entrar em `d` (donoConversa.ts). */
function vaiPara(d: Doc, c: Computed, m: MonthView, ganho: Parameters<typeof paraOndeFoi>[3]): { texto: string; undo: UndoOp[] } {
  const r = paraOndeFoi(d, c, m, ganho);
  return { texto: r ? `\n${r.texto}` : "", undo: r?.undo ?? [] };
}

/**
 * "Voltei com a internet", "faxina 100 toda sexta" (que era 300 por mês): a conta que ela apagou depois de paga volta a valer, e a que
 * cai de outro jeito, noutro dia ou com outro valor muda. O mês já pago fica como foi, e não é cobrado de novo: o novo começa no
 * primeiro mês que ela ainda não pagou, que é o que volta daqui.
 */
function mudarFixa(d: Doc, r: Doc["recurring"][number], mes: string, novo: { valor: number; dia: number | null; semana?: number }): string {
  const outro = (x: Doc["recurring"][number]) => (x.semana ?? null) !== (novo.semana ?? null) || Boolean(x.anual);
  const outroJeito = outro(r) || outro(comoEra(r, mes)), vale = ops.mesSemPagar(d, r.id, mes);
  delete r.fim;
  if (outroJeito) ops.mudarJeito(d, r.id, vale, { semana: undefined, ...novo });
  else ops.mudarValorFixa(d, r.id, novo.valor, vale);
  return vale;
}

/** "Ligar pro João" → "ligar pro João" (sigla fica: "IPVA"). */
const minuscula = (s: string) => (/^.[A-ZÀ-Ý]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const MUDA = new Set(["mudancas", "tiraDoSaldo", "naoCaiu", "adiarGanhos", "contarNaMeta", "liberar", "eraPrevisto", "deQuemGanho", "jeito", "separar", "fontes", "retorno", "desconhecido", "remarcar", "contaStatus", "valorDaConta", "faturaMes", "compromisso", "desmarcar", "emprestimo", "devolucao", "categoriaNova", "regraCategoria", "contaAvulsa", "gastoPrevisto", "resumoHora", "metaGuardar", "apelido", "fecharMes", "repasse", "gasto", "pagar", "recebimento", "guardar", "contrato", "contaFixa", "ganhoFixo", "desfazer", "nada", "saldo", "lancarDiferenca", "recomecarConferencia", "cartao", "apagar", "corrigir", "mudarDia"]);

/** O que já está anotado, curto, para o Claude achar o nome certo ao apagar ou corrigir. */
function anotadosParaIa(c: Computed, cur: MonthView, d: Doc, hoje: string, /** os que já vão na lista do que dá para mudar (gastosPlano.ts) */ jaVao: number[] = []): string[] {
  const v = (n: number) => String(n).replace(".", ",");
  const curto = (k: string) => monthShort(k).toLowerCase();
  const out: string[] = [];
  for (const m of c.months.filter((x) => x.key <= addMonths(cur.key, 2)))
    // (dos meses mais antigos, só o que ainda não caiu)
    for (const i of m.incomes.filter((x) => !x.auto && x.ganho > 0 && (m.key >= addMonths(cur.key, -1) || x.falta > 0.004))) out.push(`ganho ${curto(m.key)}: ${i.descricao} ${v(i.ganho)}`);
  // (nos primeiros dias do mês, também os de ontem: "apaga o uber" em 1/1 é o de 31/12)
  const antes = Number(hoje.slice(8)) <= DIAS_DO_MES_PASSADO ? addDays(hoje, -DIAS_DO_MES_PASSADO) : null;
  const deAntes = (x: Doc["bills"][number]) => Boolean(antes && x.dia && x.month === monthKeyOf(antes) && noDia(x.month, x.dia) >= antes);
  for (const b of d.bills.filter((x) => (x.month === cur.key || deAntes(x)) && !jaVao.includes(x.id)).slice(-60)) out.push(`gasto ${curto(b.month)}${b.dia ? ` dia ${b.dia}` : ""}: ${b.conta} ${v(b.valor)}`);
  for (const r of d.recurring.filter((x) => !x.fim || x.fim >= cur.key)) out.push(`conta fixa: ${r.conta} ${v(r.valor)}`);
  return out.slice(0, 120);
}

/** Depois de ler os extratos: a pessoa confere se o mês fechou com o banco, numa mensagem. */
const CONFERIR_SALDO = "Para conferir se bateu com o banco: some o que você tem hoje em todas as contas (sem o que está investido) e mande, por exemplo, *saldo 250*.";

// ── Apagar e corrigir pela conversa: acha o lançamento pelo nome, valor, mês e dia ──
type Achado = (
  | { tipo: "ganho"; id: number; nome: string; valor: number; dia: number | null; mes: string }
  | { tipo: "gasto"; id: number; nome: string; valor: number; dia: number | null; mes: string }
  | { tipo: "conta"; id: number; nome: string; valor: number; dia: number | null; mes: null }
) & { /** havia outros iguais (mesmo nome, valor e dia): vale o mais recente */ iguais?: number };
type Procura = Extract<Intent, { kind: "apagar" }> | Extract<Intent, { kind: "corrigir" }>;

const QUE: Record<Achado["tipo"], string> = { ganho: "o ganho", gasto: "o gasto", conta: "a conta fixa" };
const descreve = (a: Achado) => `*${a.nome}* (${money(a.valor)}${a.dia ? `, dia ${a.dia}` : ""}${a.mes ? `, ${monthName(a.mes).toLowerCase()}` : ""})`;

/** Nos primeiros dias do mês, o gasto de ontem é do mês passado: até quantos dias para trás ele ainda é "o uber" dito sem o mês. */
const DIAS_DO_MES_PASSADO = 7;
const noDia = (mes: string, dia: number) => `${mes}-${String(dia).padStart(2, "0")}`;

/** "O uber de janeiro", "o uber de hoje", "o mercado livre": não é o Uber nem o Mercado do mês que passou. */
function falaDeOutro(dito: string | null, nome: string, mes: string): boolean {
  const passado = monthName(addMonths(mes, -1)).split(" ")[0], sobra = (x: string) => sobraDoNome(x, nome).filter((p) => !/^(?:\d+|cartao|credito|fatura|mes|dia|passad[ao]|compra|gasto|anteontem|manha|tarde|noite|ultim[ao]|errad[ao]|repetid[ao]|duplicad[ao]|(?:anot|lanc|coloqu|mand|pagu|gast|compr)ei)$/.test(p));
  return Boolean(dito) && (/\bhoje\b|\b(?:n?este|n?esse|deste|desse) mes\b/.test(fold(dito!)) || sobra(dito!).some((p) => p !== fold(passado)));
}

function acharLancamento(d: Doc, c: Computed, cur: MonthView, it: Procura, hoje?: string, /** só os deste dia em diante (a volta ao mês passado) */ desde?: string): Achado | string {
  const mes = it.mes ?? cur.key;
  const view = c.months.find((m) => m.key === mes);
  const ganhos: Achado[] = (view?.incomes ?? []).filter((i) => !i.auto).map((i) => ({ tipo: "ganho", id: i.id, nome: i.descricao, valor: i.ganho, dia: i.dia ?? null, mes }));
  const gastos: Achado[] = d.bills.filter((b) => b.month === mes).map((b) => ({ tipo: "gasto", id: b.id, nome: b.conta, valor: b.valor, dia: b.dia, mes }));
  const contas: Achado[] = d.recurring.filter((r) => !r.fim || r.fim >= cur.key).map((r) => ({ tipo: "conta", id: r.id, nome: r.conta, valor: r.valor, dia: r.dia ?? null, mes: null }));
  const filtra = (xs: Achado[]) =>
    xs.filter((x) => (it.valor == null || Math.abs(x.valor - it.valor) < 0.006) && (it.dia == null || x.dia == null || x.dia === it.dia) && (!desde || (x.dia != null && noDia(mes, x.dia) >= desde)));
  const escolhe = (xs: Achado[]): Achado[] => {
    const f = filtra(xs);
    if (!it.descricao) return f;
    // "a comissão", com a da Ana e a do Bruno: são duas, e o app pergunta qual (qualGanho.ts)
    const ditos = it.alvo === "ganho" ? ganhosDitos(it.descricao, f, (x) => view?.incomes.find((i) => i.id === x.id)?.tipo === "Comissão") : null;
    if (ditos) return ditos;
    const melhor = bestMatch(it.descricao, f, (x) => x.nome);
    return melhor ? f.filter((x) => fold(x.nome).trim() === fold(melhor.nome).trim()) : [];
  };
  const grupos = desde ? [it.alvo === "ganho" ? ganhos : it.alvo === "gasto" ? gastos : [...ganhos, ...gastos]] : it.alvo === "ganho" ? [ganhos] : it.alvo === "gasto" ? [gastos] : it.alvo === "conta_fixa" ? [contas] : [[...ganhos, ...gastos], contas];
  let achados: Achado[] = [];
  for (const g of grupos) {
    achados = escolhe(g);
    if (achados.length) break;
  }
  // "apaga o uber" em 1/1, e o uber é de ontem: sem o mês dito e sem ele neste mês, vale o dos últimos dias do mês passado
  if (!achados.length && !desde && hoje && it.mes == null && it.alvo !== "conta_fixa" && cur.key === monthKeyOf(hoje) && Number(hoje.slice(8)) <= DIAS_DO_MES_PASSADO) {
    const r = acharLancamento(d, c, cur, { ...it, mes: addMonths(cur.key, -1) }, undefined, addDays(hoje, -DIAS_DO_MES_PASSADO));
    // ("a luz foi 230" não muda o pedaço da luz pago em dezembro: a conta de todo mês tem o caminho dela)
    const daFixa = (x: Achado) => it.kind === "corrigir" && it.valorNovo != null && x.tipo === "gasto" && d.recurring.some((y) => (!y.fim || y.fim >= cur.key) && fold(y.conta).trim() === fold(x.nome).trim());
    if (typeof r === "string" ? r.startsWith("Achei mais de um") : !falaDeOutro(it.descricao, r.nome, cur.key) && !daFixa(r)) return r;
  }
  const oQue = it.descricao ? `“${it.descricao}”${it.valor != null ? ` de ${money(it.valor)}` : ""}` : it.valor != null ? `um lançamento de ${money(it.valor)}` : "esse lançamento";
  if (!achados.length && it.kind === "corrigir" && it.alvo === "conta_fixa" && it.valorNovo != null)
    return `Não achei a conta fixa ${oQue}. Se foi um gasto de hoje, mande *${(it.descricao ?? "mercado").toLowerCase()} ${String(it.valorNovo).replace(".", ",")}*. Se é o seu limite do mês, *limite ${(it.descricao ?? "mercado").toLowerCase()} ${String(it.valorNovo).replace(".", ",")}*.`;
  if (!achados.length) return `Não achei ${oQue} em ${monthName(mes).toLowerCase()}. Confira o nome no Mês, em Ganhos ou em Para onde vai, e mande de novo com o valor.`;
  // dois lançamentos idênticos (o mesmo gasto anotado duas vezes): tanto faz qual, vai o mais recente
  const [a0] = achados;
  if (achados.length > 1 && a0.tipo !== "conta" && achados.every((a) => a.tipo === a0.tipo && fold(a.nome).trim() === fold(a0.nome).trim() && Math.abs(a.valor - a0.valor) < 0.006 && a.dia === a0.dia))
    return { ...achados.reduce((x, y) => (y.id > x.id ? y : x)), iguais: achados.length };
  if (achados.length > 1)
    return `Achei mais de um:\n${achados.slice(0, 6).map((a, n) => `${n + 1}. ${descreve(a)}`).join("\n")}\n\nDiga qual com o valor ou o dia, por exemplo: *${it.kind === "apagar" ? "apaga" : "corrige"} ${achados[0].nome.toLowerCase()} de ${String(achados[0].valor).replace(".", ",")}${it.kind === "corrigir" && it.valorNovo != null ? ` para ${String(it.valorNovo).replace(".", ",")}` : ""}*.`;
  return achados[0];
}

/**
 * Compra no cartão paga na fatura de outro mês (comprou em novembro depois de fechar: paga em dezembro):
 * apagar ou corrigir mexe nessa fatura e no livre daquele mês, não no do mês da compra.
 * Devolve a frase que explica isso e o mês da fatura (para o cartão da resposta mostrar o mês que mudou).
 */
function faturaDeOutroMes(d: Doc, a: Achado): { mes: string; ultima: string; texto: string } | null {
  if (a.tipo !== "gasto") return null;
  const b = d.bills.find((x) => x.id === a.id);
  const f = b ? faturaDaCompra(b, listaCartoes(d.settings)) : null;
  if (!b || !f || (f.primeira === b.month && f.ultima === b.month)) return null;
  return { mes: f.primeira, ultima: f.ultima, texto: textoDaFatura(f) };
}

/**
 * A frase sobre as faturas depois de apagar ou corrigir uma compra do cartão. Na fatura que a pessoa informou, o total
 * fica (a diferença foi para "Outras compras no cartão") e o livre não muda; nas outras, a fatura e o livre mudam.
 */
function notaDaFatura(fat: ReturnType<typeof faturaDeOutroMes>, mantidas: FaturaMantida[], apagou: boolean): string {
  const nome = (k: string) => monthName(k).toLowerCase();
  if (mantidas.length) {
    const quais = mantidas.length === 1
      ? `A fatura de ${nome(mantidas[0].mes)} continua ${money(mantidas[0].total)}, o valor que você informou`
      : `As faturas de ${mantidas.slice(0, -1).map((m) => nome(m.mes)).join(", ")} e ${nome(mantidas[mantidas.length - 1].mes)} continuam com o valor que você informou`;
    const todas = fat ? monthDiff(fat.mes, fat.ultima) + 1 : 1;
    const resto = mantidas.length < todas ? " As outras parcelas mudaram as faturas delas e o livre daqueles meses." : " O livre não mudou.";
    return ` ${quais}: a diferença passou para *Outras compras no cartão*.${resto}`;
  }
  if (!fat) return "";
  const varias = fat.texto.startsWith("faturas"), nela = `${varias ? "nas" : "na"} ${fat.texto}`;
  if (apagou) return ` Ele estava ${nela}, então ${varias ? "elas ficaram menores" : "ela ficou menor"} e o livre de ${nome(fat.mes)} mudou.`;
  return ` Ele entra ${nela}, que ${varias ? "mudaram" : "mudou"} junto (e o livre de ${nome(fat.mes)} também).`;
}

/** "esquece o uber de 25": acha o que ela anotou e pergunta antes de apagar. Null: não há nada com esse nome, nem anotado nem guardado. */
function perguntarSeApaga(d: Doc, c: Computed, cur: MonthView, g: { nome: string; valor: number; certo: boolean }, today: string): { texto: string; botoes?: BotaoConversa[]; sim?: string } | null {
  const procura = (alvo: "gasto" | null, valor: number | null) => acharLancamento(d, c, cur, { kind: "apagar", alvo, descricao: g.nome, valor, mes: null, dia: null }, today);
  const nao = `Não achei um gasto de ${money(g.valor)} com ${g.nome}.`, a = procura(g.certo ? "gasto" : null, g.valor);
  if (typeof a === "string" && a.startsWith("Achei mais de um")) return { texto: a };
  // com outro valor ("esquece o uber de 25", e o que há é de 27): mostra o que achou
  const outro = typeof a === "string" ? procura("gasto", null) : null, x = typeof a !== "string" ? a : outro && typeof outro !== "string" ? outro : null;
  if (x) {
    const dia = x.dia && x.mes === monthKeyOf(today) ? `${x.mes}-${String(x.dia).padStart(2, "0")}` : null;
    const quando = !dia ? "" : dia === today ? ", de hoje" : dia === addDays(today, -1) ? ", de ontem" : `, do dia ${x.dia}`, o = `*${x.nome}*, ${money(x.valor)}${quando}`;
    const sim = x.tipo === "conta" ? `apaga a conta ${x.nome.toLowerCase()}` : `apaga o ${x.tipo} ${x.nome.toLowerCase()} de ${emReais(x.valor)}`;
    return { texto: outro ? `${nao} O que está anotado é ${o}. Quer que eu apague?` : `Quer que eu apague ${QUE[x.tipo]} ${o}?`, botoes: [{ titulo: "Apagar", texto: sim }, { titulo: "Deixar", texto: "deixa como está" }], sim };
  }
  // "esquece que eu paguei 1.500 de aluguel": a conta do mês não é apagada, só deixa de estar paga
  const paga = g.certo ? bestMatch(g.nome, cur.recorrentes.filter((r) => r.pago), (r) => r.recurring.conta) : null;
  if (paga) {
    const nome = paga.recurring.conta, sim = `não paguei ${nome.toLowerCase()} de ${monthName(cur.key).split(" ")[0].toLowerCase()}`;
    return { texto: `*${nome}* é uma conta do mês, e está paga. Quer que eu marque como não paga?`, botoes: [{ titulo: "Marcar", texto: sim }, { titulo: "Deixar", texto: "deixa como está" }], sim };
  }
  const guardado = ondeAparece(d, g.nome, linhasDoJeito(estadoDoJeito(d)), today)[0];
  if (guardado) return { texto: `${nao} Você quis dizer *${guardado.nome.replace(/\*/g, "")}*? Se for, mande *esquece ${g.nome}*.`, botoes: [{ titulo: "Esquecer", texto: LUGARES[guardado.lugar].frase(g.nome) }] };
  return null;
}

function apagarLancamento(d: Doc, c: Computed, cur: MonthView, it: Extract<Intent, { kind: "apagar" }>, today: string): Step | string {
  const a = acharLancamento(d, c, cur, it, today);
  if (typeof a === "string") return a;
  // "tira o netflix da fatura", sem ele aqui: o parecido era o total da fatura, que nunca sai por engano
  const doTotal = a.tipo === "gasto" && d.bills.some((b) => b.id === a.id && (b.ajusteFatura || b.conta === TOTAL_DO_CADASTRO)), outra = fold(it.descricao ?? "").replace(/\b(?:[ao]s?|d[aeo]s?|n[ao]s?|total|valor|fatura|cartao|credito|outras|compras|gastos?|lancamentos?|ate|agora|meu|minha|ess[ae]|est[ae]|aquel[ae]|ultim[ao]|errad[ao]|tud[ao]|tod[ao]|inteir[ao]|que|eu|anotei|lancei|coloquei|botei|mandei|mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g, " ").trim();
  if (doTotal && outra && !listaCartoes(d.settings).some((x) => fold(x.nome).includes(outra))) return `Não achei “${it.descricao}” em ${monthName(a.mes ?? cur.key).toLowerCase()}. Confira o nome no Mês, em Ganhos ou em Para onde vai, e mande de novo com o valor.`;
  // "apaga a conta aluguel do carro" não é o Aluguel de casa
  if (a.tipo === "conta" && it.descricao && it.valor == null && eOutraConta(it.descricao, a.nome)) return `Não achei essa conta. A mais parecida é *${a.nome}* (${money(a.valor)}): se é ela que você quer tirar, mande *apaga a conta ${a.nome.toLowerCase()}*.`;
  // antes de apagar: depois a compra já não existe para saber em qual fatura estava
  const fat = faturaDeOutroMes(d, a);
  let undo: UndoOp[] = [];
  let mantidas: FaturaMantida[] = [];
  if (a.tipo === "ganho") {
    const antes = d.incomes.find((x) => x.id === a.id) ?? null;
    undo = [...ops.deleteIncome(d, a.id), ...ops.fixoAdiante(d, antes, null)];
  }
  else if (a.tipo === "gasto") ({ undo, mantidas } = mudarCompra(d, a.id, null));
  // conta fixa paga em meses que passaram: acaba no mês passado (o histórico fica); senão, sai de vez
  else undo = ops.encerrarFixa(d, a.id, monthKeyOf(today));
  const fim = a.tipo === "conta" ? d.recurring.find((r) => r.id === a.id)?.fim : null;
  if (fim) {
    const mes = monthName(addMonths(fim, 1)).toLowerCase();
    return { line: `Tirei a conta fixa ${descreve(a)} de ${mes} em diante. Os meses em que ela foi paga ficam como estão.`, undo, month: cur.key };
  }
  const restam = a.iguais ? a.iguais - 1 : 0;
  const nota = notaDaFatura(fat, mantidas, true);
  return { line: `Apaguei ${QUE[a.tipo]} ${descreve(a)}.${restam ? ` Eram ${a.iguais} iguais: ${restam === 1 ? "ficou 1" : `ficaram ${restam}`}.` : ""}${nota}`, undo, month: fat?.mes ?? a.mes ?? cur.key };
}

/** "o certo é 32", "não, foi 32", "o uber foi 32" (com um uber de hoje anotado): o que acabou de ser anotado. */
function corrigirRecente(d: Doc, c: Computed, cur: MonthView, it: Extract<Intent, { kind: "corrigir" }>, source: string, today: string, clt: boolean): Step | string {
  const novo = it.valorNovo!;
  if (it.seNao) {
    // com o nome: só o que é de hoje. Nada de hoje com esse nome: a pessoa está contando um gasto novo
    const f = fold(it.descricao ?? "").trim();
    const deHoje = d.bills.filter((b) => (b.pago || b.noCartao) && diaDoGasto(b) === today && fold(b.conta).trim() === f);
    // "não, o mercado foi 88": está corrigindo o que já contou, mesmo que o mercado tenha sido ontem
    const agora = Date.now(), acabou = deHoje.length ? [] : d.bills.filter((b) => (b.pago || b.noCartao) && fold(b.conta).trim() === f && agora - Date.parse(b.createdAt) < 30 * 60_000 && diaDoGasto(b) >= addDays(today, -4));
    const recente = acabou.length === 1 ? acabou[0] : it.corrigindo ? d.bills.filter((b) => (b.pago || b.noCartao) && (diaDoGasto(b) ?? "") >= addDays(today, -4) && (diaDoGasto(b) ?? "") <= today && fold(b.conta).trim() === f).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)[0] : undefined;
    const alvo = deHoje.length === 1 ? deHoje[0] : recente;
    if (!alvo) return execute(it.seNao, d, c, cur, source, today, clt);
    const r = corrigirLancamento(d, c, cur, it, today, { tipo: "gasto", id: alvo.id, nome: alvo.conta, valor: alvo.valor, dia: alvo.dia, mes: alvo.month });
    return typeof r === "string" ? r : { ...r, line: `${r.line}\nSe foi outro, mande *desfazer* e depois *outro ${f} ${String(novo).replace(".", ",")}*.` };
  }
  const ult = ultimoAnotado(d, it.valor);
  if (!ult) return it.valor != null
    ? `Não achei um lançamento recente de ${money(it.valor)}. Mande com o nome, por exemplo: *corrige o uber para ${String(novo).replace(".", ",")}*.`
    : `Qual lançamento é ${money(novo)}? Mande com o nome, por exemplo: *corrige o uber para ${String(novo).replace(".", ",")}*.`;
  if (ult.tipo === "varios") return `Anotei mais de uma coisa na última mensagem. Qual delas é ${money(novo)}? Mande com o nome, por exemplo: *corrige o uber para ${String(novo).replace(".", ",")}*.`;
  if (ult.tipo === "conta") {
    const m = c.months.find((v) => v.key === ult.mes) ?? cur;
    const nome = d.recurring.find((r) => r.id === ult.id)?.conta ?? "";
    return valorDaContaNoMes(d, m, nome, novo, today) ?? `Não achei a conta “${nome}”.`;
  }
  const b = ult.tipo === "gasto" ? d.bills.find((x) => x.id === ult.id)! : null;
  const i = ult.tipo === "ganho" ? c.months.flatMap((m) => m.incomes).find((x) => x.id === ult.id) : null;
  if (!b && !i) return "Não achei esse lançamento. Mande com o nome.";
  return corrigirLancamento(d, c, cur, it, today, b
    ? { tipo: "gasto", id: b.id, nome: b.conta, valor: b.valor, dia: b.dia, mes: b.month }
    : { tipo: "ganho", id: i!.id, nome: i!.descricao, valor: i!.ganho, dia: i!.dia ?? null, mes: i!.month });
}

/**
 * "1300", logo depois do "Paga: Aluguel · R$ 1.300,00": é o valor daquela conta, e não um gasto a mais. Só quando é
 * parecido com o que ficou anotado ("25" continua sendo outra coisa).
 */
function valorDaBaixa(text: string, d: Doc, today: string, agora: Date): Intent[] | null {
  const n = text.trim().match(/^(?:foi |deu )?(?:r\$ ?)?(\d[\d.,]*)(?: reais)?[\s.!]*$/i), ult = d.conversa[d.conversa.length - 1];
  const paga = n && ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 2 * 3600_000 ? ult.texto.match(/^Paga: \*([^*]+)\* · R\$\s?([\d.]+,\d\d)/) : null;
  const v = paga ? parseValor(n![1].replace(/[.,]$/, "")) : null, era = paga ? parseValor(paga[2]) : null;
  const lida = v && era && v >= era / 2 && v <= era * 2 ? parseMessage(`${paga![1].toLowerCase()} veio ${emReais(v)}`, today) : [];
  return lida.length === 1 && lida[0].kind === "valorDaConta" ? lida : null;
}

/** Oferece anotar: o "sim" (ou o botão) roda a frase, e o "não" deixa como está. A frase leva o dia: respondida depois da
 * meia-noite, continua no dia de que se falou. */
function ofereceAnotar(d: Doc, line: string, frase: string, dia: string): Step {
  frase += ` em ${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: frase };
  return { line, undo: [], botoes: [{ titulo: "Anotar", texto: frase }, { titulo: "Não precisa", texto: "deixa como está" }] };
}

/** A compra que ela perguntou, se ainda vale, e se nada mais foi escrito depois do conselho. */
function assuntoDaCompra(d: Doc): { perguntada: NonNullable<Doc["ultimaCompra"]> | null; noAssunto: boolean } {
  const perguntada = d.ultimaCompra && Date.now() - Date.parse(d.ultimaCompra.em) < 72 * 3600_000 ? d.ultimaCompra : null;
  // e o banqueiro também não: depois de um lembrete ("Pagar o pedreiro, hoje"), "paguei no pix" é da conta lembrada
  const ultimaDe = (quem: "voce" | "banqueiro") => Date.parse([...d.conversa].reverse().find((m) => m.de === quem)?.at ?? "");
  return { perguntada, noAssunto: Boolean(perguntada) && ultimaDe("voce") <= Date.parse(perguntada!.em) + 30_000 && !(ultimaDe("banqueiro") > Date.parse(perguntada!.em) + 30_000) };
}

/** O que entra não vira gasto: "a comissão foi 900 e não 1.000". */
const NOME_DE_GANHO = /\b(?:salario|ordenado|comiss(?:ao|oes)|bonus|reembolsos?|13|decimo|renda|ganhos?|pensao|aposentadoria|adiantamento|beneficio|vale|v[ar]|plr|freelas?|bicos?|extra|vendas?)\b/;
/** "ontem o almoço", "almoço de ontem", "o uber do dia 11": o nome sem o dia, e o dia (null: ela não disse). */
function nomeEDia(descricao: string, today: string): { nome: string; data: string | null } {
  const f = fold(descricao), m = f.match(/^(?:de )?(hoje|ontem|anteontem|(?:n?o )?dia (\d{1,2})),? (?:(?:o|a|os|as) )?(?=\S)/) ?? f.match(/ (?:(?:de|do|no) )?(hoje|ontem|anteontem|dia (\d{1,2}))$/);
  const nome = (m && f.length === descricao.length ? descricao.slice(0, m.index) + descricao.slice(m.index! + m[0].length) : m ? f.replace(m[0], "") : descricao).trim();
  if (!m) return { nome, data: null };
  const dia = Number(m[2] ?? 0);
  if (dia) return { nome, data: dia <= Number(today.slice(8, 10)) ? `${today.slice(0, 8)}${String(dia).padStart(2, "0")}` : null };
  return { nome, data: addDays(today, m[1] === "hoje" ? 0 : m[1] === "ontem" ? -1 : -2) };
}
/** "o almoço foi 38 e não 32", sem nenhum almoço de 32 anotado: oferece anotar o de 38, no dia que ela disse. null: não é o caso. */
function anotarOCerto(d: Doc, it: Extract<Intent, { kind: "corrigir" }>, today: string): Step | null {
  if (!it.descricao || it.valorNovo == null || it.descricaoNova || (it.alvo && it.alvo !== "gasto")) return null;
  const dito = nomeEDia(it.descricao, today), dita = dito.data;
  // "o aluguel que recebi foi 600 e não 500": o nome é o aluguel, e é dinheiro que entrou
  const nome = dito.nome.replace(/ que (?:eu )?(?:j[aá] )?(?:recebi|ganhei|caiu|entrou|veio|me pagaram|paguei|gastei|comprei)$/i, ""), entrou = / que (?:eu )?(?:ja )?(?:recebi|ganhei|caiu|entrou|veio|me pagaram)$/.test(fold(dito.nome));
  const mes = it.mes ?? monthKeyOf(today), data = it.dia ? `${mes}-${String(it.dia).padStart(2, "0")}` : dita ?? (mes === monthKeyOf(today) ? today : null);
  if (nome.length < 2 || !data || data > today || (it.dia ?? 0) > daysInMonth(Number(mes.slice(0, 4)), Number(mes.slice(5)))) return null;
  // com o mesmo nome no dia, na semana de quem não disse o dia ou nas contas de todo mês, só o valor não bate: é ele que
  // precisa de conserto, e não um gasto a mais
  const desde = it.dia || dita ? data : addDays(today, -6);
  if (NOME_DE_GANHO.test(fold(nome)) || (d.fontes ?? []).some((x) => ehDaFonte(nome, x)) || bestMatch(nome, d.recurring.filter((r) => ativaNoMes(r, mes)), (r) => r.conta) || bestMatch(nome, d.bills.filter((b) => diaDoGasto(b) >= desde && diaDoGasto(b) <= data), (b) => b.conta)) return null;
  const ddmm = `${data.slice(8, 10)}/${data.slice(5, 7)}`, quando = data === today ? "" : data === addDays(today, -1) ? `, de ontem (${ddmm})` : `, do dia ${ddmm}`;
  const naoAchei = `Não achei *${capitalize(nome)}*${it.valor != null ? ` de ${money(it.valor)}` : ""} anotado.`, v = emReais(it.valorNovo);
  const gastei = `gastei ${v} com ${nome}`, recebi = `recebi ${v} de ${nome}`;
  if (entrou) return ofereceAnotar(d, `${naoAchei} Anoto os *${money(it.valorNovo)}*${quando} como dinheiro que entrou?`, recebi, data);
  // "o cliente foi 600", "o pix do João foi 600": o nome não diz se saiu ou se entrou
  if (nome === dito.nome && categorizarCom(nome, d.regrasCategoria) === "Outros") {
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), ou: { entrou: `${recebi} em ${ddmm}`, saiu: `${gastei} em ${ddmm}` } };
    return { line: `${naoAchei} Os *${money(it.valorNovo)}*${quando}: é o que você recebeu ou o que você pagou? Ainda não anotei nada.`, undo: [], botoes: [{ titulo: "Eu recebi", texto: `${recebi} em ${ddmm}` }, { titulo: "Eu paguei", texto: `${gastei} em ${ddmm}` }, { titulo: "Não precisa", texto: "deixa como está" }] };
  }
  return ofereceAnotar(d, `${naoAchei} Anoto o de *${money(it.valorNovo)}*${quando}?`, gastei, data);
}

function corrigirLancamento(d: Doc, c: Computed, cur: MonthView, it: Extract<Intent, { kind: "corrigir" }>, today: string, achado?: Achado): Step | string {
  const a = achado ?? acharLancamento(d, c, cur, it, today);
  if (typeof a === "string") return (/^Não achei/.test(a) && anotarOCerto(d, it, today)) || a;
  if (!achado && a.tipo === "conta" && it.descricao && it.valor == null && eOutraConta(it.descricao, a.nome)) {
    if (it.valorNovo == null) return `Não achei a conta “${it.descricao}”. A mais parecida é *${a.nome}* (${money(a.valor)}): se é ela, mande de novo com esse nome.`;
    const v = emReais(it.valorNovo), quando = it.desde ? ` a partir de ${monthName(it.desde).toLowerCase()}` : "";
    return perguntaQualConta(it.descricao, a, `${a.nome.toLowerCase()} agora é ${v}${quando}`, { frase: `${nomeDito(it.descricao)} ${v} todo mês${quando}`, titulo: "É outra conta" });
  }
  const mudou: string[] = [];
  // a conta de todo mês: o valor novo vale deste mês em diante, ou do mês que ela disse. A deste mês já paga fica como foi paga
  const fixa = a.tipo === "conta" && it.valorNovo != null ? d.recurring.find((r) => r.id === a.id) : undefined;
  const esteMes = monthKeyOf(today), peloPreco = Boolean(fixa && fechouPeloPreco(d, fixa.id, esteMes)), pagaJa = Boolean(fixa && !peloPreco && c.months.find((m) => m.key === esteMes)?.recorrentes.some((r) => r.recurring.id === fixa.id && r.pago));
  const desde = it.desde && it.desde > esteMes ? it.desde : fixa && pagaJa && fixa.semana == null ? addMonths(esteMes, 1) : esteMes;
  const jaSaiu = fixa ? jaSaiuDela(d, fixa.conta, esteMes, fixa) : 0, valeHoje = peloPreco ? fixa!.valor : fixa ? r2(valorNoMes(fixa, esteMes) + jaSaiu) : a.valor, antesDela = fixa ? r2(valorNoMes(fixa, addMonths(desde, -1)) + (addMonths(desde, -1) === esteMes ? jaSaiu : 0)) : a.valor;
  if (fixa && it.valorNovo != null && (Math.abs(valorNoMes(fixa, desde) + (desde === esteMes ? jaSaiu : 0) - it.valorNovo) > 0.005 || Math.abs(fixa.valor - it.valorNovo) > 0.005)) mudou.push(`${money(desde > esteMes ? antesDela : valeHoje)} → *${money(it.valorNovo)}*`);
  else if (!fixa && it.valorNovo != null && Math.abs(it.valorNovo - a.valor) > 0.005) mudou.push(`${money(a.valor)} → *${money(it.valorNovo)}*`);
  const nome = it.descricaoNova?.slice(0, 60);
  if (nome && fold(nome) !== fold(a.nome)) mudou.push(`nome: ${a.nome} → *${nome}*`);
  if (!mudou.length) return `${QUE[a.tipo][0].toUpperCase()}${QUE[a.tipo].slice(1)} ${descreve(a)} já está assim.`;
  const fat = it.valorNovo != null ? faturaDeOutroMes(d, a) : null, dividas = d.dividas;
  let undo: UndoOp[] = [];
  let mantidas: FaturaMantida[] = [];
  let seguinte = "";
  if (a.tipo === "ganho") {
    const antes = { ...d.incomes.find((x) => x.id === a.id)! };
    undo = ops.updateIncome(d, a.id, { ...(it.valorNovo != null ? { ganhoManual: it.valorNovo } : {}), ...(nome ? { descricao: nome } : {}) });
    undo.push(...ops.fixoAdiante(d, antes, d.incomes.find((x) => x.id === a.id)!));
  }
  else if (a.tipo === "gasto") ({ undo, mantidas } = mudarCompra(d, a.id, { ...(it.valorNovo != null ? { valor: it.valorNovo } : {}), ...(nome ? { conta: nome } : {}) }));
  else {
    const row = d.recurring.find((r) => r.id === a.id)!;
    undo = [{ op: "restoreRecurring", row: { ...row } }];
    // o valor novo vale deste mês em diante: os meses que passaram ficam com o de antes
    if (it.valorNovo != null) {
      // já há uma mudança marcada para depois ("a partir de fevereiro é 129"): "agora é 115" e "em janeiro é 120" valem até lá
      const marcada = [...(row.valoresAntes ?? [])].sort((x, y) => x.ate.localeCompare(y.ate)).find((v) => v.ate >= desde);
      if (marcada) {
        const muda = addMonths(marcada.ate, 1), vai = valorNoMes({ valor: row.valor, valoresAntes: row.valoresAntes }, muda);
        if (Math.abs(vai - it.valorNovo) > 0.005) seguinte = ` A partir de ${monthName(muda).toLowerCase()}, ${money(vai)}, como você já tinha dito.`;
        ops.mudarValorAte(d, a.id, it.valorNovo, desde);
      } else ops.mudarValorFixa(d, a.id, it.valorNovo, desde);
      // "a luz é 180" valia só para este mês; "agora é 200" vale também para ele
      const comParte = desde === esteMes ? ops.precoComParte(d, a.id, it.valorNovo, desde) : [];
      undo.push(...comParte);
      if (!comParte.length && row.valoresMes?.[desde] != null) { const { [desde]: _so, ...outros } = row.valoresMes; row.valoresMes = outros; }
    }
    if (nome) { undo.push(...ops.partesComONome(d, a.id, nome)); row.conta = nome; }
    if (desde > esteMes) {
      ops.ensureMonth(d, desde);
      const mes = `${monthName(desde).toLowerCase()}${monthDiff(esteMes, desde) >= 12 ? ` de ${desde.slice(0, 4)}` : ""}`, hoje = monthName(esteMes), novo = money(it.valorNovo!);
      const porque = it.desde && it.desde > esteMes ? (Math.abs(antesDela - valeHoje) > 0.005 ? "Até lá, fica como já estava marcado." : `Até lá, continua ${money(valeHoje)}.`) : `A de ${hoje.toLowerCase()} já está paga, com ${money(valeHoje)}, e não mudou. Se ela também foi ${novo}, mande *${a.nome.toLowerCase()} veio ${emReais(it.valorNovo!)}*.`;
      return { line: `*${a.nome}* a partir de ${mes}: ${mudou.join(" · ")}. ${porque}${seguinte}`, undo, month: desde };
    }
  }
  const nota = it.valorNovo != null ? notaDaFatura(fat, mantidas, false) : "";
  // o gasto que saiu do separado: com o valor (ou o nome) novo, sai de lá o valor certo
  const separado = a.tipo === "gasto" ? refazSeparado(d, today, a.id, undo) : "";
  // o ganho que foi para a reserva ou para a meta também muda lá
  if (a.tipo === "ganho") mesmaRegra(d, today, undo);
  const line = `Corrigi ${QUE[a.tipo]} *${a.nome}*${a.mes ? ` de ${monthName(a.mes).toLowerCase()}` : ""}: ${mudou.join(" · ")}.${seguinte}${nota}${separado}`, month = fat?.mes ?? a.mes ?? cur.key;
  // o pagamento de uma dívida: quanto falta agora, e se a que tinha acabado voltou
  const daDivida = a.tipo === "gasto" && it.valorNovo != null && !nome ? corrigiuADivida(dividas, d, a.nome, a.valor, it.valorNovo) : null;
  return daDivida ? { line: `${daDivida}${nota.replace(/^ Ele /, " O pagamento ")}${separado}`, feito: line.replace(/\*/g, ""), undo, month } : { line, undo, month };
}

/** "meu pai" → "seu pai" (o banqueiro fala com a pessoa). */
const seu = (s: string) => s.replace(/\bmeu\b/gi, "seu").replace(/\bminha\b/gi, "sua").replace(/\bmeus\b/gi, "seus").replace(/\bminhas\b/gi, "suas");

/**
 * Dinheiro de passagem: marca a entrada (o ganho) e a saída (o gasto ou Pix) como repasse, e as duas
 * deixam de contar. Procura nos meses de agora e de antes; o que não estiver anotado, anota já marcado.
 */
function marcarRepasse(d: Doc, c: Computed, it: Extract<Intent, { kind: "repasse" }>, today: string, source: string): Step | string {
  const mes = monthKeyOf(today);
  const meses = [mes, addMonths(mes, -1)];
  const bate = (v: number) => it.valor == null || Math.abs(v - it.valor) < 0.01;
  // a entrada: um ganho com o mesmo valor (e o nome, se ele disse de quem)
  const ganhos = c.months
    .filter((m) => meses.includes(m.key))
    .flatMap((m) => m.incomes.filter((i) => !i.auto && bate(i.ganho) && i.ganho > 0.004).map((i) => ({ i, mes: m.key })));
  const ganho = (it.de ? bestMatch(it.de, ganhos, (g) => g.i.descricao) : null) ?? (ganhos.length === 1 ? ganhos[0] : null);
  const valor = it.valor ?? ganho?.i.ganho ?? null;
  if (valor == null) return "Quanto é o dinheiro de passagem? Mande, por exemplo: *os 368 do Lucas são para o meu pai*.";
  // a saída: um gasto com o mesmo valor (de preferência para quem ele disse)
  const gastos = d.bills.filter((b) => meses.includes(b.month) && !b.repasse && Math.abs(b.valor - valor) < 0.01);
  const gasto = (it.para ? bestMatch(it.para, gastos, (b) => b.conta) : null) ?? (gastos.length === 1 ? gastos[0] : null);
  const undo: UndoOp[] = [];
  const de = ganho?.i.descricao ?? it.de ?? "Dinheiro de passagem";
  if (ganho) undo.push(...ops.updateIncome(d, ganho.i.id, { repasse: true }));
  else undo.push(...ops.addIncome(d, { month: mes, descricao: it.de ? `${it.de} (de passagem)` : "Dinheiro de passagem", tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null, repasse: true }));
  const para = it.para ?? "outra pessoa";
  if (gasto) undo.push(...ops.updateBill(d, gasto.id, { repasse: true }));
  else undo.push(...ops.addBill(d, { month: mes, conta: `Repasse para ${para}`, valor, dia: parseISO(today).d, pago: true, origem: source, categoria: "Outros", repasse: true }));
  return {
    line: `Combinado: os *${money(valor)}* de ${de} são de passagem para ${seu(para)}. Não contam como ganho, nem nos 30%, nem como gasto.${gasto ? "" : " Se a transferência aparecer no extrato, ela já fica de fora."}`,
    undo,
    month: ganho?.mes ?? mes,
  };
}

/** Conta fixa que é a fatura de um cartão cadastrado ("Fatura", "Cartão de crédito", "Fatura Nubank"; não "Fatura da Claro"). */
const EH_FATURA = ehContaDaFatura;

/** O banco, o modelo, a bandeira e o final do cartão continuam quando só as datas mudam (antes, "fecha dia 5" apagava a cara dele). */
function caraDoCartao(c: Doc["settings"]["cartao"], nome: string | null | undefined) {
  if (!c || (nome && chaveDoBanco(nome) && c.banco && chaveDoBanco(nome) !== c.banco)) return {};
  return { ...(c.banco ? { banco: c.banco } : {}), ...(c.modelo ? { modelo: c.modelo } : {}), ...(c.bandeira ? { bandeira: c.bandeira } : {}), ...(c.final ? { final: c.final } : {}) };
}

/** Fecha e vence muito longe um do outro ("fecha dia 3 e vence dia 2"): quase sempre uma das datas está errada. */
function avisoDatasCartao(fechamento: number, vencimento: number): string {
  const c = { fechamento, vencimento };
  if (!datasDoCartaoEstranhas(c)) return "";
  return ` Atenção: assim a fatura só vence ${diasFechaVence(c)} dias depois de fechar, e as compras de agora vão para a fatura de daqui a quase dois meses. Nos bancos ela vence uns 7 a 10 dias depois de fechar (no Nubank, 7). Confira as duas datas na fatura, no app do banco, e mande de novo: *meu cartão fecha dia __ e vence dia __*.`;
}

/**
 * "fatura de janeiro 1800", "a fatura do mês que vem vai ser 1.800": o valor da fatura que a pessoa vai pagar naquele
 * mês. Não é gasto de hoje e não mexe no mês de agora (a fatura de dezembro, já paga, fica como está).
 * Com o cartão cadastrado, a fatura daquele mês passa a dar o valor dito: a parte que não foi anotada compra a compra
 * entra como "Outras compras no cartão" (mandar de novo troca o valor, não soma). Com a fatura como conta fixa, muda só
 * aquele mês. Sem nenhum dos dois, vira uma conta a pagar naquele mês.
 */
function faturaDoMes(it: Extract<Intent, { kind: "faturaMes" }>, d: Doc, source: string, today: string, estava?: number): Step | string {
  const mesHoje = monthKeyOf(today);
  const nomeMes = (k: string) => monthName(k).toLowerCase();
  const undo: UndoOp[] = [];
  const notas: string[] = [];
  const valorTxt = String(it.valor).replace(".", ",");
  // as tentativas de antes que caíram no mês de agora ("Fatura de janeiro" anotada como gasto de dezembro) saem
  const tirarTentativas = (alvo: string) => {
    if (alvo <= mesHoje) return;
    const nm = fold(nomeMes(alvo));
    const erradas = d.bills.filter((b) => {
      if (b.ajusteFatura || b.month >= alvo || b.month < addMonths(mesHoje, -1)) return false;
      if (!(Date.now() - Date.parse(b.createdAt) < 14 * 86400000)) return false;
      const n = fold(b.conta).trim();
      return n === nm || (/\b(fatura|cartao)\b/.test(n) && (new RegExp(`\\b${nm}\\b`).test(n) || /\b(mes que vem|proxim[oa]|que vem|mes seguinte)\b/.test(n)));
    });
    for (const b of erradas) undo.push(...ops.deleteBill(d, b.id));
    if (erradas.length) {
      const quais = erradas.map((b) => `*${b.conta}* (${money(b.valor)})`).join(", ");
      notas.push(`Tirei ${quais} de ${nomeMes(erradas[0].month)}: tinha caído no mês errado.`);
    }
  };
  const naoMuda = (alvo: string) => (alvo > mesHoje ? ` ${monthName(mesHoje)} não muda.` : "");
  /** "a fatura de janeiro aumentou 100": o total novo sai do que ela tinha; sem isso, pergunta quanto deu */
  const mudada = (mes: string, tinha: number): Step | string => {
    const valor = totalMudado(tinha, it.valor, it.mudou!);
    return valor == null ? perguntaOTotal(d, `fatura ${it.cartao ? `do cartão ${it.cartao} ` : ""}de ${nomeMes(mes)}`, nomeMes(mes), tinha) : faturaDoMes({ ...it, mes, valor, mudou: undefined }, d, source, today, tinha);
  };

  // ── com o cartão cadastrado: a fatura daquele mês passa a dar o valor dito ──
  const cartoes = listaCartoes(d.settings);
  if (cartoes.length) {
    let card = cartoes[0];
    if (it.cartao) {
      const achado = cartaoDoNome(it.cartao, cartoes), iguais = cartoes.filter((x) => fold(x.nome).startsWith(fold(it.cartao!)));
      // "a do Itaú", com "Itaú Black" e "Itaú Click": pergunta, para não trocar o total do outro
      if (iguais.length > 1 && !iguais.some((x) => fold(x.nome) === fold(it.cartao!)))
        return { line: `De qual cartão é a fatura ${eDiferenca(it.mudou) ? `que mudou *${money(it.valor)}*` : `de *${money(it.valor)}*`}: ${iguais.map((x) => `*${x.nome}*`).join(", ").replace(/, ([^,]*)$/, " ou $1")}? Ainda não mudei nada.`, undo: [], ...(iguais.length <= 3 && !it.mudou ? { botoes: iguais.map((x) => ({ titulo: x.nome.slice(0, 20), texto: it.mes ? `fatura do cartão ${x.nome} de ${nomeMes(it.mes)} ${valorTxt}` : `próxima fatura do cartão ${x.nome} ${valorTxt}` })) } : {}) };
      if (achado) card = achado;
      else if (cartoes.length > 1)
        return `Não achei o cartão *${it.cartao}*. Os seus são: ${cartoes.map((x) => x.nome).join(", ")}. Mande de novo com o nome de um deles, por exemplo: *fatura do ${cartoes[0].nome} de ${nomeMes(it.mes ?? addMonths(mesHoje, 1))} ${valorTxt}*.`;
    }
    const venceEm = (k: string) => {
      const { y, m } = parseISO(`${k}-01`);
      return isoDate(y, m, Math.min(card.vencimento, daysInMonth(y, m)));
    };
    const paga = (k: string) => Boolean(d.faturasPagas?.[chaveFaturaPaga(k, card.id)]);
    // "próxima fatura": a primeira que ainda não foi paga nem venceu
    let mes = it.mes ?? mesHoje;
    if (!it.mes) for (let i = 0; i < 3 && (paga(mes) || venceEm(mes) < today); i++) mes = addMonths(mes, 1);
    // um dia que cai nessa fatura: hoje, se ela está aberta; senão o começo dela (se vem depois) ou o fim (se já fechou)
    const mesAgora = mesDaFatura(today, card);
    let data: string | null = mesAgora === mes ? today : null;
    for (let i = 1; !data && i <= 400; i++) {
      const x = addDays(today, mes > mesAgora ? i : -i);
      if (mesDaFatura(x, card) === mes) data = x;
    }
    if (!data || data < card.desde)
      return `A fatura de ${nomeMes(mes)} fechou antes de o cartão estar no app, então não consigo mudar o valor dela. Quando pagar, mande *paguei a fatura ${valorTxt}*.`;
    // "a fatura do Inter de janeiro é 300", com um cartão só, que não é "Inter" aqui: não apaga o que já há sem perguntar
    if (it.cartao && cartoes.length === 1 && !cartaoDoNome(it.cartao, cartoes) && !eDiferenca(it.mudou) && longeDe(it.valor, valorDaFatura(d, card, mes))) return eDoMesmoCartao(d, card, it.cartao, it.valor, mes, false);
    if (it.dif) return faturaDoMes({ ...it, mes, valor: totalDoBotao(valorDaFatura(d, card, mes), it.valor, it.dif), dif: undefined }, d, source, today, estava);
    if (!it.mudou) tirarTentativas(mes);
    const doCartao = d.bills.filter((b) => b.noCartao && cartaoDaCompra(b, cartoes) === card.id);
    const antigos = linhasDoTotal(d.bills, card, cartoes, mes);
    // o que ela ainda vai comprar não está no valor que o banco mostra
    const vem = r2((faturasDoCartao(doCartao.filter(aindaVem), card, d.regrasCategoria).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));
    const anotado = r2((faturasDoCartao(doCartao.filter((b) => !antigos.includes(b) && !aindaVem(b)), card, d.regrasCategoria).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));
    if (it.mudou) return mudada(mes, r2(anotado + antigos.reduce((s, b) => s + b.valor, 0)));
    const resto = r2(it.valor - anotado);
    const era = estava ?? (antigos.length || d.faturasInformadas?.[chaveFaturaPaga(mes, card.id)] ? r2(anotado + antigos.reduce((s, b) => s + b.valor, 0)) : null);
    for (const b of antigos) undo.push(...ops.deleteBill(d, b.id));
    // a marca do valor informado fica à parte: ela segura a fatura mesmo quando bate com as compras (sem "Outras compras")
    undo.push(...ops.setFaturaInformada(d, chaveFaturaPaga(mes, card.id), { valor: it.valor, em: new Date().toISOString(), dia: today }));
    if (resto > 0.004)
      undo.push(...ops.addBill(d, {
        month: monthKeyOf(data), conta: "Outras compras no cartão", tipo: "Variável", dia: parseISO(data).d, valor: resto, pago: true, noCartao: true,
        forma: "credito", categoria: "Fatura do cartão", ...(card.id !== "principal" ? { cartaoId: card.id } : {}), origem: source, ajusteFatura: mes,
      }));
    ops.ensureMonth(d, mes);
    // a conta fixa que prevê a fatura desse cartão ("Fatura Nubank 1.500") fica com o valor dito naquele mês (senão o mês
    // ficaria com o maior dos dois)
    for (const r of d.recurring) {
      if (r.parcelas != null || !contaNoMes(r, mes)) continue;
      const alvo = cartaoDaPrevisao(r.conta, cartoes);
      if (alvo !== card.id && !(alvo === "*" && cartoes.length === 1)) continue;
      undo.push({ op: "restoreRecurring", row: { ...r } });
      r.valoresMes = { ...(r.valoresMes ?? {}), [mes]: it.valor };
    }
    const nome = cartoes.length > 1 || card.nome !== "Cartão" ? `Fatura ${card.nome}` : "Fatura do cartão";
    const total = resto < -0.004 ? anotado : it.valor;
    let linha = `${nome} de *${nomeMes(mes)}*: ${era != null && Math.abs(era - total) > 0.004 ? `de ${money(era)} para ` : ""}*${money(total)}*, vence ${ddmm(venceEm(mes))}. Entra nas contas de ${nomeMes(mes)}.${naoMuda(mes)}`;
    if (resto < -0.004) linha += `\nAs compras que você já anotou no cartão para essa fatura somam ${money(anotado)}, mais que ${money(it.valor)}. Deixei a fatura com as compras anotadas: veja se alguma está repetida.`;
    else if (anotado > 0.004 && resto > 0.004) linha += `\nVocê já tinha anotado ${money(anotado)} em compras nela; o resto (${money(resto)}) entrou como *Outras compras no cartão*.`;
    else if (anotado > 0.004) linha += `\nBate com as compras que você já anotou nela.`;
    if (vem > 0.004) linha += `\nFora os ${money(vem)} que você ainda vai gastar no cartão: eles também contam em ${nomeMes(mes)}.`;
    // a fatura de agora ainda a pagar aqui: se a pessoa já pagou, é só avisar
    if (mes > mesHoje && !paga(mesHoje)) {
      const vAgora = faturaDoMesPorCartao({ bills: d.bills, settings: d.settings, regras: d.regrasCategoria ?? [] }, mesHoje).get(card.id) ?? 0;
      const parcial = d.faturasParciais?.[chaveFaturaPaga(mesHoje, card.id)] ?? 0;
      if (vAgora > 0.004 && parcial < vAgora - 0.005) linha += `\nA fatura de ${nomeMes(mesHoje)} (${money(vAgora)}) ainda está como a pagar aqui. Se já pagou, mande *paguei a fatura*.`;
    }
    if (notas.length) linha += `\n${notas.join("\n")}`;
    linha += `\nSe o valor mudar, mande de novo que eu troco.`;
    return { line: linha, undo, month: mes };
  }

  // ── sem cartão, com a fatura como conta fixa ("Fatura Nubank 1.500 dia 8"): muda só aquele mês ──
  const fixas = d.recurring.filter((r) => r.parcelas == null && ehNomeDeFatura(r.conta) && (!r.fim || r.fim >= mesHoje));
  const fixa = it.cartao ? bestMatch(it.cartao, fixas, (r) => r.conta) ?? (fixas.length === 1 ? fixas[0] : null) : fixas.length === 1 ? fixas[0] : null;
  if (!fixa && !it.cartao && fixas.length > 1)
    return `De qual cartão? Mande, por exemplo: ${fixas.slice(0, 2).map((r) => `*${r.conta.toLowerCase()} de ${nomeMes(it.mes ?? addMonths(mesHoje, 1))} ${valorTxt}*`).join(" ou ")}.`;
  if (fixa) {
    const pagaNoMes = (k: string) => d.recurringPaid.some((p) => p.recurringId === fixa.id && p.month === k && p.pago);
    let mes = it.mes ?? mesHoje;
    if (!it.mes) for (let i = 0; i < 3 && pagaNoMes(mes); i++) mes = addMonths(mes, 1);
    if (contaNoMes(fixa, mes)) {
      if (it.mudou) return mudada(mes, valorNoMes(fixa, mes));
      tirarTentativas(mes);
      undo.push({ op: "restoreRecurring", row: { ...fixa } });
      fixa.valoresMes = { ...(fixa.valoresMes ?? {}), [mes]: it.valor };
      ops.ensureMonth(d, mes);
      let linha = `*${fixa.conta}* de *${nomeMes(mes)}*: *${money(it.valor)}*${fixa.dia ? `, vence dia ${fixa.dia}` : ""}. Só ${nomeMes(mes)} muda; nos outros meses continua ${money(fixa.valor)}.${naoMuda(mes)}`;
      if (notas.length) linha += `\n${notas.join("\n")}`;
      return { line: linha, undo, month: mes };
    }
  }

  // ── sem cartão e sem a fatura como conta fixa: uma conta a pagar naquele mês ──
  const ehFaturaPaga = (b: Doc["bills"][number]) => !b.noCartao && b.pago && (b.ajusteFatura === mesHoje || (!b.ajusteFatura && /\b(fatura|cartao)\b/.test(fold(b.conta))));
  const mes = it.mes ?? (d.bills.some((b) => b.month === mesHoje && ehFaturaPaga(b)) ? addMonths(mesHoje, 1) : mesHoje);
  const antiga = d.bills.find((b) => b.month === mes && b.ajusteFatura === mes && !b.noCartao);
  if (it.mudou) return mudada(mes, antiga?.valor ?? 0);
  tirarTentativas(mes);
  const conta = it.cartao ? `Fatura ${it.cartao}` : "Fatura do cartão";
  if (antiga) undo.push(...ops.updateBill(d, antiga.id, { valor: it.valor }));
  else undo.push(...ops.addBill(d, { month: mes, conta, tipo: "Fixa", dia: null, valor: it.valor, pago: false, noCartao: false, origem: source, previsto: true, categoria: "Fatura do cartão", ajusteFatura: mes }));
  let linha = `${antiga ? antiga.conta : conta} de *${nomeMes(mes)}*: *${money(it.valor)}*, a pagar em ${nomeMes(mes)}.${naoMuda(mes)}\nQuando pagar, mande *paguei a fatura*.`;
  if (notas.length) linha += `\n${notas.join("\n")}`;
  return { line: linha, undo, month: mes };
}

/** "Quanto ela deu no total?": o número sozinho responde. */
function perguntaOTotal(d: Doc, qual: string, mes: string, tinha: number): Step {
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: `${qual} {v}`, ...(tinha > 0.004 ? { tinha } : {}) };
  return { line: quantoDeuNoTotal(qual, mes, tinha), undo: [] };
}

/** O cartão pelo nome dito: o igual primeiro ("Cartão 2" não é "Cartão"). */
const cartaoDoNome = (nome: string, cartoes: CartaoCfg[]): CartaoCfg | null => cartoes.find((x) => fold(x.nome) === fold(nome)) ?? bestMatch(nome, cartoes, (x) => x.nome);

/** Quanto a fatura a pagar tem hoje, quando há um cartão só. */
function faturaUnica(d: Doc, today: string): number | null {
  const cartoes = listaCartoes(d.settings);
  return cartoes.length === 1 ? valorDaFatura(d, cartoes[0], faturaAPagar(cartoes[0], today).mes) : null;
}

/** "A do Inter tá 300", com um cartão só, de outro nome ou sem nome, já em 650: é o mesmo ou é outro? Cada botão leva o total pronto. */
function eDoMesmoCartao(d: Doc, card: CartaoCfg, nome: string, valor: number, mes: string, daNome: boolean): Step {
  const doMes = `fatura de ${monthName(mes).toLowerCase()}`, tem = valorDaFatura(d, card, mes), sim = daNome ? `o cartão ${nome} é o mesmo: fatura ${emReais(valor)}` : `${doMes} ${emReais(valor)}`, nao = `${doMes} ${emReais(r2(tem + valor))} (+${emReais(valor)})`;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim, nao };
  return { line: `A fatura de *${money(valor)}* do *${nome}* é do cartão que já está aqui com *${money(tem)}*, ou é de outro? Ainda não mudei nada.`, undo: [], botoes: [{ titulo: "É o mesmo", texto: sim }, { titulo: "É outro", texto: nao }] };
}

/**
 * "O cartão fechou em 1.435,20", "a fatura tá em 1.300": com o cartão já no app, o valor é o total da fatura e troca o que estava
 * informado (antes entrava como compra nova e somava). Na dúvida, pergunta sem mudar nada: dois cartões, fatura já paga, ou um
 * total menor que as compras anotadas. null: não é isso (o primeiro cadastro, ou um cartão que ainda não está aqui).
 */
function totalDito(it: Extract<Intent, { kind: "cartao" }>, d: Doc, source: string, today: string, datas: (so: Extract<Intent, { kind: "cartao" }>) => Step | string): Step | string | null {
  const cartoes = listaCartoes(d.settings);
  let valor = it.fatura;
  if (!valor) return null;
  // sem cartão no app, a fatura é uma conta do mês: "aumentou 100" muda a dela
  const diferenca = eDiferenca(it.mudou);
  if (!cartoes.length) return diferenca && it.fechamento == null && it.vencimento == null ? faturaDoMes({ kind: "faturaMes", mes: null, valor, mudou: it.mudou, ...(it.nome ? { cartao: it.nome } : {}) }, d, source, today) : null;
  const pelonome = it.nome ? cartoes.filter((x) => fold(x.nome).startsWith(fold(it.nome!))) : [], achado = it.nome ? cartaoDoNome(it.nome, cartoes) : null;
  // "o Nubank fechou em 1.435,20", com um cartão só e ainda sem nome: é ele, e ganha o nome
  const semNome = cartoes.length === 1 && Boolean(d.settings.cartao) && !d.settings.cartao!.nome, iguais = (it.fechamento ?? cartoes[0].fechamento) === cartoes[0].fechamento && (it.vencimento ?? cartoes[0].vencimento) === cartoes[0].vencimento;
  const batiza = Boolean(it.nome && !achado && semNome && iguais);
  const unica = faturaUnica(d, today), longe = unica != null && longeDe(valor, unica);
  // "meu outro cartão fechou em 300", ou duas faturas na mesma mensagem: a que já está aqui fica inteira
  if (unica != null && (it.de === "outro" || (it.de === "varios" && longe)) && !(achado && fold(achado.nome) === fold(it.nome!))) {
    const deQuem = it.nome ? `do *${it.nome}*` : "do outro cartão";
    if (it.fechamento && it.vencimento) {
      // com as datas dele, é um cartão novo aqui
      const nome = it.nome ?? "Segundo", novo = datas({ ...it, de: "outro", nome, fatura: null });
      if (typeof novo === "string") return novo;
      const r = totalDito({ kind: "cartao", nome, fechamento: null, vencimento: null, fatura: valor }, d, source, today, datas);
      return r && typeof r !== "string" ? { ...r, line: `${novo.line.split("\n")[0]}\n${r.line}`, undo: [...novo.undo, ...r.undo] } : novo;
    }
    // sem as datas, soma como sempre somou, e o cartão daqui não ganha o nome do outro
    if (!it.nome || semNome) {
      const r = totalDito({ kind: "cartao", fechamento: null, vencimento: null, fatura: valor, mudou: eDiferenca(it.mudou) ? it.mudou : "soma" }, d, source, today, datas);
      return r && typeof r !== "string" && r.undo.length && !eDiferenca(it.mudou) ? { ...r, line: `Somei os *${money(valor)}* ${deQuem} na fatura que já estava aqui.\n${r.line}` } : r;
    }
  }
  if (it.nome && !achado && !batiza && !(it.de === "mesmo" && unica != null)) return null;
  if (batiza && longe && it.de !== "mesmo" && !eDiferenca(it.mudou)) return eDoMesmoCartao(d, cartoes[0], it.nome!.replace(/^d[aeo]s? /i, ""), valor, faturaAPagar(cartoes[0], today).mes, true);
  const dito = pelonome.length > 1 ? null : achado;
  const mesmas = (x: CartaoCfg) => (it.fechamento == null || it.fechamento === x.fechamento) && (it.vencimento == null || it.vencimento === x.vencimento);
  const pelasDatas = it.fechamento != null || it.vencimento != null ? cartoes.filter(mesmas) : [];
  const card = dito ?? (cartoes.length === 1 ? cartoes[0] : pelasDatas.length === 1 ? pelasDatas[0] : null);
  const nomeMes = (k: string) => monthName(k).toLowerCase(), doNome = (x: CartaoCfg) => (cartoes.length > 1 ? ` do ${x.nome}` : "");
  const qual = (x: CartaoCfg, mes: string) => `fatura${cartoes.length > 1 ? ` do ${fold(x.nome) === "cartao" ? "" : "cartão "}${x.nome}` : ""} de ${nomeMes(mes)}`;
  // o botão leva o total pronto: "aumentou 100" tocado duas vezes somaria duas vezes
  const quanto = (x: CartaoCfg, mes: string) => {
    const total = it.mudou ? totalMudado(valorDaFatura(d, x, mes), it.fatura!, it.mudou) : it.fatura!;
    return total == null ? `${it.mudou === "menos" || it.mudou === "desceu" ? "diminuiu" : "aumentou"} ${emReais(it.fatura!)}` : it.mudou === "mais" || it.mudou === "menos" || it.mudou === "soma" ? `${emReais(total)} (${it.mudou === "menos" ? "-" : "+"}${emReais(it.fatura!)})` : emReais(total);
  };
  const frase = (x: CartaoCfg, mes: string) => `${qual(x, mes)} ${quanto(x, mes)}`;
  if (!card) {
    // o botão diz as datas: "Itaú Click" e "Itaú Black" são os dois "Itaú" para quem lê o nome. Com as datas iguais também, ela diz qual
    const separa = it.mudou !== "pergunta" && cartoes.length <= 3 && new Set(cartoes.map((x) => `${x.fechamento}/${x.vencimento}`)).size === cartoes.length;
    return { line: `De qual cartão é a fatura ${diferenca ? `que mudou *${money(valor)}*` : `de *${money(valor)}*`}: ${cartoes.map((x) => `*${x.nome}*`).join(", ").replace(/, ([^,]*)$/, " ou $1")}? Ainda não mudei nada.`, undo: [], ...(separa ? { botoes: cartoes.map((x) => ({ titulo: x.nome.slice(0, 20), texto: `a fatura do cartão fecha dia ${x.fechamento} e vence dia ${x.vencimento}, ${quanto(x, faturaAPagar(x, today).mes)}` })) } : {}) };
  }
  const novo = { ...card, fechamento: it.fechamento ?? card.fechamento, vencimento: it.vencimento ?? card.vencimento }, { data, mes } = faturaAPagar(novo, today);
  const soma = (l: Doc["bills"]) => r2((faturasDoCartao(l, novo, d.regrasCategoria).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));
  // o total dito antes, na fatura de agora pelas datas de antes: com as datas novas ele podia ir parar na do mês seguinte
  const mesVelho = faturaAPagar(card, today).mes, velhas = linhasDoTotal(d.bills, card, cartoes, mesVelho);
  const anotadas = d.bills.filter((b) => b.noCartao && !aindaVem(b) && !velhas.includes(b) && b.ajusteFatura !== mes && cartaoDaCompra(b, cartoes) === card.id);
  const estava = velhas.length && mesVelho === mes ? r2(soma(anotadas) + velhas.reduce((s, b) => s + b.valor, 0)) : undefined;
  if (d.faturasPagas?.[chaveFaturaPaga(mes, card.id)] && it.mudou !== "pergunta") {
    if (!it.mudou && Math.abs((estava ?? soma(anotadas)) - valor) < 0.005) return `A fatura${doNome(card)} de *${nomeMes(mes)}* já está com *${money(valor)}*, e paga. Não mudei nada.`;
    const seguinte = addMonths(mes, 1);
    return { line: `A fatura${doNome(card)} de *${nomeMes(mes)}* já está paga aqui. Os *${money(valor)}*${it.mudou === "menos" ? " a menos" : it.mudou === "mais" || it.mudou === "soma" ? " a mais" : ""} são dela ou da de *${nomeMes(seguinte)}*? Ainda não mudei nada.`, undo: [], ...(cartoes.filter((x) => fold(x.nome).split(" ")[0] === fold(card.nome).split(" ")[0]).length === 1 ? { botoes: [mes, seguinte].map((k) => ({ titulo: monthName(k), texto: frase(card, k) })) } : {}) };
  }
  if (it.dif) valor = totalDoBotao(estava ?? soma(anotadas), valor, it.dif);
  // "aumentou 100": o total é o que ela tinha mais a diferença
  if (it.mudou) {
    const tinha = r2(soma(anotadas) + velhas.reduce((s, b) => s + b.valor, 0)), total = totalMudado(tinha, valor, it.mudou);
    if (total == null) return perguntaOTotal(d, qual(card, mes), nomeMes(mes), tinha);
    valor = total;
  }
  if (soma(anotadas) > valor + 0.004)
    return `As compras que você anotou na fatura${doNome(card)} de *${nomeMes(mes)}* somam *${money(soma(anotadas))}*, mais que *${money(valor)}*. Alguma está repetida ou é de outra fatura? Ainda não mudei nada.`;
  const undo: UndoOp[] = [], linhas: string[] = [];
  if (!mesmas(card) || batiza) {
    const r = datas({ ...it, fatura: null });
    if (typeof r === "string") return r;
    undo.push(...r.undo);
    linhas.push(r.line.split("\n")[0]);
    for (const b of velhas) undo.push(...ops.deleteBill(d, b.id));
    if (mesVelho !== mes && d.faturasInformadas?.[chaveFaturaPaga(mesVelho, card.id)]) undo.push(...ops.setFaturaInformada(d, chaveFaturaPaga(mesVelho, card.id), null));
  }
  // o cartão entrou no app com a fatura seguinte: o total desta conta a partir do último dia de compras dela
  const agora = listaCartoes(d.settings).find((x) => x.id === card.id)!;
  if (data < agora.desde) {
    if (card.id === "principal") { undo.push({ op: "setCartao", value: { ...d.settings.cartao! } }); d.settings.cartao = { ...d.settings.cartao!, desde: data }; }
    else { undo.push({ op: "setCartoes", value: d.settings.cartoes ?? [] }); d.settings.cartoes = (d.settings.cartoes ?? []).map((x) => (x.id === card.id ? { ...x, desde: data } : x)); }
  }
  const r = faturaDoMes({ kind: "faturaMes", mes, valor, ...(cartoes.length > 1 ? { cartao: card.nome } : {}) }, d, source, today, estava);
  if (typeof r === "string") return r;
  return { ...r, line: [...linhas, r.line].join("\n"), undo: [...undo, ...r.undo] };
}

/** O ganho que ficou a receber está dentro do "Saldo do mês anterior"? Para quem tem salário fixo, o fixo não vai para ele. */
const noSaldoAnterior = (d: Doc, i: Pick<IncomeView, "auto" | "tipo">) => i.auto || i.tipo !== "Fixo" || !viveDeSalario(d.settings);
/** O mês está no app: já montado, ou à frente do começo da pessoa (antes dele, não há o que mostrar). */
const mesNoApp = (d: Doc, key: string) => d.months.some((m) => m.key === key) || (d.months.length > 0 && key > d.months.map((m) => m.key).sort()[0]);

/** Depois de separar um gasto previsto: o livre que fica ou, quando ele não alcança, se as contas ainda cabem. */
function comoFicaOMes(m: MonthView): string {
  const { livre } = livreDoMes(m), { sobra, separado, guardado } = sobraDoMes(m);
  if (livre > -0.005) return `Ficam ${money(livre)} livres no mês.`;
  if (sobra < -0.004) return `Com isso, faltam ${money(-sobra)} para pagar tudo em ${soMes(m)}.`;
  if (guardado > sobra + 0.004) return `Com isso, as contas só fecham tirando ${money(r2(guardado - sobra))} do que você já guardou neste mês.`;
  return `As contas continuam cabendo: pagando tudo, sobram ${money(sobra)}. Só faltam ${money(-livre)} para guardar os ${money(separado)} que estão separados.`;
}

/** O que mais ela tem com nome, para "o João não pagou" e "o aluguel cai dia 9" não serem lidos do ganho errado (conversaLivre.ts). */
const outrosNomes = (d: Doc, cur: MonthView) => ({ ganhos: cur.incomes.filter((i) => !i.auto && i.falta <= 0.004).map((i) => i.descricao), contas: [...d.recurring.map((r) => r.conta), ...cur.avulsas.map((b) => b.conta)], devem: abertos(d).map((e) => e.pessoa) });
/**
 * "Vou receber o salário dia 9": o mesmo que "só cai dia 9", neste mês (conversaLivre.ts). Null: a frase é outra coisa. Sem quem leia (`sozinho`),
 * "recebo o salário dia 9" segue sendo o dia de todo mês, que já tem leitura própria.
 */
function diaNovoDito(text: string, d: Doc, c: Computed, cur: MonthView, today: string, sozinho = false): Intent | null {
  const atrasou = (i: IncomeView) => (i.dia ?? 99) <= parseISO(today).d || refDoGanho(i.id) in (d.aindaDevo ?? {});
  const x = diaDoEsperado(text, cur.incomes.filter((i) => !i.auto && i.falta > 0.004), today, (i) => atrasou(i) && !(sozinho && i.tipo === "Fixo"), outrosNomes(d, cur));
  if (!x) return null;
  if (x.i.tipo === "Fixo") return comDiaNovo(x.i.descricao, x.dia, d.incomes, today, cur.key);
  const q = quemAdia({ quem: fold(x.i.descricao), mes: cur.key, dia: x.dia, oQue: false, dinheiro: true, varios: false }, d, c, cur, today);
  return q && !("texto" in q) ? q : null;
}
/**
 * De quais ganhos a frase fala: os que faltam receber neste mês (com os dos meses de antes que estão no "Saldo do mês anterior"), a
 * comissão que varia e ainda não veio, ou, sem nenhum deles, os que ela já tinha passado para a frente. `comando`: quem escolheu a frase foi
 * o cérebro, e isto é o que ela escreveu. Volta o que mudar, ou o que responder sem mudar nada. Null: não é dinheiro que ela espera.
 */
function quemAdia(a: Adiamento, d: Doc, c: Computed, cur: MonthView, today: string, comando?: string): Extract<Intent, { kind: "adiarGanhos" }> | { texto: string; botoes?: BotaoConversa[] } | null {
  const aberto = (i: IncomeView) => !i.auto && i.falta > 0.004, agora = cur.incomes.filter(aberto);
  for (let m = cur; m.incomes.some((i) => i.auto && i.status === "Pendente");) {
    const antes = c.months.find((v) => v.key === addMonths(m.key, -1));
    if (!antes) break;
    agora.unshift(...antes.incomes.filter((i) => aberto(i) && noSaldoAnterior(d, i)));
    m = antes;
  }
  const jaForam = c.months.filter((m) => m.key > cur.key).flatMap((m) => m.incomes.filter((i) => aberto(i) && i.movidoDe && i.movidoDe <= cur.key));
  const variam = a.mes > cur.key ? (d.fontes ?? []).filter((f) => !agora.some((i) => ehDaFonte(i.descricao, f)) && quedasDoMes([f], d, cur.key, `${cur.key}-01`).length) : [];
  const r = quaisSao(a, [...agora, ...variam.map((f) => ({ id: f.id, descricao: f.nome, month: cur.key, falta: 0, ganho: 0, tipo: "Outro" }))], comando) ?? quaisSao(a, !a.quem && jaForam.some((i) => i.dia == null) ? jaForam.filter((i) => i.dia == null) : jaForam, comando);
  if (!r) return a.oQue || (a.quem && comando == null) ? null : { texto: a.quem ? "Não achei esse dinheiro no que falta receber, então não mudei nada." : `Não tem nada para receber em ${soMes(cur)}, então não mudei nada.` };
  if (a.oQue) return { texto: "O que você tem a receber ou as contas? Ainda não mudei nada.", botoes: [{ titulo: "O que vou receber", texto: fraseDeAdiar(null, a.mes, a.dia) }, { titulo: "As contas", texto: "o que falta pagar" }] };
  const daqui = r.lista.filter((i) => !("movidoDe" in i && i.movidoDe));
  const contas = [...cur.recorrentes.map((x) => x.recurring.conta), ...cur.avulsas.filter((b) => !b.pago).map((b) => b.conta)];
  if (a.quem && comando == null) {
    // "o salário só cai dia 8" tem o caminho dele (previsto.ts); "o aluguel" que ela paga e "a aula" da agenda não são o ganho
    const eDele = (nome: string) => bestMatch(a.quem!, [nome], (x) => x) != null && !sobraDoNome(a.quem!, nome).length;
    if (daqui.some((i) => i.tipo === "Fixo") || (daqui.length && (contas.some(eDele) || proximosCompromissos(d, today, 400).some((x) => eDele(x.titulo) && (!a.dinheiro || !faltaDoNome(a.quem!, x.titulo).length))))) return null;
  } else if (a.quem && !/receb|ganho/.test(fold(comando!))) {
    // ela só disse "o aluguel", e tem o que paga e o que recebe
    const conta = (i: { descricao: string }) => contas.find((x) => bestMatch(i.descricao, [x], (y) => y) && !faltaDoNome(i.descricao, x).length && !sobraDoNome(i.descricao, x).some((p) => fold(comando!).includes(p)));
    const i = daqui.find(conta);
    if (i) return { texto: `É o *${i.descricao}* que você recebe (${money(i.falta)}) ou a conta *${conta(i)}*? Ainda não mudei nada.`, botoes: [{ titulo: "O que eu recebo", texto: fraseDeAdiar([`${i.descricao} de ${emReais(i.falta)}`], a.mes, a.dia) }, { titulo: "Deixa como está", texto: "deixa como está" }] };
  }
  // (onze meses: a resposta e os botões dizem só o nome do mês)
  const ate = addMonths(cur.key, 11), hoje = parseISO(today).d;
  if (a.mes < cur.key || a.mes > ate || (a.mes === cur.key && a.dia! < hoje)) return { texto: `Essa data já passou ou está longe demais. Até ${monthName(ate).toLowerCase()} de ${ate.slice(0, 4)} eu mudo.` };
  // "tudo menos a comissão": o app não escolhe por ela quem vai
  if (!a.quem && comando != null && deixaUmDeFora(comando)) {
    const vao = r.lista.filter((i) => !bestMatch(comando, [i], (x) => x.descricao)).map((i) => minuscula(i.descricao));
    return { texto: `Não mudei nada. Quais passam para ${a.dia ? `${a.dia} de ` : ""}${monthName(a.mes).toLowerCase()}? Manda os nomes${vao.length ? `: *${fraseDeAdiar(vao, a.mes, a.dia)}*` : ""}.` };
  }
  // citou um pelo nome no meio do "tudo" ("o resto só cai dia 10, a comissão não"): pergunta, em vez de levar junto
  const ditos = !a.quem && comando != null ? citados(comando, r.lista) : [];
  if (ditos.length && ditos.length < r.lista.length) {
    const nomes = (l: { descricao: string }[]) => l.map((i) => minuscula(i.descricao)), resto = r.lista.filter((i) => !ditos.includes(i)), um = ditos.length === 1;
    return { texto: `É tudo que falta receber, ou *${ditos.map((i) => i.descricao).join("* e *")}* ${um ? "fica" : "ficam"} de fora? Ainda não mudei nada.`, botoes: [{ titulo: "É tudo", texto: fraseDeAdiar(null, a.mes, a.dia) }, { titulo: um ? "Fica de fora" : "Ficam de fora", texto: fraseDeAdiar(nomes(resto), a.mes, a.dia) }, { titulo: um ? "Só esse muda" : "Só esses mudam", texto: fraseDeAdiar(nomes(ditos), a.mes, a.dia) }] };
  }
  if (r.duvida) return { texto: `Qual muda de data? Ainda não mudei nada.\n${r.lista.map((i) => `• *${i.descricao}*: ${money(i.falta)}`).join("\n")}`, botoes: r.lista.slice(0, 3).map((i) => ({ titulo: cortar(`${semOMes(i.descricao)} ${emReais(i.falta)}`, 20), texto: fraseDeAdiar([`${i.descricao} de ${emReais(i.falta)}`], a.mes, a.dia) })) };
  return { kind: "adiarGanhos", ids: r.lista.flatMap((i) => (typeof i.id === "number" ? [i.id] : [])), fontes: r.lista.flatMap((i) => (typeof i.id === "string" ? [i.id] : [])), tudo: !a.quem, mes: a.mes, dia: a.dia };
}
/** Muda de data os ganhos já escolhidos, uma vez só: cada um sai do mês em que está e vai para o novo. */
function adiarGanhos(it: Extract<Intent, { kind: "adiarGanhos" }>, d: Doc, c: Computed, cur: MonthView, today: string): Step {
  const mesDele = (k: string) => monthName(k).toLowerCase(), para = `${it.dia ? `${it.dia} de ` : ""}${mesDele(it.mes)}`, sai = it.mes > cur.key;
  const lista = c.months.flatMap((m) => m.incomes.filter((i) => it.ids.includes(i.id))), variam = (d.fontes ?? []).filter((f) => it.fontes.includes(f.id));
  if (!variam.length && lista.every((i) => i.month === it.mes && (i.dia ?? null) === it.dia)) return { line: `${it.tudo ? "O que falta receber" : lista.map((i) => `*${i.descricao}*`).join(" e ")} já está para ${para}. Não mudei nada.`, undo: [] };
  // quem vive de comissão vê a média no mês que ainda não abriu: só com o anotado, a conta daria negativa e assustaria à toa
  const naTela = viveDeSalario(d.settings) || c.months.some((m) => m.key === it.mes);
  ops.ensureMonth(d, it.mes);
  const livreEm = (k: string) => { const m = computeAll(datasetOf(d), today).months.find((v) => v.key === k)!; return { m, livre: livreDoMes(m).livre }; };
  const antes = [livreEm(cur.key).livre, livreEm(it.mes).livre], undo: UndoOp[] = [], linhas: string[] = [], nomes: string[] = [];
  for (const i of lista) {
    // só este mês muda de dia: o seguinte copia este
    if (i.month === it.mes && i.tipo === "Fixo" && !i.movidoDe) ops.ensureMonth(d, addMonths(it.mes, 1));
    const moveu = ops.moverGanho(d, i.id, it.mes), id = moveu.find((u): u is { op: "deleteIncome"; id: number } => u.op === "deleteIncome")?.id ?? i.id, nome = d.incomes.find((x) => x.id === id)!.descricao;
    // com outro de mesmo nome lá, vindo de outro mês, este leva o mês dele no nome
    const origem = (x: { month: string; movidoDe?: string }) => x.movidoDe ?? x.month, outro = moveu.length > 0 && semOMes(nome) === nome && [...d.incomes.filter((x) => x.month === it.mes && !x.auto), ...lista].some((x) => x.id !== id && x.id !== i.id && fold(x.descricao) === fold(nome) && origem(x) !== origem(i));
    nomes.push(outro ? `${nome} de ${mesDele(origem(i))}` : nome);
    undo.push(...moveu, ...ops.updateIncome(d, id, { descricao: nomes[nomes.length - 1], dia: it.dia }));
    linhas.push(`• *${nomes[nomes.length - 1]}*: ${money(i.falta)}`);
  }
  // a comissão que varia não tem valor anotado: só deixa de ser esperada neste mês
  if (variam.length) undo.push({ op: "setFontes", value: [...d.fontes!] });
  for (const f of variam) {
    if (f.previsto?.mes === cur.key) d.fontes = guardarPrevisto(d, { nome: f.nome, troca: f.id, valor: f.previsto.valor, mes: it.mes, dia: it.dia }, new Date().toISOString(), today).fontes;
    d.fontes = d.fontes!.map((x) => (x.id === f.id && !x.so ? { ...x, pula: [...new Set([...(x.pula ?? []), cur.key])] } : x));
    linhas.push(`${lista.length ? "\n" : ""}*${f.nome}* eu não espero mais em ${soMes(cur)}${f.previsto?.mes === cur.key ? `, e sim para ${para}: uns *${money(f.previsto.valor)}*, que só contam quando cair` : ". Quando cair, me diz quanto veio"}.`);
  }
  if (lista.length > 1) linhas.splice(lista.length, 0, `Total: *${money(r2(lista.reduce((a, i) => a + i.falta, 0)))}*.`);
  if (lista.length) linhas.unshift(`Passei para *${para}*${it.tudo ? " o que faltava receber" : ""}:`);
  if (lista.length && !it.dia) {
    linhas.push("Ficou sem dia. Se souber, mande só o dia: *dia 10*.");
    d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: fraseDeAdiar(it.tudo ? null : nomes, it.mes, "{dia}") };
  }
  const [deste, novo] = [livreEm(cur.key), livreEm(it.mes)], era = (n: number, v: number) => (Math.abs(n - v) < 0.005 ? "" : ` (era ${money(v)})`);
  const meses = !lista.length ? "" : !sai ? `\n\nLivre em ${soMes(cur)}: *${money(novo.livre)}*${era(novo.livre, antes[0]) || ", como estava"}.` : `\n\n${
    deste.livre < -0.004 ? `${comoFicaOMes(deste.m)} Para ver as contas, mande *o que falta pagar*.` : `Livre em ${soMes(cur)}: *${money(deste.livre)}*${era(deste.livre, antes[0])}.`}\n${naTela ? `Previsto para ${mesDele(it.mes)}: *${money(novo.livre)}*${era(novo.livre, antes[1])}.` : `Em ${mesDele(it.mes)}, ${lista.length > 1 ? "eles somam" : "ele soma"} com o que você ainda ganhar no mês.`}`;
  return { line: `${linhas.join("\n")}${meses}`, undo, feito: `o que falta receber, para ${para}` };
}

/** O que a resposta por assunto usa da pessoa: quanto dá para gastar, o próximo dinheiro, a próxima conta e onde dá para segurar. */
function oQueSei(d: Doc, c: Computed, cur: MonthView, today: string, clt: boolean): OQueSei {
  const { livre } = livreDoMes(cur);
  const dias = Math.max(1, diasAteFim(cur, today));
  const movs = proximosMovimentos(d, datasetOf(d), c, today, 3);
  const fontes = (d.fontes ?? []).map((f) => proximaQueda(f, d, today)).filter((q) => q != null)
    .map((q) => ({ data: q.data, nome: q.fonte.nome, valor: q.valor ?? 0, varia: true as const, ...(q.valor == null ? { semValor: true as const } : {}) }));
  return {
    hoje: today,
    fontes,
    jaCairam: cur.incomes.filter((i) => !i.auto && i.recebido > 0.004 && i.falta < 0.005).map((i) => i.descricao),
    livre: semGanhoNoMes(cur, today) ? null : { total: Math.max(0, livre), porDia: r2(Math.max(0, livre) / dias), dias, mes: soMes(cur) },
    conta: sobraDoMes(cur),
    proximaEntrada: movs.find((m) => m.valor > 0 || m.semValor) ?? null,
    // de várias vencidas, a mais antiga (no mesmo dia, a maior): na lista todas contam como hoje, da menor para a maior
    proximaConta: movs.filter((m) => m.atrasada && m.valor < 0).sort((a, b) => a.atrasada!.localeCompare(b.atrasada!) || a.valor - b.valor)[0] ?? movs.find((m) => m.valor < 0) ?? null,
    entradas: movs.filter((m) => m.valor > 0 || m.semValor),
    contas: movs.filter((m) => m.valor < 0),
    maior: ondeSegurar(cur),
    temDividas: Boolean(d.dividas?.length),
    guardado: guardadoDaPessoa(d, r2(c.overview.totalGuardado)),
    exemploDeReceber: exemploDeReceber(d.settings, clt),
    acabouDeAnotar: [...d.conversa].reverse().filter((x) => x.de === "banqueiro").slice(0, 1).some((x) => (x.texto.includes(ERROU) || Boolean(x.recibos?.length) || (x.via === "whatsapp" && x.cartoes?.acao != null && Boolean(x.cartoes.rodape))) && Date.now() - Date.parse(x.at) < 2 * 3600_000),
  };
}

/** "o João vai me devolver 100 sexta": ainda não caiu, então nada entra. Diz o que ele deve, ou pergunta se era empréstimo. */
function vaiDevolver(d: Doc, pessoa: string, valor: number, dia: string): Step {
  const v = emReais(valor), e = pessoa ? acharEmprestimo(d, pessoa) : null, quando = dia ? ` dia ${dia.slice(8, 10)}/${dia.slice(5, 7)}` : "";
  if (e) return { line: `*${e.pessoa}* te deve *${money(emAberto(e))}*. Ainda não caiu, então não mudei nada. Quando cair, toque em *Já devolveu* ou mande *${e.pessoa} me devolveu ${v}*.`, undo: [], botoes: [{ titulo: "Já devolveu", texto: `${e.pessoa} me devolveu ${v}` }, { titulo: "É outro dinheiro", texto: `vou receber ${v} de serviço para ${e.pessoa}${quando}` }] };
  if (!pessoa) return { line: `Quem vai te devolver os *${money(valor)}*? Mande com o nome: *emprestei ${v} para o João*. Ainda não mudei nada.`, undo: [] };
  const emprestei = `emprestei ${v} para ${pessoa}${dia ? `, ele devolve dia ${Number(dia.slice(8, 10))}` : ""}`;
  d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: emprestei };
  return { line: `Não tenho empréstimo de *${pessoa}* anotado, então não mudei nada. Você emprestou esses *${money(valor)}*?`, undo: [], botoes: [{ titulo: "Emprestei", texto: emprestei }, { titulo: "É outro dinheiro", texto: `vou receber ${v} de ${pessoa}${quando}` }, { titulo: "Deixa assim", texto: "deixa como está" }] };
}

/** Marcou como recebido depois de mandar o saldo: ele já estava lá? (jaNoSaldo.ts) */
const noSaldoDela = (d: Doc, it: Extract<Intent, { kind: "recebimento" }>, i: Pick<IncomeView, "dia" | "tipo" | "month">, id: number, valor: number, today: string): Pick<Step, "ficou"> => {
  const dito = it.data?.length === 10 ? it.data : it.agora ? today : null;
  return receberComOSaldo(d, today, id, valor, dito ?? diaDoGanho(d, i), dito != null);
};
/** O dinheiro que caiu por um plano (mudancas.ts) segue as mesmas regras: o saldo que já estava com ele, e para onde ela disse que vai. */
function caiuNoPlano(d: Doc, c: Computed, x: CaiuAgora, today: string, /** "caiu hoje", sem outro dia dito para este */ agora: boolean): { texto: string; undo: UndoOp[]; ficou?: string } {
  const dito = x.em ?? (agora ? today : null), { ficou } = receberComOSaldo(d, today, x.id, x.valor, dito ?? diaDoGanho(d, x.era), dito != null), i = d.incomes.find((y) => y.id === x.id)!, depois = computeAll(datasetOf(d), today);
  const mes = [c, depois].map((v) => v.months.find((m) => m.key === i.month)).find(Boolean), vista = depois.months.flatMap((m) => m.incomes).find((y) => y.id === x.id);
  return { ...(mes && vista ? vaiPara(d, c, mes, { id: x.id, nome: nomeDoTipo(vista), valor: x.valor, jaTinha: x.jaTinha }) : { texto: "", undo: [] }), ficou };
}
/** Era de um mês que passou e caiu agora: entra neste mês (ganhosDeAntes.ts). A resposta diz de onde veio, e a volta. */
function caiuDeAntes(it: Extract<Intent, { kind: "recebimento" }>, i: IncomeView, d: Doc, today: string, fim = ""): Step {
  const noDia = it.data?.length === 10 ? it.data : it.agora ? today : null, valor = it.valor ?? i.falta, resto = r2(i.falta - valor), dele = nomeDoMes(i.month), agora = nomeDoMes(monthKeyOf(today));
  const { undo, id } = receberAgora(d, i, valor, noDia ?? today), saldo = noSaldoDela(d, it, i, id, valor, today);
  const c = computeAll(datasetOf(d), today), foi = vaiPara(d, c, c.months.find((v) => v.key === monthKeyOf(today))!, { id, nome: nomeDoTipo(i), valor, para: it.para, quer: it.quer });
  const volta = noDia ? "" : `\nSe caiu ainda em ${dele}, mande *desfazer* e depois com o dia: *recebi ${i.descricao.toLowerCase()} dia ${ddmm(monthLast(i.month))}*.`;
  const recibo: Recibo = { tipo: "recebido", conta: i.descricao, valor, cat: "Ganho", data: noDia ?? today, como: `de ${dele}` };
  return { line: `Recebido de *${i.descricao}* (de ${dele}): ${money(valor)}. Entrou em ${agora}, que foi quando caiu.${resto > 0.004 ? ` Os outros ${money(resto)} continuam esperando em ${dele}.` : ""}${foi.texto}${volta}${fim}`, undo: [...undo, ...foi.undo], ...saldo, month: monthKeyOf(today), recibo };
}

function execute(it: Intent, d: Doc, c: Computed, cur: MonthView, source: string, today: string, clt = false): Step | string {
  const taxa = d.settings.taxaComissao, contei = paraAFrase(oQuePassouDoDia(c, cur, d, today).contei), ficam = cur.key === monthKeyOf(today) ? ficamNaLista(c, today) : [];
  switch (it.kind) {
    case "ajuda":
      if (d.settings.recebe === "variavel") return AJUDA_SEM_FIXO;
      if (clt) return AJUDA_CLT;
      return d.settings.recebe === "comissao" ? (taxa ? AJUDA_VENDAS : AJUDA_VENDAS_MUDA) : AJUDA;
    case "desconhecido":
      if (perguntaDoPassado(fold(it.texto))) return NAO_SEI_ESSA;
      {
        // pelo assunto, com os números da pessoa; sem assunto conhecido, uma pergunta curta (nunca uma lista solta)
        const r = respostaLivre(it.texto, oQueSei(d, c, cur, today, clt));
        // "Quanto foi?": a resposta pode ser só o número (iniciativa.ts)
        if (r.espera) d.esperando = { ...r.espera, em: new Date().toISOString() };
        return { line: r.texto, undo: [], ...(r.botoes ? { botoes: r.botoes } : {}) };
      }
    case "consulta":
      // "com mercado e iFood", "em outubro e dezembro": uma resposta para cada (antes valia só o primeiro)
      if (it.meses?.length) return it.meses.map((mes) => execute({ ...it, meses: undefined, mes }, d, c, cur, source, today, clt)).map((r) => (typeof r === "string" ? r : r.line)).join("\n\n");
      if (it.tipo === "categorias" && it.filtro && /\s+e\s+|,/.test(it.filtro) && !c.months.some((m) => m.porCategoria.some((g) => g.itens.some((i) => fold(i.nome).includes(fold(it.filtro!).trim())))) && !categoriaValida(it.filtro, d.categoriasProprias)) {
        const partes = it.filtro.split(/\s*,\s*(?:e\s+)?|\s+e\s+/).map((p) => p.replace(/^(?:com|no|na|em|de|o|a)\s+/, "").trim()).filter(Boolean);
        if (partes.length >= 2 && partes.length <= 5) return partes.map((filtro) => execute({ ...it, filtro }, d, c, cur, source, today, clt)).map((r) => (typeof r === "string" ? r : r.line)).join("\n\n");
      }
      if (it.tipo === "fatura" || it.tipo === "limite")
        return faturaDeOutraConta(d.settings, it.filtro ?? "") ? (it.tipo === "limite" ? categoriasTexto(cur, d.limites ?? {}, (it.filtro ?? "").replace(/^(?:d[oae]s?|no|na)\s+/, ""), d) : contasTexto(cur)) : faturaTexto(datasetOf(d), today, { limite: it.tipo === "limite", texto: it.filtro, proxima: it.proxima });
      if (it.tipo === "contas" && it.de && it.ate) return contasDoPeriodo(contasPelaFrente(c, datasetOf(d), today, it.ate), it.de, it.ate, today);
      if (it.mes && it.mes !== cur.key && (it.tipo === "contas" || it.tipo === "receber" || it.tipo === "gastos" || it.tipo === "guardado" || !it.tipo || it.tipo === "resumo")) {
        // "resumo de dezembro" dito em janeiro: o mês pedido, não o de agora
        const mv = mesNoApp(d, it.mes) ? mesCalculado(c, datasetOf(d), it.mes, today) : null;
        if (!mv) return `Não tenho ${monthName(it.mes).toLowerCase()} de ${it.mes.slice(0, 4)} no app: você começou em ${monthName(mesDoComeco(d) ?? cur.key).toLowerCase()}.`;
        if (it.tipo === "contas") return contasTexto(mv);
        if (it.tipo === "receber") return receberTexto(mv, d, today);
        if (it.tipo === "gastos") return gastosTexto(mv);
        if (it.tipo === "guardado") return guardadoTexto(d, c, mv);
        return resumoTexto(mv, d.settings.metaGuardar, today, false, null);
      }
      if (it.tipo === "contas") return contasTexto(cur) + deAntesTexto(c, today);
      if (it.tipo === "receber") return [receberTexto(cur, d, today), semCairDeAntes(c, today)].filter(Boolean).join("\n\n");
      if (it.tipo === "gastos") return gastosTexto(cur);
      if (it.tipo === "categorias" && it.mes) {
        const mv = it.mes === cur.key ? cur : mesCalculado(c, datasetOf(d), it.mes, today);
        return mv ? entregasTexto(mv, it.filtro, today, d.categoriasProprias) ?? categoriasTexto(mv, d.limites ?? {}, it.filtro, d) : `Não tenho ${monthName(it.mes).toLowerCase()} no app.`;
      }
      if (it.tipo === "categorias" && it.de && it.ate) return periodoTexto(c, it.de, it.ate, today, it.filtro, d);
      if (it.tipo === "categorias") return entregasTexto(cur, it.filtro, today, d.categoriasProprias) ?? categoriasTexto(cur, d.limites ?? {}, it.filtro, d);
      // o que ela já disse para onde vai não está no livre: diz de quem é
      const separado = cur.key === monthKeyOf(today) ? separadoEmLinha(c) : "", oSeparado = separado ? `\n\n${separado}` : "";
      if (it.tipo === "hoje" && it.vem != null) return amanhaTexto(it.vem, d, datasetOf(d), c, today);
      const aperto = apertoDoMes(c, cur, d, today), antiga = antigasEmLinha(aperto, contei, ficam), aAntiga = antiga ? `\n\n${antiga}` : "";
      if (it.tipo === "hoje" && it.mereco) return merecoTexto(cur, today, aperto) + aAntiga;
      if (it.tipo === "hoje") return hojeTexto(cur, today, aperto) + aAntiga + oSeparado + (it.semPreco ? "\n\nQuanto custa? Mande com o preço e eu digo se cabe: *posso gastar 60?*" : "");
      if (it.tipo === "guardado") return guardadoTexto(d, c, cur);
      if (it.tipo === "semana" && it.semValores) {
        const s = dadosSemana(c, fimDaSemana(today), datasetOf(d));
        const v = s ? semanaSemValores(s) : null;
        return v ? `${textoSemValores(v)}\nPara mandar a imagem para alguém, abra *Resumo* e toque em *Minha semana*.` : "Nessa semana ainda não tem gasto anotado para montar o cartão.";
      }
      if (it.tipo === "semana") {
        const s = dadosSemana(c, it.ate ?? today, datasetOf(d), (it.ate ?? today) === today ? apertoDeHoje(c, d, today) : null);
        return s ? textoSemana(s) : "Ainda não tenho o mês de hoje para fazer o fechamento da semana.";
      }
      return resumoTexto(cur, d.settings.metaGuardar, today, false, aperto) + [guardadoEmLinha(cur), separado, antiga].filter(Boolean).map((x) => `\n\n${x}`).join("");
    case "possoGastar": {
      // sem lançar nada: cabe no livre do mês? quanto fica por dia depois?
      const { livre } = livreDoMes(cur);
      const dias = diasAteFim(cur, today);
      if (it.cada && !semGanhoNoMes(cur, today)) {
        // "dá pra gastar 100 por semana?": o que conta é a soma até o fim do mês
        const d1 = Math.max(1, dias), vezes = it.cada === "dia" ? d1 : d1 / 7;
        const aperto = apertoDoMes(c, cur, d, today);
        const porDia = Math.max(0, Math.min(livre / d1, aperto ? aperto.porDia : Infinity));
        const cabe = r2(porDia * (it.cada === "dia" ? 1 : 7)), soma = r2(it.valor * vezes);
        const nome = it.cada === "dia" ? "por dia" : "por semana";
        const fim = monthName(cur.key).toLowerCase();
        const conta = `${money(it.valor)} ${nome} até o fim de ${fim} ${dias === 1 ? "" : `(${dias} dias) `}dão uns *${money(soma)}*`;
        return it.valor <= cabe + 0.004
          ? `Dá sim. ${conta}, e o seu livre é de *${money(Math.max(0, livre))}*.${antigasEmLinha(null, contei, ficam) && `\n\n${antigasEmLinha(null, contei, ficam)}`}`
          : `Passa um pouco do que dá. ${conta}, e o seu livre é de *${money(Math.max(0, livre))}*.\n${cabe >= 1 ? `O que cabe é até *${money(cabe)}* ${nome}.` : "Agora vale segurar até o próximo dinheiro cair."}${antigasEmLinha(aperto, contei, ficam) ? `\n\n${antigasEmLinha(aperto, contei, ficam)}` : ""}`;
      }
      const jaSeparou = it.descricao ? cabeNoSeparado(c, it.descricao, categorizarCom(it.descricao, d.regrasCategoria), it.valor) : null;
      if (jaSeparou) return `${jaSeparou}\n\nSe for gastar, é só mandar: *gastei ${emReais(it.valor)} com ${it.descricao!.toLowerCase()}*.`;
      const depois = r2(livre - it.valor);
      const coisa = it.descricao && nomeLimpo(it.descricao) ? `${it.descricao.toLowerCase()}` : "esse gasto";
      const restantes = Math.max(1, dias);
      // a mesma conta do cartão de hoje: até o dinheiro cair, vale o que está na conta (antes dizia "cabe" com o app
      // mostrando que a conta não tinha folga)
      const aperto = apertoDoMes(c, cur, d, today);
      const apertado = aperto && aperto.porDia < Math.max(0, livre / restantes) - 0.004 ? aperto : null;
      const ateCair = apertado ? (apertado.semData ? "até o próximo dinheiro cair" : `até o dinheiro cair (dia ${apertado.entra}${apertado.proximoMes ? " do mês que vem" : ""})`) : "";
      let texto: string;
      if (semGanhoNoMes(cur, today)) return `Ainda não consigo dizer se ${coisa} (${money(it.valor)}) cabe. ${FALTA_GANHO}`;
      if (depois < 0) texto = `Não cabe sem mexer no guardado: ${coisa} (${money(it.valor)}) passa ${money(-depois)} do livre do mês, que está em ${money(livre)}.`;
      else if (apertado) {
        const naConta = r2(apertado.disponivel - it.valor);
        texto = naConta >= 0
          ? `Cabe, mas aperta. ${ateCair.charAt(0).toUpperCase()}${ateCair.slice(1)}, a conta tem *${money(apertado.disponivel)}* sem destino. Depois ${coisa === "esse gasto" ? "desse gasto" : `de ${coisa}`} (${money(it.valor)}), ficam ${money(naConta)}: ${money(naConta / apertado.dias)} por dia. Hoje dava ${money(apertado.porDia)} por dia.`
          : `Agora não: ${ateCair}, a conta tem *${money(Math.max(0, apertado.disponivel))}* sem destino, e ${coisa} é ${money(it.valor)}. No mês cabe: depois que o dinheiro cair, ficam ${money(depois)} livres.`;
      } else texto = `Cabe. Depois ${coisa === "esse gasto" ? "desse gasto" : `de ${coisa}`} (${money(it.valor)}), ficam *${money(depois)}* livres até o fim do mês: ${money(depois / restantes)} por dia. Hoje dava ${money(dias > 0 ? Math.max(0, livre / dias) : 0)} por dia.`;
      const cat = it.descricao ? categorizar(it.descricao) : null;
      const lim = cat ? d.limites?.[cat] : undefined;
      if (cat && lim) {
        const ja = cur.porCategoria.find((g) => g.categoria === cat)?.total ?? 0;
        if (ja + it.valor > lim) texto += ` E passaria do teto de ${cat} (${money(lim)}): já foram ${money(ja)}.`;
      }
      if (antigasEmLinha(apertado, contei, ficam)) texto += `\n\n${antigasEmLinha(apertado, contei, ficam)}`;
      return `${texto}\n\nSe for gastar, é só mandar: *gastei ${String(it.valor).replace(".", ",")}${it.descricao && nomeLimpo(it.descricao) ? ` ${it.descricao.toLowerCase()}` : ""}*.`;
    }
    case "nada": {
      ops.atividade(d);
      d.atividade.nadaEm = today;
      return "Certo: hoje sem gastos. Hoje não cobro mais você: às 22h só chega o fechamento do dia, com quanto sobra.";
    }
    case "saldo": {
      const anterior = d.saldos[d.saldos.length - 1];
      // "desfazer" logo depois tira esta conferência (antes desfazia o último lançamento, que não tinha nada a ver)
      const quieto = (line: string): Step => ({ line, undo: [{ op: "setSaldos", value: saldosAntes }], quieto: `a conferência do saldo de ${money(it.valor)}` });
      const saldosAntes = d.saldos;
      const guiado = comecoAtivo(d, today);
      const { resultado: r, registro } = conferirSaldo(d, c, it.valor, mesDoComeco(d));
      if (it.bancos?.length) registro.bancos = it.bancos;
      const contas = guardarSaldo(d, c, today, registro), sobrou = registro.aMais || r.primeira ? [] : sobrouDoGanho(c, today, r.diferenca), daConta = contas.length ? fraseDaPergunta(contas, today) : sobrou.length ? fraseDoQueSobrou(sobrou, today) : "";
      ops.atividade(d);
      // cada banco: a soma e, se a última conferência também veio separada, quanto cada um mexeu desde então
      let porBanco = "";
      if (it.bancos?.length && !(guiado && !anterior && it.bancos.length === 1)) {
        porBanco = `${it.bancos.map((b) => `${b.nome} ${money(b.valor)}`).join(" + ")} = *${money(it.valor)}*.\n`;
        const antes = new Map((anterior?.bancos ?? []).map((b) => [b.nome, b.valor]));
        if (antes.size) {
          const mexeu = it.bancos.map((b) => ({ nome: b.nome, delta: r2(b.valor - (antes.get(b.nome) ?? 0)) })).filter((x) => Math.abs(x.delta) >= 0.01);
          if (mexeu.length) porBanco += `Desde a última conferência: ${mexeu.map((x) => `${x.nome} ${x.delta > 0 ? "+" : "−"}${money(Math.abs(x.delta))}`).join(", ")}.\n`;
        }
        porBanco += "\n";
      }
      if (guiado && !anterior) {
        // no começo: a diferença vira uma pergunta com botões (era o que já estava lá, ou um gasto que não apareceu)
        const sobra = r.primeira ? 0 : r.diferenca ?? 0;
        if (Math.abs(sobra) >= 1 && !daConta) d.perguntaSobra = { em: registro.em, valor: sobra };
        else delete d.perguntaSobra;
        return quieto(`${porBanco}Anotei: você tem *${money(it.valor)}*${it.bancos?.length === 1 ? ` no *${it.bancos[0].nome}*` : ""} hoje.${!r.primeira && Math.abs(sobra) < 1 ? " Bateu com o que está anotado aqui." : ""}${daConta ? ` ${sobra < 0 ? `Faltam *${money(-sobra)}*` : `São *${money(sobra)}* a mais do que está anotado. `}${sobra < 0 ? " para bater com o que está anotado. " : ""}${daConta}` : ""}`);
      }
      delete d.perguntaSobra;
      if (r.primeira) return quieto(`${porBanco}Anotei o saldo de *${money(it.valor)}*. Na próxima conferência eu mostro se faltou anotar alguma coisa.`);
      const dif = r.diferenca ?? 0;
      if (r.jaTinhamSaido) porBanco += `${fraseDoAcerto(r.jaTinhamSaido, registro.aMais!.valor)}${Math.abs(dif) < 1 ? "" : "\n\n"}`;
      if (r.jaTinhamSaido && Math.abs(dif) < 1) return quieto(porBanco);
      if (Math.abs(dif) < 1) return quieto(`${porBanco}Bateu: o app esperava ${money(r.esperado ?? 0)} e ${it.bancos?.length ? "os bancos somam" : "o banco mostra"} ${money(it.valor)}. Tudo anotado.`);
      const primeiraVez = d.saldos.length === 1;
      const gastoRepetido = registro.aMais?.lancado ? `Entrou mais do que o anotado. ${jaExplicada(c, registro)}` : "";
      const esperava = r.mudou ? `${it.bancos?.length ? "Os bancos somam" : "O banco mostra"} *${money(it.valor)}*, igual ao que eu mostrava. Só que a conta do saldo de antes já estava fechada, e depois você mudou o que estava anotado.` : `O app esperava *${money(r.esperado ?? 0)}* e ${it.bancos?.length ? "os bancos somam" : "o banco mostra"} *${money(it.valor)}*.`;
      return quieto(`${porBanco}${esperava} Diferença: *${money(dif)}*.${it.bancos?.length && anterior?.bancos?.length ? " O banco que mais mexeu é o primeiro lugar para procurar." : ""}\n\n${daConta || gastoRepetido || `${dif < 0 ? `Saiu mais do que o anotado: algum gasto${primeiraVez ? " (ou um Pix para alguém)" : ""} ficou de fora, ou um ganho entrou a mais.` : `Entrou mais do que o anotado${primeiraVez ? " (pode ser o que sobrou do mês anterior, ou dinheiro que voltou de uma aplicação e foi anotado como gasto)" : ": costuma ser um Pix que alguém te mandou, um estorno ou reembolso que não foi anotado, ou um gasto anotado duas vezes"}.`} Mande o que faltou, ou *lançar diferença* para eu lançar ${dif < 0 ? "como gasto em Outros" : "como ganho"}.`}`);
    }
    case "repasse":
      return marcarRepasse(d, c, it, today, source);
    case "fecharMes": {
      const mes = it.mes ?? mesParaFechar(today);
      const nome = monthName(mes).toLowerCase();
      const atual = monthKeyOf(today);
      if (mes > atual) return `${monthName(mes)} ainda nem começou. Para fechar o mês que acabou, mande *fechar ${monthName(addMonths(atual, -1)).toLowerCase()}*.`;
      const r = fecharMes(d, mes, today, "gasto", source);
      const segue = mes < atual ? ` ${monthName(atual)} já é o mês atual: é só anotar o dia a dia aqui.` : "";
      if (r.valor < 0.005) return `${monthName(mes)} está fechado: não sobrou livre para lançar.${segue}`;
      return {
        line: `Fechei ${nome}: os *${money(r.valor)}* que sobravam saíram sem anotar, então lancei como *Gastos não anotados de ${nome}* (Outros). O livre de ${nome} ficou zerado.${segue}\n\nSe na verdade esse dinheiro passou para ${monthName(addMonths(mes, 1)).toLowerCase()}, mande *desfazer* e depois toque em *Passou para ${monthName(addMonths(mes, 1)).toLowerCase()}* no Mês.`,
        undo: r.undo,
        month: mes,
      };
    }
    case "lancarDiferenca": {
      const ult = d.saldos[d.saldos.length - 1];
      if (!ult || Math.abs(ult.diferenca ?? 0) < 0.01 || ult.lancada) return "Não tenho diferença para lançar. Mande o saldo do banco primeiro, por exemplo *saldo 1090*.";
      const comeco = mesDoComeco(d), ja = jaExplicada(c, ult, d, comeco);
      if (ja) return ja;
      const dif = diferencaQueFalta(d, c, ult, comeco);
      const valor = r2(Math.abs(dif));
      const month = monthKeyOf(today);
      const doComeco = d.perguntaSobra;
      delete d.perguntaSobra;
      // no começo, o dinheiro a mais é o que já estava na conta quando o mês começou: entra com esse nome
      if (doComeco && dif > 0) {
        const antes = addMonths(month, -1);
        const nome = c.months.some((m) => m.key === antes) ? ENTRADA_LANCADA : `Sobra de ${monthName(antes).toLowerCase()}`;
        const undo = ops.addIncome(d, { month, descricao: nome, tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null });
        return { line: `Contei: *${money(valor)}* que já estavam na conta entram no que você pode gastar.`, undo: [diferencaLancada(d, dif), ...undo], month };
      }
      const undo = dif < 0
        ? ops.addBill(d, { month, conta: GASTO_LANCADO, valor, dia: parseISO(today).d, pago: true, origem: source, categoria: "Outros" })
        : ops.addIncome(d, { month, descricao: ENTRADA_LANCADA, tipo: "Outro", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null });
      undo.unshift(diferencaLancada(d, dif));
      if (doComeco) return { line: `Descontei: *${money(valor)}* saíram do livre deste mês (como *Outros*).`, undo, month };
      return { line: `Lancei a diferença: *${money(valor)}* ${dif < 0 ? "como gasto em Outros" : "como ganho"}.`, undo, month };
    }
    case "tiraDoSaldo":
      return tirarDoSaldo(d, c, it.refs, today) ?? it.diz ?? "Não tenho conta para tirar do saldo.";
    case "recomecarConferencia": {
      if (!d.saldos.length) return "Ainda não tem conferência para recomeçar. Mande quanto o banco mostra, por exemplo *saldo 1090*.";
      // as conferências antigas saem (nenhum ganho ou gasto muda): a próxima compara com o que está anotado
      const antes = d.saldos;
      d.saldos = [];
      ops.atividade(d);
      const comeco = mesDoComeco(d);
      const desdeOComeco = comeco != null && c.months.some((m) => m.status !== "futuro" && m.recebido > 0);
      return {
        line: `Recomecei a conferência do saldo. Nenhum ganho ou gasto mudou: só as conferências antigas saíram.\n\nAgora mande quanto o banco mostra, por exemplo *saldo 1090*${desdeOComeco ? `: eu comparo com tudo o que está anotado desde ${monthName(comeco).toLowerCase()}` : ": esse vira o novo ponto de partida"}.`,
        undo: [{ op: "setSaldos", value: antes }],
      };
    }
    case "apagar":
      return apagarLancamento(d, c, cur, it, today);
    case "eraPrevisto": {
      const novo = d.bills.find((b) => b.id === it.novo), prev = d.bills.find((b) => b.id === it.previsto && b.previsto && !b.pago);
      if (!novo || !prev) return "Certo, fica como está.";
      // o previsto já tinha saído do livre deste mês (a não ser que fosse para a fatura de outro): o gasto não come o de hoje
      const tinhaSaido = saiuDoMes(prev, novo.month, listaCartoes(d.settings));
      const undo = [...ops.deleteBill(d, prev.id), ...(tinhaSaido ? ops.updateBill(d, novo.id, { previsto: true, ...(Math.abs(prev.valor - novo.valor) > 0.005 ? { previstoValor: prev.valor } : {}) }) : [])];
      return { line: `Certo, era ele: tirei o previsto de ${money(prev.valor)}. Fica só *${novo.conta}*, ${money(novo.valor)}.`, undo, month: novo.month };
    }
    case "corrigir":
      if (it.valorNovo != null && !it.descricaoNova && it.mes == null && it.dia == null && (it.seNao || (!it.descricao && !it.alvo))) return corrigirRecente(d, c, cur, it, source, today, clt);
      return corrigirLancamento(d, c, cur, it, today);
    case "obrigado":
      return "Por nada! Quando gastar, receber ou pagar alguma coisa, é só mandar aqui.";
    case "contaStatus":
      // "que dia vence o cartão do Inter?" sem fatura dele neste mês: a que vem
      if (it.tipo === "pergunta" && /\b(?:cartao|cartoes|faturas?)\b/.test(fold(it.conta)) && listaCartoes(d.settings).length && !faturaDeOutraConta(d.settings, it.conta) && !acharConta(cur, mesDito(it.conta, today)?.nome ?? it.conta))
        return faturaTexto(datasetOf(d), today, { texto: it.conta });
      // "paguei metade do aluguel": o número sozinho responde quanto foi
      if (it.tipo === "parte") { const x = acharConta(cur, it.conta); if (x && !x.pago && !x.bill?.fatura) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), um: [`paguei ${x.nome}`], parte: true }; }
      return it.tipo === "adiar" ? adiarConta(it, d, c, cur, today, contasTexto) : respostaDaConta(it, d, c, cur, today, contasTexto);
    case "valorDaConta": {
      if (it.vem == null) return valorDaContaNoMes(d, cur, it.conta, it.valor, today, it.daDia) ?? execute({ kind: "gasto", valor: it.valor, descricao: it.conta, data: it.data, noCartao: false }, d, c, cur, source, today, clt);
      // "a luz vai dar 200 sexta": ainda vem, e nunca é um gasto de hoje. Se a deste mês já está paga, é a do mês que vem
      const dito = mesDito(it.conta, today), nome = dito?.nome ?? it.conta;
      const paga = bestMatch(nome, cur.recorrentes, (r) => r.recurring.conta)?.pago;
      const key = [dito?.key ?? "", it.vem.slice(0, 7), paga ? addMonths(cur.key, 1) : cur.key].find((k) => k > cur.key) ?? cur.key;
      const mv = key === cur.key ? cur : mesCalculado(c, datasetOf(d), key, today);
      const r = mv && valorDaContaNoMes(d, mv, nome, it.valor, today, it.daDia ?? it.dia);
      // (muda só o valor: se ela disse outro dia, a resposta conta que o vencimento ficou como estava)
      const dela = bestMatch(nome, cur.recorrentes.filter((x, _, l) => l.filter((y) => fold(y.recurring.conta) === fold(x.recurring.conta)).length < 2 || (x.recurring.dia === (it.daDia ?? it.dia))), (x) => x.recurring.conta)?.recurring, outroDia = it.dia && dela?.dia && it.dia !== dela.dia ? ` O vencimento segue dia ${dela.dia}: se mudou, mande *muda ${comArtigo(dela.conta.toLowerCase())} para dia ${it.dia}*.` : "";
      if (r) return typeof r === "string" ? r : { ...r, line: r.line + outroDia, month: cur.key };
      if (categorizarCom(nome, d.regrasCategoria) !== "Outros") return execute({ kind: "gastoPrevisto", valor: it.valor, descricao: nome, data: it.vem.length > 7 ? it.vem : null, ...(it.vem.length < 8 && key !== cur.key ? { mes: key } : {}) }, d, c, cur, source, today, clt);
      const quando = it.vem.length > 7 ? ` dia ${ddmm(it.vem)}` : it.vem ? " mês que vem" : "", v = emReais(it.valor);
      // "acho que esse mês vem uns 1.100": ela não disse o quê, e "acho que" não é nome
      const acha = /^(?:eu )?(?:acho|talvez)\b/i.test(nome), de = (x: string) => (acha ? "" : ` ${x} ${nome.toLowerCase()}`);
      return { line: `Esses *${money(it.valor)}* você vai pagar ou vai receber? Ainda não anotei nada.`, undo: [], botoes: [{ titulo: "Vou pagar", texto: `vou gastar ${v}${de("com")}${quando}` }, { titulo: "Vou receber", texto: `vou receber ${acha ? "uns " : ""}${v}${de("de")}${quando}` }, { titulo: "Nenhum dos dois", texto: "deixa pra lá" }] };
    }
    case "remarcar": {
      const comp = acharCompromisso(d, it.titulo, today);
      if (comp?.repete) return `*${comp.titulo}* se repete (${quandoOuRepete(comp, today)}). Para mudar, mande *desmarca ${minuscula(comp.titulo)}* e marque de novo com o dia certo.`;
      if (comp) {
        const data = it.data ?? comp.data;
        const hora = it.hora ?? comp.hora ?? null;
        if (data < today) return `Esse dia já passou (${ddmm(data)}). Para quando é?`;
        const antes = [...(d.compromissos ?? [])].map((x) => ({ ...x }));
        // como se fosse marcado agora: os avisos que já saíram eram do dia antigo
        d.compromissos = (d.compromissos ?? []).filter((x) => x.id !== comp.id);
        const novo = adicionarCompromisso(d, { titulo: comp.titulo, data, hora, tipo: comp.tipo, ...(comp.antes ? { antes: comp.antes } : {}) });
        const sai = comp.tipo === "lembrete" ? avisoDoLembrete(novo, today, minutoDoDia()) : avisosQueCabem(data, hora, today, minutoDoDia(), novo.antes);
        return { line: `Mudei na sua agenda: *${comp.titulo}* · era ${quandoTexto(comp, today)}, agora é *${quandoTexto(novo, today)}*.${sai ? ` ${sai}` : ""}`, undo: [{ op: "setCompromissos", value: antes }] };
      }
      // uma conta a pagar com dia ("muda o seguro para dia 29")
      const abertas = d.bills.filter((b) => !b.pago && b.previsto && (!b.noCartao || aindaVem(b)));
      const doDia = <T extends { conta: string; dia?: number | null }>(x: T | null, todas: T[]) => { const l = x ? todas.filter((y) => fold(y.conta).trim() === fold(x.conta).trim()) : []; return l.length < 2 ? x : l.find((y) => y.dia === it.daDia) ?? l; };
      const qualDelas = (l: { conta: string; dia?: number | null }[], para: string) => `Você tem ${l.length} contas *${l[0].conta}*: ${osDias(l.map((x) => x.dia))}. Qual delas mudou? Mande, por exemplo, *muda ${comArtigo(l[0].conta.toLowerCase())} do dia ${l.at(-1)!.dia} para ${para}*. Ainda não mudei nada.`;
      const conta = it.data ? doDia(bestMatch(it.titulo, abertas, (b) => b.conta), abertas) : null;
      if (Array.isArray(conta) && it.data) return qualDelas(conta, `dia ${parseISO(it.data).d}`);
      if (conta && !Array.isArray(conta) && it.data && it.data >= today) {
        const era = conta.dia ? formatDay(diaDoGasto(conta)) : monthName(conta.month).toLowerCase();
        const undo = ops.updateBill(d, conta.id, { month: monthKeyOf(it.data), dia: parseISO(it.data).d });
        return { line: `Mudei o dia de *${conta.conta}* (${money(conta.valor)}): era ${era}, agora é *${formatDay(it.data)}*.`, undo, month: monthKeyOf(it.data) };
      }
      const fixas = d.recurring.filter((r) => ativaNoMes(r, cur.key) && r.semana == null), fixa = doDia(bestMatch(it.titulo, fixas, (r) => r.conta), fixas);
      if (Array.isArray(fixa)) return qualDelas(fixa, `dia ${it.diaDito ?? (it.data ? parseISO(it.data).d : 10)}`);
      if (fixa && it.diaDito) {
        if (fixa.dia === it.diaDito) return `*${fixa.conta}* já vence todo dia ${fixa.dia}.`;
        const row = d.recurring.find((r) => r.id === fixa.id)!;
        const undo: UndoOp[] = [{ op: "restoreRecurring", row: { ...row } }];
        const era = row.dia ? ` (era dia ${row.dia})` : "";
        row.dia = it.diaDito;
        return { line: `Pronto: *${row.conta}* agora vence todo dia ${row.dia}${era}. Os avisos já seguem o dia novo.`, undo };
      }
      if (fixa && it.data) return `*${fixa.conta}* é uma conta fixa${fixa.dia ? ` (vence todo dia ${fixa.dia})` : ""}. Para mudar o dia dela em todos os meses, mande *${fixa.conta.toLowerCase()} ${String(fixa.valor).replace(".", ",")} dia ${parseISO(it.data).d}*.`;
      if (it.gasto) return execute(it.gasto, d, c, cur, source, today, clt);
      return `Não achei “${it.titulo}” na sua agenda. ${agendaTexto(d, today, null, contasPelaFrente(c, datasetOf(d), today))}`;
    }
    case "mudarDia": {
      const alvo = it.data;
      // "recebi 380 de reembolso" e, em seguida, "foi dia 10": o dia é do dinheiro que entrou, não do último gasto
      if (!it.nomes.length) {
        const ult = [...d.actions].reverse().find((a) => !a.undone && a.undo?.length);
        const ops1 = ult && Date.now() - Date.parse(ult.createdAt) < 30 * 60_000 ? ult.undo! : [];
        const ids = ops1.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : u.op === "restoreIncome" ? [u.row.id] : []));
        const i = ids.length === 1 && !ops1.some((u) => u.op === "deleteBill") ? d.incomes.find((x) => x.id === ids[0] && x.status === "Recebido") : undefined;
        if (i && alvo <= today) {
          if (monthKeyOf(alvo) !== i.month) return `*${i.descricao}* está em ${monthName(i.month).toLowerCase()}. Para passar para outro mês, mande *desfazer* e depois o valor com a data: *recebi ${String(i.ganhoManual ?? i.valorSistema ?? 0).replace(".", ",")} dia ${formatDay(alvo)}*.`;
          return { line: `Certo: *${i.descricao}* entrou dia ${formatDay(alvo)}.`, undo: ops.updateIncome(d, i.id, { dia: parseISO(alvo).d }), month: monthKeyOf(today) };
        }
      }
      const ontem = addDays(today, -1);
      // antes do mês em que a pessoa começou no app o dinheiro não conta: o gasto sumiria da lista (19/12)
      const comecoMes = mesDoComeco(d);
      if (comecoMes && alvo.slice(0, 7) < comecoMes) return `Esse dia é antes de você começar no app (em ${monthName(comecoMes).toLowerCase()}), e o que aconteceu antes não entra nas contas. Deixei como estava.`;
      const nomeDia = alvo === today ? "hoje" : alvo === ontem ? `ontem (${formatDay(alvo)})` : `o dia ${formatDay(alvo)}`;
      // os gastos da última semana (sem a fatura, as contas a pagar e o que veio da planilha), do mais novo ao mais velho
      const gastos = d.bills
        .filter((b) => !b.repasse && (b.pago || b.noCartao) && b.origem !== "planilha")
        .map((b) => ({ b, dia: diaDoGasto(b) }))
        .filter((x) => x.dia >= addDays(today, -7) && x.dia <= today && x.dia !== alvo)
        .sort((a, b) => b.dia.localeCompare(a.dia) || b.b.id - a.b.id);
      let escolhidos: typeof gastos = [];
      const naoAchei: string[] = [];
      if (!it.nomes.length) {
        // sem nome: o que acabou de ser anotado; senão, os gastos de hoje (ou, para "foi hoje", nada sem nome)
        const ult = [...d.actions].reverse().find((a) => !a.undone && a.undo?.length);
        const ids = ult && Date.now() - Date.parse(ult.createdAt) < 30 * 60_000 ? ult.undo!.flatMap((u) => (u.op === "deleteBill" ? [u.id] : [])) : [];
        escolhidos = gastos.filter((x) => ids.includes(x.b.id));
        if (!escolhidos.length && alvo < today) escolhidos = gastos.filter((x) => x.dia === today);
        if (!escolhidos.length) {
          return alvo === today
            ? "Qual gasto foi hoje? Mande o nome, por exemplo: *o uber foi hoje*."
            : "Não achei gasto anotado hoje para passar para outro dia. Para um gasto de outro dia, mande o nome: *o uber foi ontem*.";
        }
      } else {
        for (const nome of it.nomes) {
          const n = fold(nome).trim();
          // o nome inteiro no gasto ("pix rael" em "Pix Rael"); senão, o mais parecido (e os de mesmo nome)
          let bate = gastos.filter((x) => fold(x.b.conta).includes(n));
          if (!bate.length) {
            const melhor = bestMatch(nome, gastos, (x) => x.b.conta);
            bate = melhor ? gastos.filter((x) => fold(x.b.conta).trim() === fold(melhor.b.conta).trim()) : [];
          }
          if (!bate.length) { naoAchei.push(nome); continue; }
          // o do dia mais recente (dois ubers de hoje vão juntos)
          for (const x of bate.filter((y) => y.dia === bate[0].dia)) if (!escolhidos.includes(x)) escolhidos.push(x);
        }
        if (!escolhidos.length) return `Não achei ${it.nomes.length === 1 ? `o gasto *${it.nomes[0]}*` : "esses gastos"} nos últimos dias. Confira o nome em Lançamentos.`;
      }
      const undo: UndoOp[] = [];
      for (const x of escolhidos) undo.push(...ops.updateBill(d, x.b.id, { month: monthKeyOf(alvo), dia: parseISO(alvo).d }));
      // na ordem em que foram anotados
      const itens = [...escolhidos].sort((a, b) => a.b.id - b.b.id).map((x) => `${x.b.conta} ${money(x.b.valor)}`);
      const lista = itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}` : itens[0];
      let line = `Passei para ${nomeDia}: ${lista}.`;
      if (naoAchei.length) line += `
Não achei: ${naoAchei.join(", ")}.`;
      if (escolhidos.some((x) => x.dia === today)) {
        const cv = computeAll(datasetOf(d), today).months.find((v) => v.key === monthKeyOf(today));
        const hojeTotal = cv ? r2(gastosDoDia(cv, today).reduce((a, b) => a + b.valor, 0)) : 0;
        line += `
Gasto de hoje agora: *${money(hojeTotal)}*.`;
      }
      return { line, undo, month: monthKeyOf(today) };
    }
    case "desfazer": {
      const deAgora = (x: Doc) => [...itensDoPlano(x, computeAll(datasetOf(x), today), today), ...(noModoTeste() ? [...gastosParaVoltar(x), ...dividasParaVoltar(x)] : [])];
      if (it.volta) return voltarAntes(d, it.volta, it.comoEra, deAgora);
      const comoEra = it.comoEra && !d.esperando?.semAnotar ? voltarComoEra(d, it.comoEra, today, deAgora) : null;
      if (comoEra) return comoEra;
      // a pergunta que ficou no ar não anotou nada: desistir dela não pode tirar o gasto de antes
      const e = d.esperando;
      if (!it.apagar && e?.semAnotar && !d.conversa.some((m) => Date.parse(m.at) > Date.parse(e.em) + 15_000)) {
        delete d.esperando;
        return `Eu ainda não tinha ${e.pagou ? `marcado nada de *${e.pagou.conta}*` : e.duas ? `marcado a de ${nomeDoMes(e.duas.mesCerto ?? e.duas.mesDito!)}` : e.nao ? "cadastrado essa conta" : "anotado esse dinheiro"}, então não mudei nada. Para desfazer o que veio antes, mande *desfazer* de novo.`;
      }
      const fora = it.apagar ? ops.apagarCorrigido(d) : null;
      if (fora) return `Desfeito: ${fora.nome} ${money(fora.valor)} saiu dos gastos.`;
      const ultima = [...d.actions].reverse().find((a) => !a.undone && a.undo), daSeparacao = ultima?.undo?.some((u) => u.op === "setSepara") && !(noModoTeste() && ultima.undo.some((u) => u.op === "restoreBill"));
      // ("apaga o último", depois de "não foi no cartão, foi no débito": o gasto sai de vez, e o de antes não volta)
      // (só no modo teste: a resposta diz como cada coisa ficou, e não a mudança que saiu)
      const foto = noModoTeste() ? () => fotoDe(d, today, deAgora) : null, inicio = foto?.(), semItem: string[] = [];
      let meio = inicio;
      const gastos = foto ? d.actions.filter((a) => a === ultima || (!a.undone && a.undo && ultima?.junto && a.junto === ultima.junto)).flatMap((a) => gastosQueSaem(d, a)) : [];
      const olha = (x: string | null) => { if (x && foto) { const agora = foto(); if (!comoEsta(meio!, agora, today) && !gastos.some((g) => x.includes(g.nome))) semItem.push(semTotais(x).split("\n")[0]); meio = agora; } return x; };
      const trocada = it.apagar ? null : desfazATroca(d, ultima);
      const refeito = ultima?.refez && ultima.undo!.flatMap((u) => (u.op === "deleteBill" ? d.bills.filter((b) => b.id === u.id) : u.op === "restoreBill" ? [u.row] : [])).map((b) => b.conta)[0];
      let s = olha(ops.undoLast(d, undefined, it.apagar));
      if (s && trocada) return trocada;
      const voltou = s && !it.apagar && ultima?.refez ? d.actions.find((a) => a.id === ultima.refez!.ids[0]) : undefined;
      // "guardei 100 e emprestei 50 pro Bruno" foi uma mensagem só: volta tudo dela
      if (s && ultima?.junto) for (let mais = olha(ops.undoLast(d, ultima.junto)); mais; mais = olha(ops.undoLast(d, ultima.junto))) s = `${s} | ${mais}`;
      // várias mudanças nos grupos: voltou só a última, e diz como está e como tirar tudo
      if (s && daSeparacao && d.separa?.grupos.length) return `Desfeito: ${s}\nSeus grupos: *${d.separa.grupos.join(", ")}*. Para voltar ao jeito do app, mande *tira a separação*.`;
      const como = s && inicio && !voltou ? comoEsta(inicio, meio!, today) : null;
      if (como) return `${desfeitoAgora([...como, ...gastos])}${semItem.length ? `\nTambém saiu: ${semItem.reverse().join("; ")}` : ""}`;
      if (s && voltou) s = s.split("\n")[0];
      return s ? `Desfeito: ${semTotais(s)}${voltou ? `\nVoltou o de antes: ${soOQueVoltou(voltou.summary, refeito)}` : ""}` : "Não há nada para desfazer.";
    }
    case "gasto": {
      const month = monthKeyOf(it.data);
      // antes do mês em que a pessoa começou no app o dinheiro não conta: o gasto ficava "anotado" e não aparecia em lugar
      // nenhum (quem entra no dia 1º e conta o de ontem). No cartão conta, porque entra na fatura que vence depois
      const comecou = mesDoComeco(d);
      if (comecou && month < comecou && !it.noCartao && it.forma !== "credito" && !it.cartao) {
        // "internet 99 dia 30", dito no dia 28 por quem chegou este mês: só pode ser o dia 30 que vem
        if (it.aindaVem) return execute({ kind: "gastoPrevisto", valor: it.valor, descricao: it.descricao, data: it.aindaVem }, d, c, cur, source, today, clt);
        return `${formatDay(it.data)} é antes de você começar no app (em ${monthName(comecou).toLowerCase()}), e o que aconteceu antes não entra nas contas. Não anotei. Se foi no cartão de crédito, mande de novo com *no cartão*, que entra na fatura.`;
      }
      // de qual cartão: o nome dito, entre os cartões cadastrados (senão, o principal)
      const cartoes = listaCartoes(d.settings);
      // "300 no Inter em 3x": parcelado, sem dizer Pix, débito nem boleto, é no crédito (antes contava os 300 de uma vez)
      const parcelado = (it.parcelas ?? 0) > 1 && (cartoes.length > 0 || Boolean(it.banco)) && !it.forma;
      const catAuto = categorizarCom(it.descricao, d.regrasCategoria);
      const catDita = it.categoria ? categoriaValida(it.categoria, d.categoriasProprias) : null;
      // a regra da pessoa vale mais que o palpite do Claude
      const catEscolhida = catDita && catDita !== catAuto && (it.mesmoGrupo || !regraDe(it.descricao, d.regrasCategoria)) ? catDita : null;
      // parcelou e não usa cartão (carnê, crediário): cada parcela no seu mês, e não o total de uma vez neste
      if ((it.parcelas ?? 0) > 1 && !parcelado && !it.forma && !it.noCartao && !it.cartao)
        return execute({ kind: "contaFixa", conta: it.descricao, valor: r2(it.valor / it.parcelas!), dia: null, parcelas: Math.min(48, Math.round(it.parcelas!)), ...(it.juros ? { juros: it.juros } : {}), ...(catEscolhida ? { categoria: catEscolhida } : {}) }, d, c, c.months.find((v) => v.key === month) ?? cur, source, today, clt);
      const noCartao = it.noCartao || it.forma === "credito" || Boolean(it.cartao) || parcelado;
      // "no cartão do Inter", "no Inter no crédito": o nome, o banco ou o modelo de um dos cartões
      const pista = noCartao ? it.cartao ?? it.banco : undefined;
      const achados = pista ? cartoesDaPista(pista, cartoes) : [];
      const cart = achados.length === 1 ? achados[0] : !achados.length && noCartao && it.cartao ? bestMatch(it.cartao, cartoes, (x) => x.nome) : null;
      const cartaoDito = it.cartao ?? (parcelado ? it.banco : undefined);
      const naoAchou = noCartao && cartaoDito && !cart && !achados.length && cartoes.length > 0;
      // mais de um cartão e não disse qual (ou disse um banco com dois cartões): fica no primeiro e pergunta
      const perguntar = noCartao && !cart && !naoAchou && cartoes.length > 1;
      const px = noCartao && it.parcelas && it.parcelas > 1 ? ` em ${it.parcelas}x de ${money(r2(it.valor / it.parcelas))}` : "";
      const qual = cart ?? cartoes[0];
      const como = noCartao ? (cartoes.length > 1 && !perguntar && qual && qual.nome !== "Cartão" ? ` · cartão ${rotuloCartao(qual, cartoes)}` : " · no cartão") : it.forma ? ` · ${NOME_FORMA[it.forma]}${it.banco ? ` ${it.banco}` : ""}` : it.banco ? ` · ${it.banco}` : "";
      const aviso = naoAchou
        ? `\nNão achei o cartão ${cartaoDito}: ficou no ${cartoes[0].nome}. Para cadastrar: *meu cartão ${cartaoDito} fecha dia 20 e vence dia 27*.`
        : noCartao && !cartoes.length
          ? "\nNo cartão: entra nas contas quando você pagar a fatura (*paguei 650 da fatura*). Se mandar quando ela fecha e vence (*meu cartão fecha dia 5 e vence dia 12*), eu ponho a fatura no mês certo sozinho."
          : noCartao ? `\n${NO_CARTAO}`
          : it.forma === "vr" && !d.incomes.some((i) => i.month === month && !i.auto && nomeBeneficio(i.descricao)) ? "\nNo VR: não sai do dinheiro do mês." : "";
      // era um gasto previsto? ("quarta vou gastar 200 no mercado" e, na quarta, "gastei 230 no mercado"): o previsto
      // vira o gasto, com o valor de verdade (senão contaria duas vezes)
      const distancia = (a: string, b: string) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000));
      // só do dia previsto em diante: "mercado 35" dois dias antes dos 200 do mercado é outro gasto
      const aVir = d.bills.filter((b) => b.previsto && (b.tipo === "Variável" || b.id === it.daCompra) && !b.pago && (!b.noCartao || aindaVem(b)));
      const previstos = aVir.filter((b) => diaDoGasto(b) <= it.data && distancia(diaDoGasto(b), it.data) <= 3);
      const achado = it.daCompra != null ? aVir.find((b) => b.id === it.daCompra) ?? null : previstos.length ? bestMatch(it.descricao, previstos, (b) => b.conta) : null;
      // "amanhã vou gastar 200" e, hoje, "gastei 17": sem nome igual e com outro valor, é outro gasto (antes os 200 sumiam)
      const semNome = /^gasto(?: previsto)?$/.test(fold(it.descricao).trim());
      const prev = achado && semNome && it.daCompra == null && Math.abs(achado.valor - it.valor) > achado.valor * 0.25 ? null : achado;
      if (prev) {
        const eraDia = diaDoGasto(prev);
        const eraValor = prev.valor;
        const credito = noCartao || Boolean(prev.noCartao && !it.forma); // previsto no cartão, e agora ela não disse como pagou
        const data = diaDaCompra(prev, it, credito, cartoes, today);
        if (!data) return perguntaODia(d, prev, it, today);
        const month = monthKeyOf(data);
        // o previsto que ia para a fatura de outro mês (ou para outro mês) nunca saiu deste livre: a diferença mexe na fatura; no pix, é gasto de hoje
        const foraDoMes = !saiuDoMes(prev, month, cartoes);
        const { undo } = mudarCompra(d, prev.id, {
          month, dia: parseISO(data).d, valor: it.valor, pago: true, noCartao: credito, ...(foraDoMes && !credito ? { previsto: false } : {}),
          ...(Math.abs(prev.valor - it.valor) > 0.005 ? { previstoValor: prev.previstoValor ?? prev.valor } : {}),
          ...(noCartao && it.parcelas && it.parcelas > 1 ? { parcelas: Math.min(48, Math.round(it.parcelas)) } : {}),
          ...(catEscolhida ? { categoria: catEscolhida } : {}),
          ...(it.forma || credito ? { forma: it.forma ?? "credito" } : {}),
          ...(it.banco ? { banco: it.banco } : {}),
          ...(cart && cart.id !== "principal" ? { cartaoId: cart.id } : {}),
        });
        const cat = catEscolhida ?? categorizarCom(prev.conta, d.regrasCategoria);
        const quando = data === today ? "" : ` (${formatDay(data)})`;
        const mudou = (foraDoMes || (credito && !prev.noCartao)) && Math.abs(it.valor - eraValor) > 0.005 ? `, de ${money(eraValor)}` : it.valor - eraValor > 0.005 ? `, de ${money(eraValor)} (os ${money(r2(it.valor - eraValor))} a mais contam no gasto de hoje)` : eraValor - it.valor > 0.005 ? `, de ${money(eraValor)} (os ${money(r2(eraValor - it.valor))} que sobraram voltam para o livre)` : "";
        if (prev.tipo === "Fixa") return { line: `Paga: *${prev.conta}* · ${money(it.valor)}${Math.abs(it.valor - eraValor) > 0.005 ? ` (era ${money(eraValor)})` : ""}${px}${como}${quando}${deJuros(it)}${aviso}`, undo, month, recibo: { tipo: "paga", conta: prev.conta, valor: it.valor, cat, data, como: como.replace(/^ · /, "") }, ...(perguntar ? { qualCartao: prev.id } : {}) };
        const recibo: Recibo = { tipo: "gasto", conta: prev.conta, valor: it.valor, cat, data, como: `estava previsto${eraDia !== data ? ` para ${formatDay(eraDia)}` : ""}` };
        return { line: `Anotado: *${money(it.valor)}*${px} · ${prev.conta} (${cat})${noCartao ? como : ""}${quando}${deJuros(it)}${naoAchou || (noCartao && !cartoes.length) ? aviso : ""}\nEra o gasto previsto${eraDia !== data ? ` de ${formatDay(eraDia)}` : ""}${mudou}: marquei como feito, não conta duas vezes.`, undo, month, recibo, ...(perguntar ? { qualCartao: prev.id } : {}) };
      }
      const jaEra = it.muda != null ? d.bills.find((b) => b.id === it.muda) : undefined;
      if (jaEra) {
        const fica = Boolean(jaEra.noCartao && noCartao && !pista), { undo } = mudarCompra(d, jaEra.id, { noCartao, valor: it.valor, parcelas: noCartao ? it.parcelas ?? null : null, forma: it.forma ?? (noCartao ? "credito" : undefined), ...(fica ? {} : { cartaoId: cart && cart.id !== "principal" ? cart.id : null }) });
        const feito = `Corrigi o gasto *${jaEra.conta}* de ${money(it.valor)}: foi ${noCartao ? "no cartão" : it.forma === "dinheiro" ? "em dinheiro" : `no ${it.forma ? NOME_FORMA[it.forma] : "dinheiro da conta"}`}${px}.`;
        return { feito: plain(feito), line: `${feito}${noCartao && !cartoes.length ? aviso : notaDaFatura(faturaDeOutroMes(d, { tipo: "gasto", id: jaEra.id } as Achado), [], false)}`, undo, month, ...(perguntar && !fica ? { qualCartao: jaEra.id } : {}) };
      }
      const daDivida = it.daDivida ? d.dividas?.find((x) => x.id === it.daDivida) : undefined, desce = daDivida ? desceADivida(d, daDivida, it.valor, today) : null;
      const undo = ops.addBill(d, {
        month, conta: it.descricao, tipo: "Variável", dia: parseISO(it.data).d, valor: it.valor, pago: true, noCartao, origem: source, parcelas: noCartao ? it.parcelas ?? null : null,
        ...(catEscolhida ? { categoria: catEscolhida } : {}),
        ...(it.forma || noCartao ? { forma: it.forma ?? "credito" } : {}),
        ...(it.banco ? { banco: it.banco } : {}),
        ...(cart && cart.id !== "principal" ? { cartaoId: cart.id } : {}),
        ...(it.abateu ?? desce ? { abateu: it.abateu ?? desce!.abateu } : {}),
      });
      if (desce) undo.push(...desce.undo);
      const quando = it.data === today ? "" : ` (${formatDay(it.data)})`;
      // "luz 210" com a luz já paga: fica como outro gasto, mas a pessoa sabe que ela já estava paga
      const jaPaga = !noCartao && month === cur.key ? cur.recorrentes.find((r) => r.pago && fold(r.recurring.conta).trim() === fold(it.descricao).trim()) : undefined;
      const outra = jaPaga ? `\n*${jaPaga.recurring.conta}* de ${cur.label.toLowerCase()} já estava paga (${money(jaPaga.noCartao ?? jaPaga.valor)}): anotei como outro gasto. Se foi engano, mande *desfazer*.` : "";
      const cat = catEscolhida ?? catAuto;
      const recibo: Recibo = { tipo: "gasto", conta: it.descricao, valor: it.valor, cat, data: it.data, ...(como ? { como: como.replace(/^ · /, "") } : {}), ...(noCartao && it.parcelas && it.parcelas > 1 ? { parcelas: it.parcelas } : {}) };
      const novo = undo.find((u): u is { op: "deleteBill"; id: number } => u.op === "deleteBill")?.id;
      // comprou antes do dia, com o mesmo nome e valor parecido: pode ser o previsto. Quem diz é ela
      const perto = aVir.filter((b) => diaDoGasto(b) > it.data && (b.id === it.talvezEra || ((b.aPagar || distancia(diaDoGasto(b), it.data) <= 7) && it.valor >= b.valor * 0.7 && it.valor <= b.valor * 1.5)));
      const era = it.daCompra == null && !semNome && !perguntar && perto.length ? bestMatch(it.descricao, perto, (b) => b.conta) : null;
      if (era && novo != null) {
        d.esperando = { nome: era.conta, entrada: false, em: new Date().toISOString(), era: { novo, previsto: era.id } };
        return { line: `Anotado: *${money(it.valor)}*${px} · ${it.descricao} (${cat})${como}${quando}${deJuros(it)}${aviso}${outra}\nEra o gasto de ${money(era.valor)} previsto para ${formatDay(diaDoGasto(era))}?`, feito: `Anotado: ${money(it.valor)} · ${it.descricao}`, undo, month, recibo, botoes: [{ titulo: "Era ele", texto: "era ele" }, { titulo: "É outro", texto: "é outro" }] };
      }
      const separado = novo != null ? tirarDoSeparado(d, c, novo, cat, undo) : "";
      return { line: `Anotado: *${money(it.valor)}*${px} · ${it.descricao} (${cat})${como}${quando}${deJuros(it)}${desce ? `\n${desce.linha}` : ""}${aviso}${outra}${separado}`, undo, month, recibo, ...(perguntar && novo != null ? { qualCartao: novo } : {}) };
    }
    case "pagar": {
      // "era a de janeiro": a de dezembro volta a ficar em aberto, e a de janeiro fica paga
      if (it.troca) return trocarDeMes<Step>(d, it, (x) => { const c2 = computeAll(datasetOf(d), today); return execute(x, d, c2, c2.months.find((v) => v.key === cur.key) ?? cur, source, today, clt); });
      const month = monthKeyOf(it.data), contam = mesesQueContam(c, today);
      // "paguei sim", "paguei sim 380", sem dar para saber de qual conta: "Sim" virava nome de gasto
      if (it.daCompra == null && semNomeDeConta(it.descricao, d)) {
        const abertas = [...cur.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta), ...cur.avulsas.filter((b) => !b.pago).map((b) => b.conta)];
        return { line: `Qual conta você pagou?${abertas.length ? ` Estas estão em aberto: ${abertas.slice(0, 6).join(", ")}${abertas.length > 6 ? "…" : ""}.` : ""} Mande *paguei*${it.valor != null ? ", o nome e o valor" : " e o nome"}.`, undo: [] };
      }
      // o saldo que ela mandou pode já estar sem esse dinheiro
      const marcar = (ref: string, marca: () => UndoOp[]) => marcarComOSaldo(d, today, ref, it.agora || it.diaDito || it.data !== today ? it.data : null, marca, true);
      // "sim", depois de "O mercado de R$ 250,00 foi comprado?": é essa compra, e não outra (nem a conta) com o mesmo nome
      const perguntada = it.daCompra != null ? d.bills.find((b) => b.id === it.daCompra && b.previsto && !b.pago) : undefined;
      // "paguei o oculista no crédito em 3x": a compra vai para a fatura, com as parcelas, e nada sai do saldo. Sem o valor, vale o previsto
      const fechar = (b: Bill) => (it.noCartao
        ? execute({ ...it.noCartao, valor: it.valor ?? b.valor, data: it.data, daCompra: b.id, ...(it.diaDito ? { diaDito: true as const } : {}) }, d, c, cur, source, today, clt)
        : pagarPrevisto(d, b, it, today));
      if (perguntada) return fechar(perguntada);
      // "paguei o empréstimo", com a parcela na conta "Banco Boa Vista": é ela
      const daDivida = d.dividas?.length ? contaDaDivida(d, it.descricao ?? "", month) : null;
      if (daDivida) return execute({ ...it, descricao: daDivida }, d, c, cur, source, today, clt);
      // o mês que ainda não existe é só calculado: ele entra no app se alguma coisa for paga nele (como na Agenda)
      const comOMes = (key: string): Computed => {
        if (c.months.some((v) => v.key === key) || !mesNoApp(d, key)) return c;
        const copia = structuredClone(d);
        ops.ensureMonth(copia, key);
        return computeAll(datasetOf(copia), today);
      };
      // o mês que ela disse: é a conta dele, ou nenhuma, e nunca a deste mês no lugar
      const semConta = (nome: string, key: string) => `Não achei a conta *${nome}* em aberto em ${monthName(key).toLowerCase()}, então não mudei nada.${it.valor != null ? ` Se foi outro pagamento, mande *gastei ${emReais(it.valor)} com ${nome.toLowerCase()}*.` : ""}`;
      if (it.mesCerto) c = comOMes(it.mesCerto);
      const mesDela = c.months.find((v) => v.key === (it.mesCerto ?? month));
      if (!mesDela && it.mesCerto) return semConta(it.descricao, it.mesCerto);
      let m = mesDela ?? cur;
      type Cand = { nome: string; rec?: MonthView["recorrentes"][number]; bill?: MonthView["avulsas"][number] };
      // a fatura que não fechou aceita mais uma parte, mesmo com o adiantado já cobrindo as compras
      const aberta = (b: MonthView["avulsas"][number]) => !b.pago || Boolean(b.adiantada && it.valor != null);
      const abertasDe = (mv: MonthView): Cand[] => [
        ...mv.recorrentes.filter((r) => !r.pago).map((r) => ({ nome: r.recurring.conta, rec: r })),
        ...[...mv.avulsas.filter(aberta), ...(mv.previstosNoCartao ?? [])].map((b) => ({ nome: b.conta, bill: b })),
      ];
      // logo depois da virada, "paguei a luz" é a do mês passado que venceu e ficou em aberto (a mais antiga
      // primeiro); a deste mês continua com o aviso dela. A fatura tem o caminho dela, logo abaixo.
      const cartoes = listaCartoes(d.settings);
      const falaDeFatura = /\b(fatura|faturas|cartao|cartoes|credito)\b/.test(fold(it.descricao ?? ""));
      // "fatura do Inter" é a do cartão Inter; "fatura da Claro" (e a de um cartão que não está aqui) é outra conta
      const pedida = falaDeFatura ? faturaPedida(it.descricao ?? "", cartoes) : null;
      const pedeFatura = pedida != null && !pedida.outra;
      // "paguei a fatura de novembro", "a do mês que vem": a do mês que a pessoa disse
      const mesDaFatura = !pedeFatura ? null : it.mesDito ?? (pedida.mes ? mesMaisPerto(pedida.mes, month) : /\bmes (?:que vem|passado)\b|\bproximo mes\b/.test(fold(it.descricao)) ? mesMaisProximo(fold(it.descricao), today) : null);
      if (mesDaFatura) {
        c = comOMes(mesDaFatura);
        m = c.months.find((v) => v.key === mesDaFatura) ?? m;
      }
      // "paguei o aluguel de janeiro" (dito em 30/12): a conta daquele mês, não a de agora
      // (e também quando é a deste mês, com a do mês passado em aberto; "com o salário de janeiro" é do salário)
      const noNome = it.mesCerto || it.mesDito || falaDeFatura || abertasDe(m).some((x) => fold(x.nome).trim() === fold(it.descricao).trim()) ? null : mesDito(it.descricao, today);
      const dito = it.mesDito && !it.mesCerto && !falaDeFatura ? { key: it.mesDito, nome: it.descricao } : noNome && !/\bcom\b/.test(fold(noNome.nome)) ? noNome : null;
      if (dito) {
        const cd = comOMes(dito.key), mv = cd.months.find((v) => v.key === dito.key);
        const conta = acharConta(mv, dito.nome);
        if (mv && conta?.pago && it.valor == null) return `*${conta.nome}* de ${mv.label.toLowerCase()} já estava paga.`;
        if (mv && conta && (conta.rec || !conta.pago)) return execute({ ...it, descricao: dito.nome, mesCerto: dito.key, mesDito: undefined }, d, cd, cur, source, today, clt);
        const deAgora = conta ?? acharConta(m, dito.nome);
        if (deAgora) return conta ? `*${conta.nome}* de ${mv!.label.toLowerCase()} já estava paga.` : semConta(deAgora.nome, dito.key);
      }
      const ehFatura = (x: Cand) => Boolean(x.bill?.fatura) || x.rec?.previsaoFatura != null;
      // "vou pagar tudo dia 5", dito em 1/1, e no dia 5 "paguei aluguel" (o app mesmo pede assim): é o de dezembro, um pouco antes ou depois do dia
      // também, e não o de janeiro que vence no mesmo dia. Só o valor que é o deste mês, e não o de lá, diz outra coisa
      const combinou = (x: { vence?: string } | undefined, de: number, daqui?: number, desta?: string | null) => aindaCombinada(x?.vence, it.data, desta) && !(it.valor != null && daqui != null && Math.abs(daqui - it.valor) < 0.005 && Math.abs(de - it.valor) > 0.005);
      let aDeste: string | null = null; // não é null: é a combinada, e isto é o que a resposta diz da deste mês
      // "paguei a fatura", logo depois da virada: a mesma regra das outras contas. É a do mês passado que ficou em aberto, a não ser
      // que a deste mês já tenha fechado ou vença por agora, que o valor seja o dela, ou que ela tenha adiantado ("adiantei 100")
      let doPassado = false, temADeste = false, faturaAntes: { conta: string; mes: string } | null = null;
      if (pedeFatura && !mesDaFatura && !it.mesCerto) {
        const abertasF = (mv?: MonthView) => mv?.avulsas.filter((b) => b.fatura && !b.pago && (!pedida.cartoes || pedida.cartoes.includes(b.cartaoId ?? "principal"))) ?? [], daqueles = c.months.filter((v) => v.key < m.key), antes = daqueles.find((v) => contam.has(v.key) && abertasF(v).length) ?? daqueles.at(-1);
        const deAntes = abertasF(antes), daqui = abertasF(m), ehDela = (b: MonthView["avulsas"][number]) => it.valor != null && Math.abs(aPagarDela(b) - it.valor) < 0.005;
        if (antes && deAntes.length) {
          const daVez = (b: MonthView["avulsas"][number]) => venceAgora(b.dia, m.key, it.data) || ((m.faturasExtras.find((x) => x.cartaoId === b.cartaoId) ?? m.fatura)?.fecha ?? "9") <= it.data;
          if (!it.adiantou && deAntes.some((b) => combinou(b, aPagarDela(b), daqui[0] && aPagarDela(daqui[0]), daqui[0] && venceEm(m.key, daqui[0].dia, daqui[0].vence)))) aDeste = daqui.length ? `\nA de ${soMes(m)} segue em aberto.` : "";
          if (aDeste == null && (it.adiantou || daqui.some(daVez) || (daqui.some(ehDela) && !deAntes.some(ehDela)))) faturaAntes = { conta: deAntes[0].conta, mes: soMes(antes) };
          else {
            m = antes;
            doPassado = true;
            temADeste = daqui.length > 0;
          }
        }
      }
      // o nome inteiro vale mais que o parecido: "Carro 2" não é "Carro", e com o "Carro" já pago "paguei o carro" não é o "Carro 2"
      const mesmoNome = (n: string) => fold(n).trim() === fold(it.descricao ?? "").trim();
      const achaNome = (v: MonthView, lista: Cand[]) => lista.find((x) => mesmoNome(x.nome)) ?? (it.certa || v.recorrentes.some((r) => r.pago && r.recurring.semana == null && mesmoNome(r.recurring.conta)) ? null : bestMatch(it.descricao, lista, (x) => x.nome));
      // a diarista do dia 8 e a do dia 22: a que ela disse, a que vence por agora ou a que vence primeiro
      const diaDela = (x: Cand) => x.rec?.recurring.dia ?? x.bill?.dia ?? null;
      const porNome = (v: MonthView, lista: Cand[]) => { const x = achaNome(v, lista); return !x || ehFatura(x) ? x : qualFoiPaga(lista.filter((y) => Boolean(y.rec) === Boolean(x.rec) && fold(y.nome).trim() === fold(x.nome).trim()), (y) => ({ dia: diaDela(y), valor: y.rec?.valor ?? y.bill!.valor }), v.key, it); };
      let hit = pedida?.outra
        ? bestMatch(pedida.outra, abertasDe(m).filter((x) => !ehFatura(x)), (x) => x.nome)
        : porNome(m, abertasDe(m).filter((x) => !pedida?.cartoes || ehFatura(x)));
      // "paguei a multa do aluguel 130": é um gasto, e o Aluguel continua em aberto
      if (hit && !ehFatura(hit) && cobrancaAParte(it.descricao, hit.nome)) hit = null;
      // "paguei a parcela do carro", com o Seguro e o Financiamento do carro: é o financiamento
      if (hit && it.descricao && !ehFatura(hit) && eOutraConta(it.descricao, hit.nome)) {
        const certa = contaDita(it.descricao, abertasDe(m).filter((x) => !ehFatura(x)).map((x) => ({ conta: x.nome, x })));
        if (certa && !certa.outra) hit = certa.conta.x;
      }
      // "paguei o resto do aluguel", dito no mês seguinte: o resto é de onde já saiu uma parte. Com parte paga em dois meses, pergunta
      const comParte = it.resto && !it.mesCerto && !pedeFatura && it.descricao ? c.months.flatMap((v) => {
        const x = porNome(v, abertasDe(v).filter((y) => !ehFatura(y))), b = x?.bill, r = x?.rec;
        if (!x || (b?.previsto && b.tipo === "Variável") || !(r?.jaSaiu?.valor || jaSaiuDela(d, x.nome, v.key, b ? b.id : d.recurring.find((y) => y.id === r!.recurring.id)))) return [];
        return [{ v, nome: x.nome, falta: r?.valor ?? b!.valor }];
      }) : [], certas = it.valor == null ? [] : comParte.filter((x) => Math.abs(x.falta - it.valor!) < 0.005), restos = certas.length === 1 ? certas : comParte;
      if (restos.length > 1) {
        const pagou: PagouQuanto = { conta: restos[0].nome, valor: it.valor ?? 0, data: it.data, mes: restos.at(-1)!.v.key, falta: restos.at(-1)!.falta, ja: 0, qual: "parte", restos: restos.map((x) => ({ mes: x.v.key, falta: x.falta })) };
        d.esperando = { nome: pagou.conta, entrada: false, em: new Date().toISOString(), pagou, semAnotar: true };
        return perguntaDaParte(pagou, today);
      }
      if (restos.length === 1 && restos[0].v.key !== m.key) return execute({ ...it, descricao: restos[0].nome, mesCerto: restos[0].v.key, mesDito: undefined }, d, c, cur, source, today, clt);
      // (a do mês passado, como sempre foi; a de antes dele, só de quem marca as contas: a que está em aberto há mais tempo)
      const queVenceu = (v: MonthView) => (!it.descricao ? null : pedida?.outra ? bestMatch(pedida.outra, abertasDe(v).filter((x) => !x.bill?.fatura), (x) => x.nome) : porNome(v, abertasDe(v).filter((x) => !x.bill?.fatura)));
      const deAntes = it.mesCerto || restos.length || (pedeFatura && (mesDaFatura || pedida.cartoes || m.avulsas.some((b) => b.fatura))) ? [] : c.months.filter((v) => v.key < m.key && (contam.has(v.key) || v.key === addMonths(m.key, -1)) && queVenceu(v));
      const valeAqui = hit?.rec?.valor ?? hit?.bill?.valor, daCombinada = deAntes.find((v) => { const x = queVenceu(v)!; return combinou(x.rec ?? x.bill, x.rec?.valor ?? x.bill!.valor, valeAqui, hit && venceEm(m.key, hit.rec?.recurring.dia ?? hit.bill?.dia, (hit.rec ?? hit.bill)?.vence)); }), passado = daCombinada ?? deAntes[0];
      const vencida = passado ? queVenceu(passado) : null;
      // a deste mês que vence por agora (ou já venceu) é a que a pessoa acabou de pagar: o próprio aviso pede "paguei
      // internet" no dia. Antes ia sempre para a mais antiga, e quem esquecia uma ficava um mês atrasado para sempre (26/12)
      // (a de toda semana, com o valor de uma vez, é a deste mês desde o primeiro dia em que ela cai)
      const semanal = hit?.rec?.recurring.semana != null ? hit.rec : null;
      const daVez = Boolean(hit && (semanal && (it.valor != null || it.semanas) ? (datasNoMes(semanal.recurring.semana!, m.key, semanal.recurring.inicio)[0] ?? "9") <= addDays(it.data, 3) : venceAgora(hit.rec?.recurring.dia ?? hit.bill?.dia, m.key, it.data)));
      if (passado && vencida && (!hit || (fold(vencida.nome) === fold(hit.nome) && (daCombinada || !daVez)))) {
        if (daCombinada) aDeste = hit ? `\nA de ${soMes(m)} segue em aberto.` : "";
        temADeste = Boolean(hit);
        m = passado;
        hit = vencida;
        doPassado = true;
      }
      // "já paguei o gás", mandado duas vezes: a segunda dava baixa na de janeiro. Se o app acabou de marcar a que passou, e não pediu para mandar de
      // novo, ele diz qual já está paga, e como marcar a deste mês (a de toda semana, com o valor de uma vez: "de janeiro" seria o mês inteiro)
      if (hit?.rec && !passado && !it.mesCerto && !it.certa && !it.adiantou && m.key === monthKeyOf(today)) {
        const antes = c.months.find((v) => v.key === addMonths(m.key, -1)), ela = antes?.recorrentes.find((r) => r.recurring.id === hit!.rec!.recurring.id && r.pago), dito = `Paga: *${hit.nome}* de ${antes?.label.toLowerCase()}`;
        const marcou = ela && d.conversa.findLast((x) => x.de === "banqueiro" && x.texto.includes(dito) && Date.now() - Date.parse(x.at) < 12 * 3600_000);
        // (ela tinha dito o mês, "paguei o aluguel de dezembro": então "paguei aluguel", depois, é o deste, e não a mesma frase de novo)
        const dela = marcou && d.conversa[d.conversa.indexOf(marcou) - 1], disseOMes = dela?.de === "voce" && new RegExp(`\\b(?:${fold(soMes(antes!))}|mes passado)\\b`).test(fold(dela.texto));
        if (marcou && !disseOMes && !marcou.texto.slice(marcou.texto.indexOf(dito)).split("\n\n")[0].match(/mande de novo|era a de /) && (it.valor == null || Math.abs(it.valor - ela.valor) < 0.005)) return `*${hit.nome}* de ${soMes(antes!)} já está paga. Se foi a de ${soMes(m)}, mande *paguei ${hit.nome.toLowerCase()} ${hit.rec.recurring.semana != null ? emReais(hit.rec.recurring.valor) : `de ${soMes(m)}`}*.`;
      }
      // "paguei oculista 360" em 28/12, com o oculista previsto para 8/1: é ele, e não outro gasto
      if (!hit && !it.mesCerto && !falaDeFatura && it.descricao) {
        const prox = c.months.find((v) => v.key === addMonths(month, 1)), previsto = prox && porNome(prox, abertasDe(prox).filter((x) => x.bill?.previsto && x.bill.tipo === "Variável" && !x.bill.noCartao)), b = previsto && d.bills.find((y) => y.id === previsto.bill!.id);
        if (b && (b.aPagar || it.valor != null) && fechaOPrevisto(it, b) !== "outro") { m = prox!; hit = previsto!; }
      }
      // "paguei o aluguel do carro 500" não é o Aluguel de casa (antes marcava ele como pago)
      const valeHit = hit?.rec?.valor ?? hit?.bill?.valor ?? 0;
      // com um valor bem diferente do cadastrado, qualquer nome a mais já é motivo para perguntar ("o aluguel da maquininha 60")
      const cadaVez = hit?.rec?.recurring.semana != null ? valorNoMes(hit.rec.recurring, m.key) : null;
      const longe = it.valor != null && [valeHit, cadaVez ?? valeHit].every((x) => Math.abs(x - it.valor!) > x * 0.3);
      if (hit && !ehFatura(hit) && eOutraConta(cadaVez == null ? it.descricao : it.descricao.replace(/^(?:\d+|uma|duas|tr[eê]s|quatro|cinco)\s+(?:semanas?|vezes|di[aá]rias?)\s+d[aeo]s?\s+/i, ""), hit.nome, longe ? undefined : "dono")) {
        const vale = valeHit, dito = nomeDito(it.descricao), ela = hit.nome.toLowerCase(), noMes = it.mesCerto ? ` de ${soMes(m)}` : "";
        if (it.valor == null) return `*${capitalize(dito)}* é a sua conta *${hit.nome}* (${money(vale)}) ou é outra? Se é outra, me diga quanto foi, por exemplo: *gastei 50 com ${dito}*.\n\nPara confirmar, responda *paguei ${ela}${noMes}* (É essa conta) ou *deixa como está* (É outra).`;
        if (Math.abs(vale - it.valor) > 0.005) return perguntaQualConta(dito, { nome: hit.nome, valor: vale }, it.parte ? `paguei uma parte de ${ela}${noMes}, ${emReais(it.valor)}` : `paguei ${ela} ${emReais(it.valor)}${noMes}`, { frase: `gastei ${emReais(it.valor)} com ${dito}`, titulo: "Foi outro gasto" });
      }
      // "paguei a faxina", sem o valor: uma semana (ou as que ela disse), e não o mês inteiro
      if (hit && cadaVez != null && it.semanas && it.valor == null && valeHit > 0.004) return execute({ ...it, descricao: hit.nome, valor: Math.min(r2(it.semanas * cadaVez), valeHit), semanas: undefined }, d, c, cur, source, today, clt);
      // o que ela ia comprar não vence, e não se repete todo mês
      const soPrevisto = Boolean(hit?.bill?.previsto && hit.bill.tipo === "Variável");
      // ("Luz de dezembro", que ela passou para janeiro: o nome já diz o mês)
      const deQuando = noModoTeste() && hit?.bill && / de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/.test(fold(hit.bill.conta)) ? "" : doPassado && soPrevisto ? `, de ${formatDay(diaDoGasto(hit!.bill!))}` : doPassado ? ` de ${m.label.toLowerCase()}${aDeste != null ? "" : " (estava vencida)"}` : it.mesCerto && !(it.certa && m.key === monthKeyOf(today)) ? ` de ${m.label.toLowerCase()}` : "";
      // (com duas diaristas, a resposta diz de que dia é esta, e a que venceu antes e segue em aberto)
      const irmas = hit?.rec && hit.rec.previsaoFatura == null ? m.recorrentes.filter((r) => r.recurring.id !== hit!.rec!.recurring.id && fold(r.recurring.conta).trim() === fold(hit!.nome).trim()).map((r) => ({ id: r.recurring.id, dia: r.recurring.dia ?? null, pago: r.pago, valor: r.valor }))
        : hit?.bill && !hit.bill.fatura && hit.bill.tipo === "Fixa" ? m.avulsas.filter((b) => b.id !== hit!.bill!.id && !b.fatura && b.tipo === "Fixa" && b.previsto && !b.parteDe && fold(b.conta).trim() === fold(hit!.nome).trim()).map((b) => ({ id: b.id, dia: b.dia, pago: b.pago, valor: b.valor })) : [];
      const noDia = irmas.length && diaDela(hit!) ? ` (dia ${diaDela(hit!)})` : "";
      const deAgora = irmas.length && it.daDia == null && !it.diaDito && !it.certa && !it.adiantou && !it.resto && !it.parte ? irmas.filter((r) => r.pago && r.dia && (it.valor == null || Math.abs(r.valor - it.valor) < 0.005 && Math.abs(valeHit - it.valor) < 0.005) && d.actions.some((a) => !a.undone && Date.now() - Date.parse(a.createdAt) < 12 * 3600_000 && a.undo?.some((u) => (hit!.rec ? u.op === "setRecurringPaid" && u.recurringId === r.id && u.month === m.key : u.op === "restoreBill" && u.row.id === r.id)))).at(-1) : undefined;
      if (deAgora) { const n = hit!.nome.toLowerCase(), mes = m.key === monthKeyOf(today) ? "" : ` de ${soMes(m)}`; return `*${hit!.nome}* do dia ${deAgora.dia}${mes} já está paga. Se agora foi a do dia ${diaDela(hit!)}, mande *paguei ${comArtigo(n)} do dia ${diaDela(hit!)}${mes}*.`; }
      const atrasada = noDia ? irmas.filter((r) => !r.pago && r.dia != null && r.dia < diaDela(hit!)!).map((r) => `\nA do dia ${r.dia} segue em aberto.`).join("") : "";
      const seEraADeAgora = `\nSe era a de ${soMes(cur)}, mande *${fraseDaTroca(cur.key)}*.`;
      const seEraEsta = doPassado && soPrevisto ? "" : aDeste ?? (doPassado
        ? temADeste ? seEraADeAgora : ""
        : passado && vencida && hit && daVez && fold(vencida.nome) === fold(hit.nome)
          ? `\nA de ${soMes(passado)} também está em aberto. Já pagou? Mande: *paguei ${fold(hit.nome).toLowerCase()} de ${soMes(passado)}*.`
          : "");
      // "paguei a fatura", "paguei 300 do cartão": é a fatura do cartão que vence no mês (a linha dela é calculada,
      // então o pago vai para faturasPagas; uma conta nova com o valor contaria a fatura duas vezes)
      const doCartaoDito = (b: { cartaoId?: string | null }) => !pedida?.cartoes || pedida.cartoes.includes(b.cartaoId ?? "principal");
      const faturas = m.avulsas.filter((b) => b.fatura && doCartaoDito(b));
      // a conta fixa "Cartão de crédito" é só a previsão da fatura: com a fatura de verdade em aberto, quem paga é ela
      // (marcar a previsão deixaria a fatura a pagar e o mês contaria as duas)
      const previsao = hit?.rec?.previsaoFatura != null ? hit.rec : null;
      const daPrevisao = previsao ? new Set(faturasDaPrevisao(datasetOf(d), previsao.recurring.id, m.key)) : null;
      let daProxima = false;
      // o cartão dito não tem fatura neste mês, mas já tem compras na do mês que vem: é adiantamento dela (antes virava uma
      // conta nova, e a fatura continuava inteira para pagar em janeiro: o mesmo dinheiro contava duas vezes)
      let seguinte: MonthView | undefined;
      if (!faturas.length && pedeFatura && !mesDaFatura && !hit) {
        const chaveSeg = addMonths(m.key, 1);
        if (!c.months.some((v) => v.key === chaveSeg) && mesNoApp(d, chaveSeg)) {
          // só para olhar: o mês novo só fica no app se o adiantamento entrar nele
          const copia = structuredClone(d);
          ops.ensureMonth(copia, chaveSeg);
          seguinte = computeAll(datasetOf(copia), today).months.find((v) => v.key === chaveSeg);
        } else seguinte = c.months.find((v) => v.key === chaveSeg);
      }
      const adiantada = seguinte?.avulsas.filter((b) => b.fatura && aberta(b) && doCartaoDito(b)) ?? [];
      if (seguinte && it.valor == null && adiantada.length) {
        const f = adiantada[0];
        return `A *${f.conta}* que está em aberto é a de ${seguinte.label.toLowerCase()}: por enquanto, *${money(r2(f.valor - (f.pagoParcial ?? 0)))}*. Para adiantar uma parte, mande, por exemplo: *adiantei 100 da ${fold(f.conta)}*.`;
      }
      if (seguinte && it.valor != null && adiantada.length === 1 && ((it.adiantou && noModoTeste()) || it.valor <= r2(adiantada[0].valor - (adiantada[0].pagoParcial ?? 0)) + 0.005)) {
        const f = adiantada[0];
        if (!d.months.some((x) => x.key === seguinte!.key)) ops.ensureMonth(d, seguinte.key);
        const chave = chaveFaturaPaga(seguinte.key, f.cartaoId ?? "principal");
        const jaPago = r2((d.faturasParciais?.[chave] ?? 0) + it.valor);
        const undo = ops.setFaturaParcial(d, chave, jaPago);
        const resta = r2(f.valor - jaPago);
        const recibo: Recibo = { tipo: "paga", conta: f.conta, valor: it.valor, cat: "Fatura do cartão", data: it.data, como: "adiantado" };
        return { line: `Pago: *${money(it.valor)}* da *${f.conta}* de ${seguinte.label.toLowerCase()}, adiantado. ${resta > 0.004 ? `Faltam *${money(resta)}*` : "Por enquanto não falta nada"}; o que você comprar até ela fechar entra a pagar.`, undo, month: seguinte.key, recibo: reciboDoMes(recibo, seguinte.key, today) };
      }
      if (faturas.length && (daPrevisao ? daPrevisao.size > 0 : pedeFatura && !/\b(fatura|cartao|credito)\b/.test(fold(hit?.rec ? hit.nome : "")))) {
        const falta = (b: MonthView["avulsas"][number]) => aPagarDela(b);
        const abertasF = faturas.filter((b) => aberta(b) && (!daPrevisao || daPrevisao.has(chaveFaturaPaga(m.key, b.cartaoId ?? "principal"))));
        // a deste mês já foi paga: um valor menor que a próxima é adiantamento dela ("adiantei 34 da fatura"); a próxima
        // inteira, só depois que ela fecha (antes disso, "paguei a fatura de 650" é a deste mês mandada de novo)
        const prox = !abertasF.length && !mesDaFatura ? c.months.find((v) => v.key === addMonths(m.key, 1)) : undefined;
        const fechou = (key: string, cartaoId: string) => {
          const cart = cartoes.find((x) => x.id === cartaoId);
          if (!cart) return false;
          const pf = parseISO(cart.vencimento > cart.fechamento ? key : addMonths(key, -1));
          return today >= isoDate(pf.y, pf.m, Math.min(cart.fechamento, daysInMonth(pf.y, pf.m)));
        };
        const abertasP = prox
          ? prox.avulsas.filter((b) => b.fatura && !b.pago && doCartaoDito(b) && (fechou(prox.key, b.cartaoId ?? "principal") || (it.valor != null && it.valor < falta(b) - 0.005)))
          : [];
        if (!abertasF.length && !abertasP.length) {
          const aberta = prox?.avulsas.some((b) => b.fatura && !b.pago && doCartaoDito(b));
          return `A *${faturas[0].conta}* de ${m.label.toLowerCase()} já estava paga.${aberta ? `\nA de ${prox!.label.toLowerCase()} ainda não fechou. Para adiantar uma parte dela, mande, por exemplo: *adiantei 100 da fatura*.` : ""}`;
        }
        const lista = abertasF.length ? abertasF : abertasP;
        if (!abertasF.length && prox) {
          m = prox;
          daProxima = true;
        }
        // mais de uma em aberto e a pessoa não disse o cartão: a do valor exato, ou a única que já fechou; senão,
        // pergunta (antes ia na primeira e a outra ficava a pagar)
        const noValor = it.valor != null ? lista.filter((b) => Math.abs(falta(b) - it.valor!) < 0.005) : [];
        const fechadas = lista.filter((b) => fechou(m.key, b.cartaoId ?? "principal"));
        const f = lista.length === 1 ? lista[0] : noValor.length === 1 ? noValor[0] : it.valor == null && fechadas.length === 1 ? fechadas[0] : null;
        if (!f) {
          const nomes = lista.map((b) => `*${b.conta}* (${falta(b) < b.valor - 0.005 ? "faltam " : ""}${money(falta(b))})`);
          const exemplo = fold(lista[0].conta).replace(/^fatura( do cartao)? /, "");
          return `Há ${lista.length} faturas em aberto em ${m.label.toLowerCase()}: ${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}. Qual você pagou? Mande com o nome do cartão, por exemplo: *paguei ${it.valor != null ? `${String(it.valor).replace(".", ",")} da` : "a"} fatura do ${exemplo}${mesDaFatura ? ` de ${soMes(m)}` : ""}*.`;
        }
        hit = { nome: f.conta, bill: f };
      }
      // (a de dezembro ela acabou de marcar: "paguei internet" de novo, ou "a de janeiro", pode ser a troca)
      const asDuas = hit && !passado ? pagouAsDuas(d, it, { nome: hit.nome, valor: hit.rec?.valor ?? hit.bill!.valor, fatura: Boolean(hit.bill?.fatura) }, m.key) : null;
      if (asDuas) return asDuas;
      if (hit?.bill?.fatura) {
        const f = hit.bill;
        const chave = chaveFaturaPaga(m.key, f.cartaoId ?? "principal");
        const jaPago = f.pagoParcial ?? 0;
        // pagou o total com o que ia comprar junto (ou a fatura só tinha isso): foi comprado
        const naoConfirmou = f.porVir ? d.bills.filter((b) => aindaVem(b) && cartaoDaCompra(b, cartoes) === (f.cartaoId ?? "principal") && (faturasDoCartao([b], cartoes.find((x) => x.id === (f.cartaoId ?? "principal"))!).has(m.key))) : [];
        const comprou = naoConfirmou.length > 0 && (it.valor != null ? Math.abs(it.valor - r2(f.valor - jaPago)) < 0.005 : f.porVir! >= r2(f.valor - jaPago) - 0.005);
        const confirma = comprou ? naoConfirmou.flatMap((b) => ops.updateBill(d, b.id, { pago: true })) : [];
        const fora = comprou ? [] : naoConfirmou;
        const falta = comprou ? r2(f.valor - jaPago) : aPagarDela(f);
        const semEles = fora.length ? `\nFora dela: ${fora.map((b) => `*${b.conta}* (${money((faturasDoCartao([b], cartoes.find((x) => x.id === (f.cartaoId ?? "principal"))!).get(m.key) ?? []).reduce((s, i) => s + i.valor, 0))})`).join(", ")}, que você ainda não confirmou. Se comprou, mande *paguei ${fora[0].conta.toLowerCase()}*.` : "";
        // antes de fechar, um valor é sempre adiantamento: a previsão continua, e a compra nova entra a pagar (30/12: 53,20 davam por paga
        // a fatura de janeiro inteira, e a previsão de 346,80 sumia)
        const naoFechou = ((m.faturasExtras.find((x) => x.cartaoId === f.cartaoId) ?? m.fatura)?.fecha ?? "") > today;
        // (por ora só na conta de mentira, junto com `teste` em finance.ts)
        if (noModoTeste() && it.valor != null && it.valor > 0.004 && naoFechou && !comprou && it.valor >= falta - 0.005) {
          const undo = ops.setFaturaParcial(d, chave, r2((d.faturasParciais?.[chave] ?? 0) + it.valor)), depois = computeAll(datasetOf(d), today).months.find((v) => v.key === m.key);
          const previsto = depois?.recorrentes.find((r) => !r.pago && r.previsaoFatura != null && ["*", f.cartaoId ?? "principal"].includes(cartaoDaPrevisao(r.recurring.conta, cartoes) ?? ""));
          const recibo: Recibo = { tipo: "paga", conta: f.conta, valor: it.valor, cat: "Fatura do cartão", data: it.data, como: "adiantado" };
          return { line: `Pago: *${money(it.valor)}* da *${f.conta}* de ${m.label.toLowerCase()}, adiantado. ${previsto ? `Faltam *${money(previsto.valor)}* do previsto (${money(previsto.previsaoFatura!)})` : "Por enquanto não falta nada; o que você comprar até ela fechar entra a pagar"}.${semEles}`, undo, month: m.key, recibo: reciboDoMes(recibo, m.key, today) };
        }
        // pagou uma parte ("paguei 300 da fatura", "adiantei 34"): o resto continua a pagar, com o aviso dele
        if (it.valor != null && it.valor > 0.004 && it.valor < falta - 0.005) {
          const undo = ops.setFaturaParcial(d, chave, r2(jaPago + it.valor));
          const resta = r2(falta - it.valor);
          const recibo: Recibo = { tipo: "paga", conta: f.conta, valor: it.valor, cat: "Fatura do cartão", data: it.data, como: `parte · faltam ${money(resta)}` };
          return { line: `Pago: *${money(it.valor)}* da *${f.conta}* de ${m.label.toLowerCase()}. Faltam *${money(resta)}* (de ${money(r2(falta + jaPago))}).`, undo, month: m.key, recibo: reciboDoMes(recibo, m.key, today) };
        }
        const marcou = marcar(`fatura:${chave}`, () => ops.setFaturaPaga(d, chave, true)), undo = [...confirma, ...marcou.undo];
        const dif = it.valor != null && Math.abs(it.valor - falta) > 0.005
          ? `\nNo app, ${jaPago ? `faltavam ${money(falta)} da fatura` : `a fatura é ${money(r2(falta + jaPago))}`} (as compras anotadas no cartão). Se faltou alguma, anote, por exemplo: *farmácia 40 no cartão*.`
          : "";
        const recibo: Recibo = { tipo: "paga", conta: f.conta, valor: falta, cat: "Fatura do cartão", data: it.data };
        return { line: `Paga: *${f.conta}*${doPassado ? ` de ${m.label.toLowerCase()}${aDeste != null ? "" : " (estava vencida)"}` : daProxima || (mesDaFatura && m.key !== monthKeyOf(today)) ? ` de ${m.label.toLowerCase()}` : ""} · ${money(falta)}${jaPago ? ` (o resto; ${money(jaPago)} já tinham sido pagos)` : ""}${dif}${semEles}${aDeste != null ? aDeste : temADeste ? seEraADeAgora : faturaAntes && !it.adiantou ? `\nA de ${faturaAntes.mes} também está em aberto. Já pagou? Mande: *paguei ${fold(faturaAntes.conta)} de ${faturaAntes.mes}*.` : ""}`, tirei: marcou.tirei, ficou: marcou.ficou, ...(semEles ? { feito: `Paga: ${f.conta} · ${money(falta)}` } : {}), undo, month: m.key, recibo: reciboDoMes(recibo, m.key, today), ...(temADeste && aDeste == null ? { botoes: [botaoDaTroca(cur.key)] } : {}) };
      }
      // "paguei a luz", e a de dezembro ela passou para janeiro: é essa, e não um gasto novo (ficava em aberto, e contava duas vezes)
      const adiada = !hit && noModoTeste() && m.key === monthKeyOf(today) && !it.noCartao ? adiadaDaqui(d, it.descricao, it.valor, m.key) : null;
      if (adiada) return execute({ ...it, descricao: adiada.conta, mesCerto: adiada.month }, d, c, cur, source, today, clt);
      // "já paguei só 40" da natação de 80: a parte fica paga, com o nome dela, e a conta continua em aberto com o resto
      const daFixa = hit?.rec && d.recurring.find((r) => r.id === hit!.rec!.recurring.id), partes = !hit || soPrevisto ? [] : cadaVez != null ? pagasNaSemana(d.bills, hit.rec!.recurring.id, m.key).filter((b) => b.pago) : partesDela(d, hit.nome, m.key, hit.rec ? daFixa : hit.bill!.id), ja = r2(partes.reduce((s, b) => s + b.valor, 0));
      // a pergunta desta conta, se estava no ar, acaba aqui: o que vier agora marca, ou pergunta de novo
      if (d.esperando?.pagou?.mes === m.key && fold(d.esperando.pagou.conta) === fold(hit?.nome ?? it.descricao).trim()) {
        const noCartao = d.esperando.pagou.noCartao;
        delete d.esperando;
        // "paguei 100 da luz no crédito" e, na pergunta, "só uma parte": a parte também foi no crédito
        if (noCartao && it.certa && !it.forma && !it.noCartao) return execute({ ...it, noCartao }, d, c, cur, source, today, clt);
      }
      // a conta do mês paga no crédito vira compra na fatura, e o saldo não mexe. (Já estava separada do livre: não é gasto de hoje)
      const noCredito = (valor: number) => {
        const r = execute({ ...it.noCartao!, valor, descricao: hit!.nome, data: it.data, daCompra: 0, ...(daFixa?.categoria ? { categoria: daFixa.categoria, mesmoGrupo: true as const } : {}) }, d, c, cur, source, today, clt) as Step;
        const compra = d.bills.find((b) => b.id === r.undo.find((u) => u.op === "deleteBill")?.id)!, i = r.line.indexOf(` · ${hit!.nome} (`), cat = ` · ${hit!.nome} (${r.recibo?.cat ?? ""})`;
        compra.previsto = true;
        return { ...r, compra, como: r.line.slice(`Anotado: *${money(valor)}*`.length, i) + r.line.slice(i + cat.length) };
      };
      // "foi só uma parte": a conta que ficou paga por R$ 90,00 volta a ficar com o resto em aberto, e os 90 não somam de novo
      if (it.volta && it.valor != null) {
        const rec = m.recorrentes.find((r) => mesmoNome(r.recurring.conta) && (r.pago ? Math.abs(r.valor - it.valor!) < 0.005 && !partesDela(d, r.recurring.conta, m.key, d.recurring.find((x) => x.id === r.recurring.id)).length : r.recurring.semana != null));
        const bill = rec ? undefined : m.avulsas.findLast((b) => b.pago && !b.fatura && !b.daSemana && mesmoNome(b.conta) && Math.abs(b.valor - it.valor!) < 0.005 && !partesDela(d, b.conta, m.key, b.id).length);
        const inteira = rec?.jaSaiu, volta = rec || bill ? voltaAParte(d, rec ? { rec: rec.recurring } : { bill: bill! }, m.key, it.valor, rec?.cat ?? bill!.cat, source) : null;
        if (volta) {
          const novo = noModoTeste() && rec?.recurring.semana == null ? d.bills.find((b) => volta.undo.some((u) => u.op === "deleteBill" && u.id === b.id)) : undefined;
          if (novo) novo.parteDe = rec ? `rec:${rec.recurring.id}:${m.key}` : `bill:${bill!.id}`;
          const agora = computeAll(datasetOf(d), today).months.find((v) => v.key === m.key)!, nome = rec?.recurring.conta ?? bill!.conta;
          const falta = rec ? agora.recorrentes.find((r) => r.recurring.id === rec.recurring.id)?.valor ?? volta.resta : volta.resta, saiu = inteira && !rec?.pago ? inteira.valor : r2((inteira?.valor ?? 0) + it.valor);
          return { line: `Pago: *${money(it.valor)}* de *${nome}*${m.key !== monthKeyOf(today) ? ` de ${soMes(m)}` : ""}. Faltam *${money(falta)}* (de ${money(r2(falta + saiu))}).`, undo: volta.undo, month: m.key };
        }
      }
      if (it.certa && !hit) {
        const paga = m.recorrentes.find((r) => r.pago && mesmoNome(r.recurring.conta)) ?? m.avulsas.findLast((b) => b.pago && !b.fatura && mesmoNome(b.conta)), nome = paga && ("recurring" in paga ? paga.recurring.conta : paga.conta), fixa = paga && "recurring" in paga ? d.recurring.find((r) => r.id === paga.recurring.id) : undefined;
        if (!paga) return semConta(it.descricao, m.key);
        const ultima = d.actions.findLast((a) => !a.undone && a.undo)?.undo?.some((u) => (fixa ? u.op === "setRecurringPaid" && u.recurringId === fixa.id && u.month === m.key : u.op === "restoreBill" && "conta" in paga && u.row.id === paga.id));
        return jaMarcado(it, nome!, m.key, today, { paga: r2(paga.valor + partesDela(d, nome!, m.key, fixa ?? ("conta" in paga ? paga.id : undefined)).reduce((s, b) => s + b.valor, 0)) }, Boolean(ultima));
      }
      // a luz de 180 que veio 150 é a conta que varia, e segue paga por 150; com o "só", ou a parcela de uma dívida, pergunta como as outras
      const varia = Boolean(hit && hit.rec?.recurring.semana == null && hit.rec?.previsaoFatura == null && !(daFixa && d.dividas?.some((x) => contaDaParcela(d, x, m.key)?.id === daFixa.id)) && contaQueVaria(hit.nome, m.key, daFixa, d.bills));
      // o valor é sempre o mesmo: um pouco menos é o preço deste mês, e não uma pergunta. A parcela e a dívida continuam perguntando
      const fixa = Boolean(hit && !varia && !it.noCartao && !EH_PARCELA.test(fold(hit.nome)) && (hit.bill ? !hit.bill.fatura : hit.rec!.recurring.parcelas == null && hit.rec!.previsaoFatura == null && !(daFixa && d.dividas?.some((x) => contaDaParcela(d, x, m.key)?.id === daFixa.id))));
      const semanas: Semanas | null = cadaVez != null ? { cada: cadaVez, abertas: hit!.rec!.vezes ?? 0, falta: hit!.rec!.jaSaiu?.falta ?? 0, aberto: valeHit, ja } : null;
      // "esse mês foi 85": é o valor dela, se não for menos da metade ("o aluguel, 500 esse mês" pode ser só o que saiu)
      const sinal = { ...it, parte: it.parte !== "valor" ? it.parte : it.valor! >= (semanas ? semanas.cada : valeHit) * 0.5 - 0.004 ? false : undefined };
      const comoFecha = soPrevisto ? fechaOPrevisto(it, d.bills.find((b) => b.id === hit!.bill!.id)!) : "fecha";
      let foi: ReturnType<typeof oQueFoi> | ReturnType<typeof semanaPaga> | { pergunta: "dois" } | null = !hit || it.valor == null || hit.bill?.noCartao ? null
        : soPrevisto ? (sinal.parte === true && it.valor < valeHit - 0.004 ? { parte: true } : comoFecha === "pergunta" ? { pergunta: "parte" } : { paga: it.valor }) : semanas ? semanaPaga(sinal, it.valor, semanas) : oQueFoi(sinal, it.valor, valeHit, partes.map((b) => b.valor), varia, fixa);
      // o aluguel de 1.200 que ela já pagou por 1.100 no mês passado: é o preço de novo, e não uma pergunta
      if (foi && "pergunta" in foi && foi.pergunta === "parte" && daFixa && !semanas && !soPrevisto && hit!.rec!.previsaoFatura == null && jaFoiEsseValor(d, daFixa, m.key, it.valor!)) { foi = { paga: it.valor! }; sinal.parte = false; }
      let antes: number | null = null;
      if (hit && foi && !soPrevisto) {
        // o botão tocado duas vezes, ou uma parte marcada entre a pergunta e o toque: não marca de novo, e na dúvida pergunta
        const depois = it.volta ? partes : it.certa ? partes.filter((b) => b.createdAt >= it.certa!.desde) : [], mesma = depois.find((b) => Math.abs(b.valor - it.valor!) < 0.005);
        // a semana mandada duas vezes seguidas: a segunda pode ser só o mesmo recado
        const recado = semanas && !it.certa && !it.mais && !it.resto && "vezes" in foi ? partes.find((b) => Math.abs(b.valor - it.valor!) < 0.005 && (b.dia == null || b.dia === parseISO(it.data).d) && Date.now() - Date.parse(b.createdAt) < 3 * 60_000) : undefined;
        if (recado) return `Já marquei esses *${money(recado.valor)}* de *${hit.nome}* agora há pouco, então não marquei de novo. Se foi outra vez, mande *paguei mais ${emReais(recado.valor)} de ${hit.nome.toLowerCase()}*.`;
        if (mesma) return jaMarcado(it, hit.nome, m.key, today, { parte: mesma.valor, falta: valeHit }, Boolean(d.actions.findLast((a) => !a.undone && a.undo)?.undo?.some((u) => u.op === "deleteBill" && u.id === mesma.id)));
        if (depois.length && (it.parte === true || it.resto) && Math.abs(it.valor! - valeHit) > 0.005) foi = { pergunta: it.valor! < valeHit ? "mais" : "total" };
        // "paguei mais 700 do aluguel", com a pergunta dos 500 sem resposta: os 500 também foram?
        else if ((!it.certa || (it.mais && it.parte == null)) && it.valor! < valeHit - 0.004) {
          const p = ficouSemResposta(d, hit.nome, m.key, today);
          if (p != null && (it.mais || Math.abs(p + it.valor! - valeHit) < 0.005)) { antes = p; foi = { pergunta: "dois" }; }
        }
      }
      if (hit && foi && !("paga" in foi)) {
        // a conta "Cartão de crédito" é só a previsão: com o valor da fatura dito, "paguei 300 da fatura" marca a parte
        if (hit.rec?.previsaoFatura != null) return `*${hit.nome}* aqui é só a previsão da fatura (${money(valeHit)}). Ainda não mudei nada. Quanto veio a fatura? Mande, por exemplo, *fatura de ${soMes(m)} ${emReais(valeHit)}*, e depois *paguei ${emReais(it.valor!)} da fatura*.`;
      }
      if (hit && foi && "pergunta" in foi) {
        const pagou: PagouQuanto = { conta: hit.nome, valor: it.valor!, data: it.data, mes: m.key, ...(semanas && (foi.pergunta === "parte" || foi.pergunta === "dois") ? { falta: semanas.cada, ja: 0, semana: true as const } : { falta: valeHit, ja }), qual: foi.pergunta, ...(antes != null ? { antes } : {}), ...(it.noCartao ? { noCartao: it.noCartao } : {}) };
        d.esperando = { nome: hit.nome, entrada: false, em: new Date().toISOString(), pagou, semAnotar: true };
        return perguntaDaParte(pagou, today);
      }
      // o que sai agora para fechar a conta: "paguei 1.200 do aluguel", com 500 já pagos, são os 700 que faltavam
      const eraDela = foi && "era" in foi ? foi.era : undefined, porMenos = eraDela && hit ? { porMenos: foiSoUmaParte(hit.nome, m.key, it.valor!) } : {}, aquiEra = eraDela ? ` (aqui era ${money(eraDela)})` : "";
      const daTroca = seEraEsta === seEraADeAgora ? { botoes: [...(porMenos.porMenos ? [porMenos.porMenos] : []), botaoDaTroca(cur.key)] } : {};
      // "paguei a faxina 100", que é de toda semana: sai uma vez, e as outras do mês continuam em aberto
      if (hit?.rec && semanas && foi && "vezes" in foi) {
        const resta = r2(semanas.cada * (semanas.abertas - foi.vezes) + semanas.falta + foi.falta), cat = hit.rec.cat;
        const daSemana = { rec: hit.rec.recurring.id, vezes: foi.vezes, ...(foi.falta ? { falta: foi.falta } : {}) }, credito = it.noCartao && monthKeyOf(it.data) === m.key ? noCredito(it.valor!) : null;
        if (credito) Object.assign(credito.compra, { tipo: "Fixa", daSemana });
        const undo = credito?.undo ?? ops.addBill(d, { month: m.key, conta: hit.nome, valor: it.valor!, dia: monthKeyOf(it.data) === m.key ? parseISO(it.data).d : null, pago: true, tipo: "Fixa", origem: source, previsto: true, categoria: cat, daSemana });
        const recibo: Recibo = { tipo: "paga", conta: hit.nome, valor: it.valor!, cat, data: it.data, como: `${eraDela ? `aqui era ${money(eraDela)} · ` : ""}faltam ${money(resta)}` };
        return { line: `Pago: *${money(it.valor!)}* de *${hit.nome}*${m.key !== monthKeyOf(today) ? ` de ${soMes(m)}` : ""}${aquiEra}${credito ? " · no cartão" : ""}. Faltam *${money(resta)}* (de ${money(r2(resta + ja + it.valor!))}).`, undo, month: m.key, recibo: reciboDoMes(recibo, m.key, today), ...porMenos, ...(credito?.qualCartao != null ? { qualCartao: credito.qualCartao } : {}) };
      }
      const pagando = foi && "paga" in foi ? foi.paga : it.valor, jaSairam = ja ? ` (o resto; ${money(ja)} já tinham saído)` : "";
      if (hit && foi && "parte" in foi) {
        const rec = daFixa, cat = hit.rec?.cat ?? hit.bill!.cat, resta = r2(valeHit - it.valor!);
        const undo: UndoOp[] = rec ? [{ op: "restoreRecurring", row: { ...rec, ...(rec.valoresMes ? { valoresMes: { ...rec.valoresMes } } : {}) } }] : ops.updateBill(d, hit.bill!.id, { valor: resta });
        if (rec) rec.valoresMes = { ...rec.valoresMes, [m.key]: resta };
        // a parte da conta prevista paga no crédito é uma compra na fatura, com as parcelas; o resto continua em aberto
        const compra = it.noCartao ? noCredito(it.valor!) : null;
        undo.push(...(compra?.undo ?? ops.addBill(d, { month: m.key, conta: hit.nome, valor: it.valor!, dia: monthKeyOf(it.data) === m.key ? parseISO(it.data).d : hit.rec?.recurring.dia ?? hit.bill?.dia ?? null, pago: true, tipo: hit.bill?.tipo ?? "Fixa", origem: source, previsto: true, categoria: cat, ...(noModoTeste() ? { parteDe: rec ? `rec:${rec.id}:${m.key}` : `bill:${hit.bill!.id}` } : {}) })));
        const parte = undo.find((u) => u.op === "deleteBill")?.id;
        if (!compra) parteSaiu(d, parte, it.data);
        if (rec) undo.push(...partePaga(d, rec.id, m.key, it.valor!, parte));
        const recibo: Recibo = { tipo: "paga", conta: hit.nome, valor: it.valor!, cat, data: it.data, como: `parte · faltam ${money(resta)}` };
        return { line: `Pago: *${money(it.valor!)}* de *${hit.nome}*${m.key !== monthKeyOf(today) ? ` de ${soMes(m)}` : ""}${compra && !soPrevisto ? " · no cartão" : ""}. Faltam *${money(resta)}* (de ${money(r2(valeHit + ja))}).`, undo, month: compra?.month ?? m.key, recibo: reciboDoMes(recibo, m.key, today), ...(compra?.qualCartao != null ? { qualCartao: compra.qualCartao } : {}) };
      }
      if (hit?.rec && it.noCartao && hit.rec.previsaoFatura == null) {
        const vale = pagando ?? valeHit, r = noCredito(vale), dividas = d.dividas, undo = [...r.undo, ...ops.setRecurringPaid(d, hit.rec.recurring.id, m.key, true, 0, undefined, r.compra.id)], naDivida = comoFicaADivida(dividas, d);
        const dif = !eraDela && Math.abs(vale - valeHit) > 0.005 ? ` (era ${money(valeHit)})` : "";
        return { ...r, line: `Paga: *${hit.nome}*${noDia}${hit.rec.parcela !== "—" ? ` (${hit.rec.parcela})` : ""}${deQuando} · ${money(vale)}${aquiEra}${dif}${jaSairam}${r.como}${naDivida ? `\n${naDivida}` : ""}${atrasada}${seEraEsta}`, undo, recibo: reciboDoMes({ ...r.recibo!, tipo: "paga" }, m.key, today), ...porMenos, ...daTroca };
      }
      if (hit?.rec) {
        const rec = d.recurring.find((r) => r.id === hit!.rec!.recurring.id);
        const era = hit.rec.valor;
        const outroValor = pagando != null && Math.abs(pagando - era) > 0.005;
        // a luz veio 187 em vez de 160: neste mês conta o que foi pago; nos outros continua o cadastrado. Muito longe do
        // cadastrado pode ser só uma parte ou outra conta: aí o valor fica como está e o app avisa
        const mudaOmes = outroValor && rec && rec.semana == null && hit.rec.previsaoFatura == null && (pagando! >= era * 0.7 || sinal.parte === false || Boolean(eraDela) || varia || ja > 0) && r2(pagando! + ja) <= r2(era + ja) * 2;
        // a de toda semana que fechou por outro valor: fica guardado quanto saiu
        const saiuNela = outroValor && semanas && r2(pagando! + ja) <= r2(era + ja) * 2 ? pagando! : undefined;
        const dividas = d.dividas;
        const recId = hit.rec.recurring.id, { undo, tirei, ficou } = marcar(`rec:${recId}:${m.key}`, () => {
          const undo: UndoOp[] = [];
          if (mudaOmes) {
            undo.push({ op: "restoreRecurring", row: { ...rec, ...(rec.valoresMes ? { valoresMes: { ...rec.valoresMes } } : {}) } });
            rec.valoresMes = { ...rec.valoresMes, [m.key]: pagando! };
          }
          undo.push(...ops.setRecurringPaid(d, recId, m.key, true, saiuNela));
          return undo;
        });
        const naDivida = comoFicaADivida(dividas, d);
        const pago = mudaOmes || saiuNela != null ? pagando! : era;
        const dif = !outroValor || eraDela ? ""
          : mudaOmes || saiuNela != null ? `\nO cadastrado é ${money(r2(era + ja))}: em ${m.label.toLowerCase()} fica ${money(r2(pago + ja))}, nos outros meses não muda.`
          : `\nO valor cadastrado é ${money(era)} e marquei a conta inteira como paga. Se foi só uma parte, mande *desfazer*; se o valor mudou, edite em Contas fixas e parcelas.`;
        const recibo: Recibo = { tipo: "paga", conta: hit.rec.recurring.conta, valor: pago, cat: hit.rec.cat, data: it.data, ...(hit.rec.parcela !== "—" ? { como: `parcela ${hit.rec.parcela}` } : eraDela ? { como: `aqui era ${money(eraDela)}` } : doPassado ? { como: `de ${m.label.toLowerCase()}` } : {}) };
        return { line: `Paga: *${hit.rec.recurring.conta}*${noDia}${hit.rec.parcela !== "—" ? ` (${hit.rec.parcela})` : ""}${deQuando} · ${money(pago)}${aquiEra}${jaSairam}${dif}${naDivida ? `\n${naDivida}` : ""}${atrasada}${seEraEsta}`, undo, tirei, ficou, month: m.key, recibo: reciboDoMes(recibo, m.key, today), ...porMenos, ...daTroca };
      }
      const iaComprar = soPrevisto ? d.bills.find((b) => b.id === hit!.bill!.id) : undefined;
      if (iaComprar) {
        // "paguei 35 no mercado" antes do dia dos 200 do mercado: a mesma regra de "mercado 35"
        if (comoFecha === "outro" || comoFecha === "talvez") return execute({ ...(it.noCartao ?? { kind: "gasto", valor: it.valor!, descricao: it.descricao, data: it.data, noCartao: false, ...(it.forma ? { forma: it.forma } : {}) }), ...(comoFecha === "talvez" ? { talvezEra: iaComprar.id } : {}) }, d, c, cur, source, today, clt);
        return fechar(iaComprar);
      }
      // a conta de uma vez só, paga no crédito: é ela que vai para a fatura
      const avulsa = it.noCartao && hit?.bill && !hit.bill.fatura ? d.bills.find((b) => b.id === hit!.bill!.id) : undefined;
      if (avulsa) { const r = fechar(avulsa) as Step; return deQuando && r.line.startsWith("Paga") ? { ...r, ...(r.recibo ? { recibo: reciboDoMes(r.recibo, m.key, today) } : {}), line: `${r.line.replace(`*${avulsa.conta}*`, `*${avulsa.conta}*${deQuando}`)}${seEraEsta}`, ...daTroca } : r; }
      if (hit?.bill) {
        const novoValor = pagando ?? hit.bill.valor;
        const b = hit.bill, { undo, tirei, ficou } = marcar(`bill:${b.id}`, () => ops.updateBill(d, b.id, {
          pago: true, valor: novoValor,
          ...(b.noCartao && it.forma ? { noCartao: false, forma: it.forma } : {}),
          ...(b.previsto && Math.abs(novoValor - b.valor) > 0.005 ? { previstoValor: b.previstoValor ?? b.valor } : {}),
        }));
        const ajuste = aquiEra || (Math.abs(novoValor - hit.bill.valor) > 0.005 ? ` (era ${money(hit.bill.valor)})` : "");
        const recibo: Recibo = { tipo: "paga", conta: hit.bill.conta, valor: novoValor, cat: hit.bill.cat, data: it.data, ...(ajuste ? { como: `${aquiEra ? "aqui " : ""}era ${money(hit.bill.valor)}` } : doPassado ? { como: `de ${m.label.toLowerCase()}` } : {}) };
        return { line: `Paga: *${hit.bill.conta}*${noDia}${deQuando} · ${money(novoValor)}${jaSairam}${ajuste}${atrasada}${seEraEsta}`, undo, tirei, ficou, month: m.key, recibo: reciboDoMes(recibo, m.key, today), ...porMenos, ...daTroca };
      }
      // "paguei a luz" e, logo depois, "a luz foi no crédito": a mesma conta sai do saldo e vai para a fatura
      const agorinha = it.noCartao ? m.recorrentes.find((r) => r.pago && r.noCartao == null && r.recurring.semana == null && mesmoNome(r.recurring.conta) && (it.valor == null || Math.abs(r.valor - it.valor) < 0.005) && pagaHaPouco(d, r.recurring.id, m.key)) : undefined;
      if (agorinha) {
        const undo = ops.setRecurringPaid(d, agorinha.recurring.id, m.key, false), c2 = computeAll(datasetOf(d), today), r = execute({ ...it, valor: it.valor ?? agorinha.valor, mesCerto: m.key }, d, c2, c2.months.find((v) => v.key === cur.key) ?? cur, source, today, clt);
        return typeof r === "string" ? { line: r, undo, month: m.key } : { ...r, undo: [...undo, ...r.undo] };
      }
      // e o contrário: a que foi para a fatura agora há pouco, e na verdade saiu da conta, no Pix ou no débito
      const noPix = it.forma && !it.noCartao ? m.recorrentes.find((r) => r.pago && r.noCartao != null && mesmoNome(r.recurring.conta) && (it.valor == null || Math.abs(r.noCartao - it.valor) < 0.005) && foiParaOCartaoHaPouco(d, r.recurring.id, m.key)) : undefined;
      if (noPix) {
        const undo = ops.setRecurringPaid(d, noPix.recurring.id, m.key, false), c2 = computeAll(datasetOf(d), today), r = execute({ ...it, valor: it.valor ?? noPix.noCartao!, mesCerto: m.key }, d, c2, c2.months.find((v) => v.key === cur.key) ?? cur, source, today, clt);
        return typeof r === "string" ? { line: r, undo, month: m.key } : { ...r, undo: [...undo, ...r.undo] };
      }
      // (a que já foi para a fatura não vai de novo, nem sai do saldo)
      const jaNoCredito = [...m.recorrentes.flatMap((r) => (r.pago && r.noCartao != null ? [{ nome: r.recurring.conta, valor: r.noCartao }] : [])), ...m.comprasCartao.flatMap((b) => (b.previsto && b.tipo === "Fixa" ? [{ nome: b.conta, valor: b.valor }] : []))].find((x) => mesmoNome(x.nome) && (it.valor == null || Math.abs(x.valor - it.valor) < 0.005));
      if (jaNoCredito) return `*${jaNoCredito.nome}* de ${monthName(m.key).toLowerCase()} já está paga, no cartão, com ${money(jaNoCredito.valor)}: não anotei de novo.${it.valor != null ? ` Se foi outro pagamento, mande *gastei ${emReais(it.valor)} com ${jaNoCredito.nome.toLowerCase()}*.` : ""}`;
      if (it.noCartao && it.valor != null) return execute(it.noCartao, d, c, cur, source, today, clt);
      if (it.daDia != null && !hit) return `*${it.descricao}* do dia ${it.daDia} já está paga em ${m.label.toLowerCase()}. Não mudei nada.`;
      const jaPaga = bestMatch(it.descricao, [...m.recorrentes.filter((r) => r.pago).map((r) => r.recurring.conta), ...m.avulsas.filter((b) => b.pago && b.origem === "planilha").map((b) => b.conta)], (x) => x);
      if (jaPaga && it.valor == null) return `*${jaPaga}* já estava paga em ${m.label.toLowerCase()}.`;
      // "paguei a luz 210" mandado duas vezes (ou o botão tocado de novo): a mesma conta, com o mesmo valor
      const daConta = it.valor != null && !it.noCartao ? m.recorrentes.find((r) => r.pago && fold(r.recurring.conta).trim() === fold(it.descricao).trim()) : undefined;
      const pagouDela = daConta ? r2((daConta.noCartao ?? daConta.valor) + (daConta.jaSaiu?.valor ?? 0) + jaSaiuDela(d, daConta.recurring.conta, m.key, d.recurring.find((r) => r.id === daConta.recurring.id))) : 0;
      const repetida = daConta && (daConta.recurring.semana != null || [daConta.noCartao ?? daConta.valor, pagouDela].some((v) => Math.abs(v - it.valor!) < 0.005)) ? daConta : undefined;
      if (repetida) return `*${repetida.recurring.conta}* de ${monthName(m.key).toLowerCase()} já está paga, com ${money(pagouDela)}: não anotei de novo. Se foi outro pagamento, mande *gastei ${String(it.valor).replace(".", ",")} com ${repetida.recurring.conta.toLowerCase()}*.`;
      // e com outro valor: pode ser o certo ou outro pagamento. Somar sozinho contaria a conta duas vezes
      if (daConta && it.valor != null) {
        const n = daConta.recurring.conta, v = String(it.valor).replace(".", ",");
        return `*${n}* de ${monthName(m.key).toLowerCase()} já está paga, com ${money(pagouDela)}. Se o certo é *${money(it.valor)}*, mande *${n.toLowerCase()} veio ${v}*. Se foi outro pagamento, mande *gastei ${v} com ${n.toLowerCase()}*.`;
      }
      // "paguei 1.200 de IPVA" em 30/12, com o IPVA de todo ano em janeiro: é o de janeiro, pago antes (contava nos dois meses)
      const adiantou = it.valor != null && !it.mesCerto && month === monthKeyOf(today) ? anualDoMesQueVem(d, it.descricao, it.valor, month) : null;
      if (adiantou) return execute({ ...it, descricao: adiantou }, d, c, cur, source, today, clt);
      const maisUma = it.valor != null && !it.mesCerto && month === monthKeyOf(today) ? maisUmaParte(d, it.descricao, it.valor, month) : null;
      if (it.valor != null) {
        const undo = [...(maisUma?.undo ?? []), ...ops.addBill(d, { month, conta: it.descricao || "Pagamento", dia: parseISO(it.data).d, valor: it.valor, pago: true, origem: source })];
        const cat = categorizarCom(it.descricao || "Pagamento", d.regrasCategoria);
        const recibo: Recibo = { tipo: "gasto", conta: it.descricao || "Pagamento", valor: it.valor, cat, data: it.data };
        // pago sem conta cadastrada: se é de um grupo que ela explicou, diz qual, como no "gastei"
        const novo = undo.find((u): u is { op: "deleteBill"; id: number } => u.op === "deleteBill")?.id;
        return { line: `Anotado: *${money(it.valor)}* · ${it.descricao || "Pagamento"}${d.separa?.grupos.includes(cat) ? ` (${cat})` : ""}${novo != null ? tirarDoSeparado(d, c, novo, cat, undo) : ""}${maisUma?.line ?? ""}`, undo, month, recibo };
      }
      // "adiantei a fatura do Nubank" sem nenhuma compra nela: antes procurava uma conta com a frase inteira no nome
      if (pedeFatura && !mesDaFatura && cartoes.length) return `Não achei fatura em aberto para pagar.\n\n${faturaTexto(datasetOf(d), today, { texto: it.descricao })}`;
      // "paguei o mecânico": não é uma conta daqui, é um gasto que ficou sem o valor. Pergunta, e o número sozinho basta
      const gasto = String(it.descricao ?? "").trim();
      if (gasto.length >= 3 && gasto.length <= 30 && gasto.split(/\s+/).length <= 4 && !/\d/.test(gasto) && !falaDeFatura && !/\b(?:conta|contas|tudo|todas|resto|boleto|boletos|divida|dividas)\b/.test(fold(gasto))) {
        d.esperando = { nome: gasto.replace(/^./, (x) => x.toUpperCase()), entrada: false, em: new Date().toISOString() };
        const abertas = abertasDe(m).map((x) => x.nome);
        return { line: `Quanto foi? Pode mandar só o valor, que eu anoto *${d.esperando.nome}* nos gastos.${abertas.length ? `\nSe era uma conta, estas estão em aberto: ${abertas.slice(0, 6).join(", ")}${abertas.length > 6 ? "…" : ""}. Mande *paguei* e o nome.` : ""}`, undo: [] };
      }
      return `Não achei a conta “${it.descricao}” em aberto.\n\n${contasTexto(m)}`;
    }
    case "adiarGanhos": return adiarGanhos(it, d, c, cur, today);
    case "naoCaiu": {
      // ("Esse dinheiro caiu mesmo?" já está respondido)
      if (d.esperando?.plano?.parte) delete d.esperando;
      // dito sem o app perguntar, e ninguém respondeu ainda: as frases de sempre sobre o que atrasou
      const r = it.texto ? respostaLivre(it.texto, oQueSei(d, c, cur, today, clt), true) : null;
      return { line: r?.texto ?? it.diz, undo: aindaNaoCaiu(d, c, it.nomes, today, it.ids), quieto: "a sua resposta sobre o que não caiu", ...(it.texto ? { feito: `${it.nomes[0]} ainda não caiu` } : it.respondeu ? { feito: "a sua resposta sobre o que não caiu" } : {}), ...(r?.botoes ? { botoes: r.botoes } : {}) };
    }
    case "mudancas": {
      if (it.pedido.corrige) { const r = corrigirPagamento(d, it.pedido.texto, today, new Date(), it.pedido.gasto); return { line: r.texto, undo: r.undo, ...(r.refez ? { refez: r.refez } : {}), ...(r.feito ? { feito: r.feito } : {}), ...(r.botoes ? { botoes: r.botoes } : {}) }; }
      const metas = d.metas.map((x) => x.atual), saldo = { tirei: false, ficou: [] as string[] };
      const r = executarTudo(d, it.pedido, today, (dd, i, v, em, era) => (em ? receberAgora(dd, i, v ?? i.falta, em, era) : receive(dd, i, v)),
        // o saldo que ela mandou pode já estar sem esse dinheiro (jaNoSaldo.ts)
        (dd, ref, dia, marca) => { const m = marcarComOSaldo(dd, today, ref, dia ?? (disseHoje(it.pedido.texto) ? today : null), marca, true); saldo.tirei ||= Boolean(m.tirei); if (m.ficou) saldo.ficou.push(m.ficou); return m.undo; });
      // "foi tudo da minha mãe, ela vai me devolver": o que ela deve entra na mesma hora
      for (const t of r.anota ?? []) {
        const nova = computeAll(datasetOf(d), today), e = execute(parseMessage(t, today)[0], d, nova, nova.months.find((v) => v.key === cur.key) ?? cur, source, today, clt);
        r.texto = r.pergunta ? `${r.texto.slice(0, -r.pergunta.length).trimEnd()}\n\n${typeof e === "string" ? e : e.line}\n\n${r.pergunta}` : `${r.texto}\n\n${typeof e === "string" ? e : e.line}`;
        if (typeof e !== "string") r.undo.push(...e.undo);
      }
      const p = it.pedido, hojeMesmo = Boolean(r.caiu) && caiuHoje(p.texto, today, Boolean(p.comOutras) || p.plano.mudancas.length > 1), caiu = (r.caiu ?? []).map((x) => caiuNoPlano(d, c, x, today, hojeMesmo)), ficou = [...saldo.ficou, ...caiu.flatMap((x) => x.ficou ?? [])];
      // o que já tinha caído e mudou de valor segue a regra de sempre (a meta acompanha), menos o que acabou de cair, que já foi para lá
      const corrigidos = r.undo.filter((u) => u.op === "restoreIncome" && u.row.status === "Recebido" && !r.caiu?.some((x) => x.id === u.row.id)), eram = corrigidos.length;
      const regra = eram ? mesmaRegra(d, today, corrigidos) : "", saiu = d.metas.flatMap((x, k) => (x.atual < metas[k] - 0.004 ? [`\nDa meta *${x.nome}* saíram *${money(r2(metas[k] - x.atual))}*: agora ${money(x.atual)} de ${money(x.alvo)}.`] : []));
      return { line: `${r.pergunta ? r.texto.slice(0, -r.pergunta.length).trimEnd() : r.texto}${caiu.map((x) => x.texto).join("")}${regra ? `\n${avisoDaRegra(regra)}` : ""}${saiu.join("")}`, ...(r.pergunta ? { fim: r.pergunta } : {}), undo: [...r.undo, ...caiu.flatMap((x) => x.undo), ...corrigidos.slice(eram)], ...(saldo.tirei ? { tirei: true } : {}), ...(ficou.length ? { ficou } : {}), ...(r.item ? { item: r.item } : {}), ...(r.feito ? { feito: r.feito } : {}), ...(r.feito && !r.noMes ? { quieto: r.feito } : {}), ...(r.botoes ? { botoes: r.botoes } : {}) };
    }
    case "recebimento": {
      // o destino que ela disse, e que não é uma coisa para a qual se junta dinheiro: só vale se já existe para ela
      if (it.talvez) return execute(jaTemEsse(d, it.talvez.para!) ? it.talvez : { ...it, talvez: undefined }, d, c, cur, source, today, clt);
      // "caiu 700, é da reforma", de quem recebe da reforma: é de onde veio
      if (it.para && it.origem && !it.de && (acharFonte(d.fontes, it.para) || bestMatch(it.para, d.incomes.filter((i) => !i.auto), (i) => i.descricao))) return execute({ ...it, de: it.para, para: undefined }, d, c, cur, source, today, clt);
      // a resposta de "De onde veio?": é este ganho, deste mês, sem procurar de novo pelo nome
      const alvo = it.alvo;
      if (alvo && !c.months.some((v) => v.key === alvo.mes) && mesNoApp(d, alvo.mes)) { ops.ensureMonth(d, alvo.mes); c = computeAll(datasetOf(d), today); }
      const mesDele = alvo && c.months.find((v) => v.key === alvo.mes), delaMesmo = mesDele?.incomes.filter((i) => !i.auto);
      const dele = alvo && (delaMesmo?.find((i) => i.id === alvo.id) ?? delaMesmo?.find((i) => fold(i.descricao) === fold(alvo.nome) && (i.dia ?? null) === alvo.dia));
      if (alvo && !dele) return execute({ ...it, de: alvo.nome, alvo: undefined }, d, c, cur, source, today, clt);
      // de um mês que passou: entra no mês em que caiu, que é este (o dia dito diz qual; sem ele, só o que varia)
      const caiNeste = (i: IncomeView) => entraAgora(i, today) || (it.data?.length === 10 && monthKeyOf(it.data) === monthKeyOf(today) && i.month < monthKeyOf(today) && !i.auto && !i.dono?.separa);
      const doMesQuePassou = dele && !it.mesCerto && dele.falta > 0.004 && caiNeste(dele) ? ganhosDeAntes(c, today).find((i) => i.id === dele.id) : undefined;
      if (doMesQuePassou) return caiuDeAntes(it, doMesQuePassou, d, today);
      if (dele && cur.key !== dele.month && (it.mesCerto || dele.month !== addMonths(cur.key, -1))) return execute({ ...it, mesCerto: true }, d, c, mesDele!, source, today, clt);
      // "recebi a comissão", com a deste mês e a que ficou do mês passado por cair: a que ela disse, ou a que mais parece
      const certa = alvo || it.novo || !it.de ? null : qualDasDuas(it.de, cur.incomes, aMelhor({ ds: datasetOf(d), c, cur, em: it.data?.length === 10 ? it.data : today, today }, it.valor));
      if (certa) return execute({ ...it, de: "", mesCerto: true, alvo: alvoDe(certa) }, d, c, cur, source, today, clt);
      // "Pagamento do dia 15" é o nome da parte; quem leu separou o dia, e "do dia 30", dito no dia 28, virava o mês passado
      const doDiaN = Number((it.data?.length === 10 ? it.data : today).slice(8)), inteiro = it.de ? cur.incomes.find((i) => !i.auto && i.tipo === "Fixo" && fold(i.descricao) === `${fold(it.de).trim()} do dia ${doDiaN}`)?.descricao : undefined;
      if (inteiro) return execute({ ...it, de: inteiro, ...(it.data && (daysBetween(it.data, today) > 15 || mandou(d, inteiro)) ? { data: undefined } : {}) }, d, c, cur, source, today, clt);
      // "recebi 500 da Ana (dia 30)" é o dia; só "Salário (dia 20)", de quem recebe em duas datas, é o nome da parte
      const [, semParte, doDia] = it.de?.match(/^(.+?) \((dia \d{1,2})\)$/) ?? [];
      if (doDia && !d.incomes.some((i) => !i.auto && i.tipo === "Fixo" && (fold(i.descricao) === fold(it.de!) || (semODia(i.descricao) === semODia(semParte) && i.dia === Number(doDia.slice(4))))))
        return execute({ ...it, de: semParte, ...(it.data || it.mesCerto ? {} : diaOuMesDito(doDia, today)) }, d, c, cur, source, today, clt);
      // quem lê devolveu "Janeiro" como nome: com a pergunta no ar, é a resposta dela; sem ela, é um dinheiro sem nome
      if (it.valor != null && !it.novo && !it.mesCerto && it.de && falaDeMes(it.de)) {
        const e = d.esperando?.caiu?.valor === it.valor && Date.now() - Date.parse(d.esperando.em) < 20 * 3600_000 ? d.esperando : null, r = e ? respostaDoQueCaiu(`é o ${it.de}`, e as Esperando & { caiu: Caiu }) : null;
        if (r) delete d.esperando;
        if (r && "texto" in r) return execute(comODestino(e!.caiu!, [pedidoDaResposta(e!.caiu!, r.texto, today) ?? parseMessage(r.texto, today)[0]])[0], d, c, cur, source, today, clt);
        if (r) { if (r.espera) d.esperando = { ...r.espera, em: new Date().toISOString() }; return { line: r.reply, undo: [], botoes: r.botoes }; }
        if (soUmMes(it.de)) return execute({ ...it, de: "" }, d, c, cur, source, today, clt);
      }
      // "recebi o salário de dezembro", "recebi 500 ontem" (dito em 1/1): vale o mês dito, não o de agora
      const dito = it.mesCerto || !it.de ? null : mesDito(it.de, today);
      const pedido = dito?.key ?? it.data?.slice(0, 7);
      // "a sobra de outubro" que caiu agora é de agora: o mês dito no nome só vale quando há um ganho assim naquele mês
      const doMesDito = dito && c.months.find((v) => v.key === dito.key)?.incomes.some((i) => !i.auto && bestMatch(dito.nome, [i], (x) => x.descricao));
      // "recebi a comissão de dezembro", sem dizer o dia: o mês é o nome dela, e não quando caiu
      const deLa = dito && !it.data ? bestMatch(dito.nome, ganhosDeAntes(c, today).filter((i) => i.month === dito.key && entraAgora(i, today)), (i) => i.descricao) : null;
      if (deLa) return caiuDeAntes(it, deLa, d, today);
      if (!it.mesCerto && pedido && (dito ? doMesDito || dito.key > cur.key : pedido !== cur.key)) {
        if (dito && pedido > cur.key && mesNoApp(d, pedido) && !c.months.some((v) => v.key === pedido)) {
          ops.ensureMonth(d, pedido);
          c = computeAll(datasetOf(d), today);
        }
        const mv = c.months.find((v) => v.key === pedido);
        if (!mv) return `${monthName(pedido)} de ${pedido.slice(0, 4)} é antes de você começar no app, e o que aconteceu antes não entra nas contas. Não anotei.`;
        return execute({ ...it, de: dito?.nome ?? it.de, mesCerto: true }, d, c, mv, source, today, clt);
      }
      const caiuEm = it.data && it.data.length === 10 ? it.data : today, quandoCaiu = { ...(it.data?.length === 10 ? { data: it.data } : {}), ...(it.agora ? { agora: true as const } : {}) };
      const deOutroMes = it.mesCerto && cur.key !== monthKeyOf(today) ? ` em ${cur.label.toLowerCase()}` : "";
      // "é outro dinheiro", na resposta da pergunta: ganho novo, sem perguntar de novo
      if (it.valor != null && /^outr[oa]s?$/.test(fold(it.de ?? "").trim())) {
        // o botão tocado de novo, sem outra pergunta no meio, é o mesmo dinheiro
        if (!it.mais && jaAnotouOutro(d, it.valor)) return `Os *${money(it.valor)}* de outro dinheiro já estão anotados. Se chegaram mais, mande de quem: *recebi ${emReais(it.valor)} da Ana*.`;
        return execute({ ...it, de: "", novo: true }, d, c, cur, source, today, clt);
      }
      const deQuem = fold(it.de ?? "").trim();
      const doTrabalho = DO_TRABALHO.test(deQuem) && !bestMatch(deQuem, cur.incomes, (i) => i.descricao) && !acharFonte(d.fontes, deQuem);
      const semNome = !dele && it.valor != null && !it.novo && (!it.mesCerto || it.data?.length === 10) && (SEM_DE_QUEM.test(deQuem) || ONDE_CAIU.test(deQuem) || doTrabalho);
      const caindo: Caindo = { ds: datasetOf(d), c, cur, em: caiuEm, today };
      // "Chegaram mais, além desse?": com "recebi mais", ela já respondeu que sim
      const perguntarOuSomar = (p: PerguntaDoQueCaiu): Step | string => {
        const sim = it.mais && p.espera.caiu?.mais ? p.espera.caiu.opcoes[0] : null;
        return sim ? execute({ ...it, mais: undefined, ...(sim.alvo ? { de: "", alvo: sim.alvo } : { novo: true as const }) }, d, c, cur, source, today, clt) : perguntarQual(d, p, it);
      };
      const esperado = semNome ? oQueCaiu(caindo, it.valor!, doTrabalho) : null;
      if (esperado && "todas" in esperado) {
        const passos = esperado.todas.map((i) => execute({ kind: "recebimento", de: "", valor: i.falta, mesCerto: true, alvo: alvoDe(i), ...quandoCaiu }, d, c, cur, source, today, clt)).filter((s): s is Step => typeof s !== "string");
        return { ...passos[0], line: passos.map((s) => s.line).join("\n"), undo: passos.flatMap((s) => s.undo) };
      }
      if (esperado && "pergunta" in esperado) {
        // uma fonte que ela contou, com valor parecido, diz de quem é (e o app avisa como trocar)
        const dela = esperado.qual ? fonteDoQueCaiu(d, it.valor!, caiuEm)?.fonte.nome : null;
        if (!dela || esperado.qual!.some((i) => semODia(i.descricao) === semODia(dela))) return perguntarOuSomar(esperado.pergunta);
      }
      // "recebi o salário ontem", dito em 1/1: o de dezembro já caiu, e este é o de janeiro
      const virou = esperado && "eh" in esperado && esperado.eh.month > cur.key ? esperado.eh : it.de && it.mesCerto && it.data?.length === 10 ? daVirada(caindo, it.valor, ORDENADO.test(fold(it.de)) ? nomeDoSalario(d, it.de) : it.de) : null;
      if (virou) return execute({ kind: "recebimento", de: "", valor: it.valor, mesCerto: true, alvo: alvoDe(virou), ...quandoCaiu }, d, c, c.months.find((v) => v.key === virou.month)!, source, today, clt);
      // (marcado no app enquanto a pergunta esperava: não soma de novo)
      if (dele && dele.falta <= 0.004) return it.valor == null ? `*${dele.descricao}* de ${mesDele!.label.toLowerCase()} já está como recebido.` : perguntarQual(d, chegouMais(dele, caindo, it.valor), it);
      const ehEle = dele ?? (esperado && "eh" in esperado ? esperado.eh : null);
      const seForOutro = ehEle && !dele ? `\nSe for outro dinheiro, mande *desfazer* e depois de quem é: *recebi ${emReais(it.valor!)} da Ana*.` : "";
      // só abate de um ganho que ainda falta receber: num já recebido (ou no "Saldo do mês anterior" zerado)
      // o valor sumiria ou inflaria outro ganho de nome parecido ("sobra de outubro" × "sobra da vaquinha")
      const deAntes = it.mesCerto ? [] : ganhosDeAntes(c, `${cur.key}-01`), mesPassado = it.mesCerto ? undefined : c.months.find((v) => v.key === addMonths(cur.key, -1));
      const doSalario = Boolean(it.de) && ORDENADO.test(fold(it.de)), quem = doSalario ? nomeDoSalario(d, it.de) : it.de;
      // (o 13º, mesmo dito "13º salário", só casa com o 13º)
      const comONome = (todos: IncomeView[]) => {
        const umaVez = ganhoDeUmaVez(quem ?? ""), l = todos.filter((i) => { const dele = ganhoDeUmaVez(i.descricao); return dele === umaVez || (!umaVez && dele !== TREZE && !/\bsalario\b/.test(fold(quem ?? ""))); });
        return !quem || it.novo ? null : (doSalario && l.find((i) => i.tipo === "Fixo" && semODia(i.descricao) === fold(quem))) || bestMatch(quem, l, (i) => i.descricao) || (umaVez ? l[0] : doSalario ? l.find((i) => ORDENADO.test(fold(i.descricao))) : null) || null;
      };
      const peloNome = (v: MonthView) => comONome(v.incomes.filter((i) => i.falta > 0.004));
      // o mês mais antigo em que este dinheiro ainda não caiu; sem nenhum, o mês passado
      const prev = ehEle || it.mesCerto ? mesPassado : c.months.find((v) => { const dele = deAntes.filter((i) => i.month === v.key && marcaGanho(v, i.tipo === "Fixo")); return dele.length > 0 && comONome(dele); }) ?? mesPassado;
      // o salário em duas datas: a parte certa, em cada mês, pelo valor e pela data
      const aParte = (i: IncomeView | null, v: MonthView) => (i && it.de ? parteDoValor(i, { ...caindo, cur: v }, it.valor, it.de) : null);
      const antiga = prev && !ehEle ? aParte(peloNome(prev), prev) : null;
      const achouAntes = ehEle ? (prev && ehEle.month === prev.key ? ehEle : null) : antiga && "parte" in antiga ? antiga.parte : null;
      const prevHit = achouAntes && (deAntes.find((i) => i.id === achouAntes.id) ?? achouAntes);
      const achado = ehEle ? (ehEle.month === cur.key ? ehEle : null) : peloNome(cur), parte = ehEle ? null : aParte(achado, cur);
      const doMes = parte && "parte" in parte ? parte.parte : achado;
      // logo depois da virada, "recebi o salário" com o de dezembro ainda a receber é o de dezembro (o mais antigo
      // primeiro, como no "paguei a luz"); o deste mês continua a receber. Antes, o de janeiro virava recebido e o de
      // dezembro passava para janeiro como "Saldo do mês anterior" (o salário contava duas vezes)
      const osDois = Boolean(prevHit && doMes && !prevHit.auto && !doMes.auto && !(parte && "repetida" in parte) && semODia(prevHit.descricao) === semODia(doMes.descricao));
      // "caiu o salário" no dia 5, dia do salário, é o deste mês, mesmo com o do mês passado sem marcar (26/12)
      const doPassado = osDois && !venceAgora(doMes!.dia ?? (doMes!.tipo === "Fixo" ? d.settings.diaFixo : null), cur.key, caiuEm);
      if (parte && "repetida" in parte) return perguntarOuSomar(chegouMais(parte.repetida, caindo, it.valor!));
      const hit = doPassado ? null : doMes;
      // nos primeiros dias do mês, o do dia 20 pode ser o do mês passado, dito de novo
      const doisMeses = hit && !ehEle && !it.mesCerto && hit.tipo === "Fixo" && !hit.auto && !prevHit && !mandou(d, hit.descricao) ? deQualMes(hit, caindo, it.valor) : null;
      if (doisMeses) return perguntarQual(d, doisMeses, it);
      // comissão que muda a cada venda: o contrato fica anotado sem valor; o que a pessoa disser que caiu é a comissão dele
      // (antes o contrato ficava para sempre em R$ 0 e o dinheiro entrava como um ganho solto)
      const semValor = (v?: MonthView) => (v ? v.incomes.filter((i) => i.tipo === "Comissão" && i.valorSistema != null && i.ganhoManual == null && i.ganho < 0.005 && i.status === "Pendente") : []);
      const aberto = !hit && it.de && !it.novo ? bestMatch(it.de, [...semValor(cur), ...semValor(c.months.find((v) => v.key === addMonths(cur.key, 1)))], (i) => i.descricao) : null;
      const abertoBruto = aberto ? d.incomes.find((i) => i.id === aberto.id) : undefined;
      if (aberto && abertoBruto) {
        if (it.valor == null) return `Quanto caiu de *${aberto.descricao}*? Mande com o valor: *recebi 450 do ${aberto.descricao}*.`;
        const original = ops.voltaGanho(d, { ...abertoBruto });
        const muda = aberto.month !== cur.key;
        const ordem = d.incomes.filter((x) => x.month === cur.key).reduce((mx, x) => Math.max(mx, x.ordem), 0) + 1;
        ops.updateIncome(d, aberto.id, { ganhoManual: it.valor, status: "Recebido", valorRecebido: null, ...(muda ? { month: cur.key, ordem, movidoDe: aberto.month } : {}) });
        const recibo: Recibo = { tipo: "recebido", conta: aberto.descricao, valor: it.valor, cat: "Ganho", data: today, como: "comissão do contrato" };
        const foi = vaiPara(d, c, cur, { id: aberto.id, nome: "Comissão", valor: it.valor, para: it.para });
        return { line: `Recebido de *${aberto.descricao}*: ${money(it.valor)}, a comissão do contrato de ${money(aberto.valorSistema ?? 0)}.${foi.texto}`, undo: [original, ...foi.undo], ...noSaldoDela(d, it, aberto, aberto.id, it.valor, today), month: cur.key, recibo };
      }
      // o botão "Salário" tocado duas vezes: 2.500 de 2.800 não viram 5.000. A segunda metade (1.400 e 1.400) cabe, e entra
      if (hit && it.valor != null && !hit.auto && hit.tipo === "Fixo" && Math.abs(hit.recebido - it.valor) < 0.005 && hit.recebido + it.valor > hit.ganho + 0.005) return perguntarOuSomar(chegouMais(hit, caindo, it.valor));
      if (hit) {
        const r = receive(d, hit, it.valor), saldo = hit.auto ? {} : noSaldoDela(d, it, hit, hit.id, it.valor ?? hit.falta, today);
        const recibo: Recibo = { tipo: "recebido", conta: hit.descricao, valor: it.valor ?? hit.falta, cat: "Ganho", data: caiuEm.slice(0, 7) < cur.key ? caiuEm : today, como: plain(r.texto).replace(/^R\$ [\d.,]+,?\s*/, "") };
        const oOutro = osDois && prev ? tambemSemMarcar(hit, prev) : "";
        const foi = hit.auto ? { texto: "", undo: [] } : vaiPara(d, c, cur, { id: hit.id, nome: nomeDoTipo(hit), valor: it.valor ?? hit.falta, jaTinha: hit.recebido, para: it.para, quer: it.quer });
        const antes = caiuEm.slice(0, 7) < cur.key ? ` (caiu em ${ddmm(caiuEm)})` : "";
        return { line: `Recebido de *${hit.descricao}*${deOutroMes}: ${r.texto}${antes}${oOutro}${foi.texto}${seForOutro}`, undo: [...r.undo, ...foi.undo], ...saldo, month: cur.key, recibo };
      }
      const recebidos = cur.incomes.filter((i) => !i.auto && i.falta <= 0.004);
      // o que ela tinha passado para a frente e caiu antes volta para este mês, mesmo com outro de mesmo nome já recebido
      const adiado = it.de && !it.novo && !doPassado ? bestMatch(it.de, c.months.filter((v) => v.key > cur.key).flatMap((v) => v.incomes).filter((i) => i.movidoDe && i.movidoDe <= cur.key && i.falta > 0.004 && i.recebido < 0.005), (i) => i.descricao) : null;
      // (sem dizer quanto, o que varia e já caiu neste mês dá lugar ao do mês que passou, que falta. O salário cai uma vez no mês, e o que ela marcou hoje é o mesmo dito de novo)
      const jaCaiu = doPassado || adiado ? null : comONome(recebidos);
      const doNome = jaCaiu && prevHit && it.valor == null && prevHit.tipo !== "Fixo" && !marcouHoje(d, jaCaiu.id, today) ? null : jaCaiu;
      // o salário em duas datas: o deste valor
      const ja = doNome && recebidos.find((i) => it.valor != null && semODia(i.descricao) === semODia(doNome.descricao) && Math.abs(i.ganho - it.valor) < 0.005) || doNome;
      const cedo = ja && !it.mesCerto && ja.tipo === "Fixo" ? adiantado(caindo, it.valor, ja.descricao) : null;
      if (cedo) return perguntarQual(d, caiuAntes(cedo, caindo, it.valor), it);
      // a faxina, a comissão ou o Pix da Ana do mesmo valor somam, cada vez que ela diz. Só não somam a comissão de um contrato, que
      // é uma, e o que o extrato já trouxe (o 13º, ou o dinheiro de um dia que o extrato já mostrou). O que cai uma vez no mês (o salário, a
      // aposentadoria, o aluguel) pergunta, mesmo de quem não cadastrou
      const umaVez = ja && ganhoDeUmaVez(ja.descricao), lidoAte = () => (d.extrato?.grupos ?? []).flatMap((g) => g.ocorrencias.map((o) => o.data)).sort().pop() ?? "";
      const oMesmo = ja && it.valor != null && !it.mais && Math.abs(it.valor - ja.ganho) < (umaVez ? ja.ganho * 0.03 : 0) + 0.005 && (ja.valorSistema != null || (ja.obs === "Do extrato" && (Boolean(umaVez) || caiuEm <= lidoAte())));
      if (ja && it.valor != null && Math.abs(it.valor - ja.ganho) < 0.005 && (ja.tipo === "Fixo" || (!oMesmo && (ORDENADO.test(fold(ja.descricao)) || umaVezPorMes(ja.descricao))))) return perguntarOuSomar(chegouMais(ja, caindo, it.valor));
      if (ja && (it.valor == null || oMesmo)) return `*${ja.descricao}*${deOutroMes ? ` de ${cur.label.toLowerCase()}` : ""} já está como recebido.${prev && prevHit && !prevHit.auto && it.valor == null ? tambemSemMarcar(prevHit, prev) : ""}`;
      // Era de um mês anterior? Abate do "Saldo do mês anterior".
      if (prev && prevHit) {
        // o "Saldo do mês anterior" só leva o que não é fixo: o salário de dezembro que não caiu continua em dezembro
        // (antes abatia do saldo de outro ganho e pedia o salário de novo, para sempre)
        const saldo = noSaldoAnterior(d, prevHit) && !prevHit.dono?.separa ? cur.incomes.find((i) => i.auto && i.ganho > 0.004) : undefined;
        const seEraEste = doPassado ? `\nSe era o deste mês, mande de novo: *recebi ${prevHit.descricao.toLowerCase()}*.` : "";
        if (!saldo && cur.key === monthKeyOf(today) && caiNeste(prevHit)) return caiuDeAntes(it, prevHit, d, today, `${seEraEste}${seForOutro}`);
        const r = receive(d, saldo ?? prevHit, it.valor ?? prevHit.falta), nele = saldo || prevHit.auto ? {} : noSaldoDela(d, it, prevHit, prevHit.id, it.valor ?? prevHit.falta, today);
        const onde = saldo ? "abati do *saldo do mês anterior*" : `anotei em ${prev.label.toLowerCase()}`;
        const recibo: Recibo = { tipo: "recebido", conta: prevHit.descricao, valor: it.valor ?? prevHit.falta, cat: "Ganho", data: today, como: `de ${prev.label.toLowerCase()}` };
        const foi = prevHit.auto ? { texto: "", undo: [] } : vaiPara(d, c, saldo ? cur : prev, { id: (saldo ?? prevHit).id, nome: nomeDoTipo(prevHit), valor: it.valor ?? prevHit.falta, jaTinha: prevHit.recebido, para: it.para, quer: it.quer, ...(saldo ? { saldo: true } : {}) });
        return { line: `Recebido de *${prevHit.descricao}* (de ${prev.label.toLowerCase()}): ${onde}, ${r.texto}${foi.texto}${seEraEste}${seForOutro}`, undo: [...r.undo, ...foi.undo], ...nele, month: saldo ? cur.key : prev.key, recibo };
      }
      // Caiu antes do previsto? A comissão de um contrato fica no mês seguinte: se o dinheiro já chegou,
      // ela vem para este mês (senão contaria duas vezes: um ganho novo aqui e a comissão lá)
      const prox = c.months.find((v) => v.key === (adiado?.month ?? addMonths(cur.key, 1)));
      const proxHit = adiado ?? (prox && it.de && !it.novo ? bestMatch(it.de, prox.incomes.filter((i) => i.tipo === "Comissão" && i.falta > 0.004 && i.recebido < 0.005), (i) => i.descricao) : null);
      const bruto = proxHit ? d.incomes.find((i) => i.id === proxHit.id) : undefined;
      if (prox && proxHit && bruto) {
        const original = ops.voltaGanho(d, { ...bruto });
        const ordem = d.incomes.filter((x) => x.month === cur.key).reduce((mx, x) => Math.max(mx, x.ordem), 0) + 1;
        ops.updateIncome(d, proxHit.id, { month: cur.key, ordem, ...(adiado ? { movidoDe: adiado.movidoDe === cur.key ? undefined : adiado.movidoDe, dia: parseISO(caiuEm).d } : { movidoDe: prox.key }) });
        const r = receive(d, { ...proxHit, month: cur.key }, it.valor), nele = noSaldoDela(d, it, { ...proxHit, month: cur.key }, proxHit.id, it.valor ?? proxHit.falta, today);
        const foi = vaiPara(d, c, cur, { id: proxHit.id, nome: nomeDoTipo(proxHit), valor: it.valor ?? proxHit.falta, para: it.para, quer: it.quer });
        // caiu só uma parte do que ela tinha passado: o resto continua lá, no dia dele
        const resto = adiado && it.valor != null && it.valor < adiado.falta - 0.005 ? ops.moverGanho(d, adiado.id, prox.key).filter((u): u is { op: "deleteIncome"; id: number } => u.op === "deleteIncome") : [];
        for (const u of resto) ops.updateIncome(d, u.id, { dia: adiado!.dia ?? null });
        const recibo: Recibo = { tipo: "recebido", conta: proxHit.descricao, valor: it.valor ?? proxHit.falta, cat: "Ganho", data: today, como: `previsto para ${prox.label.toLowerCase()}` };
        return {
          line: `Recebido de *${proxHit.descricao}*: ${r.texto}. Estava previsto para ${prox.label.toLowerCase()}; como já caiu, passei para ${cur.label.toLowerCase()}.${resto.length ? ` O resto continua em ${prox.label.toLowerCase()}.` : ""}${foi.texto}`,
          undo: [...resto, original, ...foi.undo],
          ...nele,
          month: cur.key,
          recibo,
        };
      }
      // dinheiro de quem te devia: dá baixa no empréstimo (não é ganho)
      const emp = it.de ? acharEmprestimo(d, it.de) : null;
      if (emp && it.valor != null) {
        const antes = [...(d.emprestimos ?? [])].map((x) => ({ ...x }));
        const v = devolver(emp, it.valor, today);
        const falta = emAberto(emp);
        return { line: `Era do empréstimo: *${emp.pessoa}* devolveu ${money(v)}${falta > 0.004 ? `; ainda falta *${money(falta)}*` : " e quitou"}. Não conta como ganho.`, undo: [{ op: "setEmprestimos", value: antes }] };
      }
      if (it.valor != null) {
        // "recebi 640 de comissão" leva o nome da fonte que a pessoa contou; sem dizer de quê, o dia e o valor dizem
        const palpite = it.de ? null : fonteDoQueCaiu(d, it.valor, caiuEm);
        const descricao = (it.de && !it.novo && (nomeBeneficio(it.de) || acharFonte(d.fontes, it.de)?.nome)) || it.de || palpite?.fonte.nome || "Recebimento";
        const undo = ops.addIncome(d, { month: cur.key, descricao, tipo: "Outro", valorSistema: null, ganhoManual: it.valor, status: "Recebido", valorRecebido: null, obs: `Lançado pelo ${source === "whatsapp" ? "WhatsApp" : "app"}`, ...(it.data?.length === 10 ? { dia: parseISO(it.data).d } : {}) });
        if (DEVOLVIDO.test(descricao)) {
          const recibo: Recibo = { tipo: "recebido", conta: descricao, valor: it.valor, cat: "Ganho", data: today, como: "dinheiro que voltou" };
          return { line: `Voltou: *${money(it.valor)}* · ${descricao}. Volta inteiro para o livre (não é ganho, não entra na meta de guardar).${palpite ? `\nPus nesse nome porque costuma cair por agora. Se for outra coisa, mande *não é ${descricao.toLowerCase()}, é* e o nome.` : ""}`, undo, month: cur.key, recibo };
        }
        // "recebi o décimo 1500 em dezembro", dito em janeiro: o card mostra um dia de dezembro, onde o ganho ficou
        const [ay, am] = cur.key.split("-").map(Number);
        const diaNoCard = cur.key < caiuEm.slice(0, 7) ? isoDate(ay, am, daysInMonth(ay, am)) : caiuEm;
        const recibo: Recibo = { tipo: "recebido", conta: descricao, valor: it.valor, cat: "Ganho", data: diaNoCard, como: "ganho novo" };
        const pergunta = palpite ? `\nAnotei como *${descricao}*, que costuma cair por agora. Se for outra coisa, mande *não é ${descricao.toLowerCase()}, é* e o nome.` : "";
        const criou = undo.find((u): u is { op: "deleteIncome"; id: number } => u.op === "deleteIncome");
        const nele = criou && cur.key === monthKeyOf(today) ? noSaldoDela(d, it, { dia: null, tipo: "Outro", month: cur.key }, criou.id, it.valor, today) : {};
        const foi = criou ? vaiPara(d, c, cur, { id: criou.id, nome: descricao, valor: it.valor, para: it.para, quer: it.quer }) : { texto: "", undo: [] };
        return { line: `Novo ganho${deOutroMes}: *${money(it.valor)}* · ${descricao} (recebido${caiuEm !== today ? ` ${formatDay(caiuEm)}` : ""})${pergunta}${foi.texto}`, undo: [...undo, ...foi.undo], ...nele, month: cur.key, recibo };
      }
      // "joão me pagou", sem valor: devolveu tudo o que faltava (antes procurava o João nos ganhos)
      if (emp) return execute({ kind: "devolucao", pessoa: emp.pessoa, valor: null }, d, c, cur, source, today, clt);
      // "minha comissão caiu", "recebi do Pedro": o número que vier depois é o valor dela (virava um gasto)
      const nomeDela = (it.de ?? "").replace(/^(?:a |o )?(?:minha|meu) /i, "").replace(/\s+e\s+(?:veio|foi|deu|caiu)$/i, "");
      if (nomeDela) d.esperando = { nome: capitalize(nomeDela).slice(0, 40), entrada: true, em: new Date().toISOString() };
      return `Não achei “${nomeDela}” nos ganhos de ${cur.label.toLowerCase()}.\n\n${receberTexto(cur, d, today)}${nomeDela ? "\n\nSe é dinheiro novo, quanto foi? Pode mandar só o valor." : ""}`;
    }
    case "fontes": {
      const antes = [...(d.fontes ?? [])];
      if (it.previsto) {
        const r = guardarPrevisto(d, it.previsto, new Date().toISOString(), today);
        d.fontes = r.fontes;
        return { line: r.line, undo: [{ op: "setFontes", value: antes }] };
      }
      // "a comissão não vem mais": sai só o que ainda não caiu, ou o app pergunta se é de vez (naoVem.ts)
      if (it.tirar) {
        const { texto, fonte, ganho, feito, botoes, sim } = it.tirar, undo: UndoOp[] = [];
        if (sim) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim };
        if (fonte) { d.fontes = antes.filter((x) => x.id !== fonte); undo.push({ op: "setFontes", value: antes }); }
        if (ganho) {
          // o mês seguinte copia este: abre antes, para o de todo mês continuar lá
          ops.ensureMonth(d, ganho.mes);
          if (d.incomes.some((x) => x.month === ganho.mes && x.descricao === ganho.nome && fixoDeTodoMes(x))) ops.ensureMonth(d, addMonths(ganho.mes, 1));
          const i = d.incomes.find((x) => x.month === ganho.mes && x.descricao === ganho.nome && !x.auto && x.status === "Pendente");
          if (i) undo.push(...ops.deleteIncome(d, i.id));
        }
        return { line: texto, undo, botoes, ...(feito ? { feito } : {}), ...(ganho ? { month: ganho.mes } : {}) };
      }
      // "não recebo mais o reembolso", de quem tem o "Reembolso de combustível": é ele
      const guardados = [...antes.map((x) => x.nome), ...cur.incomes.filter((i) => fixoDeTodoMes(i)).map((i) => i.descricao)];
      // "recebo uns 2.800 dia 5", de quem já tem o salário de 2.800 no dia 5: é ele, e não uma renda nova (contava duas vezes)
      const oMesmo = (x: FonteDita) => {
        if (!x.semNome || x.acabou || x.de == null) return null;
        const dela = cur.incomes.find((i) => fixoDeTodoMes(i) && i.ganho > 0.004 && i.ganho >= x.de! * 0.85 && i.ganho <= (x.ate ?? x.de!) * 1.15 && (!x.dias.length || !i.dia || x.dias.some((n) => Math.abs(n - i.dia!) <= 3)));
        return dela ?? null;
      };
      const ditos = new Map<string, number>();
      const ditasAgora = it.fontes.flatMap(fixoEmDias).map((x) => {
        const ja = oMesmo(x);
        if (ja && !x.fixo) { ditos.set(ja.descricao, r2((x.de! + (x.ate ?? x.de!)) / 2)); return { ...x, nome: ja.descricao, fixo: true, de: ja.ganho, ate: ja.ganho, semNome: undefined }; }
        // "o reembolso agora vem dia 12", com um reembolso só guardado: é o de combustível
        // (e o salário em dois dias continua sendo dois: "Salário" e "Salário (dia 20)")
        return x.semNome || /\(dia \d+\)$/.test(x.nome) ? x : { ...x, nome: nomeGuardado(x.nome, guardados) ?? x.nome };
      });
      const sobreAntes = [...(d.sobre ?? [])];
      const undo: UndoOp[] = [];
      let month: string | undefined;
      const fixas: { nome: string; valor: number; dia: number | null; ja?: boolean; dito?: number }[] = [];
      // o salário deste mês já caiu inteiro, e agora ele vem em dois dias: o que caiu fica como está, e o novo começa no mês que vem
      const emDois = ditasAgora.find((x) => / \(dia \d+\)$/.test(x.nome))?.nome.replace(/ \(dia \d+\)$/, "") ?? "Salário";
      const emPartes = ditasAgora.filter((x) => x.fixo && !x.acabou && x.de != null && x.nome.replace(/ \(dia \d+\)$/, "") === emDois);
      const jaCaiu = emPartes.length > 1 && cur.key === monthKeyOf(today) && cur.incomes.some((i) => !i.auto && i.tipo === "Fixo" && i.recebido > 0.004 && ehDaFonte(i.descricao, { nome: emDois }));
      const aPartirDe = jaCaiu ? addMonths(cur.key, 1) : undefined;
      // o que é sempre o mesmo valor entra nos ganhos de todo mês, como sempre; sem o valor, pergunta
      for (const f of ditasAgora.filter((x) => x.fixo && !x.acabou && x.de != null)) {
        // "recebo 300 todo dia 10", de quem já tem um salário de 2.800: é outro dinheiro, não o salário novo
        const nome = (f.semNome && nomeDoOutroGanho(cur.incomes, f.nome, f.de!, f.dias[0] ?? null)) || f.nome;
        const era = cur.incomes.find((i) => i.descricao === nome && fixoDeTodoMes(i));
        const r = execute({ kind: "ganhoFixo", descricao: nome, valor: f.de!, dia: f.dias[0] ?? null, ...(aPartirDe && emPartes.includes(f) ? { aPartirDe } : {}) }, d, c, cur, source, today, clt);
        if (typeof r === "string") continue;
        undo.push(...r.undo);
        month = aPartirDe ? cur.key : r.month;
        fixas.push({ nome, valor: f.de!, dia: f.dias[0] ?? null, ja: era != null && Math.abs(era.ganho - f.de!) < 0.005 && (!f.dias[0] || era.dia === f.dias[0]), ...(ditos.has(nome) ? { dito: ditos.get(nome) } : {}) });
      }
      // "Loja Azul é a comissão", sem dizer quando: o dia é o que os extratos mostram
      const doExtrato = ditasAgora.some((x) => x.tambem?.length) ? fontesNoExtrato(d.historico, [], [], today) : [];
      const comDia = ditasAgora.map((x) => {
        const v = x.dias.length || x.semana != null || acharFonte(antes, x.nome)?.dias.length ? undefined : doExtrato.find((e) => ehDaFonte(e.nome, x));
        return v ? { ...x, dias: [v.dia] } : x;
      });
      // "recebo salário dia 5" sem o valor: se ele já está nos ganhos, vale o que está (com o dia dito agora); se não, pergunta
      const semValor: typeof ditasAgora = [];
      for (const f of ditasAgora.filter((x) => x.fixo && !x.acabou && x.de == null)) {
        const inc = cur.incomes.find((i) => !i.auto && i.tipo === "Fixo" && i.ganho > 0.004 && ehDaFonte(i.descricao, f));
        if (!inc) { semValor.push(f); continue; }
        const dia = f.dias[0] ?? inc.dia ?? null;
        if (dia && dia !== inc.dia) { undo.push(...ops.updateIncome(d, inc.id, { dia })); month = cur.key; }
        fixas.push({ nome: inc.descricao, valor: inc.ganho, dia, ja: dia === inc.dia });
      }
      // "não recebo mais salário": o ganho de todo mês para de se repetir (o que já caiu fica onde está)
      const parou: { nome: string; tirou: number }[] = [];
      for (const f of ditasAgora.filter((x) => x.acabou)) {
        const i = d.incomes.filter((x) => fixoDeTodoMes(x) && ehDaFonte(x.descricao, f)).sort((a, b) => b.month.localeCompare(a.month))[0];
        if (!i) continue;
        const r = ops.fixoAcabou(d, i, today);
        undo.push(...r.undo);
        parou.push({ nome: f.nome, tirou: r.tirou });
        month ??= cur.key;
      }
      if (semValor.length) d.esperando = { nome: semValor[0].nome, entrada: true, em: new Date().toISOString(), fixo: { dia: semValor[0].dias[0] ?? null } };
      d.fontes = juntarFontes(antes, comDia, new Date().toISOString());
      const sobre = (it.sobre ?? []).map(limparSobre).filter((x) => x.length >= 6).slice(0, 5);
      if (sobre.length) d.sobre = juntarSobre(sobreAntes, sobre);
      const ditas = ditasAgora.filter((x) => !x.fixo && !x.acabou);
      const variam = ditas.map((x) => acharFonte(d.fontes, x.nome)).filter((x) => x != null).map((fonte) => ({ fonte, previsao: preverFonte(fonte, d, today) }));
      undo.push({ op: "setFontes", value: antes, sobre: sobreAntes });
      // a que varia e ninguém sabe quanto vem: pergunta, e a resposta pode ser só "entre 500 e 1.200"
      const semFaixa = semValor.length ? null : variam.find((x) => !x.previsao)?.fonte.nome ?? null;
      if (semFaixa) d.esperando = { nome: semFaixa, entrada: true, em: new Date().toISOString(), faixa: true };
      return {
        line: respostaDasFontes({
          fixas, variam, sobre, parou, semFaixa, ...(it.faltou ? { faltou: it.faltou } : {}), mes: soMes(cur), ditas,
          ...(aPartirDe ? { comecaEm: monthName(aPartirDe).toLowerCase() } : {}),
          acabaram: ditasAgora.filter((x) => x.acabou && (parou.some((y) => y.nome === x.nome) || acharFonte(antes, x.nome))).map((x) => x.nome),
          naoAchei: ditasAgora.filter((x) => x.acabou && !parou.some((y) => y.nome === x.nome) && !acharFonte(antes, x.nome)).map((x) => x.nome),
          semValor,
          jaFixa: variam.flatMap(({ fonte }) => cur.incomes.filter((i) => !i.auto && i.tipo === "Fixo" && i.ganho > 0.004 && acharFonte([fonte], i.descricao)).slice(0, 1).map((i) => ({ nome: i.descricao, valor: i.ganho }))),
        }),
        undo,
        feito: [ditasAgora.length ? `como você recebe (${ditasAgora.map((x) => x.nome.toLowerCase()).join(", ")})` : "", sobre.length ? `o que você me contou (${cortar(sobre.join("; "), 160)})` : ""].filter(Boolean).join(" e ") || "o que você me contou",
        ...(month ? { month } : {}),
      };
    }
    case "conversa":
      if (it.contas) {
        d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), contas: it.contas };
        return { line: "", fim: it.texto, undo: [], botoes: [{ texto: "todo mês", titulo: "Todo mês" }, { texto: "só desta vez", titulo: "Só desta vez" }] };
      }
      if (it.espera) { d.esperando = { nome: "", entrada: true, em: new Date().toISOString(), frase: it.espera.frase, sim: it.espera.sim }; return { line: "", fim: it.texto, undo: [], botoes: it.espera.botoes }; }
      return it.texto;
    case "retorno": {
      // com os avisos desligados (ou se a pessoa pediu para não perguntar), não promete o que não vai fazer
      if (it.noTeste && noModoTeste()) { const n = weekday(it.data); return `Aqui no teste eu não te chamo. Na conta de verdade eu perguntaria ${n % 6 ? "na" : "no"} ${DIAS_SEMANA[n]}, ${ddmm(it.data)}: “${it.pergunta}”`; }
      if (d.semIniciativa || d.lembretes.modo === "off") return "";
      const antes = [...(d.retornos ?? [])];
      d.retornos = juntarRetorno(antes, { data: it.data, pergunta: it.pergunta }, new Date().toISOString());
      // a lista está cheia de combinados mais próximos: não promete o que não vai fazer
      if (!d.retornos.some((r) => r.data === it.data)) return "";
      const n = daysBetween(today, it.data);
      return { line: n === 1 ? "Amanhã eu te pergunto como foi." : n <= 7 ? `${DIAS_SEMANA[weekday(it.data)].replace(/^./, (x) => x.toUpperCase())} eu te pergunto como foi.` : `Dia ${formatDay(it.data)} eu te pergunto como foi.`, undo: [{ op: "setRetornos", value: antes }] };
    }
    case "guardar": {
      if (!it.mesCerto && it.data && it.data.slice(0, 7) !== cur.key) {
        const mv = c.months.find((v) => v.key === it.data!.slice(0, 7));
        if (!mv) return `${monthName(it.data.slice(0, 7))} é antes de você começar no app, e o que aconteceu antes não entra nas contas. Não anotei.`;
        return execute({ ...it, mesCerto: true }, d, c, mv, source, today, clt);
      }
      if (it.valor < 0) {
        const r = tirarDoGuardado(d, c, cur, -it.valor, it.destino, today);
        // o gasto veio na mesma mensagem: não pede de novo
        return it.comGasto && typeof r !== "string" ? { ...r, line: r.line.replace(/\n[^\n]*anote o gasto também\.$/, "") } : r;
      }
      const repetido = jaGuardou(d, cur.key, it.valor);
      if (repetido) return repetido;
      const novo = r2((cur.guardado ?? 0) + it.valor);
      const undo = ops.setGuardado(d, cur.key, novo);
      // "tenho 800 guardado" e depois "guardei 800" (o botão): é o mesmo dinheiro, não soma duas vezes
      if (Math.abs(guardadoContado(d) - it.valor) < 0.005 && Math.abs(c.overview.totalGuardado - (d.settings.guardadoBase ?? 0)) < 0.005) {
        undo.push({ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [], guardadoBase: d.settings.guardadoBase ?? null });
        d.sobre = semGuardadoContado(d.sobre);
      }
      const plano = it.destino ? bestMatch(it.destino, d.metas, (m) => m.nome) : null;
      if (plano) {
        undo.push({ op: "setMetaAtual", id: plano.id, value: plano.atual });
        plano.atual = r2(plano.atual + it.valor);
        const falta = Math.max(0, plano.alvo - plano.atual);
        return {
          line: `Guardado no plano *${plano.nome}*: ${money(it.valor)}\nAgora ${money(plano.atual)} de ${money(plano.alvo)} (${pct(plano.alvo ? plano.atual / plano.alvo : 0)})${falta > 0.004 ? `. Faltam ${money(falta)}.` : ". Plano completo!"}\nGuardado no mês: ${money(novo)}`,
          undo,
          month: cur.key,
          recibo: { tipo: "guardado", conta: `Plano ${plano.nome}`, valor: it.valor, cat: "Guardado", data: today, como: `${pct(plano.alvo ? plano.atual / plano.alvo : 0)} do plano` },
        };
      }
      const p = cur.comeco
        ? d.settings.metaGuardar > 0 ? `\nPrimeiro mês: conta o que você guardou de fato. ${caminhoTexto(c, cur, d.settings.metaGuardar)}` : ""
        : cur.guardadoPrevisto ? ` · ${pct(novo / cur.guardadoPrevisto)} da meta de ${money(cur.guardadoPrevisto)}` : "";
      const recibo: Recibo = { tipo: "guardado", conta: "Guardado no mês", valor: it.valor, cat: "Guardado", data: today, como: `total ${money(novo)}${!cur.comeco && cur.guardadoPrevisto ? ` · ${pct(novo / cur.guardadoPrevisto)} da meta` : ""}` };
      return { line: `Guardado${it.mesCerto && cur.key !== monthKeyOf(today) ? ` em ${cur.label.toLowerCase()}` : ""}: *${money(it.valor)}*. Total no mês ${money(novo)}${p}`, undo, month: cur.key, recibo };
    }
    case "faturaMes":
      return faturaDoMes(it, d, source, today);
    case "contaAvulsa": {
      const mes = it.data.slice(0, 7);
      const dia = Number(it.data.slice(8, 10));
      const nome = it.conta.slice(0, 60);
      if (it.valor == null) return `Quanto é ${/^[aeiou]/i.test(nome) ? "o" : "a"} *${nome}*? Mande de novo com o valor, por exemplo: *me lembra de pagar ${nome} dia ${dia}, 350*.`;
      ops.ensureMonth(d, mes);
      // "me lembra de pagar a luz dia 28, 210" com a Luz já cadastrada: é a mesma conta (antes entrava duas vezes)
      const doMes = computeAll(datasetOf(d), today).months.find((v) => v.key === mes);
      const fixa = it.codigo ? undefined : doMes?.recorrentes.find((r) => !r.pago && fold(r.recurring.conta).trim() === fold(nome).trim());
      if (doMes && fixa) {
        const r = valorDaContaNoMes(d, doMes, nome, it.valor, today);
        const texto = r == null ? "" : typeof r === "string" ? r : r.line;
        const nota = `*${fixa.recurring.conta}* já está nas suas contas fixas${fixa.recurring.dia ? ` (dia ${fixa.recurring.dia})` : ""}, então não criei outra: eu já aviso dela.`;
        return r == null || typeof r === "string" ? `${nota}\n${texto}` : { ...r, line: `${nota}\n${texto}` };
      }
      const undo = ops.addBill(d, { month: mes, conta: nome, valor: it.valor, dia, pago: false, tipo: "Fixa", origem: source, previsto: true, ...(it.codigo ? { codigo: it.codigo, forma: "boleto" as const } : {}) });
      const quando = formatDay(it.data);
      if (it.codigo) {
        const pagou = it.data < today ? `\nO vencimento já passou: se já pagou, mande *paguei ${nome.toLowerCase()}*.` : `\nSe já pagou, mande *paguei ${nome.toLowerCase()}*.`;
        const dia = it.semVencimento ? `\nO código não traz o vencimento: coloquei para hoje. Se for outro dia, toque na conta no Mês e mude o dia.` : "";
        return { line: `Anotei o boleto *${nome}* · ${money(it.valor)} · vence ${quando}. No dia eu aviso com o código para copiar; ele também fica na conta, no Mês.${dia}${pagou}`, undo, month: mes };
      }
      return { line: `Anotei *${nome}* · ${money(it.valor)} · vence ${quando}. Entra nas contas de ${monthName(mes).toLowerCase()}, aparece na Agenda e no seu calendário, e eu aviso no dia.`, feito: `${nome} · ${money(it.valor)} · vence ${quando}`, undo, month: mes };
    }
    case "gastoPrevisto": {
      const nome = it.descricao.replace(/[*_~`]/g, "").trim().slice(0, 60) || "Gasto previsto";
      const semNome = fold(nome) === "gasto previsto";
      const v = String(it.valor).replace(".", ",");
      const ex = semNome ? `gasto ${v}` : `${nome.toLowerCase()} ${v}`;
      // o cartão e as vezes vão junto na pergunta do dia (sumiam, e o gasto virava dinheiro separado)
      const meio = it.noCartao ? ` no cartão${it.cartao ? ` do ${it.cartao}` : ""}${it.parcelas ? ` em ${it.parcelas}x` : ""}` : "";
      if (!it.data && it.mes) {
        const [, mm] = it.mes.split("-");
        // "dia 10", logo depois, completa
        d.esperando = { nome, entrada: false, em: new Date().toISOString(), frase: `vou gastar ${v}${meio}${semNome ? "" : ` com ${nome.toLowerCase()}`} dia {dia}/${mm}` };
        return `Para que dia de ${monthName(it.mes).toLowerCase()} é ${semNome ? "esse gasto" : `*${nome}*`} (${money(it.valor)})? Mande com o dia, por exemplo: *vou gastar ${v}${meio}${semNome ? "" : ` com ${nome.toLowerCase()}`} dia 10/${mm}*. Se não sabe o dia, use o último do mês.`;
      }
      if (!it.data)
        return `Para quando é ${semNome ? "esse gasto" : `*${nome}*`} (${money(it.valor)})? Mande com o dia, por exemplo: *${meio ? `quarta vou gastar ${v}${meio}${semNome ? "" : ` com ${nome.toLowerCase()}`}` : `${ex} pra quarta`}*.\nSe já gastou, mande só *${ex}${meio}*.`;
      // dia que já passou: é um gasto que aconteceu
      if (it.data < today) return execute({ kind: "gasto", valor: it.valor, descricao: nome, data: it.data, noCartao: Boolean(it.noCartao), ...(it.parcelas ? { parcelas: it.parcelas } : {}), ...(it.cartao ? { cartao: it.cartao } : {}) }, d, c, cur, source, today, clt);
      const mes = monthKeyOf(it.data);
      const dia = parseISO(it.data).d;
      ops.ensureMonth(d, mes);
      // no cartão, o dinheiro sai na fatura: não é separado do livre deste mês (a não ser que a fatura vença nele)
      const cartoes = listaCartoes(d.settings), noCartao = Boolean(it.noCartao) && cartoes.length > 0;
      const ditos = noCartao && it.cartao ? cartoesDaPista(it.cartao, cartoes) : [], cart = ditos.length === 1 ? ditos[0] : null, vezes = noCartao && it.parcelas && it.parcelas > 1 ? it.parcelas : null;
      const undo = ops.addBill(d, { month: mes, conta: nome, valor: it.valor, dia, pago: false, tipo: "Variável", origem: source, previsto: true, ...(it.aPagar && !noCartao ? { aPagar: true as const } : {}), ...(noCartao ? { noCartao, vaiNoCartao: true, forma: "credito" as const, parcelas: vezes, ...(cart && cart.id !== "principal" ? { cartaoId: cart.id } : {}) } : {}) });
      const novo = undo.find((u): u is { op: "deleteBill"; id: number } => u.op === "deleteBill")?.id;
      const separado = novo != null ? tirarDoSeparado(d, c, novo, categorizarCom(nome, d.regrasCategoria), undo) : "";
      const fatura = noCartao ? faturaDaCompra(d.bills.find((b) => b.id === novo)!, cartoes)?.primeira : null;
      const amanha = addDays(today, 1);
      const quando = it.data === today ? "hoje" : it.data === amanha ? `amanhã (${formatDay(it.data)})` : `${DIAS_SEMANA[weekday(it.data)]} (${formatDay(it.data)})`;
      const mesmoMes = mes === monthKeyOf(today);
      const livreDepois = mesmoMes ? computeAll(datasetOf(d), today).months.find((v) => v.key === mes) : null;
      const livreTxt = livreDepois && !semGanhoNoMes(livreDepois, today) ? ` ${comoFicaOMes(livreDepois)}` : "";
      const pagar = `*paguei ${nome.toLowerCase()}*`;
      const resto = `${deJuros(it)}\nQuando gastar, mande ${pagar} (se o valor mudou, mande junto o valor certo).`;
      return {
        // em qual fatura ele entra vai na linha do fim, como na compra
        line: fatura && fatura > mes
          ? `Anotei como *previsto*${it.data === today ? " para hoje" : ""}: ${nome} · ${money(it.valor)}${vezes ? ` em ${vezes}x de ${money(r2(it.valor / vezes))}` : ""}${it.data === today ? "" : ` · ${quando}`} · ${cart && cartoes.length > 1 ? `cartão ${rotuloCartao(cart, cartoes)}` : "no cartão"}. Não conta como gasto de hoje${it.data === today ? "" : ", e no dia eu lembro"}.${resto}`
          : separado
          ? `Anotei como *previsto*${it.data === today ? " para hoje" : ""}: ${nome} · ${money(it.valor)}${it.data === today ? "" : ` · ${quando}, e no dia eu lembro`}.${separado}${livreTxt}${resto}`
          : it.data === today
          ? `Anotei como *previsto* para hoje: ${nome} · ${money(it.valor)}. Já separei do livre de ${monthName(mes).toLowerCase()}.${livreTxt}${resto}`
          : `Anotei como *previsto*: ${nome} · ${money(it.valor)} · ${quando}. Não conta como gasto de hoje: já separei do livre de ${monthName(mes).toLowerCase()} e no dia eu lembro.${livreTxt}${resto}`,
        // o "Desfeito" diz o gasto, e não a conta do mês de antes
        feito: `Anotei como previsto: ${nome} · ${money(it.valor)} · ${quando}`,
        undo,
        month: mes,
        ...(noCartao && !cart && cartoes.length > 1 && novo != null ? { qualCartao: novo } : {}),
      };
    }
    case "metaGuardar": {
      const antes = d.settings.metaGuardar;
      let nova: number;
      let conta = "";
      const undo: UndoOp[] = [{ op: "setMetaGuardar", value: antes, ...(d.settings.guardarDesde ? { desde: d.settings.guardarDesde } : {}) }];
      const { guardarDesde: _desde, ...semDesde } = d.settings;
      void _desde;
      if (it.pct === 0) {
        d.settings = { ...semDesde, metaGuardar: 0, guardarEscolha: today };
        const line = "Combinado: não separo nada, tudo que sobra aparece livre para gastar. Se um dia quiser guardar, mande, por exemplo, *quero guardar 10% por mês*.";
        return antes > 0.0005 ? { quieto: `a meta de guardar (voltou para ${pct(antes)})`, undo, line } : line;
      }
      if (it.pct != null) nova = it.pct / 100;
      else {
        const valor = it.valor ?? 0;
        // quem escolhe no começo: a conta é com o que entra todo mês, não com o que já estava no banco este mês
        const porMes = escolheGuardar(d.settings) ? entraPorMes(cur) : 0;
        const entra = porMes > 0.004 ? porMes : entraSemDono(cur);
        if (!(entra > 0.004)) return `Para guardar ${money(valor)} por mês eu preciso saber quanto entra. Mande o seu ganho (por exemplo: *salário 3000 dia 5*) e peça de novo. Ou diga em porcentagem: *quero guardar 20% por mês*.`;
        // a meta é uma parte do que entra: arredonda para cima, para o valor pedido caber
        nova = Math.ceil((valor / entra) * 100 - 1e-9) / 100;
        conta = `Com ${money(entra)} ${porMes > 0.004 ? "por mês" : `entrando em ${monthName(cur.key).toLowerCase()}`}, guardar ${money(valor)} é ${pct(nova)} do que entra (${money(r2(entra * nova))}). `;
      }
      if (!(nova >= 0.01) || nova > 0.95) return it.pct != null ? "A meta de guardar vai de 1% a 95% do que entra. Por exemplo: *quero guardar 20% por mês*." : `${conta}Isso passa do que dá para guardar (o máximo é 95% do que entra). Mande um valor menor.`;
      if (Math.abs(nova - antes) < 0.0005) {
        if (escolheGuardar(d.settings) && !d.settings.guardarEscolha) d.settings = { ...d.settings, guardarEscolha: today };
        return `${conta}A sua meta de guardar já é *${pct(nova)}* do que entra.`;
      }
      if (antes < 0.0005) {
        // começa a guardar agora: se este mês já não tem sobra para isso (ou começou no fim dele), vale do próximo em diante
        const separa = r2(Math.max(0, r2(cur.ganhos * nova) - (cur.guardado ?? 0)));
        const proximo = cur.key === monthKeyOf(today) && (cur.comeco || livreDoMes(cur).livre - separa < 0) ? addMonths(cur.key, 1) : null;
        d.settings = { ...semDesde, metaGuardar: nova, guardarEscolha: today, ...(proximo ? { guardarDesde: proximo } : {}) };
        const quando = proximo ? `Como ${monthName(cur.key).toLowerCase()} já está ${cur.comeco ? "no fim" : "apertado"}, começo em *${monthName(proximo).toLowerCase()}*.` : "O livre deste mês já conta com isso.";
        return { quieto: "a meta de guardar", undo, line: `${conta}Combinado: vou separar *${pct(nova)}* do que entra todo mês e mostrar só o resto como livre. ${quando}\nPara mudar: *quero guardar 20% por mês* ou *não quero guardar*.` };
      }
      d.settings = { ...d.settings, metaGuardar: nova, ...(escolheGuardar(d.settings) ? { guardarEscolha: today } : {}) };
      return { quieto: `a meta de guardar (voltou para ${pct(antes)})`, undo, line: `${conta}Mudei a sua meta de guardar de ${pct(antes)} para *${pct(nova)}* do que entra. O livre dos meses já conta com isso.\nPara voltar: *quero guardar ${String(Math.round(antes * 1000) / 10).replace(".", ",")}% por mês*.` };
    }
    case "resumoHora": {
      if (it.h == null) {
        d.lembretes = { ...d.lembretes, semResumo: it.pausar };
        return it.pausar ? "Combinado: paro o resumo da manhã. Os avisos de conta continuam. Para voltar, mande *volta o resumo*." : `Combinado: o resumo da manhã volta${d.lembretes.abertura ? ` às ${d.lembretes.abertura.h}h${d.lembretes.abertura.m ? String(d.lembretes.abertura.m).padStart(2, "0") : ""}` : " às 8h"}.`;
      }
      const h = Math.min(11, Math.max(5, it.h));
      d.lembretes = { ...d.lembretes, abertura: { h, m: h === it.h ? it.m : 0 }, semResumo: false };
      const hora = `${h}h${h === it.h && it.m ? String(it.m).padStart(2, "0") : ""}`;
      return `Combinado: o resumo da manhã chega às *${hora}*${h !== it.h ? " (o resumo da manhã vai das 5h às 11h)" : ""}.`;
    }
    case "categoriaNova": {
      const nome = it.nome.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
      if (!nome) return "Qual o nome da categoria? Por exemplo: *cria a categoria Pet*.";
      const ja = categoriaValida(nome, d.categoriasProprias);
      if (ja) return `A categoria *${ja}* já existe. Para mandar gastos para ela: *${ja === "Outros" ? "padaria" : "ração"} é sempre ${ja}*.`;
      d.categoriasProprias = [...(d.categoriasProprias ?? []), nome.charAt(0).toUpperCase() + nome.slice(1)].slice(0, 30);
      const criada = d.categoriasProprias[d.categoriasProprias.length - 1];
      return `Categoria *${criada}* criada. Para os gastos irem sozinhos para ela, mande uma regra: *ração é sempre ${criada}*. Também dá para escolher ao editar um gasto.`;
    }
    case "regraCategoria": {
      const termo = it.termo.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
      const cat = categoriaValida(it.categoria, d.categoriasProprias);
      if (!cat) return `Não tenho a categoria *${it.categoria}*. Para criar: *cria a categoria ${it.categoria}*. As que existem: ${todasCategorias(d.categoriasProprias).join(", ")}.`;
      if (!termo) return "Qual nome vai sempre para essa categoria? Por exemplo: *padaria é sempre Alimentação*.";
      d.regrasCategoria = [...(d.regrasCategoria ?? []).filter((r) => fold(r.termo) !== fold(termo)), { termo, categoria: cat }].slice(-100);
      // o que já estava anotado (sem categoria escolhida à mão) muda junto
      const afetados = d.bills.filter((b) => !b.categoria && regraDe(b.conta, d.regrasCategoria)?.categoria === cat).length;
      return `Combinado: tudo com “${termo}” no nome vai para *${cat}*.${afetados ? ` Já mudei ${afetados === 1 ? "1 lançamento que estava anotado" : `${afetados} lançamentos que estavam anotados`}.` : ""}`;
    }
    case "pergunta": {
      if (it.tipo === "maiores") return maioresGastos(c, it.mes ?? cur.key, it.n ?? 3);
      if (it.tipo === "comparar") return compararComPassado(c, today);
      if (it.tipo === "comprometido") {
        const mes = it.mes ?? addMonths(cur.key, 1);
        const m = mesCalculado(c, datasetOf(d), mes, today);
        return m ? comprometido(m, d.settings.metaGuardar) : `Ainda não consigo ver ${monthName(mes).toLowerCase()}.`;
      }
      if (it.tipo === "categoriaMeses") return categoriaMesAMes(c, it.filtro ?? "", it.n ?? 4, today, d);
      if (it.tipo === "saldoDias") {
        const p = projecaoSaldo(c, cur, d, today);
        return textoProjecao(p, monthName(cur.key).toLowerCase()) + (antigasEmLinha(p, p ? contei : [], p ? ficam : []) ? `\n\n${antigasEmLinha(p, p ? contei : [], p ? ficam : [])}` : "");
      }
      if (it.tipo === "relatorio") {
        const mes = it.mes ?? cur.key;
        if (!c.months.some((v) => v.key === mes)) return `Ainda não tenho ${monthName(mes).toLowerCase()} anotado.`;
        return `Relatório de ${monthName(mes).toLowerCase()}: ${urlDoApp()}/relatorio/${mes}\nAbre no app; lá dá para salvar em PDF ou baixar a planilha. Também fica no Resumo → Relatório do mês.`;
      }
      return porForma(c, it.mes ?? cur.key, it.filtro ?? "", d.settings);
    }
    case "livre":
      return responderPergunta(it.plano, c, d, today);
    case "explicar":
      return explicar(it.tema);
    case "emprestimo": {
      if (!(it.valor > 0) && it.pessoa) {
        d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: `emprestei {v} para ${it.pessoa}` };
        return { line: `Quanto você emprestou para *${capitalize(it.pessoa)}*? Pode mandar só o valor.`, undo: [] };
      }
      if (!(it.valor > 0)) return "Quanto você emprestou? Por exemplo: *emprestei 200 pra Ana*.";
      const antes = [...(d.emprestimos ?? [])].map((e) => ({ ...e }));
      const e = emprestar(d, it.pessoa, it.valor, it.data ?? today, it.vence);
      if (it.daConta) e.daConta = it.daConta;
      const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
      return {
        line: `Anotado: *${e.pessoa}* te deve *${money(e.valor)}*${e.vence ? `, devolve dia ${ddmm(e.vence)} (eu aviso no dia)` : it.data ? `, emprestado em ${ddmm(it.data)}` : ""}. Não entra como gasto; quando voltar, também não conta como ganho. Para dar baixa: *${e.pessoa} me devolveu ${String(e.valor).replace(".", ",")}*.`,
        feito: `${e.pessoa} te deve ${money(e.valor)}`,
        undo: [{ op: "setEmprestimos", value: antes }],
      };
    }
    case "devolucao": {
      if (it.vai != null) return vaiDevolver(d, it.pessoa, it.valor ?? 0, it.vai);
      const e = acharEmprestimo(d, it.pessoa);
      if (!e) {
        // o dinheiro entrou mesmo sem o empréstimo anotado: sem registro, ele sumia da conta do mês
        const quem = /^(?:meus?|minhas?)\b/i.test(it.pessoa) ? it.pessoa : capitalize(it.pessoa), outros = abertos(d).length ? `\n\n${quemMeDeveTexto(d, today)}` : "";
        if (!it.valor) return `Não tenho empréstimo de *${quem}* anotado. Se entrou dinheiro, mande com o valor: *recebi 50 de ${quem}*.${outros}`;
        return ofereceAnotar(d, `Não tenho empréstimo de *${quem}* anotado. Anoto os *${money(it.valor)}* como dinheiro que entrou?${outros}`, `recebi ${emReais(it.valor)} de volta de ${quem}`, today);
      }
      const antes = [...(d.emprestimos ?? [])].map((x) => ({ ...x }));
      const v = devolver(e, it.valor, today);
      const falta = emAberto(e);
      return {
        line: falta > 0.004 ? `Baixa: *${e.pessoa}* devolveu ${money(v)}. Ainda falta *${money(falta)}*.` : `Baixa: *${e.pessoa}* devolveu ${money(v)} e quitou o empréstimo.`,
        undo: [{ op: "setEmprestimos", value: antes }],
      };
    }
    case "quemDeve":
      return quemMeDeveTexto(d, today);
    case "compromisso": {
      // "Pagar a internet só", dia 10: não é um lembrete, é o dia da conta que muda (Lucas, 30/12)
      const daConta = it.vaiPagar && it.data ? lerAdiarConta(`vou ${it.titulo} dia ${ddmm(it.data)}`, c, today) : null;
      if (daConta) return adiarConta(daConta, d, c, cur, today, contasTexto);
      const pedido = it.tipo === "lembrete" ? `me lembra de ${minuscula(it.titulo)}` : `marca ${minuscula(it.titulo)}`;
      if (it.repeteFalta === "util") return `Pelo dia útil eu ainda não sei repetir, porque ele muda de data todo mês. Mande com o dia do mês, por exemplo: *${pedido} todo dia 6*.`;
      if (it.repeteFalta === "horas") return `Eu repito por dia, por semana e por mês. De tantas em tantas horas, peça um para cada horário: *${pedido} todo dia às 8h*, depois *${pedido} todo dia às 16h*.`;
      if (it.repeteFalta === "semana") return `Em que dia da semana? Por exemplo: *${pedido} toda segunda${it.hora ? ` às ${horaBonita(it.hora)}` : " às 8h"}*.`;
      if (it.repeteFalta === "mes") return `Em que dia do mês? Por exemplo: *${pedido} todo dia 10${it.hora ? ` às ${horaBonita(it.hora)}` : ""}*.`;
      if (it.repeteFalta === "ano") return `Em que dia do ano? Por exemplo: *${pedido} todo ano dia 5/3*.`;
      if (!it.data && it.mes) return `Em que dia de ${monthName(it.mes).toLowerCase()}? Por exemplo: *${pedido} dia 10/${it.mes.slice(5)}${it.hora ? ` às ${horaBonita(it.hora)}` : ""}*.`;
      if (!it.data && /\b(?:vencer|vence|vencimento)\b/.test(fold(it.titulo))) return "Das contas eu já aviso antes de vencer e no dia, sem você pedir. A hora e quantas vezes você escolhe no app, em *⋯ → Ajustes*.";
      if (!it.data && /\b(?:por|cada|toda) semana$/.test(fold(it.titulo))) return `Em que dia da semana? Por exemplo: *${pedido.replace(/ (?:por|cada|toda) semana$/i, "")} toda segunda às 10h*.`;
      // a resposta curta ("dia 10") completa este pedido, e não outra pergunta de antes
      if (!it.data || it.data < today) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), frase: `${pedido} {quando}${it.hora ? ` às ${horaBonita(it.hora)}` : ""}` };
      if (!it.data) return `Para quando? Por exemplo: *${pedido} ${it.tipo === "lembrete" ? "amanhã às 10h" : "dia 15 às 14h"}*.`;
      if (it.data < today) return `Esse dia já passou (${it.data.slice(8, 10)}/${it.data.slice(5, 7)}). Para quando é?`;
      const antes = [...(d.compromissos ?? [])].map((x) => ({ ...x }));
      const novo = adicionarCompromisso(d, { titulo: it.titulo, data: it.data, hora: it.hora, tipo: it.tipo, ...(it.repete ? { repete: it.repete } : {}), ...(it.antes ? { antes: it.antes } : {}) });
      if (novo.repete) {
        const sai = it.tipo === "lembrete" ? avisoDoLembrete(novo, today, minutoDoDia()) : null;
        const vezes = novo.repete.a === "ano" ? "" : ` O primeiro é ${quandoTexto({ data: novo.data }, today)}.`;
        const avisa = it.tipo === "lembrete" ? "" : ` Te aviso ${novo.repete.a === "mes" || novo.repete.a === "ano" ? "na véspera e " : ""}no dia.`;
        return { line: `${it.tipo === "lembrete" ? "Combinado: te lembro de" : "Marquei na sua agenda:"} *${novo.titulo}* ${quandoOuRepete(novo, today)}.${vezes}${avisa}${sai ? ` ${sai}` : ""} Para parar: *desmarca ${minuscula(novo.titulo)}*.`, undo: [{ op: "setCompromissos", value: antes }] };
      }
      const quando = quandoTexto(novo, today);
      // depois das 23h e de madrugada não roda aviso: diz quando ele sai de fato
      const saiQuando = it.tipo === "lembrete" ? avisoDoLembrete(novo, today, minutoDoDia()) : null;
      const linha = it.tipo === "lembrete"
        ? `Combinado: te lembro de *${novo.titulo}* ${quando}${novo.hora ? "" : " (de manhã)"}.${saiQuando ? ` ${saiQuando}` : ""}`
        : `Marquei na sua agenda: *${novo.titulo}* · ${quando}. ${avisosQueCabem(novo.data, novo.hora, today, minutoDoDia(), novo.antes)}`;
      // sem o calendário ligado, não promete: diz onde ligar (só na primeira vez)
      const onde = d.calendario ? "Também aparece na Agenda e no seu calendário." : `Também aparece na Agenda do app.${antes.length ? "" : " Para ver no calendário do celular, ligue em *Ajustes → Calendário*."}`;
      return { line: `${linha} ${onde}`, undo: [{ op: "setCompromissos", value: antes }] };
    }
    case "verAgenda":
      return agendaTexto(d, today, it.data, contasPelaFrente(c, datasetOf(d), today, it.data));
    case "desmarcar": {
      const alvo = acharCompromisso(d, it.titulo, today);
      if (!alvo) return `Não achei “${it.titulo}” na sua agenda. ${agendaTexto(d, today, null, contasPelaFrente(c, datasetOf(d), today))}`;
      const antes = [...(d.compromissos ?? [])].map((x) => ({ ...x }));
      d.compromissos = (d.compromissos ?? []).filter((x) => x.id !== alvo.id);
      return { line: `Desmarquei: *${alvo.titulo}* (${quandoOuRepete(alvo, today)}).${alvo.repete ? " Não lembro mais." : ""}`, undo: [{ op: "setCompromissos", value: antes }] };
    }
    case "jeito": {
      const antes = estadoDoJeito(d), r = aplicarJeito(antes, it.pedido, new Date().toISOString());
      if (r.nada) return r.texto;
      if (r.novo.jeito) d.jeito = r.novo.jeito;
      else delete d.jeito;
      d.lembretes = { ...d.lembretes, modo: r.novo.modo };
      d.theme = r.novo.tema;
      return { line: r.texto, quieto: "a mudança no jeito do app", undo: [{ op: "setJeito", value: antes.jeito ?? null, modo: antes.modo, theme: antes.tema }] };
    }
    case "separar": {
      const r = aplicarSeparacao(d, it.pedido, monthKeyOf(today), new Date().toISOString(), (ganhos) => quandoCair(d, cur, ganhos));
      if (r.nada) return r.texto;
      if (d.esperando?.separa) delete d.esperando;
      return { line: r.texto, quieto: "a última mudança nos seus grupos", feito: r.texto.split("\n")[0].replace(/[*:]/g, "").trim(), undo: [{ op: "setSepara", antes: r.antes }], ...(r.botoes ? { botoes: r.botoes } : {}) };
    }
    case "apelido": {
      const nome = cortar(it.nome.replace(/[*_~`]/g, "").trim(), 30).trim();
      if (!nome) return "Como quer que eu te chame?";
      d.apelido = nome;
      return `Combinado, ${nome}.`;
    }
    case "contaFixa": {
      // conta de todo ano: cai só no mês dela, e a deste ano pode já estar paga (contaDoAno.ts)
      if (it.anual) return contaDoAno(d, { ...it, anual: it.anual }, today, source);
      if (it.semana != null) {
        const nome = it.conta.slice(0, 60);
        const mesma = d.recurring.find((r) => fold(r.conta).trim() === fold(nome).trim() && ativaNoMes(r, cur.key));
        let undo: UndoOp[], vale = cur.key;
        if (mesma) {
          undo = [{ op: "restoreRecurring", row: { ...mesma } }];
          vale = mudarFixa(d, mesma, monthKeyOf(today), { valor: it.valor, dia: null, semana: it.semana });
          Object.assign(mesma, { dia: null, parcelas: null, tipo: "Fixa" });
        } else undo = ops.addRecurring(d, { conta: nome, valor: it.valor, inicio: today, parcelas: null, tipo: "Fixa", dia: null, semana: it.semana, categoria: null }).undo;
        const vezes = vezesNoMes(it.semana, vale, mesma?.inicio ?? today);
        const texto = `${nome} · ${money(it.valor)} toda ${DIAS_SEMANA[it.semana]}${vezes ? ` · ${vezes}x em ${monthName(vale).toLowerCase()} (${money(r2(it.valor * vezes))})` : ""}${mesma ? " · atualizada" : ""}`;
        return { line: texto, undo, month: cur.key, cadastro: { grupo: "conta", texto, mensal: r2(it.valor * 4), nome, passou: false } };
      }
      // com o cartão cadastrado, a fatura já vem das compras no cartão: como conta fixa, contaria duas vezes
      if (!it.parcelas && EH_FATURA(it.conta, listaCartoes(d.settings))) {
        return `O seu cartão já está cadastrado: a fatura entra sozinha nas contas do mês em que vence, com as compras que você anota *no cartão*. Por isso não pus *${it.conta.slice(0, 60)}* como conta fixa (contaria duas vezes). Quando pagar, é só mandar *paguei a fatura*.`;
      }
      const atual = Math.max(1, Math.min(it.parcelaAtual ?? 1, it.parcelas ?? 1));
      // "a partir de dezembro": começa naquele mês, não neste
      const base = it.aPartirDe && it.aPartirDe > cur.key ? it.aPartirDe : cur.key;
      if (base !== cur.key) ops.ensureMonth(d, base);
      const inicioKey = addMonths(base, -(atual - 1));
      const dados = { conta: it.conta.slice(0, 60), valor: it.valor, inicio: `${inicioKey}-01`, parcelas: it.parcelas, tipo: it.parcelas ? ("Parcela" as const) : ("Fixa" as const), dia: it.dia };
      // "diarista 150 dia 8 e dia 22": são duas, e a segunda não entra por cima da primeira. Com duas aqui, e sem saber qual muda, pergunta
      const mesma = contaQueMuda(d.recurring.filter((r) => ativaNoMes(r, base)), dados.conta, dados.dia, it.irmas, it.outra);
      if (mesma === "qual") {
        const delas = d.recurring.filter((r) => ativaNoMes(r, base) && fold(r.conta).trim() === fold(dados.conta).trim()), n = dados.conta.toLowerCase(), v = emReais(it.valor), [r0] = delas;
        return `Você tem ${delas.length} contas *${dados.conta}*: ${osDias(delas.map((r) => r.dia))}. Ainda não mudei nada.\n\n${dados.dia ? `Se uma delas mudou de dia, mande, por exemplo, *muda ${comArtigo(n)} do dia ${r0.dia ?? 5} para dia ${dados.dia}*. Se é mais uma, mande *mais uma ${n} ${v} todo dia ${dados.dia}*.` : `De qual delas você fala? Mande, por exemplo, *${n} ${v} dia ${r0.dia ?? 5}*.`}`;
      }
      let undo: UndoOp[];
      let era = "", vale = base !== cur.key ? base : monthKeyOf(today);
      if (mesma) {
        undo = [{ op: "restoreRecurring", row: { ...mesma } }];
        if (!it.parcelas && mesma.fim) Object.assign(mesma, { parcelas: null, tipo: "Fixa" });
        const eraAntes = [Math.abs(mesma.valor - dados.valor) > 0.005 ? money(mesma.valor) : "", !it.parcelas && dados.dia && mesma.dia && mesma.dia !== dados.dia ? `dia ${mesma.dia}` : ""].filter(Boolean);
        if (eraAntes.length) era = ` (era ${eraAntes.join(", ")})`;
        // o valor novo vale deste mês em diante (a não ser que as parcelas sejam refeitas)
        if (!it.parcelas) vale = mudarFixa(d, mesma, vale, { valor: dados.valor, dia: dados.dia ?? mesma.dia });
        Object.assign(mesma, { dia: dados.dia ?? mesma.dia }, it.parcelas ? { valor: dados.valor, parcelas: dados.parcelas, inicio: dados.inicio, tipo: dados.tipo } : {});
        // "IPVA 3x de 500": a conta de uma vez por ano (ou de toda semana) vira parcela de todo mês
        if (it.parcelas) { delete mesma.anual; delete mesma.semana; delete mesma.fim; }
      } else undo = ops.addRecurring(d, { ...dados, categoria: it.categoria ?? null }).undo;
      const fim = it.parcelas ? monthShort(addMonths(inicioKey, it.parcelas - 1)).toLowerCase() : "";
      const quanto = !it.parcelas ? money(it.valor) : atual > 1 ? `parcela ${atual} de ${it.parcelas}, ${money(it.valor)}` : `${it.parcelas}x de ${money(it.valor)}`;
      const desde = base !== cur.key ? ` · a partir de ${monthName(base).toLowerCase()}` : "";
      const texto = `${dados.conta} · ${quanto}${dados.dia ? ` · dia ${dados.dia}` : ""}${fim ? ` · até ${fim}` : ""}${desde}${mesma ? ` · atualizada${era}` : ""}${deJuros(it)}`;
      const passou = Boolean(dados.dia && vale === monthKeyOf(today) && dados.dia < parseISO(today).d);
      return { line: texto, undo, month: base, cadastro: { grupo: "conta", texto, mensal: it.valor, nome: dados.conta, passou, ...(dados.dia ? { dia: dados.dia } : {}) } };
    }
    case "liberar": {
      const r = liberar(d, c, cur.key, it);
      return r.undo.length ? { line: r.texto, undo: r.undo, month: cur.key } : r.texto;
    }
    case "contarNaMeta": {
      const { livre } = livreDoMes(cur), r = contarNaMeta(d, c, cur);
      if (r.valor < 0.005) return cur.metaGuardar > 0 ? `Não tenho nada guardado por fora dos ${pct(cur.metaGuardar)} neste mês. Para anotar o que você guardou, mande *guardei* e o valor.` : "Você não separa um valor todo mês, então não há meta para contar. Se quiser: *quero guardar 10% por mês*.";
      const depois = computeAll(datasetOf(d), today).months.find((v) => v.key === cur.key)!, sobe = livreDoMes(depois).livre - livre > 0.004;
      return { line: `Pronto: *${money(r.valor)}* agora ${r.valor < 1.995 ? "conta" : "contam"} nos seus ${pct(cur.metaGuardar)} deste mês. Guardado: ${money(depois.guardado ?? 0)} de ${money(depois.guardadoPrevisto)}.${sobe ? " O livre sobe, porque essa parte já estava fora dele." : ""}`, undo: r.undo, month: cur.key };
    }
    case "deQuemGanho": {
      const v = emReais(it.valor), salario = /^salario\b/.test(fold(it.nome));
      d.esperando = { nome: "Ganho", entrada: true, em: new Date().toISOString(), frase: `recebo ${v} {nome} todo ${it.dia ? `dia ${it.dia}` : "mês"}` };
      return {
        line: `${salario ? "Seu salário" : `*${it.nome}*`} aqui é *${money(it.era)}*, e não mexi ${salario ? "nele" : "nisso"}. De quem, ou do quê, são esses *${money(it.valor)}* todo mês? Se foi ${salario ? "o salário" : "esse"} que mudou, toque embaixo.`,
        undo: [],
        botoes: [{ titulo: salario ? "O salário mudou" : "Foi esse que mudou", texto: salario ? `meu salário é ${it.dias ?? `${v}${it.dia ? ` dia ${it.dia}` : ""}`}` : `recebo ${v} de ${it.nome.toLowerCase()} todo ${it.dia ? `dia ${it.dia}` : "mês"}` }],
      };
    }
    case "ganhoFixo": {
      // "vou receber 100 do João", que deve 100: é o empréstimo, e contava de novo como ganho
      const deve = it.parcelas === 1 ? abertos(d).find((e) => fold(e.pessoa) === fold(it.descricao).trim() && it.valor <= emAberto(e) + 0.005) : undefined;
      if (deve) return vaiDevolver(d, deve.pessoa, it.valor, it.dia ? isoDate(Number((it.aPartirDe ?? cur.key).slice(0, 4)), Number((it.aPartirDe ?? cur.key).slice(5, 7)), it.dia) : "");
      // "meu salário é 2.800", logo depois de dizer que cai dia 5: o dia é aquele
      if (it.dia == null && !it.parcelas && d.esperando?.fixo?.dia && mesmaFonte(it.descricao, d.esperando.nome)) return execute({ ...it, dia: d.esperando.fixo.dia }, d, c, cur, source, today, clt);
      // ganho parcelado que acaba (alguém paga em parcelas): um ganho em cada mês, sem passar para os meses seguintes
      if (it.parcelas) {
        const nome = it.descricao.slice(0, 50);
        const dia = it.dia ? Math.min(31, it.dia) : null;
        const inicio = it.aPartirDe && it.aPartirDe > cur.key ? it.aPartirDe : dia && cur.key === monthKeyOf(today) && dia < parseISO(today).d ? addMonths(cur.key, 1) : cur.key;
        const total = it.parcelaAtual ? it.parcelaAtual + it.parcelas - 1 : null;
        // uma vez só (o 13º, a PLR, "vou receber 300 dia 18"): sem o "(1 de 1)" no nome
        const soUma = it.parcelas === 1 && !total;
        // "minha comissão vai dar 500", com a comissão deste mês já a receber: é ela, e não uma segunda
        // (o mês que vem pode ainda não estar aberto: sem ele, "em janeiro o salário vem 2.000" virava um segundo salário)
        if (it.vem) ops.ensureMonth(d, inicio);
        const aberta = it.vem ? d.incomes.find((i) => i.month === inicio && !i.auto && i.status === "Pendente" && fold(i.descricao).trim() === fold(nome).trim()) : undefined;
        if (aberta) {
          // só este mês: o seguinte copia este, e nascia com o valor de uma vez só
          if (aberta.tipo === "Fixo") ops.ensureMonth(d, addMonths(inicio, 1));
          const era = aberta.ganhoManual ?? aberta.valorSistema ?? 0, undo = ops.updateIncome(d, aberta.id, { ganhoManual: it.valor, ...(dia ? { dia } : {}) });
          return { line: `*${aberta.descricao}* de ${monthName(inicio).toLowerCase()}: *${money(it.valor)}*${dia ? `, dia ${dia}` : ""}${Math.abs(era - it.valor) > 0.005 ? ` (era ${money(era)})` : ""}. Quando cair, mande *recebi ${aberta.descricao.toLowerCase()}*.`, undo, month: inicio };
        }
        const undo: UndoOp[] = [];
        const meses: string[] = [];
        // (um ganho por mês, até onde o app abre meses)
        for (let i = 0; i < it.parcelas && (!i || mesNoAlcance(addMonths(inicio, i))); i++) {
          const k = addMonths(inicio, i);
          ops.ensureMonth(d, k);
          const n = total ? `${it.parcelaAtual! + i}/${total}` : `${i + 1} de ${it.parcelas}`;
          undo.push(...ops.addIncome(d, { month: k, descricao: soUma ? nome : `${nome} (${n})`, tipo: "Outro", valorSistema: null, ganhoManual: it.valor, status: "Pendente", valorRecebido: null, obs: null, ...(dia ? { dia } : {}) }));
          meses.push(monthName(k).toLowerCase());
        }
        const lista = meses.length > 1 ? `${meses.slice(0, -1).join(", ")} e ${meses[meses.length - 1]}` : meses[0];
        const separa = vaiSerSeparado(d, cur, undo.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : [])), nome);
        if (soUma)
          return { line: `Ganho a receber (só uma vez): *${nome}* · ${money(it.valor)}${dia ? ` · dia ${dia}` : ""} (${lista}). Quando cair, mande *recebi ${nome.toLowerCase()}*.${separa}`, undo, month: inicio };
        const texto = `${nome} · ${money(it.valor)} · ${it.parcelas === 1 ? "1 parcela" : `${meses.length} parcelas`}${dia ? ` dia ${dia}` : ""} (${lista})${separa && `.${separa}`}`;
        return { line: texto, undo, month: inicio, cadastro: { grupo: "ganho", texto, mensal: it.valor, nome, passou: false } };
      }
      const descricao = it.descricao.slice(0, 60);
      const mesmo = (k: string) => d.incomes.find((i) => i.month === k && i.tipo === "Fixo" && !i.auto && fold(i.descricao).trim() === fold(descricao).trim());
      // "a partir de dezembro": começa naquele mês, não neste
      const base = it.aPartirDe && it.aPartirDe > cur.key ? it.aPartirDe : cur.key;
      if (base !== cur.key) ops.ensureMonth(d, base);
      const meses = d.months.map((m) => m.key).filter((k) => k >= base);
      if (!meses.includes(base)) meses.unshift(base);
      const undo: UndoOp[] = [];
      let era = "";
      const dia = it.dia ? Math.min(31, it.dia) : null;
      for (const k of meses) {
        const ja = mesmo(k);
        if (ja) {
          if (k === base && ja.ganhoManual != null && Math.abs(ja.ganhoManual - it.valor) > 0.005) era = ` (era ${money(ja.ganhoManual)})`;
          undo.push(...ops.updateIncome(d, ja.id, { ganhoManual: it.valor, ...(dia ? { dia } : {}) }));
        } else undo.push(...ops.addIncome(d, { month: k, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: it.valor, status: "Pendente", valorRecebido: null, obs: null, ...(dia ? { dia } : {}) }));
      }
      const atualizado = Boolean(mesmo(base)) && undo.every((u) => u.op === "restoreIncome");
      if (nomeBeneficio(descricao)) d.confirmarVR = false;
      // o dia do VR/VA fica só nele; o do salário também vira o dia padrão do fixo
      if (dia && !nomeBeneficio(descricao) && d.settings.diaFixo !== dia) {
        undo.push({ op: "setDiaFixo", value: d.settings.diaFixo });
        d.settings.diaFixo = dia;
      }
      const desde = base !== cur.key ? ` · a partir de ${monthName(base).toLowerCase()}` : "";
      const separa = vaiSerSeparado(d, cur, undo.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : [])), descricao);
      const texto = `${descricao} · ${money(it.valor)}${dia ? ` · cai dia ${dia}` : ""}${desde}${atualizado ? ` · atualizado${era}` : ""}${separa && `.${separa}`}`;
      const jaCaiu = d.incomes.some((i) => i.month === base && !i.auto && fold(i.descricao).trim() === fold(descricao).trim() && i.status === "Recebido");
      const passou = Boolean(dia && !jaCaiu && base === monthKeyOf(today) && dia < parseISO(today).d);
      return { line: texto, undo, month: base, cadastro: { grupo: "ganho", texto, mensal: it.valor, nome: descricao, passou, ...(dia ? { dia } : {}) } };
    }
    case "cartao": {
      // com o cartão já no app, o valor é o total da fatura: troca o que estava informado, nunca soma
      const total = totalDito(it, d, source, today, (so) => execute(so, d, c, cur, source, today, clt) as Step | string);
      if (total) return total;
      // outro cartão pelo nome ("meu cartão do Itaú fecha dia 3 e vence dia 10"), quando já existe um principal com outro nome
      if (it.nome && d.settings.cartao && fold(d.settings.cartao.nome ?? "") !== fold(it.nome)) {
        const extras = d.settings.cartoes ?? [];
        const existe = bestMatch(it.nome, extras, (x) => x.nome);
        // o principal ainda sem nome e as mesmas datas (ou nenhuma): é só dar nome a ele; datas diferentes, é outro cartão
        const p = d.settings.cartao;
        const mesmasDatas = (it.fechamento == null || it.fechamento === p.fechamento) && (it.vencimento == null || it.vencimento === p.vencimento);
        const principalSemNome = it.de !== "outro" && !p.nome && extras.length === 0 && !existe && mesmasDatas;
        if (!principalSemNome) {
          const fech = it.fechamento ?? existe?.fechamento ?? null;
          const venc = it.vencimento ?? existe?.vencimento ?? null;
          if (!fech || !venc) return `Para o cartão ${it.nome}, me diga o fechamento e o vencimento juntos, por exemplo: *meu cartão ${it.nome} fecha dia 20 e vence dia 27*.`;
          const antesSettings = { ...d.settings };
          let cartao = existe;
          if (cartao) Object.assign(cartao, { fechamento: fech, vencimento: venc });
          else {
            cartao = { id: `c${Date.now().toString(36)}`, nome: it.nome, fechamento: fech, vencimento: venc, limite: null, desde: today };
            d.settings.cartoes = [...extras, cartao];
          }
          const undoC: UndoOp[] = [{ op: "setCartoes", value: antesSettings.cartoes ?? [] }];
          let linha = `Cartão *${cartao.nome}*: fecha dia ${fech} e vence dia ${venc}.${avisoDatasCartao(fech, venc)}`;
          if (it.fatura) {
            undoC.push(...ops.addBill(d, { month: monthKeyOf(today), conta: TOTAL_DO_CADASTRO, tipo: "Variável", dia: parseISO(today).d, valor: it.fatura, pago: true, noCartao: true, forma: "credito", cartaoId: cartao.id, origem: source }));
            linha += ` A fatura de *${money(it.fatura)}* entra no mês em que vence.`;
          }
          linha += ` Para lançar nele, diga "no cartão ${cartao.nome}".`;
          return { line: linha, undo: undoC, month: cur.key };
        }
      }
      // o cartão de crédito pela conversa: fechamento, vencimento e a fatura que está aberta agora
      const antes = d.settings.cartao ?? null;
      // o que a pessoa já disse antes (o app perguntou o que faltava)
      const pend = d.cartaoPendente && Date.now() - Date.parse(d.cartaoPendente.em) < 7 * 86400000 ? d.cartaoPendente : null;
      const fechamento = it.fechamento ?? pend?.fechamento ?? antes?.fechamento ?? null;
      const vencimento = it.vencimento ?? pend?.vencimento ?? antes?.vencimento ?? null;
      const undo: UndoOp[] = [];
      const fatura = it.fatura ?? pend?.fatura ?? null;
      if (!fechamento || !vencimento) {
        d.cartaoPendente = { fatura, fechamento, vencimento, em: new Date().toISOString() };
        const falta = !vencimento ? "Em que dia a fatura vence? Mande, por exemplo: *vence dia 12*." : "Em que dia a fatura fecha? Mande, por exemplo: *fecha dia 5*.";
        const sabe = [fechamento ? `fecha dia ${fechamento}` : "", vencimento ? `vence dia ${vencimento}` : "", fatura ? `fatura de ${money(fatura)}` : ""].filter(Boolean).join(", ");
        return `Anotei o cartão${sabe ? ` (${sabe})` : ""}. ${falta} Assim eu ponho a fatura no mês em que você paga.`;
      }
      const dataFatura = faturaAPagar({ fechamento, vencimento }, today).data;
      // sem o valor da fatura, as compras no cartão já anotadas (da fatura aberta e da que fechou) entram nas faturas;
      // com o valor, ele já cobre as compras até aqui
      const desdeNovo = fatura ? dataFatura : `${addMonths(monthKeyOf(dataFatura), -1)}-01`;
      const novo = { fechamento, vencimento, limite: antes?.limite ?? null, desde: antes?.desde && antes.desde <= desdeNovo ? antes.desde : desdeNovo, ...(it.nome || antes?.nome ? { nome: it.nome ?? antes?.nome } : {}), ...caraDoCartao(antes, it.nome) };
      if (!antes || antes.fechamento !== novo.fechamento || antes.vencimento !== novo.vencimento || antes.desde !== novo.desde || antes.nome !== novo.nome) {
        undo.push({ op: "setCartao", value: antes });
        d.settings.cartao = novo;
      }
      const mesPaga = mesDaFatura(dataFatura, novo);
      // o mês em que a fatura vence já aparece (no Mês e no Plano)
      ops.ensureMonth(d, mesPaga);
      const mudouDatas = antes && (antes.fechamento !== fechamento || antes.vencimento !== vencimento);
      const aviso = avisoDatasCartao(fechamento, vencimento);
      // o primeiro cadastro: o fechamento certo é o que põe cada compra na fatura certa
      const confira = !antes && !aviso ? " Confira se o fechamento é o mesmo da fatura no app do banco: é ele que decide em qual fatura cada compra cai." : "";
      let linha = `Cartão${novo.nome ? ` *${novo.nome}*` : ""} ${antes ? "atualizado" : "anotado"}: fecha dia ${fechamento} e vence dia ${vencimento}${mudouDatas ? ` (antes: fecha dia ${antes.fechamento} e vence dia ${antes.vencimento})` : ""}.${aviso}${confira}`;
      // o primeiro cartão: a fatura que estava como conta fixa sai a partir do mês em que a fatura do cartão começa
      // (senão ela contaria duas vezes)
      if (!antes && !(d.settings.cartoes ?? []).length) {
        const ateMes = addMonths(mesPaga, -1);
        const velhas = d.recurring.filter((r) => EH_FATURA(r.conta, listaCartoes(d.settings)) && r.parcelas == null && !(r.fim && r.fim <= ateMes));
        for (const r of velhas) undo.push(...ops.encerrarFixa(d, r.id, monthKeyOf(today), ateMes));
        if (velhas.length) linha += ` Tirei ${velhas.map((r) => `*${r.conta}*`).join(", ")} das contas fixas de ${monthName(mesPaga).toLowerCase()} em diante: agora a fatura vem do cartão.`;
      }
      if (fatura) {
        undo.push(...ops.addBill(d, { month: monthKeyOf(dataFatura), conta: TOTAL_DO_CADASTRO, tipo: "Variável", dia: Number(dataFatura.slice(8, 10)), valor: fatura, pago: true, noCartao: true, origem: source }));
        linha += ` A fatura de *${money(fatura)}* entra nas contas de ${monthName(mesPaga).toLowerCase()}, quando vence.`;
      }
      // as compras que já estão no cartão: com as datas de agora, em que fatura cada uma ficou (as que faltam pagar)
      const doPrincipal = d.bills.filter((b) => b.noCartao && cartaoDaCompra(b, listaCartoes(d.settings)) === "principal");
      if (!fatura) {
        const abertas = [...faturasDoCartao(doPrincipal, novo, d.regrasCategoria)]
          .filter(([k]) => k >= monthKeyOf(today) && !d.faturasPagas?.[chaveFaturaPaga(k, "principal")])
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(0, 3);
        const partes = abertas.map(([k, itens]) => {
          const { y: ay, m: am } = parseISO(`${k}-01`);
          const n = itens.length;
          const tot = r2(itens.reduce((a, i) => a + i.valor, 0));
          // o que já foi adiantado dela (como o banco mostra: o que falta pagar)
          const adiantado = Math.min(d.faturasParciais?.[chaveFaturaPaga(k, "principal")] ?? 0, tot);
          const falta = adiantado > 0.004 ? `; você já adiantou ${money(adiantado)}, faltam *${money(r2(tot - adiantado))}*` : "";
          return `${monthName(k).toLowerCase()} (vence ${ddmm(isoDate(ay, am, Math.min(vencimento, daysInMonth(ay, am))))}): ${money(tot)} em ${n} ${n === 1 ? "compra" : "compras"}${falta}`;
        });
        if (partes.length) linha += `\nAs compras que já estão no cartão ficaram na fatura de ${partes.join(" · ")}.`;
      }
      delete d.cartaoPendente;
      // quem já anota no cartão não precisa da dica
      if (!doPrincipal.length) linha += " Daqui pra frente, quando gastar no cartão, é só dizer \"no cartão\" que a compra vai para a fatura certa.";
      return { line: linha, undo, month: mesPaga };
    }
    case "contrato": {
      // quem é CLT não tem comissão: não lança nada e mostra como anotar um dinheiro extra
      // "vendi um bolo por 80": para quem não tem comissão de contrato é dinheiro que entrou (antes não anotava nada)
      if (it.venda && (clt || d.settings.recebe === "variavel"))
        return execute({ kind: "recebimento", de: it.cliente === "Venda" ? "Venda" : `Venda: ${it.cliente}`, valor: it.valor, data: today }, d, c, cur, source, today, clt);
      if (clt) return `Não anotei ainda: na sua conta não tem comissão de contrato. Esses ${money(it.valor)} você pagou ou recebeu?\nSe foi compra, mande *gastei ${emReais(it.valor)}* e com o quê. Se é conta de todo mês, mande o nome assim: *consórcio ${emReais(it.valor)} todo mês*. Se entrou para você, *recebi ${emReais(it.valor)}* e de onde veio.\nRecebe comissão? Mude em *Ajustes → Regras do controle → Como você recebe* e coloque a sua porcentagem.`;
      // a comissão das vendas de um mês cai no mês seguinte
      const mesRecebe = addMonths(cur.key, 1);
      ops.ensureMonth(d, mesRecebe);
      const undo = ops.addIncome(d, { month: mesRecebe, descricao: it.cliente, tipo: "Comissão", valorSistema: it.valor, ganhoManual: null, status: "Pendente", valorRecebido: null, obs: null });
      const dia = d.settings.diaComissao ?? 15;
      // a porcentagem dela muda a cada venda: o app não chuta, ela diz quanto caiu
      if (!taxa) return { line: `Contrato: *${it.cliente}* · ${money(it.valor)}\nComo a sua comissão muda a cada venda, me diga o valor quando cair: *recebi 450 do ${it.cliente}*.`, undo, month: cur.key };
      return { line: `Contrato: *${it.cliente}* · ${money(it.valor)}\nComissão prevista ${money(r2(it.valor * taxa))}, cai dia ${dia} de ${monthName(mesRecebe).toLowerCase()}.`, undo, month: cur.key };
    }
  }
}

/** Interpreta e executa uma mensagem. */
export interface RunOpts {
  source: "whatsapp" | "app";
  today?: string;
  /** Foto ou PDF de comprovante para o Claude ler. */
  anexo?: Anexo;
  /** O extrato que veio em arquivo do banco (OFX, CSV, planilha): data, valor e saldo exatos; `texto` é o mesmo arquivo em linhas. */
  extratoArquivo?: { lido: ExtratoDeArquivo; texto: string };
  /** Como a sua mensagem aparece na conversa (ex.: "Foto do comprovante"). */
  rotulo?: string;
  /** "a diarista do dia 22", com outra do dia 8: o dia que saiu do texto (contasIguais.ts) */
  daConta?: DiaDaConta;
  /** Texto antes da resposta (ex.: o que foi entendido do áudio). */
  prefixo?: string;
  /** O que fazer, já entendido (a lista grande que a pessoa confirmou com "sim"). */
  intents?: Intent[];
  /** `intents` é o que ela acabou de anotar, de outro jeito: as anotações que saíram, para o "desfazer" trazer de volta */
  refez?: Doc["actions"][number]["refez"];
  /** com `refez`: o que está sendo refeito estava no cartão (pagamentoRefeito.ts) */
  eraNoCartao?: boolean;
  /** Quando esta mensagem começou a ser lida: a lista que ela mesma montou não é "a de antes". */
  desde?: string;
  /** Quando a mensagem foi mandada (no WhatsApp, a hora dela, mesmo que chegue atrasada). */
  agora?: Date;
  /** A hora do dia (0-23) da mensagem; nos testes, para não depender do relógio. */
  hora?: number;
  /** Veio do pagamento por aproximação (atalho do iPhone): cada chamada é um pagamento, não anota em dobro por engano. */
  aproximacao?: boolean;
  /** Um arquivo: quem mandou ler faz a pergunta do começo no fim (só depois do último). */
  semPergunta?: boolean;
  /** grande demais (`grandeDemais`): responde que não dá para ler de uma vez, e não anota nada */
  grande?: true;
  /** o texto veio de um arquivo dela (a planilha que não é extrato): "mande o arquivo" não serve */
  doArquivo?: true;
  /** a resposta ainda vai terminar numa pergunta com botões: sem dica nem vídeo no meio */
  semDica?: boolean;
  /** refaz a lista do que se repete com o extrato que já foi lido; é o começo da resposta */
  releitura?: string;
  /** quem lê é o cérebro, sem atalho; se ele não responder, volta `semCerebro` e nada é feito */
  soCerebro?: true;
  /**
   * o cérebro não lê esta: ele acabou de falhar ("falhou": a leitura do app assume), ou é a frase que ele escolheu para
   * o app fazer ("comando", de comandos.ts)
   */
  semCerebro?: "falhou" | "comando";
  /** o que veio da leitura além das ações */
  veio?: Veio;
  /** "errado, paguei 500 da tia no cartão": ela repetiu o último com outra forma (repetiuComOutraForma), e o texto já é só "foi no cartão" */
  repetiu?: { dia?: string; igual?: true };
  /** o toque num botão do WhatsApp: o texto já é o pedido exato */
  botao?: boolean;
  /** as partes de que ela acabou de dizer se caíram, no começo desta mesma mensagem: o app não pergunta de novo */
  jaDisse?: Record<string, "caiu">;
}
/** O que o cérebro devolve além das ações: o que o app faz sozinho (comandos.ts) e a frase de gente que vai antes. */
interface Veio {
  comando?: string;
  fala?: string;
  /** o que ele diria, para quando nem a leitura do app entender */
  reserva?: string;
  /** recebe as ações antes de o app fazer: tira a que repete o comando e resolve antes o que estava em aberto */
  juntar?: (acoes: Intent[]) => Promise<Intent[]>;
  /** a resposta do que foi resolvido antes das ações */
  primeiro?: RunResult;
}

/** Lista colada com tantos lançamentos ou mais: o app mostra antes de gravar. */
export const LISTA_GRANDE = 5;
const LANCAMENTO = new Set(["gasto", "recebimento", "pagar"]);
/** Uma conversa cabe em poucos milhares de letras (o WhatsApp manda até 4.096; cinco minutos de áudio dão umas 4.500). Extrato e fatura colados, e o texto que vem num arquivo, não têm este corte. */
const LETRAS_DA_CONVERSA = 6_000;
/** O começo de uma mensagem comprida demais, sem partir linha nem número, e o aviso do que ficou de fora: nada some calado. */
function soOComeco(texto: string): { lido: string; aviso: string } {
  const cabe = texto.slice(0, LETRAS_DA_CONVERSA + 1);
  const linha = cabe.lastIndexOf("\n"), palavra = cabe.lastIndexOf(" ");
  const fim = [linha, palavra].find((n) => n > LETRAS_DA_CONVERSA / 2) ?? LETRAS_DA_CONVERSA;
  const linhas = (t: string) => t.split("\n").filter((l) => l.trim());
  const lidas = linhas(texto.slice(0, fim)).length, faltam = linhas(texto.slice(fim));
  if (!faltam.length) return { lido: texto.slice(0, fim), aviso: "" };
  const onde = fim === linha ? `li até a linha ${lidas} de ${lidas + faltam.length}` : "li só o começo";
  const resto = fim !== linha ? "o resto" : faltam.length === 1 ? "a linha que faltou" : `as outras ${faltam.length}`;
  return { lido: texto.slice(0, fim), aviso: `Sua mensagem é comprida demais para eu ler de uma vez: ${onde}. Depois desta parte, me mande ${resto}, a partir de “${faltam[0].replace(/[*_~`]/g, "").trim().slice(0, 60)}”.` };
}
/** Uma lista de gastos: linhas curtas, e quase todas o app entendeu. Um contrato ou uma conversa copiada tem linhas compridas. */
const listaDeGastos = (texto: string, lidos: Intent[]): boolean => {
  const linhas = texto.split("\n").filter((l) => l.trim());
  return linhas.length >= 20 && texto.length / linhas.length <= 80 && lidos.filter((i) => LANCAMENTO.has(i.kind)).length >= linhas.length * 0.8;
};
/** O leitor próprio só devolve estes quando não há dúvida: não passam pelo Claude. */
const SO_UM_VALOR_APROXIMADO = /^(?:acho que |acredito que |deve (?:ter )?(?:sido|dar|ser) |da |deu |foi )?(?:uns|umas|cerca de|mais ou menos|por volta de|em torno de|quase|na faixa de|na base de) (?:uns |umas )?(?:r\$ ?)?\d[\d.,]*(?: ?(?:mil|k|reais|real|contos?|pilas?|paus?|e pouco))*[\s.!]*$/;
const MUDOU_O_GANHO = /\b(?:vou (?:receber|ganhar) (?:menos|mais|so)|nao vou (?:receber|ganhar)|vai (?:cair|vir) (?:menos|mais))\b/;
const SEMPRE_LOCAL = new Set(["remarcar", "contaStatus", "valorDaConta", "obrigado"]);
/** Perguntas: com uma lista esperando o "sim", respondem e a lista continua esperando. */
/** "minha mãe vai me dar 300, posso comprar…": sobrou história no nome da compra. Quem lê a frase toda responde. */
const nomeLimpo = (d: string | null) => !d || (!/[\d,.;?!]/.test(d) && d.trim().split(/\s+/).length <= 4);
const SO_PERGUNTA = new Set(["consulta", "pergunta", "livre", "possoGastar", "verAgenda", "quemDeve", "explicar", "ajuda", "obrigado"]);

/** Uma linha da lista numerada que a pessoa confere antes de gravar. */
function linhaDaLista(i: Intent, today: string): string {
  const quando = (data: string) => (data !== today ? ` · ${formatDay(data)}` : "");
  switch (i.kind) {
    case "gasto": return `${i.descricao} · ${money(i.valor)}${i.noCartao ? " no cartão" : ""}${i.parcelas ? ` em ${i.parcelas}x` : ""}${quando(i.data)}`;
    case "recebimento": return `Recebi${i.de ? ` de ${i.de}` : ""}${i.valor != null ? ` · ${money(i.valor)}` : ""}`;
    case "pagar": return `Paguei ${i.descricao}${i.valor != null ? ` · ${money(i.valor)}` : ""}`;
    case "guardar": return `Guardei · ${money(i.valor)}`;
    case "contaFixa": return `Conta fixa: ${i.conta} · ${money(i.valor)} por mês`;
    case "ganhoFixo": return `Ganho fixo: ${i.descricao} · ${money(i.valor)} por mês`;
    case "valorDaConta": return `${i.conta} · ${money(i.valor)}`;
    case "conversa": return i.contas ? i.contas.map((x) => `${x.nome} · ${money(x.valor)} · dia ${x.dia}`).join("; ") : i.kind;
    default: return i.kind;
  }
}

function resumoDaLista(itens: Intent[], today: string, nota = ""): string {
  const sai = r2(itens.reduce((a, i) => a + (i.kind === "gasto" ? i.valor : i.kind === "pagar" ? i.valor ?? 0 : 0), 0));
  const entra = r2(itens.reduce((a, i) => a + (i.kind === "recebimento" ? i.valor ?? 0 : 0), 0));
  const totais = [sai > 0.004 ? `saem *${money(sai)}*` : "", entra > 0.004 ? `entram *${money(entra)}*` : ""].filter(Boolean).join(" e ");
  return [
    `Antes de gravar, confere: ${itens.length === 1 ? "é 1 lançamento" : `são ${itens.length} lançamentos`}${totais ? `; ${totais}` : ""}.`,
    itens.map((i, n) => `${n + 1}. ${linhaDaLista(i, today)}`).join("\n"),
    nota,
    "Responda *sim* para gravar, ou *tira o 2* (o número) para tirar algum.",
  ].filter(Boolean).join("\n\n");
}

/**
 * Palavras que pedem o Claude: data, cartão, parcelas, correção, mais de uma coisa; e as que mostram que o número não é
 * um gasto de hoje: outro mês ("aluguel de janeiro 1500"), dinheiro que entra ("freela 300", "décimo", "depósito"), que
 * fica guardado ("poupança 200", "CDB 500"), limite e meta ("limite mercado 500"), fatura, banco ou saldo ("Nubank 500").
 */
const NAO_E_GASTO_SIMPLES = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|amanha|agora|nov[oa]|aumentou|subiu|baixou|passou|limite|teto|meta|orcamento|freela\w*|frila\w*|bico|bonus|premio|renda|extra|venda|vendas|vendi|restituicao|decimo|comiss\w*|salario|adiantamento|deposit\w*|resgat\w*|poupanca|poup\w*|reserv\w*|guard\w*|invest\w*|aplic\w*|cdb|tesouro|acoes|cofrinho|caixinha|[dn]o (?:meu )?(?:porquinho|cofre)|fatura\w*|saldo|sobra\w*|tenho|tem|to|tou|estou|errei|corrij\w*|troc[ao]u?|alter\w*|devo|deve\w*|preciso|falta\w*|transfer\w*|saquei|saque|tirei|retirei|peguei|nubank|itau|inter|bradesco|caixa|santander|c6|picpay|neon|next|sicoob|sicredi|btg|xp|pagbank|banco|conta|vale|vt|ferias|pensao)\b|^foi\b/;
const PEDE_CLAUDE = /\b(cartao|credito|parcel\w*|vezes|ontem|anteontem|dia|semana|domingo|segunda|terca|quarta|quinta|sexta|sabado|mes|nao|fixa|fixo|todo|toda|recebi|guardei|pix|devolv\w*|reembols\w*|emprest\w*|divid\w*|metade|corrig\w*|apag\w*|mud\w*|tira\w*|era|errad\w*|faltou|sobrou)\b/;
const NAO_SEI_ESSA = "Essa eu ainda não sei responder do jeito que veio. Tente com o que somar e o período, por exemplo:\n*quanto gastei com mercado desde outubro?*\n*quantas vezes pedi iFood esse mês?*\n*qual foi a última vez que paguei a academia?*";
const VALOR = "(r\\$\\s*)?\\d{1,5}([.,]\\d{1,2})?";
const GASTO_SIMPLES = new RegExp(`^(gastei\\s+)?${VALOR}\\s+(no |na |em |de |com )?[a-z ]{2,25}$|^[a-z ]{2,25}\\s+${VALOR}$`);

/**
 * Mensagem curta, de uma linha, que o leitor próprio entende sem dúvida: um gasto com um valor e um nome,
 * "paguei a luz" (sem valor) ou uma pergunta. Essas não passam pelo Claude.
 */
export function mensagemSimples(text: string, pre: Intent[]): boolean {
  // "oi, uber 25", "bom dia, paguei a luz": sem o cumprimento, é a mesma mensagem curta
  const t = fold(semCumprimento(text)).trim().replace(/\s+/g, " ");
  if (!t || /\n/.test(text.trim()) || t.length > 40 || pre.length !== 1) return false;
  // "saí do hospital 2", "cheguei no trabalho 8": não é gasto
  if (/^(?:eu |ja )*(?:sai|cheguei|voltei|entrei|acordei|dormi) /.test(t)) return false;
  // "paguei a luz e a net": são duas, e o leitor daqui só acha uma
  if (pre[0].kind === "pagar" && / e /.test(t)) return false;
  const i = pre[0];
  // "como faço pra começar": é uma pergunta, não o pedido da lista inteira
  if (i.kind === "ajuda") return !/\b(?:comec\w+|sou|chamo)\b/.test(t);
  // "não aguento mais boleto", "tô rico hoje": conta como está, não pede a lista
  if (i.kind === "consulta") return t.length <= 30 && !/^(?:to|tou|estou|nao aguento|cansei|odeio|chega de|haja|que raiva|que odio|socorro)\b/.test(t);
  if (podeNaoSerDinheiro(t)) return false;
  if (PEDE_CLAUDE.test(t)) return false;
  if (i.kind === "gasto" && NAO_E_GASTO_SIMPLES.test(t)) return false;
  // "o seu zé pagou os 45": tem a forma de "padaria 14", mas conta outra coisa
  if (i.kind === "gasto") return !i.noCartao && !i.parcelas && GASTO_SIMPLES.test(t) && !nomeEstranho(i.descricao);
  if (i.kind === "pagar") return i.valor == null && /^paguei (a |o )?[a-z ]{2,25}$/.test(t);
  return false;
}

/**
 * Um gasto com o mesmo nome de uma conta em aberto do mês ("luz 210", "aluguel 1300"): com o valor dela, é o pagamento;
 * com outro valor, pergunta. Numa lista, o valor perto do cadastrado é o pagamento. "gastei 210 com luz" é gasto mesmo.
 */
/** A última mensagem do app pediu o que sai todo mês, com o exemplo "aluguel 900 dia 8". */
const pediuAsContas = (ultima: string | undefined) => /todo m[eê]s/i.test(ultima ?? "") && /\*[a-zà-ú ]+ [\d.]+ dia \d/i.test(ultima ?? "") && !/é uma conta de todo mês, ou/.test(ultima ?? "");
/** "✅ aluguel 900 dia 5", "900 aluguel dia 5": sem a dúvida do mês, que a linha arrumada já responde. */
const paraPerguntar = (text: string, d: Pick<Doc, "recurring">, today: string) => { const c = listaCerta(text, d.recurring, today); return c ? c.texto ?? "" : text; };
/** A conta que saiu do saldo há pouco: "foi no crédito", logo depois, é dela. */
const pagaHaPouco = (d: Pick<Doc, "recurringPaid">, id: number, mes: string) => d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago && p.noCartao == null && p.paidAt != null && Date.now() - Date.parse(p.paidAt) < 30 * 60_000);
/** A conta paga no cartão agora há pouco: "foi no pix" logo depois é uma correção, e não outro pagamento. */
const foiParaOCartaoHaPouco = (d: Pick<Doc, "recurringPaid" | "bills">, id: number, mes: string) => d.recurringPaid.some((p) => p.recurringId === id && p.month === mes && p.pago && p.noCartao != null && p.paidAt != null && Date.now() - Date.parse(p.paidAt) < 30 * 60_000 && d.bills.some((b) => b.id === p.noCartao));
/** Ela diz que pagou alguma coisa da mensagem. */
const PAGOU_ALGUMA = /\b(?:pag(?:uei|amos|ou|[oa]s?)|quit\w+|ja (?:foi|foram))\b/;
function gastoOuConta(intents: Intent[], cur: MonthView, text: string, today: string, doc: Pick<Doc, "recurring" | "recurringPaid" | "dividas" | "bills" | "comecoFeito" | "incomes" | "settings">, pediu = false, /** o que quem leu a mensagem respondeu; sem ele, null */ leu: string | null = null): Intent[] | string {
  if (/^\s*(gastei|comprei|outr[oa]|mais um|mais uma)\b/.test(fold(semCumprimento(text)))) return intents;
  // o "pago" e o "✅" são só daquela linha, e "05/01" é o dia de vencer
  const certa = listaCerta(text, doc.recurring, today), emAberto = certa?.abertas ?? text;
  if (leu != null) intents = acertaALista(intents, certa, today);
  text = certa?.texto ?? text;
  // "conta de luz 230" é a Luz
  intents = intents.map((i) => (i.kind === "gasto" && /^conta d[aeo] \S/i.test(i.descricao) && cur.recorrentes.some((r) => fold(r.recurring.conta).trim() === fold(i.descricao).replace(/^conta d[aeo] /, "").trim()) ? { ...i, descricao: i.descricao.replace(/^conta d[aeo] /i, "").replace(/^./, (x) => x.toUpperCase()) } : i));
  // "aluguel 990 só esse mês", que quem leu deu como a conta de todo mês, outra conta ou um gasto: é o valor deste mês, e os outros não mudam
  const deUmMes = leu != null && intents.length === 1 && /^(?:contaFixa|contaAvulsa|gastoPrevisto|gasto)$/.test(intents[0].kind) && "valor" in intents[0] ? soDesteMes(text, doc.recurring, today) : null;
  if (deUmMes?.length === 1 && deUmMes[0].kind === "valorDaConta" && deUmMes[0].valor === (intents[0] as { valor?: number }).valor) return deUmMes;
  const abertas = [
    ...cur.recorrentes.filter((r) => !r.pago && r.previsaoFatura == null && r.recurring.semana == null).map((r) => ({ nome: r.recurring.conta, valor: r.valor })),
    ...cur.avulsas.filter((b) => !b.pago && !b.fatura && b.tipo === "Fixa" && b.previsto).map((b) => ({ nome: b.conta, valor: b.valor })),
  ];
  // "luz 200 no crédito", com a Luz de 200 em aberto (ou que acabou de sair da conta): é ela, paga no cartão. Ficava em aberto, e na fatura também
  const noCredito = [...abertas, ...cur.recorrentes.filter((r) => r.pago && r.noCartao == null && r.recurring.semana == null && pagaHaPouco(doc, r.recurring.id, cur.key)).map((r) => ({ nome: r.recurring.conta, valor: r.valor }))];
  intents = intents.map((i) => { const c = i.kind === "gasto" && (i.noCartao || i.cartao || i.forma === "credito") && monthKeyOf(i.data) === cur.key ? noCredito.find((x) => fold(x.nome).trim() === fold(i.descricao).trim() && Math.abs(x.valor - i.valor) < 0.005) : undefined; return c && i.kind === "gasto" ? { kind: "pagar", descricao: c.nome, valor: i.valor, data: i.data, noCartao: i } : i; });
  // e quem leu "a luz foi no pix" como um gasto novo: é a mesma Luz, que tinha ido para o cartão agora há pouco
  const doCartao = cur.recorrentes.filter((r) => r.pago && r.noCartao != null && foiParaOCartaoHaPouco(doc, r.recurring.id, cur.key));
  if (doCartao.length) intents = intents.map((i) => (i.kind === "gasto" && !i.noCartao && !i.cartao && !i.parcelas && (i.forma === "pix" || i.forma === "debito" || i.forma === "dinheiro") && doCartao.some((r) => fold(r.recurring.conta).trim() === fold(i.descricao).trim() && Math.abs(r.noCartao! - i.valor) < 0.005) ? { kind: "pagar", descricao: i.descricao, valor: i.valor, data: i.data, forma: i.forma } : i));
  const umSo = intents.length === 1;
  // "e o aluguel é 900 dia 5", "aluguel 900 dia 5" e "escola 700 dia 7" embaixo: são contas, com o valor e o dia de agora, como em "aluguel 900 todo dia 5".
  // Sem ela dizer que pagou, nenhuma entra como paga. A luz, que muda todo mês, é só a deste mês, a não ser com "agora", "sempre" ou "todo mês"
  const lista = contasFaladas(text, doc.recurring, today), nomeDe = (i: Intent) => (/^(?:gasto|contaAvulsa|gastoPrevisto|contaFixa|pagar|valorDaConta|regraCategoria)$/.test(i.kind) ? fold(("conta" in i && i.conta) || ("descricao" in i && i.descricao) || ("termo" in i && i.termo) || "").trim() : "");
  // "quinzena 1500 dia 20", no meio das contas: quem leu sabe que é dinheiro que entra (ou guardado, ou emprestado), e o app cadastrava também como conta a pagar. ("recebi 3000 hoje" em cima de "natação 150 dia 9" é outra coisa: ver abaixo)
  const puxada = (i: Intent, x: ContaFalada) => (i.kind === "recebimento" || i.kind === "guardar") && i.data != null && Number(i.data.slice(8)) === x.dia && intents.some((o) => o !== i && o.kind === i.kind && !lista?.contas.some((y) => y.valor === (o as { valor?: number }).valor));
  const naoEConta = (x: ContaFalada) => intents.some((i) => !nomeDe(i) && "valor" in i && i.valor === x.valor && !puxada(i, x) && (x.suposta || (i.kind === "ganhoFixo" && fold(i.descricao).trim() === fold(x.nome))));
  // "gastos fixos: aluguel 900 dia 5": quem leu escreveu "Aluguel", e o app cadastrava outra, "Gastos fixos aluguel". ("Material da escola" não é a Escola)
  const comNome = (x: ContaFalada): ContaFalada => {
    const n = x.suposta ? intents.map((i) => ("valor" in i && i.valor === x.valor ? nomeDe(i) : "")).find((y) => y && fold(x.nome).endsWith(` ${y}`) && !/ d[aeo]s?$/.test(fold(x.nome).slice(0, -y.length - 1))) : null;
    if (!n) return x;
    const dela = doc.recurring.find((c) => fold(c.conta).trim() === n && !c.fim && c.semana == null && c.parcelas == null), { suposta: _, ...resto } = x;
    return { ...resto, nome: x.nome.slice(-n.length), dela, ...(dela || CONTA_TODO_MES.test(n) ? {} : { suposta: true as const }) };
  };
  const contas = (lista?.contas ?? []).filter((x) => !naoEConta(x)).map(comNome), faladas = lista && contas.length ? { ...lista, contas, outras: lista.outras || contas.length < lista.contas.length } : null;
  // a mesma conta tem o nome inteiro e o valor: "gasolina" não é o "gás", e "aluguel da loja" não é o "aluguel". Um pedaço do nome ("Conta de luz", de quem leu) só serve se nenhum outro tem o nome inteiro
  const mesmoValor = (i: Intent, x: ContaFalada) => !("valor" in i) || typeof i.valor !== "number" || Math.abs(i.valor - x.valor) < 0.01, inteira = (i: Intent, x: ContaFalada) => nomeDe(i) === fold(x.nome) && mesmoValor(i, x);
  const parecida = (i: Intent, x: ContaFalada) => nomeDe(i) === fold(x.nome) || (mesmoValor(i, x) && fold(x.nome).split(" ").some((p) => p.length > 2 && nomeDe(i).split(/[^a-z0-9]+/).includes(p)));
  // (a diarista do dia 8 e a do dia 22 têm o mesmo nome e o mesmo valor: o dia diz qual é)
  // (o dia 31, lido como gasto, cai no 30 de novembro ou no 28 de fevereiro: é o mesmo dia 31)
  const noFim = (i: Intent, x: ContaFalada) => "data" in i && Boolean(i.data) && x.dia > Number(i.data!.slice(8)) && Number(i.data!.slice(8)) === daysInMonth(Number(i.data!.slice(0, 4)), Number(i.data!.slice(5, 7)));
  const doDia = (i: Intent, x: ContaFalada) => ("dia" in i && i.dia != null ? i.dia : "data" in i && i.data ? Number(i.data.slice(8)) : null) === x.dia || noFim(i, x), temIrma = (x: ContaFalada) => faladas!.contas.some((y) => y !== x && fold(y.nome) === fold(x.nome));
  const qual = (i: Intent) => (nomeDe(i) ? faladas?.contas.find((x) => inteira(i, x) && doDia(i, x)) ?? faladas?.contas.find((x) => inteira(i, x) && !temIrma(x)) ?? faladas?.contas.find((x) => !intents.some((o) => inteira(o, x)) && parecida(i, x)) : undefined), dita = intents.some(qual) ? faladas!.contas[0] : null;
  const varia = (x: ContaFalada) => Boolean(x.dela && contaQueVaria(x.dela.conta, cur.key, x.dela, doc.bills));
  // quem leu a mensagem (leu) sabe mais do que o nome, o valor e o dia: a conta nova, a de uma vez só, o que já foi pago e o que ele deixou de fora ficam como ele disse.
  // O app só acerta o que ele deu como gasto que já aconteceu, sem ela dizer que pagou, a conta que ela já tem, e "o aluguel é 900 dia 5" dado como gasto previsto
  const doJeitoDele = (i: Intent, x: ContaFalada) => leu != null && (i.kind === "pagar" || i.kind === "valorDaConta" ? PAGOU_ALGUMA.test(fold(emAberto)) || i.kind === "valorDaConta" : i.kind !== "gasto" && !(i.kind === "gastoPrevisto" && x.diz && !x.suposta && !faladas?.soAgora) && (!x.dela || (i.kind === "contaFixa" && i.parcelas != null)));
  // "só esse mês: aluguel 950 dia 5", ou "em janeiro o aluguel é 950", que quem leu deu como de uma vez só: mudava o aluguel de todos os meses
  const soNoMes = (x: ContaFalada, i?: Intent) => !x.sempre && Boolean(faladas?.soAgora || (leu != null && (i?.kind === "contaAvulsa" || i?.kind === "gastoPrevisto") && DESTE_MES.test(fold(text))));
  const comoConta = (x: ContaFalada, sempre = x.sempre, i?: Intent): Intent => (x.dela && (soNoMes(x, i) || (varia(x) && !sempre)) ? { kind: "valorDaConta", conta: x.dela.conta, valor: x.valor, data: today, vem: "", dia: x.dia } : soNoMes(x, i) ? { kind: "contaAvulsa", conta: capitalize(x.nome), valor: x.valor, data: `${cur.key}-${String(Math.min(x.dia, daysInMonth(Number(cur.key.slice(0, 4)), Number(cur.key.slice(5))))).padStart(2, "0")}` } : { kind: "contaFixa", conta: x.dela?.conta ?? capitalize(x.nome), valor: x.valor, dia: x.dia, parcelas: null });
  if (faladas && dita && (faladas.contas.length > 1 || faladas.outras)) {
    // embaixo de "recebi 3000 hoje" ou de "guardar 200", a "escola 700 dia 7" da lista de contas não é dinheiro que entrou nem guardado
    intents = intents.filter((i) => !((i.kind === "recebimento" || i.kind === "guardar") && i.data && faladas.contas.some((x) => fold((i.kind === "guardar" ? i.destino : i.de) ?? "").trim() === fold(x.nome) && i.valor === x.valor && Number(i.data!.slice(8)) === x.dia)));
    // a gasolina com um dia que não chegou, e a fatura sem "paguei", entravam como pagas no mês passado, no meio das contas de agora: não anota, e diz como mandar
    const daDuvida = (i: Intent) => i.kind === "gasto" && !i.noCartao && monthKeyOf(i.data) < cur.key && faladas.naDuvida.some((x) => mesmoValor(i, x) && nomeDe(i).includes(fold(x.nome)));
    const daFatura = (i: Intent) => (i.kind === "gasto" || i.kind === "pagar") && faladas.fatura != null && i.valor === faladas.fatura.valor && /\b(?:fatura|cartao|nubank)\b|^gasto$/.test(nomeDe(i));
    const deFora = { naDuvida: faladas.naDuvida.filter((x) => intents.some((i) => daDuvida(i) && mesmoValor(i, x) && nomeDe(i).includes(fold(x.nome)))), fatura: intents.some(daFatura) ? faladas.fatura : null };
    const recado: Intent[] = deFora.naDuvida.length || deFora.fatura ? [{ kind: "conversa", texto: ficouDeFora(deFora, today) }] : [];
    intents = intents.filter((i) => !daDuvida(i) && !daFatura(i));
    // "minhas contas:" em cima, ou o salário junto: é o cadastro dela, e o leitor de sempre já sabe. Quem está chegando, ou não tem conta nenhuma, manda a primeira
    // lista: fica tudo cadastrado na hora, como já era quando o Claude lia (com a pergunta, ficava só a Netflix, e o resto dependia da resposta)
    const cadastro = pediu || !doc.recurring.length || naJanelaDoComeco(doc, today) || parseMessage(text, today).every((i) => !qual(i) || i.kind === "contaFixa");
    // "luz 180", sem o dia, no meio da lista: é quanto ela é neste mês, e não outro gasto, além da Luz que segue em aberto
    if (!/\b(?:hoje|agora|pag\w+)\b/.test(fold(text))) intents = intents.map((i) => { const c = !qual(i) && i.kind === "gasto" && i.data === today && !i.noCartao && !i.cartao && !i.parcelas ? abertas.find((x) => fold(x.nome).trim() === nomeDe(i)) : undefined; return c ? { kind: "valorDaConta", conta: c.nome, valor: (i as { valor: number }).valor, data: today, vem: "" } : i; });
    if (leu != null) {
      // a conta conhecida que ele esqueceu, sem dizer nada dela, sumia
      const calou = faladas.contas.filter((x) => temIrma(x) ? !intents.some((i) => qual(i) === x) : !x.suposta && !intents.some((i) => qual(i) === x || ("valor" in i && i.valor === x.valor)) && !fold(leu).includes(fold(x.nome)) && ![emReais(x.valor), String(x.valor)].some((v) => leu.includes(v)));
      const trocar = intents.map((i) => { const x = qual(i); return x && !doJeitoDele(i, x) ? x : null; }), gastos = trocar.filter((x, n) => x && (intents[n].kind === "gasto" || intents[n].kind === "pagar")).map((x) => x!), duvida = cadastro || faladas.soAgora || [...gastos, ...calou].every((x) => x.dela) ? [] : [...gastos, ...calou];
      return [...intents.flatMap((i, n) => { const x = trocar[n]; return !x ? [i] : duvida.includes(x) ? [] : [comoConta(x, cadastro || x.sempre, i)]; }), ...calou.filter((x) => !duvida.includes(x)).map((x) => comoConta(x, cadastro || x.sempre)), ...recado, ...(duvida.length ? [perguntaDasContas(duvida.map((x) => ({ nome: x.dela?.conta ?? capitalize(x.nome), valor: x.valor, dia: x.dia, ...(x.dela ? { minha: true as const } : {}) })))] : [])];
    }
    if (!cadastro && !faladas.soAgora && !faladas.contas.every((x) => x.dela)) return [...intents.filter((i) => !qual(i)), ...recado, perguntaDasContas(faladas.contas.map((x) => ({ nome: x.dela?.conta ?? capitalize(x.nome), valor: x.valor, dia: x.dia, ...(x.dela ? { minha: true as const } : {}) })))];
    // (o dentista que quem leu deu como uma vez só, na lista de quem está chegando, não é de todo mês)
    return [...intents.map((i) => { const x = qual(i); return x && !(x.suposta && !pediu && (i.kind === "contaAvulsa" || i.kind === "gastoPrevisto")) ? comoConta(x, cadastro || x.sempre) : i; }), ...faladas.contas.filter((x) => !intents.some((i) => qual(i) === x)).map((x) => comoConta(x, cadastro || x.sempre)), ...recado];
  }
  if (dita && intents.every((i) => qual(i) && !doJeitoDele(i, qual(i)!)) && (faladas!.soAgora || (dita.dela ? dita.diz || (dita.vence ? !varia(dita) : dita.dia > Number(today.slice(8)) || Math.abs(dita.dela.valor - dita.valor) < 0.01) : dita.diz && CONTA_TODO_MES.test(fold(dita.nome))))) return [comoConta(dita, dita.sempre || pediu, umSo ? intents[0] : undefined)];
  // "aluguel 650 dia 10", de quem ainda não tem aluguel anotado: é a conta de todo mês, ou um pagamento só?
  // ("a natação é 150 dia 8" e "aluguel 900 vence dia 5" também)
  const i0 = intents[0], so = umSo && i0.kind === "gasto" && !i0.parcelas && !i0.noCartao && !i0.cartao ? i0 : leu != null ? null : dita && !dita.dela && i0.kind === "contaAvulsa" && i0.valor != null ? { descricao: i0.conta, valor: i0.valor, data: i0.data } : dita && !dita.dela && i0.kind === "gastoPrevisto" && i0.data ? { ...i0, data: i0.data } : null;
  const f = fold(text).trim(), diaDela = dita ? String(dita.dia) : f.match(/^(?:o |a |meu |minha )?[a-z ]{3,30} (?:r\$ ?)?[\d.,]+(?: reais)? dia (\d{1,2})[.!]*$/)?.[1];
  if (so && diaDela && (dita || CONTA_TODO_MES.test(fold(so.descricao))) && !/\b(?:paguei|gastei|foi|deu|pago|veio)\b/.test(f) && !cur.recorrentes.some((r) => fold(r.recurring.conta).trim() === fold(so.descricao).trim()) && !cur.avulsas.some((b) => fold(b.conta).trim() === fold(so.descricao).trim())) {
    // o app acabou de pedir as contas de todo mês, com este mesmo jeito de escrever: é a resposta
    if (pediu) return [{ kind: "contaFixa", conta: so.descricao, valor: so.valor, dia: Number(diaDela), parcelas: null }];
    const nome = so.descricao.toLowerCase(), v = emReais(so.valor);
    const aVir = Number(diaDela) > Number(today.slice(8));
    return `*${so.descricao}* de *${money(so.valor)}*: é uma conta de todo mês, ou ${aVir ? "só desta vez" : "só um pagamento que você já fez"}?\n\nPara confirmar, responda *${nome} ${v} todo dia ${diaDela}* (Todo mês) ou ${aVir ? `*vou pagar ${nome} ${v} dia ${diaDela}* (Só desta vez)` : `*paguei ${nome} ${v} dia ${diaDela}/${so.data.slice(5, 7)}* (Só paguei)`}.`;
  }
  if (!abertas.length) return intents;
  // "o aluguel é 1300 e a luz é 180": diz quanto é, e não que pagou
  if (/(?:^|\s)(?:é|eh|são)\s+(?:de\s+)?(?:r\$\s*)?\d/i.test(text) && !/\b(?:pag[ou][a-z]*|gastei|foi|deu)\b/.test(f)) {
    const deConta = (it: Intent) => it.kind === "gasto" && !it.noCartao && !it.cartao && !it.parcelas && monthKeyOf(it.data) === cur.key && abertas.some((x) => fold(x.nome).trim() === fold(it.descricao).trim());
    if (intents.every(deConta)) return intents.map((it) => (it.kind === "gasto" ? { kind: "valorDaConta", conta: it.descricao, valor: it.valor, data: it.data } : it));
  }
  // "o aluguel com multa foi 1350", "a luz atrasada 190": é a conta, com um valor a mais
  const soONome = (dito: string) => fold(semOQueVemJunto(dito)).replace(/ (?:atrasad|vencid)[oa]$/, "").trim();
  const out: Intent[] = [];
  for (const it of intents) {
    const conta = it.kind === "gasto" && !it.noCartao && !it.cartao && !it.parcelas && monthKeyOf(it.data) === cur.key ? abertas.find((x) => fold(x.nome).trim() === fold(contaDaDivida(doc, it.descricao, cur.key) ?? it.descricao).trim()) ?? abertas.find((x) => fold(x.nome).trim() === soONome(it.descricao)) : undefined;
    if (!conta || it.kind !== "gasto") {
      out.push(it);
      continue;
    }
    const igual = Math.abs(conta.valor - it.valor) < 0.02 * conta.valor;
    if (umSo && !igual) {
      const v = String(it.valor).replace(".", ",");
      const nome = conta.nome.toLowerCase();
      const quando = it.data === today ? "" : ` dia ${Number(it.data.slice(8, 10))}/${it.data.slice(5, 7)}`;
      return `*${conta.nome}* está nas suas contas deste mês, em aberto (${money(conta.valor)}). Esses *${money(it.valor)}* são o pagamento dela?\n\nPara confirmar, responda *paguei ${nome} ${v}${quando}* (Paguei essa conta) ou *gastei ${v} com ${nome}${quando}* (Foi outro gasto).`;
    }
    if (igual || (it.valor >= conta.valor * 0.7 && it.valor <= conta.valor * 2)) out.push({ kind: "pagar", descricao: conta.nome, valor: it.valor, data: it.data });
    else out.push(it);
  }
  return out;
}

const ESTORNO_DE = /^(Estorno|Reembolso|Cashback)\b/;
const ESTORNO_NOME = /estorn|reembols|cashback/i;

/** A conta prevista em aberto com esse nome ("dia 22 tenho que pagar 360 do oculista"). */
const previstaDe = (nome: string, bills: Bill[]) => (nome ? bestMatch(nome, bills.filter((b) => b.previsto && !b.pago && b.tipo === "Variável"), (b) => b.conta) : null);
/** Uma conta dela com esse nome: a prevista, a de uma vez só ou a de todo mês (que também pode ir para a fatura). */
const contaPagavel = (nome: string, d: Pick<Doc, "bills" | "recurring">) => previstaDe(nome, d.bills) ?? (nome ? bestMatch(nome, [...d.recurring.filter((r) => !r.fim), ...d.bills.filter((b) => b.previsto && !b.pago)], (x) => x.conta) : null);
/**
 * "Paguei o oculista no crédito em 3x", lido pelo cérebro como "pagar a conta": o crédito e as parcelas são os da frase dela, mesmo que ele
 * não os traga. A luz, que é de todo mês, só vai para a fatura se ela falou em cartão ou crédito.
 */
function comOCredito(intents: Intent[], pre: Intent[], d: Pick<Doc, "bills" | "recurring">, texto: string): Intent[] {
  // o nome do cartão também aparece no que saiu da conta ("no débito do Nubank", "no cartão de débito") e em "paguei o cartão Nubank", que é a fatura: aí não é compra no crédito
  const t = fold(texto).replace(/\b(?:cartao (?:de |no )?debito|debito (?:do|no|pelo) (?:meu )?cartao)\b/g, "debito"), naoECompra = (/\b(?:debito|pix|dinheiro)\b/.test(t) && !/\b(?:credito|cartao)\b/.test(t)) || /\bpag(?:uei|amos|o)\s+(?:[oa]s?\s+)?(?:meus?\s+|minhas?\s+)?(?:cartao|cartoes|faturas?)\b/.test(t);
  return intents.map((i) => {
    if (i.kind !== "pagar") return i;
    const { noCartao, ...sem } = i;
    if (!previstaDe(i.descricao, d.bills) && (!contaPagavel(i.descricao, d) || !/\b(?:cartao|credito)\b/.test(t))) return sem;
    // ("luz 200 no crédito" o app lê como gasto: vale o crédito dele)
    const dito = i.forma ? undefined : pre.flatMap((x): Pick<typeof i, "descricao" | "valor" | "noCartao">[] => (x.kind === "gasto" && x.noCartao ? [{ descricao: x.descricao, valor: x.valor, noCartao: x }] : x.kind === "pagar" ? [x] : [])).find((x) => x.noCartao != null && (x.valor == null || i.valor == null || Math.abs(x.valor - i.valor) < 0.005) && (pre.length === 1 || mesmoAssunto(x.descricao, i.descricao)));
    return dito?.noCartao ? { ...sem, noCartao: { ...dito.noCartao, ...noCartao, valor: i.valor ?? dito.noCartao.valor } } : naoECompra ? sem : i;
  });
}
/** "Passei o oculista no cartão", sem o valor: com essa conta prevista em aberto, é "paguei o oculista no cartão". */
const passeiEhPaguei = (texto: string, d: Pick<Doc, "bills" | "recurring">): string =>
  texto.replace(/^(\s*(?:(?:eu|já|ja|hoje)\s+)*)pass(?:ei|amos)(?=\s+[oa]s?\s+([^\d\n]+?)\s+(?:no|com o|pelo)\s+(?:meu\s+)?(?:cart[aã]o|cr[eé]dito)(?![a-z]))/i, (tudo, antes: string, nome: string) => (contaPagavel(nome, d) ? `${antes}paguei` : tudo));

/**
 * Estorno, reembolso e cashback são dinheiro que voltou. Se o Claude leu como gasto o que o leitor próprio leu
 * como estorno ("estorno uber 4,98"), vale o estorno: senão o app espera o dobro a menos do que o banco mostra.
 */
export function estornoComoEntrada(intents: Intent[], pre: Intent[]): Intent[] {
  type Rec = Extract<Intent, { kind: "recebimento" }>;
  const estornos = pre.filter((i): i is Rec => i.kind === "recebimento" && i.valor != null && ESTORNO_DE.test(i.de));
  if (!estornos.length) return intents;
  const out = [...intents];
  const conta = (lista: Intent[], kind: Intent["kind"], v: number) => lista.filter((i) => i.kind === kind && "valor" in i && i.valor != null && Math.abs(i.valor - v) < 0.005).length;
  for (const v of [...new Set(estornos.map((e) => e.valor!))]) {
    const desseValor = estornos.filter((e) => Math.abs(e.valor! - v) < 0.005);
    // quantas entradas desse valor o Claude deixou de fora, e quantos gastos desse valor ele pôs a mais
    const faltam = conta(pre, "recebimento", v) - conta(out, "recebimento", v);
    const sobram = conta(out, "gasto", v) - conta(pre, "gasto", v);
    let k = Math.min(faltam, sobram, desseValor.length);
    if (k <= 0) continue;
    // troca primeiro o gasto que tem estorno no nome
    const idx = out
      .map((i, n) => ({ i, n }))
      .filter((x) => x.i.kind === "gasto" && Math.abs(x.i.valor - v) < 0.005)
      .sort((a, b) => Number(ESTORNO_NOME.test((b.i as { descricao: string }).descricao)) - Number(ESTORNO_NOME.test((a.i as { descricao: string }).descricao)))
      .map((x) => x.n);
    for (const n of idx) {
      if (k <= 0) break;
      out[n] = { ...desseValor[desseValor.length - k] };
      k--;
    }
  }
  return out;
}

/** Mensagem só sobre o cartão (sem outras coisas junto): o app resolve sozinho, sem precisar do Claude. */
const soCartao = (text: string) => !/\n/.test(text.trim()) && !/\b(salario|bolsa|gastei|paguei|recebi|caiu|aluguel|vr|va|ganho|conta fixa|guardei)\b/.test(fold(text));

/** Só para os testes: executa um intent como o Claude devolveria. */
export async function executarParaTeste(it: Intent, today: string): Promise<unknown> {
  let r: unknown;
  await mutate((d) => {
    const c = computeAll(datasetOf(d), today);
    const cur = c.overview.atual ?? c.months[c.months.length - 1];
    r = execute(it, d, c, cur, "app", today);
  });
  return r;
}

/** A anotação com um valor que ninguém disse vira a pergunta "Quanto foi?" (o nome da coisa fica guardado para a resposta). */
function semInventar(itens: Intent[], mensagem: string, sabe: { quadro: string; conversa: string }): Intent[] {
  const inventou = (i: Intent) => (i.kind === "gasto" || i.kind === "gastoPrevisto" || i.kind === "recebimento" || i.kind === "guardar") && i.valor != null && valorInventado(i.valor, { ...sabe, mensagem });
  const i = itens.find(inventou);
  if (!i) return itens;
  const nome = ("descricao" in i && i.descricao ? i.descricao : "de" in i && i.de ? i.de : "").replace(/[^\p{L} ]+/gu, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" ");
  console.warn("claude: anotação com valor que não foi dito; perguntei o valor");
  return [...itens.filter((x) => !inventou(x)), { kind: "desconhecido", texto: `${i.kind === "recebimento" ? "recebi" : "comprei"} ${nome}`.trim() }];
}

const NAO_SEPARA = /^(?:nao|n|agora nao|nao agora|nao quero|nao precisa|deixa(?: como (?:esta|ta)| assim| pra la| para la| quieto)?|como (?:esta|ta)|depois|outra hora|nao sei|sei la|nao separo|nenhum|nada|tanto faz)$/;
const SEM_CARTAO = /^(eu )?(nao tenho|nao uso|sem|nunca uso|nao tenho nenhum) cart(ao|oes)( de credito)?[.!]*$/;

/**
 * Colunas alinhadas por espaços (extrato copiado do site do banco) viram espaço simples, e um texto sem fim é cortado:
 * milhares de espaços ou sinais seguidos travavam o leitor por vários segundos.
 */
const CENTENAS: Record<string, number> = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
function semEnchimento(t: string): string {
  // "3 mil e quinhentos" (o áudio escreve assim): 3500
  return t.replace(/(?<![\d.,])(\d{1,3}) mil e (cem|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos)(?! e )\b/gi, (_m, n: string, c: string) => String(Number(n) * 1000 + CENTENAS[c.toLowerCase()])).replace(/[ \u00a0]{4,}/g, "   ").replace(/\n{4,}/g, "\n\n\n").replace(/(\S{1,3})\1{40,}/g, (m) => m.slice(0, 40)).slice(0, 400_000)
    // "relógio de 499 em 3x, pesa muito?": quer saber se cabe
    .replace(/^([^\n]{0,140}\d[^\n]{0,60}?)[ ,]+(?:vai )?pesar?(?: (?:muito|demais|no bolso|no m[eê]s|no or[cç]amento))*\s*\?\s*$/i, "$1, cabe?")
    // "meu foco é juntar 5 mil", "juntar 5 mil": é meta (e a conta pergunta até quando), não um gasto
    .replace(/^(?:(?:agora |hoje )?(?:o )?(?:meu|minha) (?:maior )?(?:foco|objetivo|alvo|meta|prioridade)(?: agora| hoje)? (?:e|é|eh) (?:juntar|guardar|economizar|poupar)|(?:quero me focar|foco) em (?:juntar|guardar)|juntar) (?=(?:r\$ ?)?\d)/i, "quero juntar ")
    // "peguei meu salário 2.500" é dinheiro que entrou; "tirei 200 no caixa eletrônico" é saque
    .replace(/^(?:eu |hoje )*(?:tirei|fiz|consegui|deu) (?:uns )?((?:r\$ ?)?\d[\d.,]*(?: reais)?) (?:de lucro|limpos?|de comiss[aã]o)(?![\p{L}])/iu, "recebi $1 de lucro")
    .replace(/^((?:eu |hoje )*)(?:peguei|saquei) (?=(?:o |a |meu |minha |o meu |a minha )?(?:fgts|sal[aá]rio|vale|pagamento|adiantamento|comiss[aã]o|d[eé]cimo|13|aux[ií]lio|bolsa fam[ií]lia|benef[ií]cio|aposentadoria|pens[aã]o)(?![\p{L}]))/iu, (_m, antes: string) => (/hoje/i.test(antes) ? "hoje recebi " : "recebi "))
    .replace(/^(?:eu )?(?:saquei|tirei|fiz um saque de) (?:r\$ ?)?(\d[\d.,]*)(?: reais)?(?: (?:em dinheiro|no caixa(?: eletr[oô]nico)?|no banco ?24 ?h(?:oras)?|no banco|do banco|do caixa(?: eletr[oô]nico)?|da conta))?[.! ]*$/i, "Saque $1");
}

/**
 * Mensagem que não dá para ler de uma vez: as regras do app passavam minutos nela, com a pessoa esperando. O extrato e a fatura colados têm
 * leitor próprio, e passam em qualquer tamanho; do texto sem número nenhum, quem conversa lê o começo e diz até onde foi (`soOComeco`).
 */
const MENSAGEM_GIGANTE = 40_000;
/** Já aqui (mais do que o WhatsApp deixa mandar), mil sinais ou algarismos seguidos, sem uma palavra, não são conversa. */
const MENSAGEM_GRANDE = 5_000;
const MUITO_GRANDE = "Essa mensagem é muito grande para eu ler de uma vez, então não anotei nada. Mande em partes, ou o arquivo.";
async function grandeDemais(texto: string): Promise<boolean> {
  const t = texto.replace(/\s+/g, " ");
  if (t.length <= MENSAGEM_GRANDE || !((t.length > MENSAGEM_GIGANTE && /\d/.test(t)) || t.split(/\p{L}+/u).some((x) => x.length > 1_000))) return false;
  return !pareceExtrato(texto) && !(await import("./faturaArquivo")).pareceFaturaCsv(texto.trim());
}
/**
 * Lê a mensagem e responde. No começo guiado, depois da resposta vem o próximo passo
 * ("Passo 3 de 4: ..."); quando os quatro terminam, o começo fica marcado como feito.
 */
export function runText(text: string, opts: RunOpts = { source: "app" }): Promise<RunResult> {
  // o "Ouvi: …" fica na conversa como fala do app: a senha dita no áudio não pode ir nele
  if (opts.prefixo) opts = { ...opts, prefixo: semSegredos(opts.prefixo) };
  // uma mensagem pede o mesmo documento várias vezes: as leituras repetidas valem uma só
  // "meu banqueiro, padaria 14": o chamado sai antes de ler (na conversa fica como a pessoa escreveu)
  const digitada = !opts.anexo && !opts.extratoArquivo && !opts.intents && !opts.aproximacao;
  const ler = () => {
    const pedido = digitada ? numerosFalados(semChamar(text)) : text;
    return juntarLeituras(() => comEscuta(pedido, opts, async () => {
      const pergunta = digitada ? (await readDoc()).esperando : undefined;
      const r = await runTextJunto(semEnchimento(pedido), pedido === text ? opts : { ...opts, rotulo: opts.rotulo ?? text });
      return pergunta?.caiu && !pergunta.caiu.avisou ? lembrarDoQueCaiu(r, pergunta as Esperando & { caiu: Caiu }, opts) : r;
    }));
  };
  if (!digitada || opts.doArquivo || text.length <= MENSAGEM_GRANDE) return ler();
  return grandeDemais(text).then((grande) => (grande ? juntarLeituras(() => runTextJunto(text.slice(0, 2000), { ...opts, grande: true })) : ler()));
}

/** Ela mudou de assunto com "De onde veio?" no ar: a resposta é a do assunto novo, e uma vez só diz que o dinheiro não está anotado. */
async function lembrarDoQueCaiu(r: RunResult, e: Esperando & { caiu: Caiu }, opts: RunOpts): Promise<RunResult> {
  const desde = e.caiu.depois ?? e.em;
  if (!r.reply || (opts.agora ?? new Date()).getTime() - Date.parse(desde) > 20 * 3600_000) return r;
  const falou = r.intents.some((i) => i.kind === "recebimento" && (e.caiu.valor == null || i.valor === e.caiu.valor));
  const no = await mutate((d): "fim" | "ar" | null => {
    if (d.esperando?.em !== e.em) return d.esperando && !d.esperando.caiu && !falou ? "fim" : null;
    if (falou) { delete d.esperando; return null; }
    // a lista colada (ou a dúvida do extrato) espera o "sim" dela: a resposta é de lá. Esta pergunta sai do ar, e volta depois
    if ([d.listaPendente, d.duvidasExtrato, d.revisaoExtrato, d.perguntaCartao].some((x) => x && x.em > desde)) {
      d.esperando = { ...d.esperando, em: new Date(0).toISOString(), caiu: { ...e.caiu, depois: desde } };
      return e.caiu.depois ? null : "fim";
    }
    const { depois: _depois, ...caiu } = e.caiu;
    d.esperando = { ...d.esperando, em: new Date().toISOString(), caiu: { ...caiu, avisou: true } };
    return "ar";
  });
  // (com outra pergunta do app no fim, o aviso vem antes dela)
  const [soAviso] = e.caiu.curta.split(/(?<=\.) /);
  return no ? mexerNaResposta(r, (t) => (no === "ar" ? `${t}\n\n${e.caiu.curta}` : `${soAviso}\n\n${t}`)) : r;
}

/** O nome da dona ou do dono da conta: o leitor reconhece o Pix para si mesmo (não é ganho nem gasto). */
async function nomeDeQuemUsa(): Promise<string | undefined> {
  const id = await usuarioAtual();
  return (await listarUsuarios()).find((u) => u.id === id)?.nome;
}

async function runTextJunto(text: string, opts: RunOpts): Promise<RunResult> {
  const today = opts.today ?? todayISO(opts.agora);
  // quem ainda não foi liberado (ou o período acabou) não anota nem gasta leitura do Claude
  const { situacaoAtual } = await import("./acesso");
  if ((await situacaoAtual(todayISO())) !== "liberado") {
    return { reply: "Seu acesso ainda não está liberado. Abra o Meu Banqueiro para ver o que falta.", changed: false, headline: "", intents: [], claude: false };
  }
  const antes = await readDoc();
  const digitada = !opts.anexo && !opts.extratoArquivo && !opts.intents && !opts.aproximacao;
  /** resposta que não passa pelo leitor: guarda a conversa e devolve */
  const direto = async (reply: string, grava?: (d: Doc) => void, cartoes?: CartoesConversa, /** o que fica na conversa no lugar do que ela escreveu (a senha sai com •) */ guardado?: string): Promise<RunResult> => {
    const agora = new Date().toISOString();
    await mutate((d) => {
      grava?.(d);
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (guardado ?? opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source, ...(cartoes ? { cartoes } : {}) }], 120);
    });
    return { reply, changed: false, ...(grava ? { gravou: true as const } : {}), headline: "", intents: [], claude: false, ...(cartoes?.botoes?.length ? { botoes: cartoes.botoes } : {}) };
  };
  if (opts.grande) return direto(MUITO_GRANDE, undefined, undefined, semSegredos(opts.rotulo ?? text));
  /** o que o app responde a quem quer cancelar; com a pergunta, os botões, e a hora dela fica guardada */
  const doCancelar = async (r: RespostaDoPedido, guardado?: string) => direto(r.texto, r.pergunta ? (d) => { d.cancelaRenovacao = { em: new Date().toISOString(), assinatura: r.pergunta! }; } : undefined, r.botoes ? { botoes: r.botoes } : undefined, guardado);
  // "Cancelo a sua assinatura?": só o "sim" que ela mesma escreveu ou tocou cancela. A frase que o cérebro escolhe ("comando")
  // nunca passa por aqui
  if (digitada && antes.cancelaRenovacao && opts.semCerebro !== "comando") {
    const r = await (await import("./suporte")).confirmarCancelamento(await usuarioAtual(), text, antes, opts.agora ?? new Date(), today);
    if (r) return doCancelar(r);
  }
  // quem leu disse que apagou a conta: o app pergunta, e o pedido só abre no "sim" dela
  if (digitada && opts.semCerebro === "comando" && text === FRASE_SE_APAGA) return doCancelar((await import("./suporte")).perguntarSeApaga(await usuarioAtual()));
  if (digitada && opts.semCerebro !== "comando" && respostaAoApagar(text, antes.conversa)) return doCancelar(await (await import("./suporte")).confirmarApagar(await usuarioAtual(), text, antes, opts.agora ?? new Date(), today));
  // "Você anotou 4 coisas hoje… Apago todas?": também só o "sim" dela
  const quando = { today, agora: opts.agora ?? new Date(), hora: opts.hora ?? (opts.today ? 12 : hourIn(opts.agora ?? new Date())) };
  const deHoje = digitada && opts.semCerebro !== "comando" ? await respostaDeHoje(await usuarioAtual(), text, antes, quando, opts.source) : null;
  if (deHoje) return { ...(await direto(deHoje.texto, deHoje.grava, deHoje.botoes && { botoes: deHoje.botoes })), changed: Boolean(deHoje.apagou) };
  /** a pessoa usou uma coisa: não recebe mais a dica dela, e o botão dela dá lugar a outra (grava só o que é novo) */
  const marcarUso = async (ids: string[]) => {
    if (!comUsos(antes.dicas, ids)) return;
    await mutate((d) => {
      const e = comUsos(d.dicas, ids);
      if (e) d.dicas = e;
    }).catch(() => null);
  };
  if (digitada) {
    // a fatura do cartão colada em texto (as linhas do arquivo do banco, com o cabeçalho date,title,amount):
    // cada compra entra na fatura, como quando o arquivo vem pela câmera
    const fat = await import("./faturaArquivo");
    if (fat.pareceFaturaCsv(text.trim())) {
      const linhas = text.trim().split(/\n/).filter((l) => l.trim()).length - 1;
      const r = await receberFaturaCsv(text.trim(), { source: opts.source, hoje: today, rotulo: opts.rotulo ?? `Fatura do cartão colada (${linhas} linhas)` });
      return { ...r, intents: [], claude: false };
    }
  }
  // o extrato da conta colado em texto (muitas linhas com data e valor) vai direto para o leitor do extrato: antes, o
  // texto inteiro era lido como um pedido só e "Pagamento da fatura do cartão" com o "de dezembro" do título virava
  // "fatura de dezembro 59,90" (o primeiro valor do extrato)
  const extratoColado = digitada && pareceExtrato(text);
  // "tenho pra pagar aluguel 900 dia 5, escola 700 dia 7": o começo entrava no nome da primeira conta, e ela saía como paga, ou a lista inteira virava uma conta só.
  // Com uma pergunta do app no ar, o começo conta ("vou pagar…"), e a mensagem segue como veio
  const lista = digitada && !extratoColado && !antes.esperando ? listaSemComeco(text, antes.recurring, today) : null;
  if (lista) return runTextJunto(lista, { ...opts, rotulo: opts.rotulo ?? text });
  // "errado! foi ontem", "não foi isso, foi 38": a queixa do começo não é nome de gasto
  // "errado, paguei 500 da tia no cartão", depois do pix: só a forma muda. Com alguém para ler, ele lê primeiro (em `responder`)
  const repetiu = digitada && !extratoColado && !opts.repetiu ? repetiuComOutraForma(text, antes, listaCartoes(antes.settings).map((x) => x.nome)) : null;
  if (repetiu && (opts.semCerebro || !(await temCerebro(antes, today)))) return runTextJunto(repetiu.frase, { ...opts, rotulo: opts.rotulo ?? text, repetiu });
  const acerto = digitada && !extratoColado && !repetiu ? semQueixa(text) : null;
  if (acerto) return runTextJunto(acerto, { ...opts, rotulo: opts.rotulo ?? text });
  const naFaturaDela = digitada && !extratoColado ? parcelaNoCartao(text, antes, today) : null;
  if (naFaturaDela) return runTextJunto(naFaturaDela, { ...opts, rotulo: opts.rotulo ?? text });
  // sem o cérebro, o leitor do app não entende "diarista 150 dia 8 e dia 22" (são duas contas) nem "muda a diarista do dia 22 para dia 23"
  if (digitada && !extratoColado && !opts.daConta) {
    const linhas = porDia(text, antes.recurring, today), dela = linhas ? null : diaDaConta(text, asDoMes(antes, today)), soApp = Boolean(linhas || dela) && Boolean(opts.semCerebro || !(await temCerebro(antes, today)));
    // "só esse mês: aluguel 990 dia 5", "aluguel 990 só em fevereiro": o valor é só daquele mês
    const deUmMes = linhas || dela ? null : soDesteMes(text, antes.recurring, today);
    // "aluguel 900 dia 5 pago" no meio da lista, "900 aluguel dia 5", "luz 190 venc 10", "aluguel 900 05/01": a lista arrumada
    const certa = linhas || dela || deUmMes ? null : listaCerta(text, antes.recurring, today), intents = deUmMes ?? certa?.itens?.map((x) => x.intent), arrumada = certa?.texto !== text.trim() ? certa?.texto : undefined;
    if ((intents || arrumada) && (opts.semCerebro || !(await temCerebro(antes, today)))) return runTextJunto(arrumada ?? text, { ...opts, rotulo: opts.rotulo ?? text, ...(intents ? { intents } : {}) });
    if (linhas && soApp) return runTextJunto(linhas, { ...opts, rotulo: opts.rotulo ?? text });
    if (dela && soApp) return runTextJunto(dela.texto, { ...opts, rotulo: opts.rotulo ?? text, daConta: dela });
  }
  // toda mensagem passa primeiro por quem entende de verdade. Aqui ficam só os botões, as respostas exatas ao que o app
  // perguntou e a anotação seca ("uber 25"). Se ninguém responder, a leitura do app assume: até ali, nada foi feito
  let lida: RunResult | null = null;
  /** no começo guiado, a pergunta do app vai no fim, depois das partes todas da mensagem */
  const noFim = (r: RunResult) => (opts.semPergunta || !comecoAtivo(antes, today) ? r : comPergunta(r, { source: opts.source, hoje: today, ...(escolheGuardar(antes.settings) ? {} : { jaFeita: perguntaDoComeco(antes, today)?.marca }) }));
  // o botão de "Foi só uma parte, ou o aluguel ficou em R$ 500,00?": a conta e o mês vão escritos nele ("carro 2 de dezembro" não é o dia 2),
  // e valem com qualquer outra pergunta no ar, que continua
  const daParte = digitada && !extratoColado ? lerBotaoDaParte(text, antes, today) ?? disseQueFoiParte(text, antes, today) : null;
  if (daParte) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [daParte] });
  // "era a de janeiro", logo depois de o app marcar a de dezembro, e "paguei as duas", na pergunta (trocaDeMes.ts)
  const troca = digitada && !extratoColado ? lerTrocaDeMes(text, antes, today) : null;
  if (troca && "texto" in troca) return direto(troca.texto, undefined, troca.botoes && { botoes: troca.botoes });
  if (troca) {
    if (antes.esperando?.duas) await mutate((d) => { delete d.esperando; });
    return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: troca.intents });
  }
  // o mesmo com mais alguma coisa ("foi só uma parte, ainda falta 20"): o que não deu para ler vai primeiro para o cérebro
  const parteEMais = digitada && !extratoColado && opts.semCerebro !== "comando" ? foiParteEMais(text, antes, today) : null;
  if (parteEMais && !(parteEMais.duvida && !opts.semCerebro && (await temCerebro(antes, today)))) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: parteEMais.intents });
  // a resposta ao "já caiu?" e ao "já pagou?", no botão ou escrita, vence qualquer outra leitura do texto ("paguei aluguel,
  // netflix e seguro do carro" ouvia a resposta da privacidade)
  // "Posso mudar?": o sim, o não ou o dia que faltava. O plano é conferido inteiro de novo antes de gravar
  // (a parte da pergunta já não está como recebida: "desfazer", ou apagada na tela. A resposta diz como está)
  const sumiu = digitada && !extratoColado && opts.semCerebro !== "comando" && noModoTeste() ? seSumiu(text, antes, itensDela(antes, computeAll(datasetOf(antes), today), today)) : null;
  if (sumiu) { await mutate((d) => { delete d.esperando; }); delete antes.esperando; }
  // "não sei", "não lembro": não é outro assunto, e o app não insiste
  const naoSei = digitada && !extratoColado && noModoTeste() ? naoSabe(text, antes, opts.agora ?? new Date()) : null;
  if (naoSei) return direto(naoSei.texto, (d) => { if (naoSei.para) delete d.esperando; else if (d.esperando?.plano) d.esperando.plano.naoSabe = true; }, naoSei.botoes ? { botoes: naoSei.botoes } : undefined);
  /** Ela respondeu à oferta da parte da irmã: o "todo mês" da conta ainda vale para o que ela escrever em seguida, sem oferecer de novo. */
  const soTodoMes = async () => { const e = antes.esperando, plano = e?.plano; if (e?.sim && plano?.oferta) await mutate((d) => { d.esperando ??= { nome: "", entrada: false, em: new Date().toISOString(), plano: { ...plano, opcoes: plano.opcoes.map((o) => ({ ...o, pedido: { ...o.pedido, jaOfereci: true as const } })) } }; }); };
  const doPlano = digitada && !extratoColado && opts.semCerebro !== "comando" ? respostaDoPlano(text, antes, opts.agora ?? new Date(), Boolean(antes.esperando?.plano?.parte || (antes.esperando?.plano?.quanto && noModoTeste())) && !opts.semCerebro && (await temCerebro(antes, today)), Boolean(opts.botao)) : null;
  if (doPlano) {
    // o botão de uma pergunta que ficou para trás: responde só a ela, e a de agora continua no ar
    const deAgora = antes.esperando?.plano?.de, outra = doPlano.de && doPlano.de !== deAgora ? antes.esperando : undefined;
    await mutate((d) => {
      delete d.esperando;
      const dela = "pedido" in doPlano && d.perguntas?.find((k) => k.de === (doPlano.de ?? deAgora));
      if (dela) dela.foi = true;
    });
    /** (a oferta de "todo mês" vale para o que ela escrever em seguida, como antes do toque) */
    const volta = async () => { if (outra) await mutate((d) => { d.esperando ??= outra.plano?.oferta ? { ...outra, em: new Date().toISOString() } : outra; }); };
    if ("reply" in doPlano) { const { espera, botoes } = doPlano, r = await direto(doPlano.reply, espera ? (d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), plano: espera }; } : undefined, botoes ? { botoes } : undefined); await volta(); if (!outra) await soTodoMes(); return r; }
    const { resto, pedido } = doPlano, intents: Intent[] = segurar(antes, [{ kind: "mudancas", pedido: resto ? { ...pedido, comOutras: true } : pedido }], today);
    const r = await (resto ? respostaEResto(resto.dita, intents, resto.pede, opts) : runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents }));
    await volta();
    return r;
  }
  // o botão de um "Esse dinheiro caiu mesmo?" que já saiu do ar: só mexe no dinheiro que ele diz, e a pergunta de agora continua
  if (digitada && !extratoColado && noModoTeste() && (sumiu || /R\$/.test(text))) {
    const itens = itensDela(antes, computeAll(datasetOf(antes), today), today), toque = toqueDaParte(sumiu ?? text, antes, itens, opts.agora ?? new Date(), Boolean(sumiu || opts.botao));
    if (toque && "reply" in toque) return direto(toque.reply);
    if (toque) {
      const r = await runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: { ...pedidoDoPlano({ mudancas: toque.mudancas, naoDeu: "" }, itens, text, []), parte: toque.parte } }] });
      if (antes.esperando) await mutate((d) => { d.esperando ??= antes.esperando; });
      return r;
    }
  }
  // "É para voltar para lá?", respondido no botão
  if (digitada && !extratoColado && noModoTeste() && antes.esperando?.sim && pedeComoEra(antes.esperando.sim)) {
    const era = text === antes.esperando.sim ? text : simEscrito(text, antes, opts.agora ?? new Date());
    if (era) await mutate((d) => { delete d.esperando; });
    if (era) return runTextJunto(era, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "desfazer", comoEra: era }] });
    if (text === FICA_ASSIM) return direto("Certo, fica como está.", (d) => { delete d.esperando; });
  }
  // "Quer que eu anote os R$ 750,00 da sua irmã no que te devem?", respondido no botão. O "todo mês" da conta continua valendo depois
  // (tocado de novo: já está anotado, e a Bia não deve duas vezes)
  const tocou = opts.botao && noModoTeste() && antes.esperando?.sim !== text && /^(?:vou receber|recebo|recebi|emprestei) \d/.test(text) ? antes.conversa.findLast((m) => m.de === "voce" && m.texto === text && Date.now() - Date.parse(m.at) < 24 * 3600_000) : undefined;
  if (tocou && antes.actions.some((a) => !a.undone && a.undo?.some((u) => u.op === (/^emprestei/.test(text) ? "setEmprestimos" : "deleteIncome")) && Math.abs(Date.parse(a.createdAt) - Date.parse(tocou.at)) < 30_000)) return direto("Isso eu já anotei.");
  const anota = digitada && !extratoColado && noModoTeste() && antes.esperando?.sim ? simDaOferta(text, antes, opts.agora ?? new Date()) ?? text : text;
  if (digitada && !extratoColado && noModoTeste() && antes.esperando?.sim === anota && /^(?:vou receber|recebo|emprestei|recebi [\d,]+ de estorno) /.test(anota)) { const daConta = antes.esperando?.daConta; await mutate((d) => { delete d.esperando; }); const r = await runTextJunto(anota, { ...opts, rotulo: opts.rotulo ?? text, intents: parseMessage(anota, today).map((i) => (daConta && i.kind === "emprestimo" ? { ...i, daConta } : i)) }); await soTodoMes(); return r; }
  // "Foram os R$ 62,00 inteiros?": o "não" deixa como está (o número sozinho é o valor certo)
  if (digitada && !extratoColado && noModoTeste() && / de estorno d/.test(antes.esperando?.sim ?? "") && /^(?:nao|n|deixa como esta|nao precisa|deixa)$/.test(fold(text).trim())) return direto("Certo, não anotei. Se voltou outro valor, mande só o número.", (d) => { if (d.esperando) delete d.esperando.sim; });
  // o botão de "Qual volta ao que era?"
  if (digitada && !extratoColado && noModoTeste() && /^deixa como era: \S/.test(text)) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "desfazer", comoEra: text }] });
  // "volta a academia", logo depois de tirar: é a mesma, do jeito que era
  const deVolta = digitada && !extratoColado && noModoTeste() && opts.semCerebro !== "comando" ? queDeVolta(antes, text, itensDoPlano(antes, computeAll(datasetOf(antes), today), today)) : null;
  if (deVolta) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "desfazer", comoEra: `volta: ${deVolta}` }] });
  // "São contas de todo mês, ou só desta vez?"
  const asContas = digitada && opts.semCerebro !== "comando" ? respostaDasContas(text, antes.esperando, antes.conversa, opts.agora ?? new Date(), today) : null;
  if (asContas) {
    await mutate((d) => { delete d.esperando; });
    return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: asContas });
  }
  // "caiu, sim", escrito logo depois de "não caiu": é a mesma parte, e volta para onde estava
  if (digitada && !extratoColado && noModoTeste() && opts.semCerebro !== "comando") {
    const itens = itensDela(antes, computeAll(datasetOf(antes), today), today), r = retomaAParte(text, antes, itens, opts.agora ?? new Date());
    if (r) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: { ...pedidoDoPlano({ mudancas: r.mudancas, naoDeu: "" }, itens, text, []), parte: r.parte } }] });
  }
  if (digitada && !extratoColado && noModoTeste() && (opts.semCerebro === "falhou" || (!opts.semCerebro && !(await temCerebro(antes, today))))) {
    const itens = itensDela(antes, computeAll(datasetOf(antes), today), today), r = semOCerebro(text, antes, itens, opts.agora ?? new Date()), foram = r ? null : foramDaParte(text, antes, itens, opts.agora ?? new Date());
    const todos = r || foram ? [] : itensDoPlano(antes, computeAll(datasetOf(antes), today), today), daAberta = r || foram ? null : feitoDaAberta(parseMessage(text, today), text, antes, todos, today);
    if (daAberta) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: pedidoDoPlano(daAberta, todos, text, []) }] });
    // ("a comissão caiu e voltou", que o app sozinho leria como recebida: não marca, igual a quando o cérebro se engana. O resto segue como sempre)
    const contra = r || foram || daAberta || !foiEVoltou(text) ? null : contraAFrase(parseMessage(text, today), undefined, text, todos);
    if (contra && (contra.linhas.length || contra.diz.length)) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [...contra.acoes, ...(contra.diz.length ? [{ kind: "conversa" as const, texto: contra.diz.join(" ") }] : []), ...(contra.linhas.length ? [{ kind: "mudancas" as const, pedido: pedidoDoPlano({ mudancas: contra.linhas, naoDeu: "" }, todos, text, []) }] : [])] });
    if (foram) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: { ...pedidoDoPlano({ mudancas: foram.mudancas, naoDeu: "" }, itens, text, []), parte: {}, ...(foram.ou ? { ou: foram.ou } : {}) } }] });
    if (r) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: { ...pedidoDoPlano(r.plano, itens, text, []), parte: r.parte, ...(r.troca ? { troca: r.troca } : {}) } }] });
  }
  if (digitada && !extratoColado && opts.semCerebro !== "comando") {
    // com a lista esperando o "sim", só o que fala do salário é da pergunta do dinheiro que caiu ("é o de janeiro"); e a lista continua lá
    const e = antes.esperando, fDela = fold(text).replace(/[.!\s]+$/, "");
    const parada = e?.caiu?.depois && (falaDeMes(fDela) || /\b(?:salario|adiant|antes$)/.test(fDela) || e.caiu.opcoes.some((o) => o.texto === text)) ? e.caiu.depois : null;
    const dito = antes.esperando?.um || antes.esperando?.comprou || antes.esperando?.era || antes.esperando?.caiu || antes.esperando?.qualDia || antes.esperando?.pagou || antes.esperando?.confere || antes.esperando?.refaz || /^(?:paguei|recebi) /.test(antes.esperando?.sim ?? "") ? respostaDoEsperado(text, parada ? { ...antes, conversa: [], esperando: { ...e!, em: parada } } : antes, today, opts.agora ?? new Date()) : null;
    // sem certeza ("as duas", de três coisas), quem lê primeiro é o cérebro
    const lido = dito?.duvida && !opts.semCerebro && (await temCerebro(antes, today)) ? null : dito;
    const doDia = parada && lido && "espera" in lido && lido.espera ? null : lido;
    const daLista = parada && antes.listaPendente ? `\n\nA lista de antes (${antes.listaPendente.intents.length} lançamentos) continua esperando: responda *sim* para gravar ou *cancela* para deixar para lá.` : "";
    const contas = contasPagasEmLista(text, antes, today), soltas = (l: Intent[]) => quantasSemanas(doMesQueVirou(l, text, antes, today, opts.agora ?? new Date()), text, antes, opts.agora), pedidos = contas ? soltas(contas) : (doDia ? ("intents" in doDia ? soltas(doDia.intents) : null) : botaoDaCompra(text, antes, today) ?? jaPagouAsAntigas(fDela, antes, today) ?? pagouTodas(fDela, antes, today));
    if (pedidos) {
      // "paguei a luz e a academia", com "É o salário de janeiro?" no ar: a pergunta continua, e volta no fim (lembrarDoQueCaiu)
      if (!(doDia && "intents" in doDia && doDia.continua) && !(contas && antes.esperando?.caiu)) await mutate((d) => { delete d.esperando; });
      const r = await runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: pedidos });
      return daLista ? mexerNaResposta(r, (t) => t + daLista) : r;
    }
    if (doDia && parada && "reply" in doDia) {
      const reply = doDia.reply + daLista;
      await mutate((d) => { delete d.esperando; });
      await (await import("./consultorConversa")).guardarNaConversa(opts.rotulo ?? text, { reply, cartoes: {} }, opts.source);
      return { reply, changed: false, headline: "", intents: [], claude: false };
    }
    if (doDia) return noFim(await lerComOCerebro(text, opts));
  }
  // "essa parcela já está nas suas contas do mês?": o toque no Sim ou no Não, ou a resposta escrita
  if (digitada && !extratoColado && antes.dividas?.length) {
    const r = await (await import("./coordenadorConversa")).respostaDaParcela(text, today, opts.agora ?? new Date(), opts.source);
    if (r) {
      await (await import("./consultorConversa")).guardarNaConversa(opts.rotulo ?? text, r, opts.source);
      return { reply: r.reply, changed: r.mudou, headline: "", intents: [], claude: false, ...(r.cartoes.botoes?.length ? { botoes: r.cartoes.botoes } : {}) };
    }
  }
  // "até que dia vale o desconto do IPVA?": a data
  if (digitada && !extratoColado && antes.ultimaCompra?.prazoPara) {
    const r = await (await import("./coordenadorConversa")).respostaDoPrazo(text, today, opts.agora ?? new Date());
    if (r) {
      await (await import("./consultorConversa")).guardarNaConversa(opts.rotulo ?? text, r, opts.source);
      return { reply: r.reply, changed: false, headline: "", intents: [], claude: false, ...(r.cartoes.botoes?.length ? { botoes: r.cartoes.botoes } : {}) };
    }
  }
  // "esquece que eu gastei 25 no uber", "esquece o uber de 25": com o valor, é do que ela anotou, e não da regra "Uber é do
  // trabalho". Vem antes de quem lê, que esquecia a regra ou anotava mais 25. Só sai com o sim dela
  // (e a frase dela vale mais que a que quem leu escolheu)
  const largar = !digitada || extratoColado ? null : lerEsqueceGasto(text) ?? (opts.semCerebro === "comando" && /^esquec/i.test(text) ? lerEsqueceGasto(opts.rotulo ?? "") : null);
  if (largar) {
    const { doc, c } = await getComputed(today), cur = c.overview.atual ?? c.months[c.months.length - 1];
    const r = cur ? perguntarSeApaga(doc, c, cur, largar, today) : null, compra = antes.ultimaCompra;
    // não há nada com esse nome: pode ser a compra de que falavam, uma meta, um lembrete. Aí quem lê responde
    const deOutraCoisa = !largar.certo && ((compra && !compra.desistiu && mesmoAssunto(compra.descricao, largar.nome)) || (!opts.semCerebro && (await temCerebro(antes, today))));
    if (r) return { ...(await direto(r.texto, r.sim ? (d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: r.sim }; } : undefined, r.botoes ? { botoes: r.botoes } : undefined)), ...(r.botoes ? { botoes: r.botoes } : {}) };
    if (!deOutraCoisa) return direto(`Não achei um gasto de ${money(largar.valor)} com ${largar.nome}. Não mudei nada.`);
  }
  if (digitada && !extratoColado && !opts.semCerebro && !ficaAqui(text, antes, opts, today) && (await temCerebro(antes, today))) {
    const r = await lerComOCerebro(text, { ...opts, soCerebro: true });
    // "vou deixar pra lá", respondido por ele: a compra também fecha aqui
    const falada = r.semCerebro ? null : assuntoDaCompra(antes);
    const fechou = falada?.perguntada && desistiuDaCompra(text, falada.perguntada.descricao ?? "", falada.noAssunto);
    if (fechou && fechou !== "pensando") await mutate((d) => { if (d.ultimaCompra?.em === antes.ultimaCompra?.em) d.ultimaCompra!.desistiu = true; }).catch(() => null);
    if (r.pronta) return noFim(r);
    if (r.semCerebro) {
      const doApp = await runTextJunto(text, { ...opts, semCerebro: "falhou" });
      return r.reserva && doApp.intents.length && doApp.intents.every((i) => i.kind === "desconhecido") ? trocarFala(doApp, r.reserva) : doApp;
    }
    lida = r;
  }
  if (digitada && !extratoColado && !lida) {
    // "ver todos os meses" ou "só a média": os meses que os extratos trouxeram, a qualquer hora
    const escolha = mesesDoHistorico(antes.historico).length ? escolhaDosMeses(text, faltaEscolherMeses(antes)) : null;
    if (escolha) {
      const r = await direto(respostaDosMeses(antes, escolha, today), (d) => { d.mesesAntigos = escolha; });
      return opts.semPergunta ? { ...r, changed: true } : comPergunta({ ...r, changed: true }, { source: opts.source, hoje: today });
    }
    // "cancela minha assinatura", "quero meu dinheiro de volta": vira pedido no Suporte, e ela ouve o que acontece. "Quero
    // cancelar", com uma pergunta aberta ou logo depois de anotar, pode ser disso: aí pergunta (conversaLivre.ts)
    // "como faço pra cancelar?" não é a ajuda de "como faço pra…"
    const semPedido = respostaSemPedido(text);
    if (semPedido) return direto(semPedido.texto, undefined, semPedido.botoes ? { botoes: semPedido.botoes } : undefined);
    const doApp = lerPedidoDoApp(text);
    const podeSerOutra = doApp?.tipo === "cancelar" && !doApp.claro && Boolean(antes.listaPendente?.intents.length || antes.esperando || (doApp.plano && antes.metas.length) || antes.actions.some((a) => !a.undone && Date.now() - Date.parse(a.createdAt) < 10 * 60_000));
    if (doApp && !podeSerOutra) {
      const { pedirPelaConversa } = await import("./suporte"), pede = async (escreveu: string) => pedirPelaConversa(await usuarioAtual(), doApp.tipo, escreveu, today);
      // "mercado 42 e cancela minha assinatura": o gasto entra primeiro, e o pedido é respondido junto
      const junto = opts.semCerebro === "comando" ? null : juntoDoPedido(text);
      const r = await pede(opts.rotulo ?? text);
      if (!junto) return doCancelar(r);
      // o que ele não conhece não vira gasto numa mensagem dessas, e ela fica sabendo
      if (!soCoisaConhecida(junto.resto, antes, today)) return doCancelar({ ...r, texto: `Se era para anotar *${cortar(junto.resto.replace(/\s+/g, " "), 60)}*, mande de novo, sozinho.\n\n${r.texto}` });
      const anotou = await runTextJunto(junto.resto, { ...opts, rotulo: undefined, semCerebro: opts.semCerebro ?? "falhou", semPergunta: true });
      return juntas(anotou, await doCancelar(r, junto.pedido));
    }
    const sobreDicas = pedidoSobreDicas(text);
    if (sobreDicas) {
      return direto(sobreDicas === "desligar" ? "Combinado, sem dicas. Se quiser de volta, mande *quero dicas*." : "Combinado, volto a mandar uma dica de vez em quando.", (d) => {
        const { desligadas: _antes, ...resto } = d.dicas ?? { vistas: [] };
        d.dicas = { ...resto, vistas: resto.vistas ?? [], ...(sobreDicas === "desligar" ? { desligadas: true } : {}) };
      });
    }
    // o botão "Só comentei" (e "deixa como está" escrito): nada muda, e não é o resumo do mês
    if (!antes.esperando && /^(?:(?:nao,? )?deixa (?:como|do jeito que) (?:esta|ta)|(?:eu )?so comentei|so comentando|e so o preco)$/.test(fold(text).trim().replace(/[.!]+$/, ""))) return direto("Tudo bem, não mudei nada.");
    // "pd compra um tenis de 300", sem ninguém para ler: é o "posso comprar?", e nunca um gasto
    const compra = podeComprar(text);
    if (compra) return runTextJunto(compra, { ...opts, rotulo: opts.rotulo ?? text });
    // "recebi a semana 5", como o próprio app manda escrever: o número é do nome, e não R$ 5,00 (nomeComNumero.ts)
    const comNome = lerComONome(text, antes, today);
    if (comNome) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: comNome });
    // "tudo que falta receber só vem dia 10 de janeiro": o que ela esperava muda de data (adiado.ts)
    const adia = lerAdiamento(text, today);
    if (adia) {
      const { c } = await getComputed(today), q = quemAdia(adia, antes, c, c.overview.atual ?? c.months[c.months.length - 1], today, opts.semCerebro === "comando" ? opts.rotulo ?? text : undefined);
      if (q) return "texto" in q ? direto(q.texto, undefined, q.botoes ? { botoes: q.botoes } : undefined) : runTextJunto(text, { ...opts, intents: [q], rotulo: opts.rotulo ?? text });
    }
    // "vou receber o salário dia 9", sem o "só"
    const { c: cDela } = await getComputed(today), curDela = cDela.overview.atual, diaDito = curDela ? diaNovoDito(text, antes, cDela, curDela, today, true) : null;
    if (diaDito) return runTextJunto(text, { ...opts, intents: [diaDito], rotulo: opts.rotulo ?? text });
    // "vou pagar a internet só dia 10": o dia da conta muda, só neste mês (antes virava o lembrete "Pagar a internet só")
    const outroDia = opts.semCerebro === "comando" ? null : lerAdiarConta(text, (await getComputed(today)).c, today);
    if (outroDia) return runTextJunto(text, { ...opts, intents: [outroDia], rotulo: opts.rotulo ?? text });
    // "o aluguel do carro subiu, agora é 500", de quem só tem o Aluguel de casa: é outra conta?
    const qualConta = perguntaDaMudanca(text, antes, today);
    if (qualConta) return direto(qualConta.texto, undefined, qualConta.botoes.length ? { botoes: qualConta.botoes } : undefined);
    // "outro de 18", "ele me devolveu 50", "o aluguel aumentou 100": a frase inteira, com o que veio antes
    const inteira = fraseInteira(text, antes, opts.agora ?? new Date(), today);
    if (inteira && inteira !== text) return runTextJunto(inteira, { ...opts, rotulo: opts.rotulo ?? text });
    // "recebi 500" e, em seguida, "não é ganho, é emprestado": sai dos ganhos, e fica o caminho para lembrar de devolver
    if (/^(?:mas |opa |nao,? )?(?:isso )?nao (?:e|foi|era) (?:um )?(?:ganho|salario|renda|meu|minha renda)\b.{0,12}\b(?:emprestad[oa]|emprestimo)\b/.test(fold(text).trim())) {
      const ult = [...antes.actions].reverse().find((a) => !a.undone && a.undo?.length);
      const ids = ult && Date.now() - Date.parse(ult.createdAt) < 30 * 60_000 ? ult.undo!.flatMap((u) => (u.op === "deleteIncome" ? [u.id] : [])) : [];
      const i = ids.length === 1 ? antes.incomes.find((x) => x.id === ids[0]) : undefined;
      if (i) {
        const v = i.valorRecebido ?? i.ganhoManual ?? i.valorSistema ?? 0;
        return { ...(await direto(`Entendi: tirei esses *${money(v)}* dos ganhos, porque têm que voltar.\nPara eu te lembrar de devolver, mande com o nome e o dia: *vou pagar ${String(v).replace(".", ",")} para o João dia 10*.`, (d) => { ops.undoLast(d); })), changed: true };
      }
    }
    // "para de me perguntar" e "pode me perguntar": a iniciativa do banqueiro (iniciativa.ts)
    const silencio = pedidoDeSilencio(text);
    if (silencio) return direto(silencio === "calar" ? "Combinado, não puxo mais assunto. Os avisos das contas continuam. Se quiser de volta, mande *pode me perguntar*." : "Combinado! Quando tiver algo que valha a pena, eu pergunto.", (d) => {
      if (silencio === "calar") { d.semIniciativa = true; delete d.retornos; delete d.esperando; } else delete d.semIniciativa;
    });
    // o app do jeito dela: "meu foco é sair das dívidas", "quero ver os ganhos primeiro", "me avisa menos" (meuJeito.ts)
    const jeito = lerMeuJeito(text);
    // "volta como era", de quem não mudou nada no app, logo depois de anotar outra coisa: é o desfazer dela
    const ult = jeito?.tipo === "voltar" && !temJeito(antes.jeito) && !/\b(?:app|aplicativo|tela)\b/.test(fold(text)) ? [...antes.actions].reverse().find((a) => !a.undone) : undefined;
    // (onde existe o plano, "deixa como tava" só é da tela se o que ela mudou por último foi a tela)
    const doPlano = jeito?.tipo === "voltar" && noModoTeste() && pedeComoEra(text) && !/\b(?:app|aplicativo|tela|ordem)\b/.test(fold(text)) && !antes.actions.findLast((a) => !a.undone && a.undo?.length)?.undo?.some((u) => u.op === "setJeito");
    const outraCoisa = doPlano || Boolean(ult && Date.now() - Date.parse(ult.createdAt) < 10 * 60_000 && !ult.undo?.some((u) => u.op === "setJeito"));
    // "mostra as contas de novo", com as contas na tela: quer ver as contas, e não mudar o app
    if (jeito?.tipo === "mostrar" && jeito.bloco && !antes.jeito?.esconde?.includes(jeito.bloco) && !/\b(?:app|aplicativo|tela)\b/.test(fold(text))) {
      const pergunta = text.replace(/\s*\b(?:de novo|de volta|outra vez|novamente)\b\s*/gi, " ").replace(/^(\s*)(?:volta a mostrar|traz de volta|volta com)\b/i, "$1mostra").trim();
      if (jeito.bloco === "hoje") return runTextJunto("quanto gastei hoje?", { ...opts, rotulo: opts.rotulo ?? text });
      if (pergunta && pergunta !== text.trim()) return runTextJunto(pergunta, { ...opts, rotulo: opts.rotulo ?? text });
    } else if (jeito?.tipo === "voltar" && !outraCoisa && !temJeito(antes.jeito) && antes.separa)
      return direto("Quer que eu volte a separar os seus gastos do jeito do app, sem os seus grupos?", undefined, { botoes: [{ texto: "volta a separar do jeito do app", titulo: "Sim, voltar" }, { texto: "deixa como está", titulo: "Deixa como está" }] });
    else if (jeito)
      return runTextJunto(text, { ...opts, intents: [outraCoisa ? { kind: "desfazer" } : { kind: "jeito", pedido: jeito }], rotulo: opts.rotulo ?? text });
    // como ela separa o dinheiro, explicado por ela: "separo em casa, carro e filha", "uber é do trabalho" (separar.ts)
    const agoraSep = opts.agora ?? new Date();
    const sep = respostaDoGrupo(text, antes.separa, agoraSep, (em) => antes.conversa.some((m) => Date.parse(m.at) > Date.parse(em) + 15_000)) ?? lerSeparacao(esperaASeparacao(antes, agoraSep) ? comoDivisao(text) : text, sabeParaSeparar(antes));
    if (sep?.tipo === "ver") return direto(textoDaSeparacao(antes, monthKeyOf(today)));
    if (sep) return runTextJunto(text, { ...opts, intents: [{ kind: "separar", pedido: sep }], rotulo: opts.rotulo ?? text });
    if (esperaASeparacao(antes, agoraSep) && NAO_SEPARA.test(fold(text).replace(/[.!,]+/g, "").trim()))
      return direto("Tudo bem, fica como está. Quando quiser, é só me contar, por exemplo: *separo em casa, carro e filha*.", (d) => { delete d.esperando; });
    // "libera o da viagem": o que ela tinha separado volta para o livre
    const libera = lerLiberar(text);
    if (libera && (/\b(?:liber|solt)/.test(fold(text)) || antes.incomes.some((i) => i.dono))) return runTextJunto(text, { ...opts, intents: [{ kind: "liberar", ...libera }], rotulo: opts.rotulo ?? text });
    if (pedeContarNaMeta(text)) return runTextJunto(text, { ...opts, intents: [{ kind: "contarNaMeta" }], rotulo: opts.rotulo ?? text });
    // "uber 25 do trabalho", com o grupo Trabalho dela
    const comGrupo = gastoComGrupo(text, antes.categoriasProprias);
    if (comGrupo !== text) return runTextJunto(comGrupo, { ...opts, rotulo: opts.rotulo ?? text });
    // "isso é do trabalho", logo depois de anotar um gasto: muda aquele, e pergunta se é sempre assim
    const muda = grupoDoUltimo(text, antes, agoraSep);
    if (muda) return { ...(await direto(muda.texto, (d) => {
      const b = d.bills.find((x) => x.id === muda.id);
      if (!b) return;
      const undo: UndoOp[] = [{ op: "restoreBill", row: { ...b } }];
      b.categoria = muda.grupo;
      ops.log(d, opts.source, `${b.conta}: ${muda.grupo}`, undo);
    }, muda.sempre ? { botoes: [{ titulo: "Sempre assim", texto: muda.sempre }, { titulo: "Só dessa vez", texto: "só dessa vez" }] } : undefined)), changed: true };
    // "a comissão não vem mais", "apaga a comissão" e a resposta a "Não vem só em dezembro, ou parou de vez?"
    const daPergunta = respostaDoNaoVem(text, antes.conversa, quando.agora);
    if (daPergunta) return runTextJunto(daPergunta, { ...opts, rotulo: opts.rotulo ?? text });
    const naoVemMais = lerNaoVemMais(text, antes, today, quando.agora);
    if (naoVemMais) return runTextJunto(text, { ...opts, intents: naoVemMais, rotulo: opts.rotulo ?? text });
    // a pergunta da lista já passou, e nada dela tinha sido anotado: o "Certo" enganava
    if (/^(?:todo mes|(?:so |somente |apenas )(?:d?essa|esta|desta) vez)$/.test(fold(text).replace(/[.!]+$/, "").trim())) {
      const n = antes.conversa.findLastIndex((x) => x.de === "banqueiro" && /, dia \d+\) (?:são contas|é uma conta) de todo mês, ou só desta vez\?/.test(x.texto)), depois = antes.conversa.slice(n + 1);
      if (n >= 0 && !depois.some((x, k) => x.de === "voce" && /todo mes|todos os meses|\bvez\b/.test(fold(x.texto)) && !/^Essa pergunta já passou/.test(depois[k + 1]?.texto ?? ""))) return direto("Essa pergunta já passou, e *não anotei* aquelas contas. Mande a lista de novo, uma conta em cada linha: *aluguel 900 dia 5*.");
    }
    if (/^(?:so |somente |apenas )(?:d?essa|esta|desta) vez$/.test(fold(text).replace(/[.!]+$/, "").trim())) return direto("Certo, só dessa vez.");
    // "não recebo mais aula de violão": o nome é de um ganho dela de todo mês, e não um dos que o app conhece
    const parou = fold(text).replace(/[.!]+$/, "").trim().match(/^nao recebo mais (?:[ao]s? )?(.{3,60})$/)?.[1];
    const parado = parou && !lerFontesInteiro(text) ? antes.incomes.find((i) => i.month === monthKeyOf(today) && fixoDeTodoMes(i) && mesmoAssunto(i.descricao, parou)) : null;
    if (parado) return runTextJunto(text, { ...opts, intents: [{ kind: "fontes", fontes: [{ nome: parado.descricao, dias: [], fixo: false, acabou: true }] }], rotulo: opts.rotulo ?? text });
    // "o que você sabe de mim?", "como eu recebo?" e "esquece a comissão"
    const sobreMim = lerSobreMim(text);
    if (sobreMim?.tipo === "ver") {
      const { c } = await getComputed(today);
      const mes = c.overview.atual ?? c.months[c.months.length - 1];
      return direto(textoSobreMim(antes, (mes?.incomes ?? []).filter((i) => !i.auto && i.tipo === "Fixo" && i.ganho > 0.004).map((i) => ({ descricao: i.descricao, ganho: i.ganho, dia: i.dia ?? null })), today) + (antes.separa ? `\n\n${textoDaSeparacao(antes, monthKeyOf(today), true)}` : "") + (linhasDoJeito(estadoDoJeito(antes)).length ? `\n\n*O app do seu jeito*\n${linhasDoJeito(estadoDoJeito(antes)).map((x) => `• ${x}`).join("\n")}` : ""));
    }
    if (sobreMim?.tipo === "esquecer") {
      // "esquece a comissão": sai qualquer linha que ela viu em "o que você sabe de mim?". O nome em dois lugares: pergunta
      const achados = sobreMim.o == null ? [] : ondeAparece(antes, sobreMim.o, linhasDoJeito(estadoDoJeito(antes)), today);
      const conhecida = sobreMim.o ? NOMES_DE_FONTE.find(([re]) => re.test(fold(sobreMim.o!)))?.[1] : null;
      // "esquece o salário": é o ganho de todo mês, que mexe no livre. Confirma antes
      const todoMes = sobreMim.o ? antes.incomes.find((i) => i.month === monthKeyOf(today) && fixoDeTodoMes(i) && ((conhecida && ehDaFonte(i.descricao, { nome: conhecida })) || mesmoAssunto(i.descricao, sobreMim.o!))) : null;
      const deste = (l: string) => !sobreMim.so || sobreMim.so === "tudo" || sobreMim.so === l;
      const fixo = todoMes && deste("recebe") ? todoMes : null, sai = achados.filter((x) => deste(x.lugar));
      const lugares = [...new Set([...(fixo ? ["recebe" as const] : []), ...sai.map((x) => x.lugar)])];
      if (lugares.length > 1 && !sobreMim.so) {
        const linhas = [...(fixo ? [{ lugar: "recebe" as const, linha: `${fixo.descricao}: ${money(fixo.ganhoManual ?? fixo.valorSistema ?? 0)}, todo mês` }] : []), ...sai];
        const botoes = [...lugares.slice(0, 2).map((l) => ({ titulo: LUGARES[l].titulo, texto: LUGARES[l].frase(sobreMim.o!) })), { titulo: "Tudo", texto: `esquece tudo: ${sobreMim.o}` }];
        return { ...(await direto(`Isso aparece em mais de um lugar. O que eu esqueço?\n${linhas.map((x) => `• ${LUGARES[x.lugar].titulo}: ${x.linha.replace(/\*/g, "")}`).join("\n")}`, undefined, { botoes })), botoes };
      }
      const pergunta = fixo && `*${fixo.descricao}* está nos seus ganhos de todo mês: ${money(fixo.ganhoManual ?? fixo.valorSistema ?? 0)}. Paro de contar com ele daqui para a frente?`;
      const parar = fixo && [{ texto: conhecida ? `não recebo mais ${conhecida.toLowerCase()}` : `não recebo mais ${fixo.descricao.toLowerCase()}`, titulo: "Parar de contar" }];
      const espera = (d: Doc) => { if (fixo) d.esperando = { nome: fixo.descricao, entrada: true, em: new Date().toISOString(), sim: parar![0].texto }; };
      if (sai.length) return direto(`Pronto, esqueci: ${sai.map((x) => `*${x.nome.replace(/\*/g, "")}*`).join(", ")}.${sai.some((x) => x.lugar === "grupo") ? "\nO que estava no grupo voltou para as categorias do app." : ""}\nSe foi engano, mande *desfazer*.${pergunta ? `\n\n${pergunta}` : ""}`, (d) => {
        const undo: UndoOp[] = [], mes = monthKeyOf(today), agora = new Date().toISOString(), nomes = (l: string) => sai.filter((x) => x.lugar === l).map((x) => x.nome);
        if (nomes("recebe").length || nomes("contou").length) {
          undo.push({ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [] });
          d.fontes = (d.fontes ?? []).filter((x) => !nomes("recebe").includes(x.nome));
          d.sobre = (d.sobre ?? []).filter((x) => !nomes("contou").includes(x));
        }
        if (nomes("perguntar").length) { undo.push({ op: "setRetornos", value: d.retornos ?? [] }); d.retornos = (d.retornos ?? []).filter((x) => !nomes("perguntar").includes(x.pergunta)); }
        for (const grupo of nomes("grupo")) undo.push({ op: "setSepara", antes: aplicarSeparacao(d, { tipo: "tirar", grupo }, mes, agora).antes });
        if (nomes("destino").length && d.separa) {
          undo.push({ op: "setSepara", antes: { separa: structuredClone(d.separa), regras: [...(d.regrasCategoria ?? [])], proprias: [...(d.categoriasProprias ?? [])], bills: [], recs: [] } });
          d.separa.ganhos = (d.separa.ganhos ?? []).filter((x) => !nomes("destino").includes(`${x.nome} → ${x.para}`));
          if (!d.separa.grupos.length && !d.separa.ganhos.length) delete d.separa;
        }
        for (const linha of nomes("jeito")) {
          const era = estadoDoJeito(d), novo = semALinha(era, linha, agora);
          undo.push({ op: "setJeito", value: era.jeito ?? null, modo: era.modo, theme: era.tema });
          if (novo.jeito) d.jeito = novo.jeito; else delete d.jeito;
          d.lembretes = { ...d.lembretes, modo: novo.modo };
          d.theme = novo.tema;
        }
        espera(d);
        ops.log(d, opts.source, `Esqueceu: ${sai.map((x) => x.nome).join(", ").replace(/\*/g, "")}`, undo);
      }, parar ? { botoes: parar } : undefined);
      if (pergunta) return { ...(await direto(pergunta, espera, { botoes: parar! })), botoes: parar! };
      const r = sobreMim.o == null ? esquecer(antes, null) : null;
      if (r) return direto(`Pronto, esqueci: ${r.saiu.map((x) => `*${x}*`).join(", ")}.${r.tudo ? "\nOs ganhos, os gastos e as contas que você anotou continuam no app." : ""}\nSe foi engano, mande *desfazer*.`, (d) => {
        const undo: UndoOp[] = [{ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [] }];
        if (r.tudo && d.retornos?.length) { undo.push({ op: "setRetornos", value: d.retornos }); delete d.retornos; }
        if (r.tudo && d.separa) undo.push({ op: "setSepara", antes: aplicarSeparacao(d, { tipo: "tirar", grupo: null }, monthKeyOf(today), new Date().toISOString()).antes });
        d.fontes = r.fontes;
        d.sobre = r.sobre;
        ops.log(d, opts.source, `Esqueceu: ${r.saiu.join(", ")}`, undo);
      });
      // "esquece tudo que você sabe de mim", de quem só explicou como separa
      if (sobreMim.o == null && antes.separa) return runTextJunto(text, { ...opts, intents: [{ kind: "separar", pedido: { tipo: "tirar", grupo: null } }], rotulo: opts.rotulo ?? text });
    }
    if (sobreMim?.tipo === "esquecer" && sobreMim.o && !sobreMim.so) {
      // "esquece a comissão", a de uma vez só: não está em "o que você sabe de mim?", e só sai com o sim dela
      const { doc, c } = await getComputed(today), cur = c.overview.atual ?? c.months[c.months.length - 1];
      const g = cur ? acharLancamento(doc, c, cur, { kind: "apagar", alvo: "ganho", descricao: sobreMim.o, valor: null, mes: null, dia: null }) : "";
      if (typeof g === "string" ? g.startsWith("Achei mais de um") : mesmoAssunto(g.nome, sobreMim.o)) {
        if (typeof g === "string") return direto(g);
        const sim = `apaga o ganho ${g.nome.toLowerCase()} de ${emReais(g.valor)}`, botoes = [{ titulo: "Apagar", texto: sim }, { titulo: "Deixar", texto: "deixa como está" }];
        return { ...(await direto(`Quer que eu apague ${QUE.ganho} *${g.nome}* de ${monthName(cur.key).toLowerCase()}, ${money(g.valor)}?`, (d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim }; }, { botoes })), botoes };
      }
    }
    if (sobreMim?.tipo === "esquecer" && (sobreMim.certo || sobreMim.o == null)) return direto("Não tenho nada guardado sobre isso. Para ver o que eu sei, mande *o que você sabe de mim?*.");
    // "apaga tudo que anotei hoje": o app diz o que é e pergunta uma vez só (quem leu pode ter trocado o "tudo" dela pela frase da lista)
    const daqui = pedeApagarHoje(text);
    if (daqui) {
      const p = perguntarDeHoje(antes, /\btudo\b/.test(fold(opts.rotulo ?? "")) ? "tudo" : daqui, quando);
      return direto(p.texto, p.grava, p.botoes && { botoes: p.botoes });
    }
    // "apaga os gastos de ontem": um por um, com o nome, para não apagar o que ela queria manter
    const todosDe = fold(text).replace(/[.!]+$/, "").trim().match(/^(?:pode )?(?:apag\w+|esquec\w+|tir\w+|exclu\w+|remov\w+|delet\w+) (?:tod[oa]s )?(?:os |as |meus )?(?:gastos?|lancamentos?|compras|anotacoes) (?:de |do dia de )?(ontem)$/);
    if (todosDe) {
      const l = antes.bills.filter((b) => b.pago && b.tipo !== "Fixa" && diaDoGasto(b) === addDays(today, -1));
      if (!l.length) return direto(`Não tem gasto anotado ${todosDe[1]}.`);
      const pede = (b: (typeof l)[number]) => `apaga ${b.conta.toLowerCase()} ${emReais(b.valor)}`;
      const botoes = l.length <= 3 ? l.map((b) => ({ texto: pede(b), titulo: `${b.conta.slice(0, 11).trim()} ${emReais(b.valor)}`.slice(0, 20) })) : undefined;
      return { ...(await direto(`${l.length === 1 ? `O gasto de ${todosDe[1]}` : `Os gastos de ${todosDe[1]}`}:\n${l.slice(0, 12).map((b) => `• ${b.conta}: ${money(b.valor)}`).join("\n")}\nQual eu apago? Mande, por exemplo: *${pede(l[0])}*.`, undefined, botoes ? { botoes } : undefined)), ...(botoes ? { botoes } : {}) };
    }
    // "não vou receber a comissão esse mês": neste mês ela sai da previsão
    const naoVem = lerNaoVem(text, antes.fontes, today);
    if (naoVem) {
      const mes = monthName(naoVem.mes).toLowerCase();
      return direto(`Entendi: em ${mes} não conto com *${naoVem.fonte.nome.toLowerCase()}*. Nos outros meses, segue como estava.\nSe foi engano, mande *desfazer*.`, (d) => {
        const undo: UndoOp[] = [{ op: "setFontes", value: d.fontes ?? [] }];
        d.fontes = (d.fontes ?? []).map((x) => (x.id === naoVem.fonte.id ? { ...x, pula: [...new Set([...(x.pula ?? []).filter((k) => k >= monthKeyOf(today)), naoVem.mes])].slice(-6) } : x));
        ops.log(d, opts.source, `Sem ${naoVem.fonte.nome.toLowerCase()} em ${mes}`, undo);
      });
    }
    // emprego novo, dois empregos, salário com desconto, gasto de outra pessoa, "ia gastar 100 mas gastei 60"
    const historia = lerOutraHistoria(text, antes, today, opts.source);
    // não é certeza: quem lê é o cérebro, e a leitura daqui só vale se ele não responder
    if (historia && !historia.certa && !opts.semCerebro && !comecoAtivo(antes, today) && (await temCerebro(antes, today))) {
      const r = await responder(text, { ...opts, soCerebro: true });
      if (!r.semCerebro) return r;
    }
    if (historia) {
      if (historia.leia) return runTextJunto(historia.leia, { ...opts, rotulo: opts.rotulo ?? text });
      if (historia.anote) {
        if (historia.grava) await mutate(historia.grava);
        return runTextJunto(text, { ...opts, intents: historia.anote, rotulo: opts.rotulo ?? text });
      }
      const botoes = historia.botoes;
      return { ...(await direto(historia.responda!, historia.grava, botoes ? { botoes } : undefined)), ...(historia.mudou ? { changed: true } : {}), ...(botoes ? { botoes } : {}) };
    }
    // senha, CEP, ano, apartamento: número que não é dinheiro. A senha nem fica guardada na conversa
    // "o cartão é 1200": é a fatura dele
    const doCartao = fold(text).trim().match(/^(?:o |meu |o meu )?cartao (?:d[oae] ([a-z0-9]{2,16}) )?(?:e|eh|ta em|esta em) (?:de )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?[.!]*$/);
    if (doCartao && /\s(?:é|eh|t[aá] em|est[aá] em)\s/i.test(text)) return runTextJunto(`a fatura${doCartao[1] ? ` do ${doCartao[1]}` : ""} é ${doCartao[2]}`, { ...opts, rotulo: opts.rotulo ?? text });
    const solto = numeroQueNaoEDinheiro(text);
    if (solto && !(solto.esconder && gastosComSenha(text, antes, today))) return direto(solto.resposta, undefined, undefined, solto.esconder ? text.replace(/\d/g, "•") : undefined);
    const dividido = contaDeDividir(text);
    if (dividido) return direto(dividido);
    // "apaga isso", logo depois de anotar: desfaz
    if (apagaOUltimo(text)) return runTextJunto("apaga o último", { ...opts, rotulo: opts.rotulo ?? text });
    // "gastei um dinheirão hoje": gastou, e falta dizer quanto
    if (gastoSemValor(text) && /\b(?:mes|semana|ano)\b/.test(fold(text))) return runTextJunto(/\bsemana\b/.test(fold(text)) ? "quanto gastei essa semana?" : "quanto gastei esse mês?", { ...opts, rotulo: opts.rotulo ?? text });
    if (gastoSemValor(text)) return direto("Acontece. Quanto foi, mais ou menos, e com o quê? Pode mandar tudo numa mensagem só: *mercado 120, uber 35*.");
    // "minha internet custa 120", "troquei de academia, agora é 110": a conta dela, e não uma compra nem um gasto de hoje
    const daConta = contaContada(text);
    if (daConta) {
      const { c } = await getComputed(today);
      const achada = bestMatch(daConta.nome, (c.overview.atual?.recorrentes ?? []).filter((r) => r.recurring.semana == null), (r) => r.recurring.conta);
      const r = respostaDaContaDita(daConta, achada ? { nome: achada.recurring.conta, valor: achada.recurring.valor } : null);
      if (r.leia) return runTextJunto(r.leia, { ...opts, rotulo: opts.rotulo ?? text });
      const falta = r.sim ? { sim: r.sim } : r.frase ? { frase: r.frase } : null;
      return { ...(await direto(r.responda!, falta ? (d) => { d.esperando = { nome: daConta.nome, entrada: false, em: new Date().toISOString(), ...falta }; } : undefined, r.botoes ? { botoes: r.botoes } : undefined)), ...(r.botoes ? { botoes: r.botoes } : {}) };
    }
    // "tenho 900 guardado na poupança": ela já tinha, não sai do livre deste mês. Logo depois de um conselho, entra na conta da compra
    const jaTinha = guardadoDito(text);
    if (jaTinha && !(antes.ultimaCompra && Date.now() - Date.parse(antes.ultimaCompra.em) < 2 * 3600_000 && continuaCompra(text, antes.ultimaCompra))) {
      const fato = `tem ${money(jaTinha.valor)} guardados${jaTinha.onde ? ` (${jaTinha.onde})` : ""}`;
      const agora = `guardei ${String(jaTinha.valor).replace(".", ",")}`;
      const noApp = r2((await getComputed(today)).c.overview.totalGuardado);
      return { ...(await direto(`Entendi: você já tem *${money(jaTinha.valor)}* guardados. Vou lembrar disso, e não mexi no livre do mês, porque não saiu dele.\nSe você guardou agora, com o dinheiro deste mês, mande *${agora}*.`, (d) => {
        const undo: UndoOp[] = [{ op: "setFontes", value: d.fontes ?? [], sobre: d.sobre ?? [], guardadoBase: d.settings.guardadoBase ?? null }];
        d.sobre = juntarSobre(semGuardadoContado(d.sobre), [fato]);
        d.settings.guardadoBase = noApp;
        ops.log(d, opts.source, `Contou: ${fato}`, undo);
      }, { botoes: [{ texto: agora, titulo: "Guardei agora" }] })), botoes: [{ texto: agora, titulo: "Guardei agora" }] };
    }
    // "vendi 8 mil esse mês", de quem recebe comissão: é o total das vendas ou o que entrou para ela?
    const vendas = vendasDoPeriodo(text);
    if (vendas && ((antes.fontes ?? []).some((x) => /comiss/i.test(x.nome)) || antes.incomes.some((i) => /comiss/i.test(i.descricao)))) {
      const botoes = [{ texto: `recebi ${String(vendas).replace(".", ",")} de vendas`, titulo: "Entrou para mim" }];
      return { ...(await direto(`Boa! Esses *${money(vendas)}* são o total que você vendeu, ou o que entrou para você?\nSe for o total, não anoto nada: quando a comissão cair, me diga quanto foi.`, undefined, { botoes })), botoes };
    }
    if (perguntaDeOutraPessoa(text)) return direto("Eu só vejo as suas contas: cada pessoa tem as dela, separadas, e uma não aparece para a outra. Sobre as suas, é só perguntar.");
    if (/^(?:me (?:diz|mostra|fala) )?(?:qual|quais|e qual)? ?(?:foi|foram|e|sao)? ?(?:o |a |os |as )?(?:meu |minha |meus |minhas )?ultim[oa] (?:gasto|compra|lancamento|despesa|coisa que (?:eu )?(?:anotei|gastei|comprei))(?: que (?:eu )?(?:anotei|fiz))?[?.! ]*$/.test(fold(text).trim())) {
      const b = antes.bills.filter((x) => x.tipo !== "Fixa").sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
      return direto(b ? `O último que você anotou: *${b.conta}*, ${money(b.valor)}${b.dia ? `, dia ${b.dia}/${b.month.slice(5)}` : ""}${b.noCartao ? ", no cartão" : ""}.\nSe estiver errado, mande *corrige* e o certo.` : "Você ainda não anotou nenhum gasto. Mande assim: *mercado 45*.");
    }
    // "bom dia", "quem é você?", "me explica como funciona": curto, com o que importa hoje, e não a lista de comandos
    if (conversaCurta(text)) {
      const { c, doc } = await getComputed(today);
      const cur = c.overview.atual ?? c.months[c.months.length - 1];
      if (cur) {
        const r = respostaLivre(text, oQueSei(doc, c, cur, today, perfilDe(doc.settings, (await usuarioAtual()) === ADMIN) === "clt"));
        return { ...(await direto(r.texto, undefined, r.botoes ? { botoes: r.botoes } : undefined)), ...(r.botoes ? { botoes: r.botoes } : {}) };
      }
    }
    // o toque num botão de descobrir (ou numa linha do "Ver tudo que eu faço"): o card que explica
    const exp = explicacaoPedida(text);
    if (exp) {
      const texto = explicaEmTexto(exp.explica);
      const r = await direto(texto, (d) => {
        const e = comUsos(d.dicas, [exp.id]);
        if (e) d.dicas = e;
      }, { explica: { ...exp.explica, texto } });
      return { ...r, explica: exp.explica };
    }
    // "ver tudo que você faz" escrito no app (o botão abre a lista do "O que posso pedir")
    if (pedeTudo(text)) return direto(explicar(null));
    // "são 3.000 no total", "dia 5": o pedaço que faltava da frase de antes
    const completa = fraseCompletada(text, antes.esperando, antes.conversa, opts.agora ?? new Date(), today);
    const confere = completa ? confereOTotal(antes.esperando!, completa) : null;
    if (confere) return direto(confere.texto, (d) => { d.esperando = { ...antes.esperando!, em: new Date().toISOString(), confere: completa! }; }, { botoes: confere.botoes });
    if (completa) {
      await mutate((d) => { delete d.esperando; });
      // "já paguei", da conta do ano: a frase é do próprio app, e não precisa do cérebro
      const daConta = completa === antes.esperando?.sim ? { intents: parseMessage(completa, today) } : {};
      return runTextJunto(completa, { ...opts, ...daConta, rotulo: opts.rotulo ?? text });
    }
    // "recebo 60% dia 5 e 40% dia 20", "o vale é 40% dia 20": a parte só vira dinheiro com o salário inteiro
    const partes = lerFontesInteiro(text) ? null : lerPartes(text);
    if (partes) return salarioEmPartes(partes, antes, today, direto);
    // "o reembolso agora é 500", "meu benefício mudou pro dia 10": muda o que ela já contou
    const doMes = antes.incomes.filter((i) => i.month === monthKeyOf(today) && fixoDeTodoMes(i));
    // "a comissão caiu, 1.150": chegou na conta. É recebimento, não um jeito novo de receber
    const chegou = lerChegouNaConta(text, [...(antes.fontes ?? []).map((x) => x.nome), ...doMes.map((i) => i.descricao)]);
    if (chegou && (chegou.dia ?? 0) <= Number(today.slice(8))) {
      const dela = acharFonte(antes.fontes, chegou.nome), fixo = dela ? null : doMes.find((i) => i.descricao === chegou.nome);
      const costuma = fixo ? fixo.ganhoManual ?? fixo.valorSistema ?? 0 : dela?.de ?? (dela ? preverFonte(dela, antes, today)?.menor : 0) ?? 0;
      // ("meu salário caiu 200" é a diferença, e não o que chegou)
      const deNovo = fixo && chegou.valor != null && !(chegou.diminuiu && chegou.valor < costuma * 0.5) ? salarioDeNovo([{ kind: "recebimento", valor: chegou.valor, de: chegou.nome } as Intent], ((v) => (v.overview.atual ?? v.months[v.months.length - 1]).incomes)((await getComputed(today)).c), text) : null;
      if (deNovo) return { ...(await direto(deNovo.texto, undefined, { botoes: deNovo.botoes })), botoes: deNovo.botoes };
      const recebi = chegou.valor == null ? "" : `recebi ${emReais(chegou.valor)} de ${chegou.nome.toLowerCase()}`;
      const data = chegou.dia ? `${today.slice(0, 8)}${String(chegou.dia).padStart(2, "0")}` : chegou.ontem ? addDays(today, -1) : null;
      const pouco = chegou.valor != null && costuma > 0 && chegou.valor < costuma * 0.5;
      if (chegou.valor == null && dela) return direto("Que bom! Quanto foi? Pode mandar só o valor.", (d) => { d.esperando = { nome: dela.nome, entrada: true, em: new Date().toISOString() }; });
      if (chegou.valor != null && chegou.diminuiu && pouco && dela) {
        const botoes = [{ texto: recebi, titulo: "Caiu na conta" }, { texto: `${chegou.nome.toLowerCase()} diminuiu ${emReais(chegou.valor)}`, titulo: "Diminuiu" }];
        return { ...(await direto(`${money(chegou.valor)} de *${chegou.nome.toLowerCase()}*: foi o que caiu na conta, ou diminuiu isso?`, undefined, { botoes })), botoes };
      }
      if (chegou.valor != null && !(chegou.diminuiu && pouco)) return runTextJunto(text, { ...opts, intents: [{ kind: "recebimento", valor: chegou.valor, de: chegou.nome, data }] as Intent[], rotulo: opts.rotulo ?? text });
    }
    const mudou = lerMudancaDeRenda(text, [...(antes.fontes ?? []).map((x) => x.nome), ...doMes.map((i) => i.descricao)]);
    if (mudou) {
      const dela = acharFonte(antes.fontes, mudou.nome);
      const fixo = dela ? null : doMes.find((i) => i.descricao === mudou.nome);
      const base = fixo ? fixo.ganhoManual ?? fixo.valorSistema ?? 0 : dela?.de ?? 0;
      const difere = mudou.mais != null || mudou.pct != null;
      // "aumentou 200" sobre 2.800 é 3.000; sem saber quanto era, pergunta quanto ficou
      const soma = (v: number) => r2(mudou.pct != null ? v * (1 + mudou.pct / 100) : v + (mudou.mais ?? 0));
      if (difere && !base) return direto(`Entendi que *${mudou.nome.toLowerCase()}* ${(mudou.mais ?? mudou.pct ?? 0) > 0 ? "aumentou" : "diminuiu"}. Quanto costuma vir agora? Pode mandar só o valor, ou de quanto a quanto.`, (d) => { d.esperando = { nome: mudou.nome, entrada: true, em: new Date().toISOString(), ...(fixo ? { fixo: { dia: fixo.dia ?? null } } : { faixa: true as const }) }; });
      // "meu salário caiu 2.800", "a comissão subiu 5.000" de quem ganha 800: o valor não é a diferença. Segue adiante
      if (!difere || (Math.abs(soma(base) - base) <= base * 0.6 && soma(base) > 0)) {
        const de = difere ? soma(base) : mudou.de ?? (mudou.ate != null ? Math.min(dela?.de ?? mudou.ate, mudou.ate) : undefined);
        const ate = difere ? soma(dela?.ate ?? base) : mudou.ate;
        // o deste mês já caiu com o valor de antes: o aumento vale do mês que vem em diante
        const doProximo = difere && fixo && fixo.status === "Recebido" ? addMonths(fixo.month, 1) : undefined;
        const novas: Intent[] = fixo
          ? [{ kind: "ganhoFixo", descricao: fixo.descricao, valor: de ?? base, dia: mudou.dia ?? fixo.dia ?? null, ...(doProximo ? { aPartirDe: doProximo } : {}) }]
          : [{ kind: "fontes", fontes: [{ nome: mudou.nome, dias: mudou.dia ? [mudou.dia] : [], fixo: false, ...(de != null ? { de, ate: ate ?? de } : {}) }] }];
        return runTextJunto(text, { ...opts, intents: novas, rotulo: opts.rotulo ?? text });
      }
    }
    // "meu benefício mudou pro dia 10", e o app nunca soube desse benefício: falta o valor
    const rendaNova = rendaNovaNoDia(text);
    const jaTemEssa = rendaNova && ((antes.fontes ?? []).some((x) => ehDaFonte(rendaNova.nome, x) || fold(x.nome).startsWith(fold(rendaNova.nome).slice(0, 6))) || antes.incomes.some((i) => fold(i.descricao).startsWith(fold(rendaNova.nome).slice(0, 6))));
    if (rendaNova && !jaTemEssa) return direto(`Entendi: *${rendaNova.nome.toLowerCase()}* no dia ${rendaNova.dia}. Quanto cai? Pode mandar só o valor.`, (d) => { d.esperando = { nome: rendaNova.nome, entrada: true, em: new Date().toISOString(), fixo: { dia: rendaNova.dia } }; });
    // "posso pegar um empréstimo de 2 mil?": é dinheiro que volta, e não uma compra. Quem lê melhor responde
    // "paguei 200 a mais no empréstimo e gastei 20 no uber", sem ninguém para ler: cada parte é lida sozinha, e nenhuma some
    const nomesDasDividas = (antes.dividas ?? []).map((x) => x.nome), pagou = nomesDasDividas.length ? pagouDaDivida(text, nomesDasDividas, today) : null;
    if (pagou?.resto && pagou.resto.split("\n").length < LISTA_GRANDE) {
      const comecou = new Date().toISOString(), semCerebro = opts.semCerebro ?? "falhou", x = antes.dividas!.find((y) => fold(y.nome) === fold(pagou.nome));
      const abater = (o: Partial<RunOpts>) => runTextJunto(pagou.frase, { ...opts, rotulo: pagou.parte, semCerebro, ...o }), anotar = (o: Partial<RunOpts>) => runTextJunto(pagou.resto, { ...opts, rotulo: undefined, semCerebro, ...o });
      // o livre do fim conta com as duas. Só com a parcela já paga ela vem depois: aí pode ser uma pergunta, e o "sim" é da última
      const [uma, outra] = x && !pagou.aMais && parcelaPagaNo(antes, x, monthKeyOf(today)) ? [anotar, abater] : [abater, anotar];
      const primeira = await uma({ semPergunta: true }), segunda = await outra({ prefixo: undefined });
      // o "desfaz" volta a mensagem inteira, e não só a última parte
      await mutate((d) => { const feitas = d.actions.filter((a) => a.createdAt >= comecou && !a.undone); if (feitas.length > 1) for (const a of feitas) a.junto = comecou; }).catch(() => {});
      return juntas(primeira, segunda);
    }
    const divida = nomesDasDividas.length ? daDividaDela(text, nomesDasDividas) : null;
    if (divida && divida !== text) return runTextJunto(divida, { ...opts, rotulo: opts.rotulo ?? text });
    const falta = quantoFalta(text, antes.dividas ?? []);
    if (falta) return direto(falta, undefined, { botoes: [{ titulo: "Minhas dívidas", texto: "minhas dívidas" }] });
    // "devo 1.200 no cheque especial a 8% ao mês" conta uma dívida: vai para as dívidas dela
    const emprestimo = querEmprestimo(text) != null && !/\bda dívida do\b/.test(text) && !(/%|por cento/.test(text) && /^(?:eu )?devo\b/i.test(text.trim()));
    // a conversa virou para o empréstimo: o "e em 12x?" de depois não é mais da compra de antes
    if (emprestimo && antes.ultimaCompra) await mutate((d) => { delete d.ultimaCompra; });
    // "3.500", logo depois de "quanto custa o ps5?": é o preço da compra que ela perguntou
    const comPreco = emprestimo ? null : precoDaCompra(text, antes.esperando, antes.conversa, opts.agora ?? new Date());
    if (comPreco) {
      await mutate((d) => { delete d.esperando; });
      return runTextJunto(comPreco, { ...opts, rotulo: opts.rotulo ?? text });
    }
    // a compra perguntada ainda é o assunto? (nada mais foi escrito depois do conselho)
    const { perguntada, noAssunto } = assuntoDaCompra(antes);
    const agoraHa = perguntada ? Date.now() - Date.parse(perguntada.em) : Infinity;
    // "não comprei", "desisti", "achei caro", "ainda vou pensar": nada é anotado, e o assunto fecha
    const desistiu = desistiuDaCompra(text, `${perguntada?.descricao ?? ""} ${nomesRecentes(antes)}`, noAssunto || Boolean(antes.consultaPendente && perguntada));
    if (desistiu) {
      const r = respostaDeQuemDesistiu(desistiu, perguntada, antes, text);
      // a compra fica na memória por mais um tempo: "comprei em 5x" ou "achei por 250" ainda é dela
      if (r) return direto(r.texto, (d) => { delete d.consultaPendente; if (d.ultimaCompra && !r.apagar && desistiu !== "pensando") d.ultimaCompra.desistiu = true; if (r.apagar) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), sim: r.apagar }; }, r.botoes ? { botoes: r.botoes } : undefined);
    }
    // "achei por 250", "250", depois do "se achar mais barato, me diga": a mesma compra, com o preço novo
    const pediuPreco = /preço novo/.test([...antes.conversa].reverse().find((m) => m.de === "banqueiro")?.texto ?? "");
    const barato = perguntada && agoraHa < 24 * 3600_000 && (noAssunto || pediuPreco) ? precoNovoDaCompra(text, perguntada, pediuPreco) : null;
    if (barato) return runTextJunto(`posso comprar ${perguntada!.descricao ? perguntada!.descricao.toLowerCase() : "uma coisa"} de ${String(barato).replace(".", ",")}?`, { ...opts, rotulo: opts.rotulo ?? text });
    // "comprei", "parcelei em 5x", logo depois do conselho: é a compra de que se falava
    const falada = perguntada && (noAssunto || Date.now() - Date.parse(perguntada.em) < 2 * 3600_000) ? fechouACompra((noAssunto && agoraHa < 2 * 3600_000 && pagouACompra(text)) || text, perguntada) : null;
    if (falada) {
      const { vista, preco } = perguntada!;
      await mutate((d) => {
        delete d.ultimaCompra;
        delete d.esperando;
        // "comprei", sem dizer como pagou: se em seguida vier "paguei no pix", é o preço com o desconto que ela contou
        if (vista && vista < preco - 0.004) d.pixDaCompra = { preco, vista, em: new Date().toISOString() };
        else delete d.pixDaCompra;
      });
      return runTextJunto(falada, { ...opts, rotulo: opts.rotulo ?? text });
    }
    // "foi no cartão", "em 3x", "foi no pix", "no mercado", logo depois de anotar o gasto: refaz a anotação dele
    // (quem leu escolheu "foi no cartão" para "errado, o almoço foi no crédito": vale o gasto que ela citou, e não o último)
    const citou = opts.semCerebro === "comando" && opts.rotulo && (emendaDoCartao(text) || acertoDoUltimo(text)) ? refazerOUltimo(semQueixa(opts.rotulo) ?? opts.rotulo, antes, today, true) : null;
    // ("errado, paguei 500 da tia no cartão", o mesmo pagamento dito de novo, tem o caminho dele, igual para todos)
    const corrige = !citou && !opts.repetiu && noModoTeste() ? corrigeOUltimo(antes, text, today, opts.agora ?? new Date()) : null;
    if (corrige?.daDivida) return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [{ kind: "mudancas", pedido: corrige.pedido }] });
    const refeito = citou ?? (opts.repetiu?.igual ? { novo: null, voltas: 0 } : refazerOUltimo(text, antes, today, false, opts.repetiu ? 12 : 0.5));
    if (refeito) {
      if (!refeito.novo) return opts.repetiu?.dia ? runTextJunto(`foi ${opts.repetiu.dia}`, { ...opts, repetiu: undefined }) : direto(refeito.qual ?? "Certo, já está anotado assim.");
      // "errado, paguei 500 da tia no cartão ontem": a forma e o dia
      if (opts.repetiu?.dia && (refeito.novo.kind === "gasto" || refeito.novo.kind === "pagar")) {
        const data = addDays(today, opts.repetiu.dia === "ontem" ? -1 : -2), n = refeito.novo;
        refeito.novo = n.kind === "gasto" ? { ...n, data } : { ...n, data, mesCerto: n.mesCerto ?? monthKeyOf(today), ...(n.noCartao ? { noCartao: { ...n.noCartao, data } } : {}) };
      }
      const px = antes.pixDaCompra;
      if (px && Date.now() - Date.parse(px.em) < 30 * 60_000 && refeito.novo.kind === "gasto" && !refeito.novo.noCartao && Math.abs(refeito.novo.valor - px.preco) < 0.01 && /\b(?:pix|a vista|debito|dinheiro)\b/.test(fold(text))) refeito.novo.valor = px.vista;
      const refez = await mutate((d) => { delete d.pixDaCompra; return tirarParaRefazer(d, refeito.voltas, refeito.gasto, refeito.conta); });
      return runTextJunto(text, { ...opts, rotulo: opts.rotulo ?? text, intents: [refeito.novo], ...(refez ? { refez, eraNoCartao: antes.bills.some((b) => b.id === refeito.gasto && b.noCartao) } : {}) });
    }
    // "já gastei 500 esse mês, posso gastar mais?": os 500 são o que já foi, e não uma compra
    if (/^(?:(?:oi|eu|olha)[ ,]+)*(?:ja )?(?:gastei|torrei|paguei) [^?]*\d[^?]*[ ,.;](?:(?:e|sera que|ainda) )*(?:quanto (?:eu )?(?:ainda )?posso gastar|(?:ainda )?posso gastar (?:mais|quanto)|da pra gastar mais|ainda (?:posso|da pra) gastar)[^?\d]*[? ]*$/.test(fold(text).replace(/\s+/g, " ")) && /\b(?:ja|total|ao todo|(?:n?esse|n?este|no) mes|ate agora)\b/.test(fold(text)))
      return runTextJunto("quanto posso gastar?", { ...opts, rotulo: opts.rotulo ?? text });
    // "recebo 1.800 dia 5 e pago 700 de aluguel, posso comprar um celular de 1.000?": anota o que ela contou e responde
    const dois = contaEPergunta(text) ?? fatoEPergunta(text, (t) => { const x = parseMessage(t, today); return x.length > 0 && x.every((i) => i.kind !== "desconhecido") && Boolean(lerComCerteza(t, x, (y) => parseMessage(y, today))?.some((i) => i.kind === "gasto" || i.kind === "recebimento" || i.kind === "pagar")); });
    if (dois) {
      const a = await runTextJunto(dois.conta, { ...opts, rotulo: undefined });
      const b = await runTextJunto(dois.pergunta, { ...opts, rotulo: undefined });
      return { ...b, reply: `${a.reply}\n\n${b.reply}`, changed: a.changed || b.changed, claude: a.claude || b.claude, intents: [...a.intents, ...b.intents], ...(b.coordenador ? { coordenador: { ...b.coordenador, legenda: cortar(a.reply, 900) } } : {}) };
    }
    // "à vista ou parcelado?": a conta com o plano da pessoa (e as respostas do que faltava)
    const { responderConsultor, guardarNaConversa } = await import("./consultorConversa");
    // "e parcelado?", logo depois de "posso comprar um relógio de 500?": é o mesmo relógio, e o preço já foi dito
    const mesmaCompra = !antes.consultaPendente && antes.ultimaCompra && Date.now() - Date.parse(antes.ultimaCompra.em) < 2 * 3600_000 && continuaCompra(text, antes.ultimaCompra);
    // "relógio de 499 em 3x sem juros, cabe?": a pergunta é se cabe, e não se paga à vista
    const soCabe = /(?:^|[\s,])(?:cabe|da|rola)(?: (?:no|n?esse) (?:mes|bolso|orcamento))?[\s?!.]*$/.test(fold(text)) && lerCompraNaDuvida(text, today, antes.recurring.map((r) => r.conta)) != null;
    const cons = mesmaCompra || emprestimo || soCabe ? null : await responderConsultor(text, today, opts.rotulo ?? text);
    if (cons) {
      await guardarNaConversa(opts.rotulo ?? text, cons, opts.source);
      await marcarUso(["consultor"]);
      if (cons.coord) return { reply: cons.reply, changed: false, headline: "", intents: [], claude: false, ...(cons.coord.cartao ? { coordenador: { cartao: cons.coord.cartao, legenda: cons.coord.legenda } } : {}), ...(cons.cartoes.botoes?.length ? { botoes: cons.cartoes.botoes } : {}) };
      return { reply: cons.reply, changed: false, headline: "", intents: [], claude: false, consultor: { ...(cons.cartao ? { cartao: cons.cartao } : {}), botoes: cons.cartoes.botoes ?? [] } };
    }
    // o coordenador do mês: meta com prazo, sair das dívidas, dinheiro extra, reserva e "posso comprar?"
    const { responderCoordenador } = await import("./coordenadorConversa");
    // "sofá de 2.890, dá?", "geladeira nova, 3.500?": é pergunta, não um gasto
    const naDuvida = emprestimo || continuaCompra(text) ? null : lerCompraNaDuvida(text, today, antes.recurring.map((r) => r.conta));
    const coord = emprestimo ? null : (await responderCoordenador(text, today, null, opts.source)) ?? (naDuvida ? await responderCoordenador(text, today, naDuvida, opts.source) : null);
    if (coord) {
      await guardarNaConversa(opts.rotulo ?? text, coord, opts.source);
      await marcarUso([coord.uso]);
      return { reply: coord.reply, changed: false, headline: "", intents: [], claude: false, ...(coord.cartao ? { coordenador: { cartao: coord.cartao, legenda: coord.legenda } } : {}), ...(coord.cartoes.botoes?.length ? { botoes: coord.cartoes.botoes } : {}) };
    }
    // "cobra o João" e "minha chave pix é ...": a cobrança pronta (quem manda é a pessoa, do WhatsApp dela)
    const { responderCobranca, guardarCobranca } = await import("./cobrarConversa");
    const cob = await responderCobranca(text, today);
    if (cob) {
      const r = opts.source === "whatsapp" && cob.cobranca ? { ...cob, reply: `${cob.reply}\nA mensagem vem logo abaixo: é só encaminhar.` } : cob;
      await guardarCobranca(opts.rotulo ?? text, r, opts.source);
      if (r.cobranca) await marcarUso(["cobrar"]);
      return { reply: r.reply, changed: false, headline: "", intents: [], claude: false, ...(r.cobranca ? { cobranca: r.cobranca } : {}) };
    }
    // vídeos curtos por assunto: a lista, ou o do assunto pedido
    const pedido = VIDEOS_NO_AR ? pedidoDeVideo(text) : null;
    if (pedido === "lista") return { ...(await direto(listaEmTexto())), videoLista: true };
    const v = pedido ? videoDe(pedido) : undefined;
    if (v) {
      const legenda = `*${v.titulo}*: ${v.ensina}`;
      // na conversa do app fica o endereço para tocar; no WhatsApp o vídeo vai junto
      const r = await direto(`${legenda}\n${urlDoApp()}${arquivoDoVideo(v.id)}`, (d) => {
        d.videos = { ...d.videos, vistos: [...new Set([...(d.videos?.vistos ?? []), v.id])] };
      });
      return opts.source === "whatsapp" ? { ...r, reply: legenda, video: { id: v.id, pedido: true } } : r;
    }
  }
  // quem está no começo guiado e quem já usa têm a mesma leitura do que o app não faz e do boleto que é dela
  const guiado = comecoAtivo(antes, today), peloApp = digitada && !extratoColado && !lida;
  // pode cair no mês errado: pergunta antes de anotar (a lista esperando conferência tem a vez dela; no começo, "luz 190 dia 20" é a
  // conta que ela está contando)
  const duvida = !guiado && peloApp && !antes.listaPendente?.intents.length && !lerFontesInteiro(text)?.completo && !depoisDoPalpite(text, antes, today, opts.agora) ? perguntaAntes(paraPerguntar(text, antes, today), today, antes.recurring) : null;
  if (duvida) return direto(opts.prefixo ? `${opts.prefixo}\n\n${duvida}` : duvida);
  // "faz um pix de 50 pro João", sem ninguém para ler: o app não faz, e nada saiu do bolso dela
  const naoFaco = peloApp ? pedidoNaMensagem(text, { contas: antes.recurring.map((r) => r.conta) }) : null;
  if (naoFaco) {
    // "emite uma nota de 1500, recebi hoje da Ana": a nota ele não faz, e o dinheiro dela entra. Sem saber quanto, avisa
    const veio = naoFaco.boleto ? recebeuNoPedido(text, valoresDaFrase) : null, resto = veio ? [veio.resto, veio.entrou].filter(Boolean).join("\n") : naoFaco.resto;
    const aviso = [opts.prefixo, naoFaco.texto, veio && !veio.entrou ? NAO_ANOTEI_O_QUE_RECEBEU : ""].filter(Boolean).join("\n\n");
    // "gastei 20 no uber e manda um pix de 50 pra ana": o pix ele não faz, e o uber entra
    if (resto && (/\d/.test(resto) || parseMessage(resto, today).some((i) => i.kind !== "desconhecido"))) return runTextJunto(resto, { ...opts, rotulo: opts.rotulo ?? text, prefixo: aviso });
    // "faz o pix do aluguel 950": a conta é dela, está em aberto, e ela disse o valor. Pergunta, e só o sim dela dá baixa
    const abertas = (await getComputed(today)).c.overview.atual?.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta) ?? [], dela = contasNoPedido(naoFaco.pediu, abertas), v = valoresDaFrase(naoFaco.pediu);
    const p = v.length ? perguntaDoDia(dela.map((nome) => ({ grupo: "conta" as const, texto: "", mensal: 0, nome, passou: true }))) : null;
    if (!p) return noFim(await direto(aviso));
    const comValor = (x: string) => (v.length === 1 && dela.length === 1 ? `${x} ${emReais(v[0])}` : x);
    return direto(`${aviso}\n\n${p.texto}`, (d) => { d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), ...(p.sim ? { sim: comValor(p.sim) } : {}), um: p.um.map(comValor) }; }, { botoes: p.botoes.map((b) => ({ ...b, texto: comValor(b.texto) })) });
  }
  // "faz um boleto da faculdade de 400, vence dia 20", sem ninguém para ler: é a conta dela. "Boletos de 80 e 90" são duas, e não uma de 80,90
  const conta = peloApp && valoresDaFrase(text).length < 2 ? contaNoBoleto(text) : null;
  if (conta) return runTextJunto(conta, { ...opts, rotulo: opts.rotulo ?? text });
  if (!guiado) {
    const r = lida ?? (await lerComOCerebro(text, opts));
    if (r.pronta) return r;
    const uso = { intents: r.intents, texto: text, anexo: Boolean(opts.anexo), audio: /^Áudio/.test(opts.rotulo ?? ""), source: opts.source === "whatsapp" ? ("whatsapp" as const) : ("app" as const), hoje: today };
    // o que a pessoa usou agora: não recebe a dica disso (nem agora), e o botão dá lugar a outra coisa
    const usos = usosDaMensagem(uso);
    const comOsUsos = comUsos(antes.dicas, usos) ?? antes.dicas;
    // vídeo curto na primeira vez de cada assunto (no lugar da dica do dia)
    const comDica = r.changed && !opts.aproximacao && !r.perguntaDoPlano && !opts.semDica, video = VIDEOS_NO_AR && comDica && antes.dicas?.dia !== today && (opts.source !== "whatsapp" || antes.zapVideo) ? videoDaVez(antes.videos, uso, today, { semDicas: antes.dicas?.desligadas, apresentacaoEm: antes.zapVideo }) : null;
    if (video) {
      const linha = `${legendaDaVez(video.id)}\n${urlDoApp()}${arquivoDoVideo(video.id)}`;
      await mutate((d) => {
        d.videos = video.estado;
        d.dicas = { ...d.dicas, vistas: d.dicas?.vistas ?? [], dia: today };
        const ult = [...d.conversa].reverse().find((m) => m.de === "banqueiro");
        if (ult && ult.texto === r.reply.slice(0, 3000)) ult.texto = `${r.reply}\n\n${linha}`.slice(0, 3000);
      }).catch(() => null);
      return opts.source === "whatsapp" ? { ...r, video: { id: video.id, pedido: false } } : { ...r, reply: `${r.reply}\n\n${linha}` };
    }
    // dica na hora: na faixa colorida do cartão (no texto, uma linha depois do que foi anotado), com os botões dela
    // anotou alguma coisa: conta o dia de uso (depois de 10 dias, sem dicas)
    const comODia = r.changed && !opts.aproximacao ? comDiaDeUso(comOsUsos, today, antes.conversa) : comOsUsos;
    // (a resposta que já traz botões é uma pergunta: a dica entrava com os dela no lugar, e fica para a próxima)
    const dica = comDica && !r.botoes?.length ? dicaDaVez(comODia, uso, today) : null;
    if (!dica) {
      if (comOsUsos !== antes.dicas) await marcarUso(usos);
      const dias = comODia?.diasDeUso;
      if (comODia !== comOsUsos && dias) await mutate((d) => { d.dicas = { ...(d.dicas ?? { vistas: [] }), diasDeUso: dias }; }).catch(() => null);
      return r;
    }
    const reply = `${r.reply}\n\n${dica.linha}`;
    const faixa = { texto: dica.texto, primeira: dica.primeira, linha: dica.linha };
    await mutate((d) => {
      d.dicas = { ...dica.estado, usadas: [...new Set([...(d.dicas?.usadas ?? []), ...(dica.estado.usadas ?? [])])] };
      const ult = [...d.conversa].reverse().find((m) => m.de === "banqueiro");
      if (ult && ult.texto === r.reply.slice(0, 3000)) {
        ult.texto = reply.slice(0, 3000);
        ult.cartoes = { ...ult.cartoes, dica: faixa, ...(dica.botoes.length ? { botoes: dica.botoes } : {}) };
      }
    }).catch(() => null);
    return { ...r, reply, ...(r.whatsapp ? { whatsapp: `${r.whatsapp}\n\n${dica.linha}` } : {}), dica: faixa, ...(dica.botoes.length ? { botoes: dica.botoes } : {}) };
  }
  // o começo guiado: a resposta à pergunta de agora ("é isso mesmo", "250", "não quero guardar") e, depois, a próxima
  const dada = peloApp ? respostaDoComeco(text, antes, today) : null;
  if (dada && "reply" in dada && dada.reler) await mutate((d) => { dada.grava?.(d); });
  const r = dada && "reply" in dada
    ? dada.reler ? await responder(text, { ...opts, releitura: dada.reply, rotulo: opts.rotulo ?? text }) : await direto(dada.reply, dada.grava)
    : lida ?? (dada ? await responder(text, { ...opts, intents: dada.intents, rotulo: opts.rotulo ?? text }) : await lerComOCerebro(text, opts));
  return r.pronta ? r : noFim(r);
}

/** A frase sobre o que está em aberto: é resolvida antes das ações da mesma mensagem ("esse foi no crédito, e teve 30 de farmácia"). */
const SOBRE_O_ABERTO = /(?:^|; )(?:sim|cancela|tira o \d|o \d{1,2} e |e o mesmo|sao os mesmos|lanca|comprei|nao comprei|foi (?:no|em)|nao e ganho)/;
/** A frase que mexe na lista que espera o ok. */
const DA_LISTA = /(?:^|; )(?:sim|cancela|tira o \d|o \d{1,2} e )/;
/** A frase que guarda um valor: ele não pode entrar de novo como gasto. */
const GUARDA_VALOR = /^(?:emprestei|devo|tenho .* guardad|quero (?:juntar|guardar)|.{2,40} me (?:deve|devolveu)|.* a [\d,]+% ao mes)/;
/**
 * "quero guardar 300 por mês, e o de dezembro já botei": a meta e o dinheiro guardado, com o mesmo valor. "Hoje paguei a
 * luz" e "botei gasolina" não são guardar: esses verbos só valem falando do dinheiro da meta.
 */
const JA_FEZ = (() => {
  const verbo = "(?:paguei|fiz|mandei|joguei)", ja = "(?:ja|hoje|ontem|agora) (?:\\w+ )?", dela = "(?:de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)|d?ess[ea]s?|d?est[ea]s?|do mes|primeir[oa])";
  return new RegExp([
    "\\b(?:guardei|separei|depositei|transferi|apliquei)\\b",
    "\\b(?:botei|coloquei|pus)\\b(?! (?:(?:r\\$ ?)?\\d[\\d.,]* )?(?:reais )?(?:(?:de|em|no|na) )?(?:gasolina|etanol|alcool|combustivel|diesel|credito|gas|tanque|carro|moto|comida)\\b)",
    `\\b[oa] ${dela}\\b[^,;.]{0,20}\\b${ja}${verbo}\\b`,
    `(?:^|[,;.]|\\be) *(?:eu )?${ja}${verbo}(?= *(?:$|[,;.!]))`,
    `\\b${verbo} (?:isso|ess[ea]s?|[oa] ${dela}|(?:(?:r\\$ ?)?\\d[\\d.,]* )?(?:reais )?(?:pr[ao]|para [ao]|n[ao]) (?:minha |meu )?(?:poupanca|reserva|caixinha|cofrinho|porquinho|cofre|investimento))\\b`,
  ].join("|"));
})();
/** Ela gastou mesmo, com o próprio valor: "me devolveu os 50 e já torrei no mercado". */
const GASTOU = /\b(?:gast(?:ei|ou|amos)|paguei|torrei|comprei|deixei|usei|botei|coloquei|queimei|almocei|jantei|lanchei|abasteci|ja foi (?:tudo |embora )?(?:no|na|em|com|pro|pra))\b/;
/** O dinheiro que entrou de verdade, dito com o nome de quem pagou. */
const RECEBEU = /\b(?:recebi|ganhei|caiu|entrou|pingou|vendi|me (?:pagou|mandou|deu|passou))\b/;
const palavrasDe = (t: string) => fold(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 2 && !/^(?:de|da|do|das|dos|um|uma|os|as|no|na|em|para|pra|com|reais|mil)$/.test(p));

/**
 * A mesma coisa lida duas vezes, como ação e como frase do app ("levei a tv por 850" = gasto de 850 e "comprei no pix"):
 * entra uma vez só. Na compra fechada vale a ação, que tem o preço que ela pagou; no empréstimo, na dívida e na reserva
 * vale a frase, que é o lugar certo.
 */
function semRepetir(acoes: Intent[], comando: string, text: string, d: Doc): { acoes: Intent[]; comando: string } {
  let frases = comando.split("; ");
  const valorDe = (i: Intent) => ("valor" in i && typeof i.valor === "number" ? i.valor : null);
  const nomeDe = (i: Intent) => ("descricao" in i && i.descricao ? i.descricao : "de" in i && typeof i.de === "string" ? i.de : "");
  const parecidos = (a: string, b: string) => { const x = palavrasDe(a), y = palavrasDe(b); return x.some((p) => y.some((q) => p === q || (p.length > 3 && q.length > 3 && (p.startsWith(q) || q.startsWith(p))))); };
  // o nome da ação saiu do que ela disse? "Gasto" e "Pix" que ninguém falou são a mesma coisa da frase, com outro nome
  const dito = palavrasDe(text);
  const foiDito = (i: Intent) => palavrasDe(nomeDe(i)).some((p) => dito.some((q) => p === q || (p.length > 3 && q.length > 3 && (p.startsWith(q.slice(0, 5)) || q.startsWith(p.slice(0, 5))))));
  const compra = d.ultimaCompra;
  let ficam0 = acoes;
  if (compra && frases.some((x) => /^comprei/.test(fold(x)))) {
    // "gastei 90 no mercado" não é o tênis de 100 que ela acabou de fechar: só o nome, ou um valor parecido sem nome, é a compra
    // ("comprei o iphone, saiu por 1900" é o celular de 2.000 com outro nome; a capinha de 30 e a corrida de 40 não são)
    const pagos = acoes.filter((i) => i.kind === "gasto" || i.kind === "pagar"), comprado = gastosDaFrase(text, "comprei", pagos) ?? [];
    const perto = (i: Intent, de: number, ate: number) => { const v = valorDe(i); return v != null && v >= compra.preco * de && v <= compra.preco * ate; };
    const ela = pagos.find((i) => (parecidos(nomeDe(i), palavrasDe(compra.descricao)[0] ?? "") && perto(i, 0.4, 2.5)) || (perto(i, 0.65, 1.35) && (comprado.includes(i) || parecidos(nomeDe(i), compra.descricao) || !foiDito(i))));
    if (ela) {
      const vezes = Number(frases.map((x) => fold(x).match(/^comprei em (\d{1,2}) ?x/)?.[1]).find(Boolean) ?? 0);
      // "peguei a tv em 5x", pelo preço combinado: quem sabe parcelar é a frase. Com outro preço, a ação leva as vezes
      if (vezes > 1 && ela.kind === "gasto" && !ela.parcelas && Math.abs(ela.valor - compra.preco) < 0.01) ficam0 = acoes.filter((i) => i !== ela);
      else {
        frases = frases.filter((x) => !/^comprei/.test(fold(x)));
        if (vezes > 1 && ela.kind === "gasto" && !ela.parcelas) ficam0 = acoes.map((i) => (i === ela ? { ...ela, parcelas: vezes, noCartao: true } : i));
      }
    }
  }
  let ficam = ficam0;
  // "esse foi no crédito" não anota de novo o gasto que acabou de entrar
  const comoPagou = frases.filter((x) => /^foi (?:no|em)/.test(fold(x)));
  if (comoPagou.length) {
    const ult = d.bills.filter((b) => Date.now() - Date.parse(b.createdAt) < 30 * 60_000).slice(-1)[0];
    if (ult) ficam = ficam.filter((i) => !(i.kind === "gasto" && i.valor === ult.valor && parecidos(i.descricao, ult.conta)));
    // "ontem o mercado deu 50 e foi no débito": o débito é do mercado desta mensagem, e não do uber de antes
    for (const x of comoPagou) {
      const deles: Intent[] = gastosDaFrase(text, x, ficam.filter((i) => i.kind === "gasto")) ?? [];
      if (!deles.length) continue;
      ficam = ficam.map((i) => (i.kind === "gasto" && deles.includes(i) ? comOJeito(i, x) : i));
      frases = frases.filter((y) => y !== x);
    }
  }
  for (const x of frases) {
    const f = fold(x);
    if (!GUARDA_VALOR.test(f)) continue;
    for (const v of numerosDitos([f.replace(/\bdia \d+|\d[\d,]*%|,? parcela (?:de )?[\d.,]+/g, " ")])) {
      const iguais = ficam.filter((i) => LANCAMENTO.has(i.kind) || i.kind === "guardar" || i.kind === "gastoPrevisto" || i.kind === "ganhoFixo").filter((i) => valorDe(i) === v);
      // "emprestei cinquentinha pro Bruno e gastei 50 no mercado": o valor foi dito duas vezes, são duas coisas
      const vezesQue = (t: string) => t.split(/[^\d.,]+/).filter((n) => parseValor(n.replace(/[.,]$/, "")) === v).length;
      // ("50 conto" é um valor só, e não o 50 e o "50 conto")
      const falados = (t: string) => valoresFalados(t).filter((n) => n === v).length;
      const ditas = Math.max(vezesQue(numerosDaPergunta(text)), vezesQue(text) + falados(text.replace(/\d[\d.,]*/g, " ")), falados(text));
      if (!iguais.length || ditas > iguais.length) continue;
      // "me devolveu os 50 e já torrei no mercado": o mercado é outra coisa, com o mesmo valor
      const sai = iguais.find((i) => (i.kind === "guardar" ? !JA_FEZ.test(fold(text)) || /^tenho/.test(f) : parecidos(nomeDe(i), x) || /emprest|divid|reserva|poup/.test(fold(nomeDe(i))) || !foiDito(i) || !(i.kind === "recebimento" ? RECEBEU : GASTOU).test(fold(text))));
      if (sai) ficam = ficam.filter((i) => i !== sai);
      // "recebi 50 da Ana e emprestei pro Bruno": os 50 são da Ana, e do empréstimo ela não disse o valor. Vai sem ele, e o app pergunta
      else if (/^emprestei\b/.test(f) && /\bemprestei (?:pr[oa]s?|para|ao) [^\d]*$/.test(fold(text))) frases = frases.map((y) => (y === x ? x.replace(/ (?:r\$ ?)?\d[\d.,]*(?: reais)?/i, "") : y));
    }
  }
  return { acoes: ficam, comando: frases.join("; ") };
}

/** O que decide o fim da resposta de quem mexeu nos dados. `compras`: as do cartão que só caem na fatura de outro mês. */
interface Fecho { mudou: boolean; mes?: string; /** tem gasto de hoje */ hoje: boolean; contas: boolean; compras: Parameters<typeof linhaDaFatura>[0]; /** quantos gastos ele diz, com os previstos */ recibos: number; errou: Parameters<typeof cabeErrou>[0] }
/** O fim da resposta: a compra da próxima fatura, o que ainda dá hoje (ou o livre do mês) e o "Errou?". `ritmo`: o aviso do dia saiu agora, e já diz do dia. */
function fechar(f: Fecho, m: MonthView | null | undefined, aperto: Parameters<typeof linhaDoDia>[2], today: string, opts: Pick<RunOpts, "source">, resposta: string, ritmo: boolean): { texto: string; rodape?: CartoesConversa["rodape"] } {
  const doDia = f.mudou && f.hoje && m && !ritmo ? linhaDoDia(m, today, aperto) : "";
  const rodape = m ? rodapeConversa(m, today, { semLivre: Boolean(doDia || (ritmo && opts.source === "app")), contas: f.contas }) : undefined;
  const fim = [[linhaDaFatura(f.compras, f.recibos), doDia].filter(Boolean).join(" "), rodape?.texto].filter(Boolean).join("\n");
  const errou = f.mudou && opts.source === "whatsapp" && cabeErrou(f.errou, resposta) ? ERROU : "";
  return { texto: [fim, errou].filter(Boolean).map((x) => `\n\n${x}`).join(""), ...(rodape ? { rodape } : {}) };
}

const JA_PAGOU = /^(?:(?:sim|ja|ah|opa|entao|eu),? )*(?:paguei|quitei|(?:(?:foi|esta|ta) )?pag[ao]s?)(?: (?:sim|ja|isso|ele|ela|eles|elas|ess[ea]s?|tudo|tod[ao]s|hoje|agora))*$/;
/** "Não paguei ainda", "ainda não", "não, falta pagar", sem o nome da conta. */
const NAO_PAGOU = /^(?=.*\b(?:nao|ainda (?:falta|vou))\b)[ ,]*(?:(?:nao|ainda|eu|so|paguei|falta|pagar|vou|pag[ao]s?|foi|foram|esta|ta|em aberto|isso|el[ea]s?|ess[ea]s?|[oae]s?|nem|amanha|depois)\b[ ,.]*)+$/;
/**
 * "Já paguei todas", no dia 5 que ela combinou em 1/1 (ou depois): são as que ela passou para aquele dia. "Paguei tudo de dezembro": as que ficaram
 * em aberto lá. O app procurava uma conta chamada "todas".
 */
function pagouTodas(f: string, d: Doc, hoje: string): Intent[] | null {
  const m = f.length > 80 ? null : f.replace(/\s+/g, " ").replace(/[.! ]+$/, "").match(/^(?:(?:sim|ja|eu|agora|pronto)[ ,]+)*(?:(?:paguei|quitei) (?:tudo|tod[ao]s)(?: (?:as contas|el[ae]s))?|(?:tudo|tod[ao]s)(?: as contas)? (?:(?:ja|foi|foram|ta|tao|esta|estao) )*pag[ao]s?)(?: (?:hoje|ja|agora))?(?: d[eo] (mes passado|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?$/);
  // (com outra pergunta no ar, "tudo pago" é a resposta dela, e quem lê é quem perguntou. O "Errou? Mande desfazer" do fim não é pergunta)
  const ult = d.conversa.findLast((x) => x.de === "banqueiro");
  if (!m || (ult && /\?/.test(ult.texto.replace(ERROU, "").replace(/Já pagou\? Mande: /g, "")) && Date.now() - Date.parse(ult.at) < 20 * 3600_000)) return null;
  const l = vencidasDeAntes(computeAll(datasetOf(d), hoje), hoje), combinada = (a: ContaAberta) => { const dia = d.aindaDevo?.[a.ref]; return Boolean(dia && dia <= hoje && aindaCombinada(dia, hoje)); };
  const dela = l.filter((a) => (!m[1] ? combinada(a) : m[1] === "mes passado" ? a.mes === addMonths(monthKeyOf(hoje), -1) : fold(nomeDoMes(a.mes)).split(" ")[0] === m[1]));
  return dela.length ? dela.map((a) => ({ kind: "pagar", descricao: a.nome, valor: null, data: hoje, mesDito: a.mes })) : null;
}
/**
 * "Já paguei todas", no dia 5, marca as de dezembro, e a de janeiro que vence hoje segue em aberto: diz qual, para ninguém achar que ela foi junto.
 * Com uma conta só, ela já disse qual era.
 */
function asDeHoje(c: Computed, hoje: string): string | null {
  const mes = monthKeyOf(hoje), m = c.months.find((x) => x.key === mes), vencem = m ? contasAbertasDoMes(m).filter((a) => a.data === hoje && !a.previsto) : [];
  return vencem.length ? `${vencem.map((a) => `*${a.nome}*`).join(", ").replace(/, ([^,]*)$/, " e $1")} de ${nomeDoMes(mes)}, que ${vencem.length > 1 ? "vencem" : "vence"} hoje, ${vencem.length > 1 ? "seguem" : "segue"} em aberto.` : null;
}
/**
 * "Já paguei", logo depois de "Já pagou? Manda já paguei." ou de "Tirei também o aluguel…": marca as que a frase disse. Um "sim" solto não
 * marca nada (a mesma resposta fala de uma compra); e, na segunda, com mais de três, que ela não diz quais são, mostra a lista.
 */
function jaPagouAsAntigas(f: string, d: Doc, hoje: string): Intent[] | null {
  const tira = lerTiraDoSaldo(f, d, hoje);
  if (tira) return [tira];
  // (o que foi perguntado antes do modo teste não espera mais resposta: o "já paguei" de depois é de outro assunto)
  const ult = d.conversa.filter((m) => m.de === "banqueiro" && !antesDoTeste(d, m.at)).at(-1);
  if (!ult || !/Se já pagou, me diz\.|\*De \S+, em aberto\*|Manda \*já paguei\*/.test(ult.texto) || Date.now() - Date.parse(ult.at) > 24 * 3600_000) return null;
  const c = computeAll(datasetOf(d), hoje), contas = vencidasDeAntes(c, hoje);
  const pagar = (a: ContaAberta, mes: string): Intent => ({ kind: "pagar", descricao: a.nome, valor: null, data: hoje, mesDito: mes }), pagou = JA_PAGOU.test(f);
  if (/Manda \*já paguei\*/.test(ult.texto)) {
    const ditas = perguntadas(d, c), mesDe = (a: ContaAberta) => monthName(a.data!.slice(0, 7)).toLowerCase(), comNome = ditas.filter((a) => f.includes(fold(a.nome)));
    if (pagou || !ditas.length) return ditas.length ? ditas.map((a) => pagar(a, monthKeyOf(a.data!))) : null;
    const resto = ditas.reduce((t, a) => t.replace(`${fold(a.nome)} de ${fold(mesDe(a))}`, "").replace(fold(a.nome), ""), f);
    // o "não" sozinho, só se a pergunta foi a última da mensagem: no começo guiado vem outra depois
    if (!NAO_PAGOU.test(resto) || !(comNome.length || /\bpag/.test(f) || ult.texto.trim().endsWith("Manda *já paguei*."))) return null;
    return (comNome.length ? comNome : ditas).map((a) => ({ kind: "contaStatus", conta: `${a.nome} de ${mesDe(a)}`, tipo: "naoPaguei" }));
  }
  if (!pagou || !contas.length) return null;
  // só as da lista "De dezembro, em aberto" e as da frase "Tirei também…", pelo nome inteiro: a resposta fala de outras contas também
  const t = ult.texto.replace(/\u00a0/g, " "), deMes = (a: ContaAberta) => ` de ${nomeDoMes(a.mes)}`;
  // (cada mês tem a sua lista; com contas de meses diferentes na frase, cada nome diz o dele)
  const naLista = (a: ContaAberta) => (t.split(`*De ${nomeDoMes(a.mes)}, em aberto*\n`)[1]?.split(/\n\n|\nJá pagou\?/)[0].split("\n") ?? []).some((l) => l.startsWith(`${a.nome}: R$`));
  const frase = `, ${t.match(/Tirei também (.*?), que aqui ainda est/)?.[1] ?? ""}`, outros = contas.some((a) => a.mes !== contas[0].mes && frase.includes(deMes(a)));
  const naFrase = (a: ContaAberta) => [", ", " e ", " para "].some((ini) => [...(outros ? [] : [" (R$"]), `${deMes(a)} (R$`].some((fim) => frase.includes(ini + oNomeDela(a.nome) + fim)) || frase.endsWith(ini + oNomeDela(a.nome) + deMes(a)));
  const ditas = contas.filter((a) => naLista(a) || naFrase(a));
  return !ditas.length ? [{ kind: "consulta", tipo: "contas" }] : ditas.map((a) => pagar(a, a.mes));
}

/** A parte que vai com o cartão dela, e não se junta com as outras. */
const temCartao = (r: RunResult) => Boolean(r.resumo || r.gastar || r.semana || r.semValores || r.coordenador || r.consultor || r.explica || r.cobranca || r.retrato || r.video || r.videoLista);
/**
 * "Comprei o tênis no pix, e uber 25": cada pedido fechava com o próprio "Hoje ainda dá", e o primeiro sem contar o segundo.
 * O que mexeu nos dados vira uma resposta só: a fala uma vez, o que foi feito em cada pedido e um fecho, com a conta do fim. A
 * pergunta ("e quem me deve?") e a parte que tem cartão próprio continuam à parte.
 */
async function umaResposta(tudo: RunResult, fala: string | undefined, comecou: string, opts: RunOpts): Promise<RunResult> {
  // a resposta que só guardou o que vai perguntar é uma pergunta, e fica por último, sozinha
  const mexeu = (p: RunResult) => p.changed || (Boolean(p.gravou) && !/\?(?:\s|$)/.test(p.reply));
  const partes = tudo.partes ?? [], vao = partes.filter((p) => mexeu(p) && !temCartao(p));
  if (partes.filter(mexeu).length < 2 || !vao.length || (vao.length < 2 && !vao[0].fecho)) return tudo;
  const today = opts.today ?? todayISO(), prefixo = opts.prefixo ? `${opts.prefixo}\n\n` : "";
  const nova = await mutate((d): RunResult => {
    const msgs = vao.map((p) => d.conversa.find((m) => m.de === "banqueiro" && m.at >= comecou && m.texto === p.reply.slice(0, 3000)));
    const fechos = vao.flatMap((p) => p.fecho ?? []), recibos = vao.flatMap((p) => p.recibos ?? []);
    const c = computeAll(datasetOf(d), today), mes = (fechos.find((f) => f.hoje) ?? fechos.at(-1))?.mes, m = c.months.find((v) => v.key === mes);
    const aperto = m ? apertoDoMes(c, m, d, today) : null;
    let abre = "";
    const noApp = msgs.find((x) => x?.cartoes?.ritmo)?.cartoes?.ritmo;
    const feito = vao.map((p) => {
      let t = p.reply;
      const i = p.fecho?.texto ? t.lastIndexOf(p.fecho.texto) : -1;
      if (i >= 0) t = t.slice(0, i) + t.slice(i + p.fecho!.texto.length);
      const a = [fala ? `${prefixo}${fala}\n\n` : "", prefixo].find((x) => x && t.startsWith(x));
      if (a) { abre ||= a; t = t.slice(a.length); }
      return (noApp ? t.replace(`\n\n${noApp.texto}`, "") : t).trim();
    });
    // o aviso do dia saiu com a conta da primeira parte: vai com a de agora
    const passou = (noApp || vao.some((p) => p.ritmo)) && m ? ritmoDoDia(m, today, aperto) : null, ritmo = passou?.tipo === "acima" ? passou : null;
    if (noApp && ritmo) feito.push(`Atenção: ${ritmo.texto}`);
    const corpo = feito.join("\n\n");
    const fim = fechos.length ? fechar({
      mudou: true, hoje: fechos.some((f) => f.hoje), contas: fechos.some((f) => f.contas), compras: fechos.flatMap((f) => f.compras), recibos: fechos.reduce((s, f) => s + f.recibos, 0),
      errou: { anotacoes: d.actions.filter((a) => a.source === "whatsapp").length, coisas: fechos.reduce((s, f) => s + f.errou.coisas, vao.length - fechos.length), apagou: fechos.some((f) => f.errou.apagou), duvida: fechos.some((f) => f.errou.duvida) },
    }, m, aperto, today, opts, corpo, Boolean(ritmo)) : { texto: "" };
    const reply = `${abre}${corpo}${fim.texto}`, acao = msgs.flatMap((x) => x?.cartoes?.acao ?? []).at(-1);
    const botoes = vao.flatMap((p) => p.botoes ?? []).slice(0, 3), rodape = "rodape" in fim ? fim.rodape : undefined;
    const cartoes: CartoesConversa = {
      ...(acao != null ? { acao } : {}), ...(rodape ? { rodape } : {}), ...(botoes.length ? { botoes } : {}),
      ...(noApp && ritmo?.numeros ? { ritmo: { ...ritmo.numeros, texto: `Atenção: ${ritmo.texto}` } } : {}),
    };
    const lugar = msgs.find(Boolean);
    if (lugar) {
      Object.assign(lugar, { texto: reply.slice(0, 3000), cartoes, ...(recibos.length ? { recibos: recibos.slice(0, 12) } : {}) });
      d.conversa = d.conversa.filter((x) => x === lugar || !msgs.includes(x));
    }
    return {
      reply, changed: true, headline: vao[0].headline, intents: vao.flatMap((p) => p.intents), claude: true,
      ...(opts.source === "whatsapp" && recibos.length ? { whatsapp: `${abre}${`${recibosWhatsApp(recibos)}\n\n${semLinhasDoRecibo(`${corpo}${fim.texto}`)}`.trim()}` } : {}),
      ...(recibos.length ? { recibos, ...(m && rodape && !semGanhoNoMes(m, today) ? { faixa: { rotulo: rodape.rotulo, valor: money(rodape.valor) } } : {}) } : {}),
      ...(botoes.length ? { botoes } : {}),
      ...(opts.source === "whatsapp" && ritmo ? { ritmo: { cartao: ritmo.cartao, texto: `⚠️ *${ritmo.titulo}*\n${ritmo.texto}` } } : {}),
    };
  });
  const ficam = partes.flatMap((p) => (p === vao[0] ? [nova] : vao.includes(p) ? [] : [p]));
  // em `partes` mesmo quando sobra uma: no começo guiado, a pergunta do app vai depois, na mensagem dela
  return { ...ficam.slice(1).reduce(juntas, ficam[0]), partes: ficam, pronta: true };
}

/** Duas respostas da mesma mensagem, uma depois da outra. */
const juntas = (a: RunResult, b: RunResult): RunResult => ({ ...b, reply: `${a.reply}\n\n${b.reply}`, changed: a.changed || b.changed, headline: a.headline || b.headline, claude: true, intents: [...a.intents, ...b.intents], partes: [...(a.partes ?? [a]), ...(b.partes ?? [b])], pronta: true });
/** A primeira parte já foi feita e a segunda falhou: ela sabe do que ficou, e mandar tudo de novo não dobra nada. */
async function soAPrimeira(a: RunResult | null, opts: RunOpts): Promise<RunResult> {
  const aviso = "O resto eu não consegui agora. Me manda de novo só essa parte?";
  // o app mostra a conversa guardada, e o WhatsApp manda uma parte de cada vez: o aviso vai como mais uma
  await mutate((d) => { d.conversa = trimTail([...d.conversa, { de: "banqueiro", texto: aviso, at: new Date().toISOString(), via: opts.source }], 120); }).catch(() => {});
  const so: RunResult = { reply: aviso, changed: false, headline: "", intents: [], claude: true };
  return a ? juntas(a, so) : so;
}

/** "Não, e gastei 30 no mercado", a "Esse dinheiro caiu mesmo?": a resposta primeiro, e o resto depois, como numa mensagem só dele. */
async function respostaEResto(dita: string, intents: Intent[], resto: string, opts: RunOpts): Promise<RunResult> {
  const comecou = new Date().toISOString(), a = await runTextJunto(dita, { ...opts, rotulo: dita, intents, semPergunta: true });
  const jaDisse = Object.fromEntries(intents.flatMap((i) => (i.kind === "mudancas" ? Object.entries(i.pedido.parte ?? {}).filter(([, r]) => r !== "pergunta").map(([c]) => [c, "caiu" as const]) : [])));
  // a pergunta que a resposta abriu (a parte do outro) sai daqui e volta por último, com os botões
  const pergunta = a.perguntaDoPlano ? await tirarAPergunta(a, opts, undefined) : null, primeira = pergunta ? pergunta.resto : a;
  const b = await runTextJunto(resto, { ...opts, rotulo: undefined, prefixo: undefined, jaDisse }).catch((e) => { console.error("[conversa] o resto da resposta falhou:", (e as Error)?.message); return soAPrimeira(null, opts); });
  await mutate((d) => {
    // o "desfaz" volta a mensagem inteira, e não só a última parte
    const feitas = d.actions.filter((x) => x.createdAt >= comecou && !x.undone);
    if (feitas.length > 1) for (const x of feitas) x.junto = comecou;
  });
  const tudo = primeira.reply && primeira.reply !== b.reply ? juntas(primeira, b) : b;
  return pergunta ? porAPergunta(tudo, pergunta, opts) : tudo;
}

/**
 * A leitura de quem entende, até o fim: as ações, o que ela pediu que o app já faz sozinho (comandos.ts) e a frase de
 * gente antes da resposta. Sem ninguém para ler, volta `semCerebro` (só com `soCerebro`) ou a leitura do app.
 */
async function lerComOCerebro(text: string, opts: RunOpts): Promise<RunResult> {
  const comecou = new Date().toISOString(), dela = semSegredos(opts.rotulo ?? text);
  const pedido: RunOpts = { ...opts, soCerebro: undefined, veio: undefined, semCerebro: "comando", rotulo: dela, desde: comecou, semPergunta: true };
  /** as frases que ele escolheu, uma por uma, com a fala de gente antes da primeira */
  const rodar = async (comando: string, primeira: boolean): Promise<RunResult> => {
    let tudo: RunResult | null = null;
    for (const c of comando.split("; ")) {
      try {
        const r = await runTextJunto(c, { ...pedido, ...(primeira && !tudo ? {} : { prefixo: undefined }) });
        tudo = tudo ? juntas(tudo, r) : primeira ? await comFala(r, veio.fala, opts) : r;
      } catch (e) {
        if (!tudo?.changed) throw e;
        console.error("[conversa] uma parte do pedido falhou:", (e as Error)?.message);
        return soAPrimeira(tudo, opts);
      }
    }
    return tudo!;
  };
  const daAcao: RunOpts = { ...opts };
  const veio: Veio = {
    juntar: async (acoes) => {
      const certo = semRepetir(acoes, veio.comando!, text, await readDoc());
      veio.comando = certo.comando || undefined;
      if (veio.comando && certo.acoes.length && SOBRE_O_ABERTO.test(fold(veio.comando))) {
        veio.primeiro = await rodar(veio.comando, true);
        daAcao.prefixo = undefined; // o "Ouvi:" já saiu na primeira
      }
      return certo.acoes;
    },
  };
  let r: RunResult;
  const esperava = noModoTeste() ? (await readDoc()).esperando : undefined;
  try {
    daAcao.veio = veio;
    r = await responder(text, daAcao);
  } catch (e) {
    if (!veio.primeiro?.changed) throw e;
    console.error("[conversa] a segunda parte falhou:", (e as Error)?.message);
    return soAPrimeira(veio.primeiro, opts);
  }
  if (r.semCerebro) return { ...r, ...(veio.reserva ? { reserva: veio.reserva } : {}) };
  // "me cobra do Bruno, meu pix é 11 9…": quem lê não vê a chave, e o app guarda antes de montar a cobrança
  const chave = opts.anexo ? null : chaveNoMeio(text);
  if (chave) veio.comando = [`minha chave pix é ${chave}`, ...(veio.comando ? [veio.comando] : [])].join("; ");
  // pediu para sair do app: o pedido não some porque quem lê só anotou os 42, nem vale como feito porque ele disse que fez
  if (!opts.anexo && !veio.primeiro) {
    const pede = fraseDoPedido(text), so = !r.changed && disseQueCancelou(r.reply, text) ? FRASE_CANCELAR : null;
    // "excluir minha conta" abre o pedido sempre, também quando ele escolheu outra frase para a conta dela
    if (pede === FRASE_APAGAR) {
      const outra = veio.comando && !/\b(?:conta|cadastro|dados|assinatura|exclu\w*|apag\w*)\b/.test(fold(veio.comando)) ? `${veio.comando}; ` : "";
      veio.comando = `${outra}${FRASE_APAGAR}`;
    } else if (!veio.comando) veio.comando = so || (r.changed && pede) || undefined;
    // a resposta do app toma o lugar da dele
    if (!r.changed && r.reply && (pede === FRASE_APAGAR || (so && veio.comando === so))) {
      await mutate((d) => { d.conversa = d.conversa.filter((m) => m.at < comecou || m.de !== "banqueiro"); }).catch(() => {});
      r = { ...r, reply: "" };
    }
  }
  // o plano perguntou, e ainda falta outra parte da mensagem (ou, no WhatsApp, o cartão do que foi anotado e o do ritmo): a pergunta sai
  // daqui e volta por último, com os botões
  const pergunta = r.perguntaDoPlano && (veio.comando || r.ritmo || (r.recibos?.length && opts.source === "whatsapp")) ? await tirarAPergunta(r, opts, esperava) : null;
  if (pergunta) { r = pergunta.resto; pedido.semDica = true; }
  if (!veio.comando) { const so = await comFala(r, veio.fala, opts, true); return pergunta ? porAPergunta(so, pergunta, opts) : so; }
  let tudo: RunResult;
  if (veio.primeiro) tudo = r.reply ? juntas(veio.primeiro, r) : veio.primeiro;
  else if (!r.reply) tudo = await rodar(veio.comando, true).catch((e) => { if (!pergunta) throw e; console.error("[conversa] uma parte do pedido falhou:", (e as Error)?.message); return soAPrimeira(null, opts); });
  else {
    const a = await comFala(r, veio.fala, opts);
    try {
      tudo = juntas(a, await rodar(veio.comando, false));
    } catch (e) {
      if (!a.changed && !pergunta) throw e;
      console.error("[conversa] a segunda parte falhou:", (e as Error)?.message);
      tudo = await soAPrimeira(a, opts);
    }
  }
  // cada parte guardou a pergunta dela: na conversa, o que ela escreveu aparece uma vez só. E o "desfaz" volta a mensagem
  // inteira, e não só a última parte
  await mutate((d) => {
    let ja = false;
    const feitas = d.actions.filter((a) => a.createdAt >= comecou && !a.undone);
    if (feitas.length > 1) for (const a of feitas) a.junto = comecou;
    d.conversa = d.conversa.filter((m) => m.de !== "voce" || m.at < comecou || m.texto !== dela.slice(0, 2000) || (!ja && (ja = true)));
  }).catch(() => {});
  const junta = await umaResposta({ ...tudo, pronta: true }, veio.fala, comecou, opts);
  return pergunta ? porAPergunta(junta, pergunta, opts) : junta;
}

interface PerguntaDoFim { texto: string; botoes?: RunResult["botoes"]; espera: Doc["esperando"]; resto: RunResult }
/** Enquanto a outra parte é feita, a pergunta não está no ar: o "sim" da mesma mensagem é da pergunta de antes (`esperava`), e não do plano. */
async function tirarAPergunta(r: RunResult, opts: RunOpts, esperava: Doc["esperando"]): Promise<PerguntaDoFim> {
  const texto = r.perguntaDoPlano!, sem = (t: string) => { const x = t.endsWith(texto) ? t.slice(0, -texto.length).trimEnd() : t; return x === opts.prefixo ? "" : x; };
  const { perguntaDoPlano: _pergunta, botoes, ...igual } = r, resto: RunResult = { ...igual, reply: sem(r.reply), ...(r.whatsapp ? { whatsapp: sem(r.whatsapp) } : {}) };
  return mutate((d): PerguntaDoFim => {
    const espera = d.esperando, m = [...d.conversa].reverse().find((x) => x.de === "banqueiro");
    if (esperava && !esperava.plano) d.esperando = esperava; else delete d.esperando;
    if (m?.texto === r.reply.slice(0, 3000)) {
      m.texto = resto.reply.slice(0, 3000);
      if (m.cartoes) delete m.cartoes.botoes;
      if (!m.texto) d.conversa = d.conversa.filter((x) => x !== m);
    }
    return { texto, botoes, espera, resto };
  });
}
async function porAPergunta(r: RunResult, { texto, botoes, espera }: PerguntaDoFim, opts: RunOpts): Promise<RunResult> {
  await mutate((d) => {
    const at = new Date().toISOString();
    d.esperando = espera && { ...espera, em: at };
    d.conversa = trimTail([...d.conversa, { de: "banqueiro", texto, at, via: opts.source, ...(botoes ? { cartoes: { botoes } } : {}) }], 120);
  });
  return juntas(r, { reply: texto, changed: false, headline: "", intents: [], claude: true, ...(botoes ? { botoes } : {}) });
}

/** A frase de gente ("Que alívio, carro parado custa caro.") antes da resposta do app: no texto, na legenda do cartão e na conversa. */
async function comFala(r: RunResult, fala: string | undefined, opts: RunOpts, /** é a resposta inteira (não vem outra parte depois) */ toda = false): Promise<RunResult> {
  if (!fala || !r.reply || fold(r.reply).includes(fold(fala))) return r;
  // "E a outra metade, você vai pagar quando?": primeiro o que foi feito, e a pergunta por último (a do app, se tiver, já é a última)
  if (toda && r.changed && /\?[\s*_]*$/.test(fala) && !/\?[\s*_]*$/.test(r.reply)) return mexerNaResposta(r, (t) => `${t}\n\n${fala}`);
  const antes = opts.prefixo ? `${opts.prefixo}\n\n` : "";
  const com = (t: string) => (antes && t.startsWith(antes) ? `${antes}${fala}\n\n${t.slice(antes.length)}` : `${fala}\n\n${t}`);
  return mexerNaResposta(r, com);
}

/** Muda o texto da resposta que já está pronta: no que ela lê, na legenda do cartão e na conversa guardada. */
async function mexerNaResposta(r: RunResult, com: (t: string) => string): Promise<RunResult> {
  const reply = com(r.reply);
  await mutate((d) => {
    const ult = [...d.conversa].reverse().find((m) => m.de === "banqueiro");
    if (ult && ult.texto === r.reply.slice(0, 3000)) ult.texto = reply.slice(0, 3000);
  }).catch(() => null);
  return {
    ...r, reply,
    ...(r.whatsapp ? { whatsapp: com(r.whatsapp) } : {}),
    ...(r.coordenador ? { coordenador: { ...r.coordenador, legenda: com(r.coordenador.legenda) } } : {}),
    ...(r.gastar ? { gastar: { ...r.gastar, legenda: com(r.gastar.legenda) } } : {}),
    ...(r.resumo ? { resumo: { ...r.resumo, legenda: com(r.resumo.legenda) } } : {}),
    ...(r.semana ? { semana: { ...r.semana, legenda: com(r.semana.legenda) } } : {}),
  };
}

/** Nem a leitura do app entendeu: vale o que ele tinha a dizer, no lugar do "essa eu não peguei". */
async function trocarFala(r: RunResult, fala: string): Promise<RunResult> {
  await mutate((d) => {
    const ult = [...d.conversa].reverse().find((m) => m.de === "banqueiro");
    if (ult) ult.texto = fala.slice(0, 3000);
  }).catch(() => null);
  return { reply: fala, changed: r.changed, headline: r.headline, intents: [{ kind: "conversa", texto: fala }], claude: true, pronta: true };
}

/** A última fala do app, há pouco, terminou numa pergunta: "25" ou "padaria 14" podem ser a resposta. */
function perguntaNoAr(d: Doc, agora: Date): boolean {
  const ult = d.conversa[d.conversa.length - 1];
  return ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 2 * 3600_000 && /\?[\s*_.]*$/.test(ult.texto);
}

/** A lista que espera o "sim", se ainda vale e esta mensagem é resposta a ela ("sim", "tira o 2", "o uber foi 45"). */
function daListaPendente(text: string, f: string, d: Doc): boolean {
  const pend = d.listaPendente;
  if (!pend?.intents.length || Date.now() - Date.parse(pend.em) >= 86400000) return false;
  if (CONFIRMA.test(f) || CANCELA_LISTA.test(f) || f === "cancelar lista" || ACERTA_LINHA.test(f)) return true;
  // "tira o 1 e põe 12 de pão" é mais do que tirar: quem lê é o cérebro
  if (TIRA.test(f)) { const t = tiraDaLista(text, pend.intents); return Boolean(t?.tirar.length && !t.sobra); }
  const nome = ACERTA_NOME.exec(f);
  return Boolean(nome && linhasComNome(pend.intents, nome[1]).length === 1);
}

/**
 * "mercado 50 senha 4821": sem a senha, ainda sobram gastos para anotar. Só com coisa conhecida em todos: em "senha
 * antiga 4821 nova 5932", o que sobra é outra senha, e a mensagem não sai do app.
 */
function gastosComSenha(text: string, d: Doc, today: string): boolean {
  const sobrou = semSenha(text);
  return sobrou !== text && /\d/.test(sobrou) && soCoisaConhecida(sobrou, d, today);
}
/** Só anotações, e todas de coisa que o app conhece ("mercado 50", a conta que ela já tem). */
function soCoisaConhecida(texto: string, d: Doc, today: string): boolean {
  const lidos = parseMessage(texto, today);
  return lidos.length > 0 && lidos.every((i) => i.kind === "emprestimo" || i.kind === "devolucao" || i.kind === "guardar" || (i.kind === "gasto" || i.kind === "pagar") && (categorizarCom(i.descricao, d.regrasCategoria) !== "Outros" || Boolean(bestMatch(i.descricao, d.recurring, (r) => r.conta)) || d.bills.some((b) => fold(b.conta).trim() === fold(i.descricao).trim())));
}

/**
 * O que o app resolve sem ninguém ler: o toque num botão, a resposta exata ao que ele perguntou, o que não pode sair
 * daqui (senha, chave Pix, boleto) e a anotação seca de uma coisa conhecida ("uber 25"), que sai na hora.
 */
function ficaAqui(text: string, d: Doc, opts: RunOpts, today: string): boolean {
  if (opts.botao) return true;
  const agora = opts.agora ?? new Date();
  const f = fold(text).replace(/\s+/g, " ").trim();
  const seco = f.replace(/[\s.!?]+$/, "");
  if (!seco) return true;
  if (d.conversa.slice(-8).some((m) => m.cartoes?.botoes?.some((b) => fold(b.texto).trim().replace(/[\s.!?]+$/, "") === seco))) return true;
  if (/^(?:desfaz(?:er)?|resumo|meu resumo|ajuda|menu|ver tudo(?: que (?:voce|vc) faz)?|cancelar lista)$/.test(seco)) return true;
  if ((numeroQueNaoEDinheiro(text)?.esconder && !gastosComSenha(text, d, today)) || pedidoDeChavePix(text) || lerBoleto(text, today)) return true;
  if (explicacaoPedida(text) || lerMeuJeito(text) || (VIDEOS_NO_AR && pedidoDeVideo(text))) return true;
  const pre = seco.length <= 60 ? parseMessage(text, today) : [];
  if (seco.length <= 60) {
    if (daListaPendente(text, f, d)) return true;
    const vale = (o: { em: string } | undefined, h: number) => Boolean(o) && agora.getTime() - Date.parse(o!.em) < h * 3600_000;
    if (vale(d.duvidasExtrato, 72) && f.length <= 40 && responderDuvidas(text, d.duvidasExtrato!.itens)) return true;
    if (vale(d.revisaoExtrato, 72) && f.length <= 40 && responderRevisao(text, d.revisaoExtrato!)) return true;
    const doQuePerguntou = respostaDoEsperado(text, d, today, agora);
    if ((doQuePerguntou && !doQuePerguntou.duvida) || fraseCompletada(text, d.esperando, d.conversa, agora, today) || respostaDasContas(text, d.esperando, d.conversa, agora, today) || precoDaCompra(text, d.esperando, d.conversa, agora)) return true;
    if (respostaDoGrupo(text, d.separa, agora, (em) => d.conversa.some((m) => Date.parse(m.at) > Date.parse(em) + 15_000))) return true;
    if (esperaASeparacao(d, agora) && NAO_SEPARA.test(seco.replace(/[.!,]+/g, ""))) return true;
    if (mesesDoHistorico(d.historico).length && escolhaDosMeses(text, faltaEscolherMeses(d))) return true;
    if (comecoAtivo(d, today) && respostaDoComeco(text, d, today)) return true;
    if (vale(d.consultaPendente, 2) && completarPergunta(d.consultaPendente!.pergunta, d.consultaPendente!.falta, text)) return true;
    // "em 5x", "e à vista?", logo depois do conselho de compra: a mesma conta, na hora
    if (vale(d.ultimaCompra, 2) && d.conversa[d.conversa.length - 1]?.de === "banqueiro" && Date.parse(d.conversa[d.conversa.length - 1].at) <= Date.parse(d.ultimaCompra!.em) + 30_000 && continuaCompra(text, d.ultimaCompra!)) return true;
  }
  if (perguntaAntes(paraPerguntar(text, d, today), today, d.recurring)) return true;
  // duas contas de todo ano que não deu para separar: pede uma de cada vez, sem o cérebro, que cadastraria como de todo mês
  if (parseMessage(text, today).some((i) => i.kind === "conversa")) return true;
  // a anotação seca do que o app conhece sai na hora; com uma pergunta no ar, ela pode ser a resposta, e quem lê é o cérebro
  if (perguntaNoAr(d, agora) || !mensagemSimples(text, pre)) return false;
  // com uma lista esperando o ok, um gasto novo pode ser mais um dela
  if (d.listaPendente?.intents.length && agora.getTime() - Date.parse(d.listaPendente.em) < 86400000) return false;
  // e só com coisa conhecida: em "pd compra um tenis de 300", o tênis ele conhece, mas o resto não (secas.ts)
  // cumprimento, pergunta e pedido de ajuda são conversa: quem responde é o cérebro
  const i = pre[0];
  if ((i.kind !== "gasto" && i.kind !== "pagar") || !soTemCoisaConhecida(semCumprimento(text), d, i.kind === "pagar" ? d.recurring.map((r) => r.conta) : [])) return false;
  // "paguei a papelaria no débito", sem valor, do que ela já anotou: é como foi pago, e não um gasto novo
  if (noModoTeste() && i.kind === "pagar" && !/\d/.test(text) && /\b(?:debito|dinheiro|vista)\b/.test(f) && !bestMatch(i.descricao, d.recurring, (r) => r.conta)) return false;
  if (d.bills.some((b) => fold(b.conta).trim() === fold(i.descricao).trim())) return true;
  return i.kind === "gasto" ? categorizarCom(i.descricao, d.regrasCategoria) !== "Outros" : Boolean(bestMatch(i.descricao, d.recurring, (r) => r.conta));
}

/** O que ficou em aberto e ela ainda não respondeu: em texto, para quem lê, e o que pode ser respondido (comandos.ts). */
function oQueEspera(d: Doc, today: string, agora: Date): { texto: string; contextos: Contexto[] } {
  const l: string[] = [], contextos: Contexto[] = [];
  const vale = (em: string | undefined, h: number) => em != null && agora.getTime() - Date.parse(em) < h * 3600_000;
  const pend = d.listaPendente;
  if (pend?.intents.length && vale(pend.em, 24)) {
    contextos.push("lista");
    l.push(`Uma lista para conferir antes de gravar:\n${pend.intents.slice(0, 40).map((i, n) => `${n + 1}. ${linhaDaLista(i, today)}`).join("\n")}`);
  }
  if (d.duvidasExtrato?.itens.length && vale(d.duvidasExtrato.em, 72)) {
    contextos.push("duvidas");
    l.push(`Gastos do extrato com o mesmo valor de um já anotado (é o mesmo ou é outro?):\n${d.duvidasExtrato.itens.slice(0, 15).map((i) => `${i.n}. ${i.descricao}, ${money(i.valor)}, parecido com ${i.anotado}`).join("\n")}`);
  }
  if (d.revisaoExtrato?.itens.length && vale(d.revisaoExtrato.em, 72)) {
    contextos.push("revisao");
    l.push(`O que o extrato mostrou que se repete todo mês (está certo?):\n${d.revisaoExtrato.itens.slice(0, 25).map((i) => `${i.n}. ${i.texto}`).join("\n")}`);
  }
  const e = d.esperando;
  if (e && vale(e.em, 20) && !d.conversa.some((m) => m.de === "voce" && Date.parse(m.at) > Date.parse(e.em) + 15_000)) {
    const divida = e.divida && parcelaPerguntadaAgora(d) ? d.dividas?.find((x) => x.id === e.divida) : null;
    if (e.caiu) l.push(`De onde veio o dinheiro que ela disse que caiu, e ainda não está anotado${e.caiu.valor == null ? "" : ` (${money(e.caiu.valor)})`}: ${e.caiu.opcoes.map((o) => o.titulo).join(", ")}.`);
    if (e.plano?.parte) l.push(`Se um dinheiro que já estava como recebido caiu mesmo: ${e.plano.pergunta} O "sim" e o "não" dela o app entende. Se ela responder e pedir mais alguma coisa junto, mande "mudancas" de novo, igual ao de antes ("feito": "nao"), com o que ela pediu agora.`);
    if (e.plano?.oferta) {
      if (e.sim) l.push(`O "sim" dela para: ${e.sim}.`);
      contextos.push("sim");
      const [m] = e.plano.opcoes[0].pedido.plano.mudancas;
      l.push(`${e.plano.oferta === "todos" ? `Se o que mudou só neste mês vale para todos (${e.plano.pergunta}). Se ela disser que é todo mês, mande "mudancas" com "daqui_em_diante"` : `Se o que mudou em todos os meses é só deste (${e.plano.pergunta}). Se ela disser que é só este, mande "mudancas" com o de antes (${m.campo} ${m.para}), "daqui_em_diante" e "desde" ${m.desde}`}; se desistiu da mudança, "comando": *cancela*.`);
    }
    else if (e.plano) l.push(`${e.plano.dia ? "O dia que falta" : 'O "sim" dela para uma mudança que ainda não foi feita'}: ${e.plano.pergunta} Se ela disser que sim ou acertar alguma coisa, mande "mudancas" inteiro de novo, já certo.`);
    else if (e.sim) { contextos.push("sim"); l.push(`O "sim" dela para: ${e.sim}.`); }
    else if (divida && e.adianta) l.push(`A parcela de ${divida.nome} deste mês já está paga: se este pagamento é a de ${monthName(e.adianta.mes).toLowerCase()}. "comando", se for: *paguei a parcela do ${divida.nome.toLowerCase()} de ${monthName(e.adianta.mes).split(" ")[0].toLowerCase()}*. Se for o mesmo pagamento, só diga que nada mudou.`);
    else if (divida && e.qual) { contextos.push("parcela"); l.push(`Qual destas contas é a parcela de ${divida.nome}: ${e.qual.map((id) => d.recurring.find((r) => r.id === id)?.conta).filter(Boolean).join("; ")}. "comando", com o nome dela: *a parcela do ${divida.nome.toLowerCase()} é a conta aluguel*.`); }
    else if (divida) { contextos.push("parcela"); l.push(`Se a parcela de ${money(divida.parcela ?? 0)} de ${divida.nome} já está nas contas do mês. "comando": *a parcela do ${divida.nome.toLowerCase()} já está nas contas* ou *a parcela do ${divida.nome.toLowerCase()} não está nas contas*. Se ela disser o dia, ponha no fim: *, dia 10*. Não crie a conta por ação: a frase já cria.`); }
    else if (e.um && e.muda) l.push(`Qual destas muda para ${e.muda.dia ? `dia ${e.muda.dia} de ` : ""}${monthName(e.muda.mes).toLowerCase()}, e ainda não mudou: ${e.um.map((x) => x.slice(7)).join("; ")}. O nome sozinho é a que muda de data, e não uma que ela pagou ou que caiu. "comando": *vou pagar a luz dia 10* ou *a comissão só cai dia 10*.`);
    else if (e.um) l.push(e.comoFicou ? `Como ficou cada uma destas, se já aconteceu ou mudou de dia: ${e.um.map((x) => x.slice(7)).join("; ")}. O nome ou um "sim" sozinho não diz qual dos dois: pergunte.` : `O que já aconteceu disto: ${e.um.join("; ")}.`);
    else if (e.contas) l.push(`Se estas são contas de todo mês, ou só desta vez (ainda não foram anotadas): ${e.contas.map((x) => `${x.nome} ${emReais(x.valor)} dia ${x.dia}`).join("; ")}.`);
    else if (e.separa) l.push("Como ela separa o dinheiro dela, com as palavras dela.");
    else if (e.compra) l.push(`Quanto custa: ${e.nome}.`);
    else if (e.pagou) { contextos.push("parte"); const f = frasesDaParte(e.pagou); l.push(`O app perguntou: ${perguntaDaParte(e.pagou, today).line.replace(/\*/g, "")} "comando": ${ou(f)}.`); }
    else if (e.refaz) l.push(`${e.refaz.falta === "dia" ? "Em que dia foi" : "Quanto foi"}${e.nome ? `: ${e.nome}` : ""} (ainda não foi anotado).`);
    else if (e.qualDia) l.push(`Em que dia ela comprou: ${e.nome}.`);
    else if (e.comprou) l.push(`Se ela já comprou o que tinha previsto: ${e.nome}.`);
    else if (e.nome) l.push(`${e.entrada ? "Quanto entrou" : "Quanto foi"}: ${e.nome}.`);
  }
  const porMenos = marcouPorMenos(d), dela = porMenos ? lerBotaoDaParte(porMenos, d, today) : null;
  if (dela) { contextos.push("parte"); l.push(`O app marcou ${dela.descricao} como paga por ${money(dela.valor!)}, um pouco menos que o valor dela. Se ela disser que foi só uma parte, "comando": *${porMenos}*.`); }
  const compra = d.ultimaCompra;
  // quem desistiu já respondeu: o assunto fecha. Por um tempo, "e se eu parcelar?" ainda pode ser dela
  if (compra?.desistiu) {
    if (vale(compra.em, 2)) { contextos.push("compra"); l.push(`Ela desistiu da última compra de que falaram (${compra.descricao || "uma compra"} de ${money(compra.preco)}): o assunto fechou, só volte a ele se ela voltar.`); }
  } else if (compra && vale(compra.em, 72)) {
    contextos.push("compra");
    l.push(`A última compra de que falaram: ${compra.descricao || "uma compra"} de ${money(compra.preco)}${compra.vezes && compra.vezes > 1 ? ` em ${compra.vezes}x` : ""}. Ela ainda não disse se comprou.${compra.prazoPara ? ` "comando", só se ela disser até que dia vale o desconto dela: *o desconto vale até 20/01*.` : ""}`);
  }
  const ult = [...d.actions].reverse().find((a) => !a.undone && a.undo?.length);
  if (ult && agora.getTime() - Date.parse(ult.createdAt) < 30 * 60_000) { contextos.push("ultimo"); l.push(`Acabou de anotar: ${ult.summary}.`); }
  const daTroca = oQueTroca(d, today);
  if (daTroca) { contextos.push("troca"); l.push(daTroca); }
  if (comecoAtivo(d, today)) {
    const q = perguntaDoComeco(d, today);
    if (q) l.push(`Ela acabou de chegar, e o aplicativo está perguntando: "${q.texto.replace(/\s+/g, " ").slice(0, 260)}". Ele repete essa pergunta logo depois da sua resposta: não a repita nem faça outra.`);
  }
  return { texto: l.join("\n"), contextos };
}

/** "a luz foi no pix", "errei, paguei a luz no débito", "não foi no cartão, foi no pix": o mesmo que "foi no pix", depois de pagar a luz no cartão. */
function semAContaPaga(texto: string, d: Doc): string | null {
  const a = d.actions.findLast((x) => !x.undone), f = fold(texto).replace(/\s+/g, " ").trim();
  if (!a?.undo || f.length > 90 || /\?/.test(f)) return null;
  const nomes = a.undo.flatMap((u) => (u.op === "deleteBill" ? d.bills.filter((b) => b.id === u.id && b.noCartao).map((b) => b.conta) : u.op === "restoreBill" ? [u.row.conta] : [])).map((n) => fold(n).trim()).filter((n) => n.length > 1);
  let s = f.replace(/^(?:(?:errei|me enganei|ops|opa|desculpa)[ ,.:]+)+/, "").replace(/\bnao (?:foi |paguei |passei |era )?(?:no|pelo|com o) (?:cartao(?: de credito)?|credito)[ ,.;]+(?:e sim |mas sim |mas )?/, "");
  for (const n of nomes) s = s.replace(new RegExp(`(?:^| )(?:(?:a|o|as|os) )?(?:conta d[aeo] )?${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?= |$)`), "");
  s = s.replace(/\s+/g, " ").trim().replace(/^eu /, "");
  return s && s !== f ? s : null;
}

/** O gasto que ela acabou de anotar (e talvez corrigir), refeito com o que contou agora: o cartão, as vezes, o Pix, o lugar. */
function refazerOUltimo(texto: string, d: Doc, hoje: string, /** só se ela citou o gasto pelo nome */ soCitado = false, /** até quantas horas atrás */ horas = 0.5): { novo: Intent | null; voltas: number; gasto?: number; conta?: number; /** ela citou um gasto, e há mais de um com esse nome */ qual?: string } | null {
  const daConta = soCitado ? null : contaParaOCartao(texto, d, hoje, horas);
  if (daConta) return { novo: daConta, voltas: 1 };
  // "o uber foi no crédito": o de há pouco com esse nome, mesmo que não seja o último (os outros não mudam). A conta de todo mês paga no cartão é outro caminho
  const citado = acertoDoCitado(texto), comEsse = citado ? d.bills.filter((x) => x.tipo === "Variável" && x.pago && !x.parteDe && !x.daSemana && Date.now() - Date.parse(x.createdAt ?? "") < (citado.novo ? 30 * 60_000 : 12 * 3600_000) && fold(x.conta).trim() === citado.nome && (citado.valor == null || Math.abs(x.valor - citado.valor) < 0.005) && !d.recurring.some((r) => fold(r.conta).trim() === citado.nome)) : [];
  if (soCitado && !comEsse.length) return null;
  const comNome = comEsse.length ? null : semAContaPaga(texto, d), dito = comEsse.length ? citado!.acerto : texto, emenda = emendaDoCartao(dito), acerto = emenda ? null : acertoDoUltimo(comNome ?? dito);
  if (!emenda && !acerto) return null;
  if (comEsse.length > 1) return { novo: null, voltas: 0, qual: `Você anotou *${comEsse[0].conta}* ${comEsse.length} vezes: ${comEsse.slice(0, 5).map((x) => money(x.valor)).join(" e ")}. Qual delas? Mande com o valor, por exemplo: *${comEsse[0].conta.toLowerCase()} de ${emReais(comEsse[0].valor)} ${citado!.acerto.replace("credito", "crédito").replace("cartao", "cartão").replace("debito", "débito")}*.` };
  // do mais novo para o mais velho: as correções do mesmo gasto e, por fim, a anotação dele
  let id: number | null = null, voltas = 0, achou = false, /** a conta que esta compra pagou: de todo mês (toda ou uma parte), da semana, ou a de uma vez só */ dela: { nome: string; mes: string; rec?: number; parte?: true; prevista?: number } | null = null;
  for (const a of comEsse.length ? [] : [...d.actions].reverse()) {
    if (a.undone) continue;
    if (!a.undo?.length || Date.now() - Date.parse(a.createdAt) > horas * 3600_000 || voltas > 3) break;
    voltas++;
    const passos = soOPago(a), criou = passos.filter((u): u is { op: "deleteBill"; id: number } => u.op === "deleteBill");
    const mexeu = passos.filter((u): u is { op: "restoreBill"; row: Doc["bills"][number] } => u.op === "restoreBill");
    if (criou.length === 1 && !mexeu.length && (id == null || id === criou[0].id)) {
      id = criou[0].id; achou = true;
      const compra = d.bills.find((x) => x.id === id && x.noCartao), dona = compra && d.recurringPaid.find((p) => p.pago && p.noCartao === id), parte = compra && !dona ? a.undo.find((u): u is { op: "restoreRecurring"; row: Recurring } => u.op === "restoreRecurring" && fold(u.row.conta).trim() === fold(compra.conta).trim()) : undefined;
      const rec = d.recurring.find((r) => r.id === (dona?.recurringId ?? parte?.row.id ?? compra?.daSemana?.rec));
      if (compra && rec) dela = { nome: rec.conta, mes: dona?.month ?? compra.month, rec: rec.id, ...(parte ? { parte: true } : {}) };
      break;
    }
    // o IPVA e o dentista que já estavam na lista, pagos no cartão
    const prevista = mexeu.length === 1 && !criou.length && (id == null || id === mexeu[0].row.id) && !mexeu[0].row.pago && mexeu[0].row.previsto ? d.bills.find((x) => x.id === mexeu[0].row.id && x.pago && x.noCartao) : undefined;
    if (prevista) { id = prevista.id; achou = true; dela = { nome: prevista.conta, mes: mexeu[0].row.month, prevista: prevista.id }; break; }
    if (mexeu.length === 1 && !criou.length && (id == null || id === mexeu[0].row.id)) { id = mexeu[0].row.id; continue; }
    break;
  }
  const b = comEsse[0] ?? (achou ? d.bills.find((x) => x.id === id) : null);
  if (comNome && !dela) return null;
  if (!b || (b.tipo !== "Variável" && !dela) || /^fatura/i.test(b.conta)) return null;
  const noMercado = acerto && "onde" in acerto ? acerto.onde : null;
  // "no mercado" só completa o gasto que ficou sem nome
  if (noMercado && !/^gasto$/i.test(b.conta.trim())) return null;
  const forma = acerto && "forma" in acerto ? acerto.forma : null;
  const noCartao = forma && forma !== "avista" ? false : b.noCartao || Boolean(emenda?.noCartao);
  const parcelas = forma ? null : emenda?.parcelas ?? b.parcelas ?? null;
  const igual = !noMercado && noCartao === b.noCartao && (parcelas ?? 1) === (b.parcelas ?? 1) && (!forma || forma === "avista" || b.forma === forma);
  if (igual) return { novo: null, voltas: 0 };
  const data = `${b.month}-${String(b.dia ?? 1).padStart(2, "0")}`;
  const formaNova = forma && forma !== "avista" ? forma : !noCartao ? b.forma : undefined;
  // a luz paga no cartão, que foi no Pix: é a conta dela paga de outro jeito, e não um gasto a mais
  if (dela) {
    const cartoes = listaCartoes(d.settings), cartao = cartoes.length > 1 ? cartoes.find((c) => c.id === b.cartaoId)?.nome : undefined;
    const naFatura = { kind: "gasto" as const, valor: b.valor, descricao: dela.nome, data, noCartao: true, ...(parcelas ? { parcelas } : {}), ...(cartao ? { cartao } : {}) };
    // (com "foram 190" depois da troca, a troca é a anotação que criou a compra, e não a última)
    const da = d.actions.filter((x) => !x.undone && x.undo?.length).at(-voltas)?.troca, troca = da ? { troca: da } : undefined;
    if (noCartao && dela.prevista != null && !troca) return { voltas, gasto: b.id, novo: { ...naFatura, daCompra: dela.prevista } };
    return { voltas, gasto: b.id, ...(dela.rec != null ? { conta: dela.rec } : {}), novo: { kind: "pagar", descricao: dela.nome, valor: b.valor, data, mesCerto: dela.mes, ...troca, ...(dela.parte ? { parte: true } : {}),
      ...(noCartao ? { noCartao: naFatura } : formaNova && formaNova !== "credito" ? { forma: formaNova as "pix" | "debito" | "dinheiro" } : {}) } };
  }
  return { voltas, gasto: b.id, novo: { kind: "gasto", ...(comEsse.length ? { muda: b.id } : {}), valor: b.valor, descricao: noMercado ?? b.conta, data, noCartao, ...(b.categoria && !noMercado ? { categoria: b.categoria, mesmoGrupo: true as const } : {}), ...(parcelas ? { parcelas } : {}), ...(formaNova && formaNova !== "credito" ? { forma: formaNova } : {}), ...(noCartao && b.banco ? { banco: b.banco } : {}), ...(b.abateu ? { abateu: b.abateu } : {}) } };
}

/** "Paguei a luz ontem", "paguei dia 18": quando pagou. "A luz do dia 15" e "a que vence dia 15" são o vencimento, e "a de dezembro" não diz o dia. */
const disseQuandoPagou = (texto: string) => /\b(?:ontem|anteontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \d{1,2}|\d{1,2}\/\d{1,2})\b/.test(fold(texto).replace(/\b(?:d[aeo]|venc\w*(?: \w+)?) (?:dia )?\d{1,2}(?:\/\d{1,2})?\b/g, " "));

/** "paguei a parcela do carro no cartão", com a conta Carro no mês: o leitor perde o cartão por causa da palavra "parcela", e a conta saía do saldo. "Prestação" ele lê certo. */
function parcelaNoCartao(texto: string, d: Doc, hoje: string): string | null {
  const f = fold(texto).replace(/\s+/g, " ").trim();
  if (f.length > 120 || f.includes("?") || /\b(?:debito|pix|dinheiro|fatura)\b/.test(f)) return null;
  const nome = f.match(/^(?:(?:eu|ja|hoje|ontem)[ ,]+)*(?:paguei|passei) (?:(?:r\$ ?)?\d[\d.,]*(?: reais)? d)?(?:a |minha )?parcela (?:de (?:r\$ ?)?\d[\d.,]*(?: reais)? )?d[aoe]s? (?:meu |minha )?([a-z][a-z ]*?)(?: de [a-z]+)?(?: (?:hoje|ontem|anteontem))? (?:no|com o|pelo) (?:meu )?(?:cartao|credito)\b/)?.[1];
  return nome && d.recurring.some((r) => contaNoMes(r, monthKeyOf(hoje)) && r.semana == null && fold(r.conta).trim() === nome) ? texto.replace(/\bparcela\b/i, "prestação") : null;
}

/** "paguei 500 da tia no cartão": de qual dívida é, e quanto. Com a parcela dela nas contas do mês, não: aí é a conta que é paga no cartão. */
function dividaNoCredito(texto: string, d: Doc, hoje: string): { divida: NonNullable<Doc["dividas"]>[number]; valor: number } | null {
  // "outro divida: tia 500": a frase que o app ensina quando ela repete o pagamento ("Já anotei esse agora há pouco")
  const outra = fold(texto).trim().match(/^outro divida: (.+) (\d+(?:,\d{1,2})?)$/), dela = outra && d.dividas?.find((x) => fold(x.nome).trim() === outra[1]);
  if (dela) return { divida: dela, valor: Number(outra[2].replace(",", ".")) };
  const p = d.dividas?.length ? pagouNoCartao(texto, d.dividas.map((x) => x.nome), listaCartoes(d.settings).map((x) => x.nome), hoje) : null, divida = p && d.dividas!.find((x) => x.nome === p.nome);
  return divida && !divida.nasContas && !contaDaParcela(d, divida, monthKeyOf(hoje)) ? { divida, valor: p.valor } : null;
}

/** "paguei a luz" e, logo depois, "foi no crédito" (ou "paguei a luz no crédito"): a conta que acabou de sair do saldo foi para a fatura. */
function contaParaOCartao(texto: string, d: Doc, hoje: string, horas: number): Intent | null {
  const a = d.actions.findLast((x) => !x.undone);
  if (!a?.undo?.length || Date.now() - Date.parse(a.createdAt) > horas * 3600_000) return null;
  const pagas = soOPago(a).flatMap((u) => {
    const p = u.op === "setRecurringPaid" && !u.pago ? d.recurringPaid.find((x) => x.recurringId === u.recurringId && x.month === u.month) : undefined;
    const r = p?.pago && p.noCartao == null ? recurringForMonth(datasetOf(d), p.month, hoje).find((x) => x.recurring.id === p.recurringId) : undefined;
    const b = u.op === "restoreBill" && !u.row.pago && u.row.previsto && u.row.tipo === "Fixa" ? d.bills.find((x) => x.id === u.row.id && x.pago && !x.noCartao) : undefined;
    return r && r.recurring.semana == null && r.previsaoFatura == null ? [{ nome: r.recurring.conta, valor: r.valor, mes: p!.month }] : b ? [{ nome: b.conta, valor: b.valor, mes: b.month }] : [];
  });
  if (pagas.length !== 1 || soOPago(a).some((u) => !/^(?:setRecurringPaid|restoreBill|restoreRecurring|setDividas)$/.test(u.op))) return null;
  const x = pagas[0], emenda = emendaDoCartao(texto.replace(/^\s*(?:n[aã]o|ops|opa)\s*,\s*/i, "")), lido = emenda ? [] : parseMessage(texto, hoje), l = lido.length === 1 ? lido[0] : null;
  const compra = emenda?.noCartao ? {} : l?.kind === "pagar" && l.noCartao && fold(l.descricao).trim() === fold(x.nome).trim() && (l.valor == null || Math.abs(l.valor - x.valor) < 0.005) ? l.noCartao : null;
  // o dia em que pagou (o dito agora, ou o de antes) diz em qual fatura a compra entra: a de ontem pode já ter fechado
  const data = l?.kind === "pagar" && l.data < hoje && disseQuandoPagou(texto) ? l.data : /\bhoje\b/.test(fold(texto)) ? hoje : a.pagaEm ?? hoje;
  return compra && { kind: "pagar", descricao: x.nome, valor: x.valor, data, mesCerto: x.mes, ...trocaNela(d), noCartao: { kind: "gasto", ...(emenda?.parcelas ? { parcelas: emenda.parcelas } : {}), ...compra, valor: x.valor, descricao: x.nome, data, noCartao: true } };
}

/** O salário dito em porcentagem: com o valor que já está nos ganhos, mostra a conta e pede o sim; sem ele, pergunta o que falta. */
async function salarioEmPartes(p: PartesDoSalario, d: Doc, today: string, direto: (reply: string, grava?: (d: Doc) => void, cartoes?: CartoesConversa) => Promise<RunResult>): Promise<RunResult> {
  const inc = d.incomes.filter((i) => i.month === monthKeyOf(today) && fixoDeTodoMes(i) && ehDaFonte(i.descricao, { nome: "Salário" }));
  const daConta = p.total ?? (inc.length === 1 ? inc[0].ganhoManual ?? inc[0].valorSistema ?? null : null);
  const total = daConta && daConta > 0.004 ? daConta : null;
  const ditos = p.partes.flatMap((x) => (x.dia != null ? [x.dia] : []));
  const resto = p.partes.some((x) => x.dia == null) && inc.length === 1 && inc[0].dia && !ditos.includes(inc[0].dia) ? inc[0].dia : null;
  const partes = p.partes.map((x) => ({ ...x, dia: x.dia ?? resto })).sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99));
  const numero = (v: number) => String(v).replace(".", ",");
  const espera = (o: Omit<Esperando, "nome" | "entrada" | "em">) => (x: Doc) => { x.esperando = { nome: "Salário", entrada: true, em: new Date().toISOString(), ...o }; };
  const falta = partes.find((x) => x.dia == null);
  if (falta) {
    const dita = partes.find((x) => x.dia != null)!;
    return direto(`Entendi: ${dita.pct}% cai dia ${dita.dia}. E os outros ${falta.pct}%, caem em que dia?`, espera({ frase: `recebo ${dita.pct}% dia ${dita.dia} e ${falta.pct}% dia {dia}${total ? `, total ${numero(total)}` : ""}` }));
  }
  if (!total) return direto("Entendi os dois dias. Quanto dá o salário inteiro, somando as duas partes?", espera({ frase: fraseDasPartes(partes, "{v}") }));
  const sim = fraseDasPartes(partes, numero(total));
  const botoes = [{ titulo: "É isso", texto: sim }];
  const linhas = partes.map((x) => `• dia ${x.dia}: *${money(Math.round(total * x.pct) / 100)}* (${x.pct}%)`).join("\n");
  return { ...(await direto(`${p.total ? "Fica assim" : `Seu salário está aqui como ${money(total)}. Dividindo, fica assim`}:\n${linhas}\nPosso guardar desse jeito?`, espera({ sim }), { botoes })), botoes };
}

/**
 * "recebo 300 todo dia 10", de quem já tem um salário de 2.800 no dia 5: é outro dinheiro, não o salário novo.
 * Devolve o nome para ele, ou null quando é o mesmo salário (dia igual ou valor parecido).
 */
function nomeDoOutroGanho(incomes: MonthView["incomes"], nome: string, valor: number, dia: number | null): string | null {
  const ja = incomes.find((i) => fixoDeTodoMes(i) && fold(i.descricao).trim() === fold(nome).trim());
  if (!ja || dia == null || ja.dia == null || ja.dia === dia || ja.ganho < 0.005 || Math.abs(valor - ja.ganho) <= ja.ganho * 0.4) return null;
  return `Pagamento do dia ${dia}`;
}

/** Há quem leia a mensagem (a chave está ligada e o teto não acabou)? */
export async function temCerebro(d: Doc, today: string): Promise<boolean> {
  const id = await usuarioAtual(), admin = id === ADMIN;
  const ai = aiState(admin ? d : await readDocDe(ADMIN), today, admin ? undefined : { id, anexo: false, chegouEm: d.settings.comecoEm });
  ouvirTeto(ai.motivo);
  return Boolean(ai.ligado && ai.key);
}

async function responder(text: string, opts: RunOpts): Promise<RunResult> {
  const today = opts.today ?? todayISO(opts.agora);
  const { doc, c: c0, ds: ds0 } = await getComputed(today);
  const cur0 = c0.overview.atual ?? c0.months[c0.months.length - 1];
  /** no começo guiado, as respostas são curtas: a pergunta de agora vem depois delas (comecoConversa.ts) */
  const guiado = comecoAtivo(doc, today);

  let intents: Intent[] | null = null;
  let viaClaude = false;
  // o extrato da conta colado em texto vai para o leitor do extrato (não é resposta de lista, dúvida nem um pedido só)
  const extratoColado = Boolean(opts.extratoArquivo) || (!opts.anexo && !opts.intents && pareceExtrato(text));
  // "não tenho cartão": o passo do cartão do começo guiado fica feito
  if (!opts.anexo && !opts.intents && SEM_CARTAO.test(fold(text).trim())) {
    await mutate((d) => {
      d.semCartao = true;
    });
    const reply = "Combinado: sem cartão de crédito. Se um dia começar a usar, mande quando a fatura fecha e vence.";
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
    });
    return { reply, changed: true, headline: "Sem cartão", intents: [], claude: false };
  }
  // "VR separado": o VR sai do dinheiro do mês
  if (!opts.anexo && PEDE_VR_SEPARADO.test(fold(text))) {
    const undo = await mutate((d) => {
      const u = separarVr(d, today);
      if (u.length) ops.log(d, opts.source, "VR separado do dinheiro do mês", u);
      return u;
    });
    const reply = undo.length
      ? "Combinado: o VR fica separado do dinheiro do mês e não entra no que você pode gastar. Se mudar de ideia, mande, por exemplo, *VR 700, cai dia 3*."
      : "Combinado: o VR fica fora do dinheiro do mês. Se um dia quiser que ele entre, mande, por exemplo, *VR 700, cai dia 3*.";
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
    });
    return { reply, changed: undo.length > 0, headline: "VR separado", intents: [], claude: false };
  }
  // botões dos avisos no WhatsApp (Paguei, Amanhã) e do pagamento por aproximação (Certo, Corrigir, Apagar, e a correção que vem depois)
  if (!opts.anexo && !opts.intents) {
    const ap: { reply: string; changed: boolean; headline: string; rotulo?: string } | null = (await responderBotaoConta(text, opts.source)) ?? (await responderAproximacao(text, opts.source)) ?? (await responderQualCartao(text, opts.source));
    // "é o Ultravioleta", "é esse mesmo" (o cartão que veio da fatura) e "vence dia 10" (a fatura que esperava a data)
    const doCartao = ap ? null : (await responderCartaoDaFatura(text)) ?? (await responderFaturaPendente(text, { source: opts.source, hoje: opts.today ?? todayISO() }));
    if (doCartao) {
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: doCartao.reply.slice(0, 3000), at: agora, via: opts.source, ...(doCartao.botoes ? { cartoes: { botoes: doCartao.botoes } } : {}) }], 120);
      });
      return { ...doCartao, intents: [], claude: false };
    }
    if (ap) {
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? ap.rotulo ?? rotuloDoAviso(text) ?? rotuloDoBotao(text) ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: ap.reply, at: agora, via: opts.source }], 120);
      });
      const { rotulo: _r, ...resto } = ap;
      void _r;
      return { ...resto, intents: [], claude: false };
    }
  }
  // "voltei", "fiquei uns dias sem anotar": o caminho para achar para onde foi o dinheiro desses dias
  if (!opts.anexo && !opts.intents && !extratoColado && querVoltar(text)) {
    const reply = mensagemDeVolta(doc, diasSemAtualizar(doc.atividade.dias, today), today);
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
    });
    return { reply, changed: false, headline: "", intents: [], claude: false };
  }
  // "meu retrato": a média dos meses passados que o extrato mostrou (no WhatsApp vai o card em imagem)
  if (!opts.anexo && !opts.intents && PEDE_RETRATO.test(fold(text).replace(/\s+/g, " ").trim())) {
    const r = retratoDe(doc.retrato, today);
    const reply = r
      ? opts.source === "whatsapp" ? legendaRetrato(r) : retratoTexto(r)
      : "Ainda não tenho o seu retrato. Mande os extratos dos 3 últimos meses (PDF, CSV, print ou o texto copiado) e eu mostro quanto você gasta em média com cada coisa.";
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: r ? retratoTexto(r) : reply, at: agora, via: opts.source }], 120);
    });
    return { reply: r ? retratoTexto(r) : reply, changed: false, headline: "", intents: [], claude: false, ...(r ? { retrato: r, soRetrato: true as const } : {}) };
  }
  // conferência do que o extrato cadastrou ("sim" ou "tira o 3"), por até 3 dias
  // lista grande esperando a conferência: "sim" grava, "tira o 2" tira; outra mensagem deixa a lista de lado
  const pend = doc.listaPendente;
  let notaDaLista = "";
  const oDaLista = (n: number) => (n === 1 ? "O lançamento de antes" : `A lista de antes (${n} lançamentos)`);
  const aListaEspera = (n: number) => `${oDaLista(n)} continua esperando: responda *sim* para gravar ou *cancela* para deixar para lá.`;
  const aListaSaiu = (n: number) => `${oDaLista(n)} não foi ${n === 1 ? "gravado" : "gravada"}. Se era para gravar, mande de novo.`;
  // (com o cérebro lendo, o que acontece com a lista se decide depois de saber o que ela quis)
  // (a lista que esta mesma mensagem acabou de montar não é a "de antes": a outra parte do pedido não mexe nela)
  if (!opts.anexo && !opts.intents && !opts.soCerebro && !extratoColado && pend?.intents.length && !(opts.desde && pend.em >= opts.desde)) {
    const f = fold(text).replace(/\s+/g, " ").trim();
    const valendo = Date.now() - Date.parse(pend.em) < 86400000;
    const sai = valendo ? tiraDaLista(text, pend.intents) : null, tirar = sai?.tirar ?? [];
    // "sim, menos o uber", sem ninguém para ler: entra o resto
    const menos = valendo ? simMenos(f, pend.intents) : null;
    const entram = menos?.tirar.length && CONFIRMA.test(menos.antes) ? pend.intents.filter((_, i) => !menos.tirar.includes(i + 1)) : pend.intents;
    if (valendo && entram.length && (CONFIRMA.test(f) || entram.length < pend.intents.length)) {
      await mutate((d) => {
        d.listaPendente = undefined;
      });
      const desde = new Date().toISOString();
      try {
        return await responder(text, { ...opts, intents: entram, rotulo: opts.rotulo ?? text });
      } catch (e) {
        // o banco piscou antes de gravar: a lista volta a esperar, e o "sim" pode ser mandado de novo
        await mutate((d) => {
          if (!d.listaPendente && !d.actions.some((a) => a.createdAt >= desde)) d.listaPendente = pend;
        }).catch(() => {});
        throw e;
      }
    }
    if (valendo && CANCELA_LISTA.test(f)) {
      const reply = "Tudo bem, não gravei nada.";
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.listaPendente = undefined;
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
      });
      return { reply, changed: false, headline: "", intents: [], claude: false };
    }
    if (tirar.length) {
      const certa = sai?.linha ? pend.intents[sai.linha - 1] : undefined;
      const resto = pend.intents.map((i) => (i === certa && "valor" in i ? ({ ...i, valor: sai!.valor } as Intent) : i)).filter((_, n) => !tirar.includes(n + 1));
      const tambem = certa && "valor" in certa ? ` e acertei o valor de ${linhaDaLista(certa, today).split(" · ")[0]}` : "";
      await mutate((d) => {
        d.listaPendente = resto.length ? { ...pend, intents: resto } : undefined;
      });
      const reply = resto.length ? `Tirei ${tirar.length === 1 ? `o ${tirar[0]}` : `os ${tirar.join(", ")}`}${tambem}.\n\n${resumoDaLista(resto, today)}${sai?.sobra ? "\n\nO resto da mensagem eu não entendi. Me manda separado?" : ""}` : "Tirei todos. Nada foi gravado.";
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
      });
      return { reply, changed: false, headline: "", intents: [], claude: false };
    }
    // "o 2 é 45,90": acerta o valor de uma linha antes de gravar
    const acerto = valendo ? ACERTA_LINHA.exec(f) : null;
    const peloNome = valendo && !acerto ? ACERTA_NOME.exec(f) : null;
    const linhas = peloNome ? linhasComNome(pend.intents, peloNome[1]) : [];
    const novo = acerto ? parseValor(acerto[2]) : peloNome ? parseValor(peloNome[2]) : null;
    const nLinha = acerto ? Number(acerto[1]) : linhas.length === 1 ? linhas[0] : 0;
    const linha = nLinha ? pend.intents[nLinha - 1] : undefined;
    if (novo && novo > 0 && linha && "valor" in linha) {
      const certos = pend.intents.map((i) => (i === linha ? ({ ...i, valor: novo } as Intent) : i));
      await mutate((d) => {
        d.listaPendente = { ...pend, intents: certos };
      });
      const reply = `Acertei o ${nLinha}.\n\n${resumoDaLista(certos, today)}`;
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
      });
      return { reply, changed: false, headline: "", intents: [], claude: false };
    }
    const lido = parseMessage(text, today);
    const n = pend.intents.length;
    if (valendo && lido.every((i) => SO_PERGUNTA.has(i.kind) || i.kind === "desconhecido" || (i.kind === "contaStatus" && i.tipo === "pergunta"))) {
      // só uma pergunta no meio, ou uma frase que não deu para entender: a lista continua esperando
      notaDaLista = aListaEspera(n);
    } else {
      // mandou outra coisa: a lista fica sem gravar, e a pessoa fica sabendo
      if (valendo) notaDaLista = aListaSaiu(n);
      await mutate((d) => {
        d.listaPendente = undefined;
      });
    }
  }
  if (!opts.anexo && !opts.intents && fold(text).trim() === "cancelar lista") {
    return { reply: "Essa lista já não estava esperando. Nada foi gravado.", changed: false, headline: "", intents: [], claude: false };
  }
  // dúvidas do extrato (mesmo valor de algo anotado, outro nome): "é o mesmo", "lança" ou "lança o 2"
  const duv = doc.duvidasExtrato;
  if (!opts.anexo && !opts.intents && !opts.soCerebro && !extratoColado && duv?.itens.length && Date.now() - Date.parse(duv.em) < 3 * 86400000) {
    const resp = responderDuvidas(text, duv.itens);
    if (resp) {
      const r = await mutate((d) => {
        const atual = d.duvidasExtrato;
        delete d.duvidasExtrato;
        if (!atual) return { lancados: [] as NonNullable<Doc["duvidasExtrato"]>["itens"], total: 0, livre: "" };
        const lancados = atual.itens.filter((i) => resp.lancar.includes(i.n));
        const undo: UndoOp[] = [];
        for (const g of lancados) undo.push(...ops.addBill(d, gastoDoExtrato(g, g.banco ?? atual.banco)));
        const separado = mesmaRegra(d, today, undo);
        if (undo.length) {
          ops.log(d, opts.source, `Extrato: ${lancados.length} ${lancados.length === 1 ? "gasto lançado" : "gastos lançados"} depois da conferência`, undo);
          ops.atividade(d);
        }
        const c = computeAll(datasetOf(d), today);
        const cur = c.overview.atual ?? c.months[c.months.length - 1];
        return { lancados, total: atual.itens.length, livre: [separado, cur ? livreTexto(cur, today) : ""].filter(Boolean).join("\n\n") };
      });
      const reply = r.lancados.length
        ? `Lancei ${r.lancados.length === 1 ? "o gasto" : `os ${r.lancados.length} gastos`}: ${listaGastos(r.lancados)}.${r.lancados.length < r.total ? " Os outros eu deixei como já anotados." : ""}${r.livre ? `\n\n${r.livre}` : ""}`
        : `Certo, ${r.total === 1 ? "era o mesmo" : "eram os mesmos"}. Não lancei nada de novo.`;
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
      });
      return { reply, changed: r.lancados.length > 0, headline: r.lancados.length ? `Lançou ${r.lancados.length} do extrato` : "", intents: [], claude: false };
    }
  }
  const rev = doc.revisaoExtrato;
  if (!opts.anexo && !opts.intents && !opts.soCerebro && !extratoColado && rev?.itens.length && Date.now() - Date.parse(rev.em) < 3 * 86400000) {
    const resp = responderRevisao(text, rev);
    if (resp) {
      const r = await mutate((d) => {
        const atual = d.revisaoExtrato;
        if (!atual) return { tirados: [] as string[], restam: 0 };
        if ("ok" in resp) {
          delete d.revisaoExtrato;
          // no começo guiado, a pergunta do cartão ainda vai sair, na vez dela
          if (!comecoAtivo(doc, today)) delete d.confirmaCartao;
          return { tirados: [] as string[], restam: 0 };
        }
        const tirados: string[] = [];
        for (const it of atual.itens.filter((i) => resp.tirar.includes(i.n))) {
          for (const op of [...it.undo].reverse()) ops.applyUndo(d, op);
          tirados.push(it.nome);
        }
        atual.itens = atual.itens.filter((i) => !resp.tirar.includes(i.n));
        if (!atual.itens.length) delete d.revisaoExtrato;
        if (tirados.length) ops.atividade(d);
        return { tirados, restam: atual.itens.length };
      });
      const reply = "ok" in resp
        ? comecoAtivo(doc, today) ? "Fechado! Já está no seu Mês e no Plano." : "Fechado! O que entra e o que sai todo mês já está no seu Mês e no Plano. Quando quiser mudar alguma coisa, é só me dizer aqui, ou ir em ⋯ → Contas fixas."
        : `Tirei: ${r.tirados.join(", ")}. ${r.restam ? "O resto continua cadastrado. Mais algum? Se estiver tudo certo, responda *sim*." : "O seu Mês e o Plano já estão sem eles."}`;
      const agora = new Date().toISOString();
      await mutate((d) => {
        d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply, at: agora, via: opts.source }], 120);
      });
      return { reply, changed: r.tirados.length > 0, headline: r.tirados.length ? `Tirou ${r.tirados.join(", ")}` : "", intents: [], claude: false };
    }
  }
  const escrita = !opts.anexo && !opts.intents && !extratoColado && !opts.aproximacao;
  // "uns 400", solto: não é gasto anotado, é resposta ou conversa. Quem tem o assunto na cabeça lê; sem ninguém, pergunta
  // ("emprestei 50 pro Bruno, senha 4821": a senha não é o sobrenome dele)
  const pre = opts.anexo || extratoColado || SO_UM_VALOR_APROXIMADO.test(fold(text)) ? [] : parseMessage(passeiEhPaguei(semSenha(text), doc), today);
  // "Quanto foi?" respondido só com o número, e o "caiu?" da iniciativa
  const esperado = escrita && !opts.soCerebro ? respostaDoEsperado(text, doc, today, opts.agora ?? new Date()) : null;
  if (esperado && "reply" in esperado) {
    const agora = new Date().toISOString();
    await mutate((d) => {
      if (!esperado.continua) { delete d.esperando; if (esperado.espera) d.esperando = { ...esperado.espera, em: agora }; }
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (opts.rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: esperado.reply, at: agora, via: opts.source, ...(esperado.botoes ? { cartoes: { botoes: esperado.botoes } } : {}) }], 120);
    });
    return { reply: esperado.reply, changed: false, headline: "", intents: [], claude: false, ...(esperado.botoes ? { botoes: esperado.botoes } : {}) };
  }
  // como a pessoa recebe, contado do jeito dela: se a frase inteira foi entendida aqui, não precisa de mais ninguém
  // (a lista de cadastro, "salário 3500 dia 5 / aluguel 1200 dia 10", e o 13º que cai uma vez só seguem no leitor de sempre)
  // "recebo PLR em março e setembro": duas vezes por ano, não um ganho de uma vez só
  const doisMeses = /\b(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\b.{1,12}\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/;
  const cadastro = (text.trim().includes("\n") && pre.length > 1 && pre.some((i) => i.kind === "contaFixa")) || pre.some((i) => i.kind === "contaFixa" && !/\b(?:recebo|recebe|ganho|tiro|faco|me (?:passa[mr]?|da|dao|dar|deposita[mr]?|manda[mr]?|paga[mr]?|ajuda[mr]?)|cai|caem|vem|entra|entram)\b/.test(fold(text))) || (pre.some((i) => i.kind === "ganhoFixo" && i.parcelas != null) && !doisMeses.test(fold(text)) && !/\bentre\b|\bvaria|\bde (?:r\$ ?)?\d[\d.,]*(?: mil)? a (?:r\$ ?)?\d/.test(fold(text)));
  const lidas = escrita && !cadastro ? lerFontesInteiro(text) : null;
  const fontesLidas = lidas && !(!lidas.faltou && pre.length > 0 && pre.every((i) => i.kind === "ganhoFixo") && lidas.fontes.every((x) => x.fixo && !x.nome.startsWith("Pagamento do dia"))) ? lidas : null;
  // "transporte é uber", "meu carro é gasolina": fala de como ela separa, e não de quem paga
  const falaDeGrupo = escrita && !fontesLidas ? lerSeparacao(text, sabeParaSeparar(doc), true) : null;
  const quemPaga = escrita && !fontesLidas && !(falaDeGrupo?.tipo === "separar" && falaDeGrupo.grupos.length && !/\breembols/.test(fold(text))) ? lerQuemPagaAFonte(text) : null;
  const dasFontes: Intent[] | null = fontesLidas ? [{ kind: "fontes", fontes: fontesLidas.fontes.flatMap(fixoEmDias), ...(fontesLidas.faltou ? { faltou: fontesLidas.faltou } : {}) }] : quemPaga ? [{ kind: "fontes", fontes: [{ nome: quemPaga.nome, dias: [], fixo: false, tambem: [quemPaga.tambem] }] }] : null;
  // a pergunta foi respondida: o "sim" (ou o número) mandado de novo não vale outra vez
  if (esperado && "intents" in esperado && !esperado.continua) await mutate((d) => { delete d.esperando; });
  let aviso = false;
  if (opts.intents) intents = opts.intents;
  else if (opts.soCerebro) intents = null;
  // duas contas de todo ano que não deu para separar: pede uma de cada vez (o cérebro cadastraria como de todo mês)
  else if (pre.some((i) => i.kind === "conversa")) intents = pre;
  else if (esperado && "intents" in esperado) intents = esperado.intents;
  else if (dasFontes && !fontesLidas?.sobrou) intents = dasFontes;
  // "posso comprar um ps5?": falta o preço, e a pergunta curta é sempre a mesma
  else if (escrita && compraSemPreco(text)) intents = [{ kind: "desconhecido", texto: text }];
  // "mês que vem vou receber menos", "não vou receber comissão": é um aviso, não a pergunta "quanto vou receber?"
  else if (MUDOU_O_GANHO.test(fold(text)) && pre.every((i) => i.kind === "consulta")) aviso = true;
  else if (pre.length === 1 && ((pre[0].kind === "consulta" && (pre[0].tipo === "semana" || pre[0].de != null || pre[0].mes != null)) || pre[0].kind === "fecharMes" || (pre[0].kind === "compromisso" && (pre[0].data != null || !/\d/.test(pre[0].titulo))) || (pre[0].kind === "guardar" && pre[0].valor < 0) || pre[0].kind === "verAgenda" || pre[0].kind === "desmarcar" || pre[0].kind === "emprestimo" || pre[0].kind === "devolucao" || pre[0].kind === "quemDeve" || pre[0].kind === "categoriaNova" || pre[0].kind === "regraCategoria" || pre[0].kind === "pergunta" || pre[0].kind === "livre" || pre[0].kind === "explicar" || (pre[0].kind === "contaAvulsa" && !pre[0].duvida) || SEMPRE_LOCAL.has(pre[0].kind) || (pre[0].kind === "possoGastar" && nomeLimpo(pre[0].descricao)) || (pre[0].kind === "corrigir" && pre[0].descricaoNova != null && !pre[0].alvo) || (pre[0].kind === "corrigir" && pre[0].valorNovo != null && !podeNaoSerDinheiro(text) && (Boolean(pre[0].seNao) || (!pre[0].alvo && !pre[0].descricao))) || pre[0].kind === "faturaMes" || pre[0].kind === "resumoHora" || pre[0].kind === "apelido" || (pre[0].kind === "contaFixa" && (pre[0].semana != null || pre[0].anual != null)) || pre[0].kind === "nada" || pre[0].kind === "desfazer" || pre[0].kind === "mudarDia" || pre[0].kind === "saldo" || pre[0].kind === "lancarDiferenca" || pre[0].kind === "recomecarConferencia" || (pre[0].kind === "cartao" && soCartao(text)))) intents = pre;
  // "quarta vou gastar 200 no mercado" (e vários de uma vez): gasto previsto, o leitor próprio já resolve
  else if (pre.length > 0 && pre.every((i) => i.kind === "gastoPrevisto")) intents = pre;
  // "Aluguel agora é 1400 a partir de janeiro", de uma conta que ela tem: não há o que perguntar
  else if (pre.length === 1 && pre[0].kind === "corrigir" && pre[0].alvo === "conta_fixa" && pre[0].valorNovo != null && /^[^\d,?\n]+ agora é (?:r\$ ?)?[\d.,]+(?: a partir de [a-zç]+(?: [a-zç]+)*(?: 20\d\d)?)?$/i.test(text.trim()) && bestMatch(pre[0].descricao ?? "", doc.recurring.filter((r) => r.parcelas == null && !r.fim), (r) => r.conta)) intents = pre;
  // mensagem curta e sem dúvida ("uber 25", "paguei a luz", "quanto gastei hoje?"): o leitor próprio resolve, sem gastar com o Claude
  else if (mensagemSimples(text, pre)) intents = pre;
  // a chave do Claude, o limite e o gasto são do administrador (valem para todos)
  const admin = (await usuarioAtual()) === ADMIN;
  const clt = perfilDe(doc.settings, admin) === "clt";
  const docAdmin = admin ? doc : await readDocDe(ADMIN);
  const quemUsa = admin ? undefined : { id: await usuarioAtual(), anexo: Boolean(opts.anexo) || extratoColado, chegouEm: doc.settings.comecoEm };
  const ai = aiState(docAdmin, today, quemUsa);
  let falha: FalhaClaude | null = null;
  const claudeRespondeu = async () => {
    if (docAdmin.saude?.claude?.falhas) await claudeVoltou();
  };
  /** não coube no teto (o Claude nem foi chamado): não é falha dele, e a leitura do app assume em silêncio */
  const falhou = async (e: unknown, onde: string): Promise<FalhaClaude | null> => (e instanceof SemVaga ? null : anotarFalhaClaude(e, onde));
  let rotulo = opts.rotulo;
  const registrar = async (reply: string, recibos?: Recibo[], cartoes?: CartoesConversa) => {
    const agora = new Date().toISOString();
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "voce", texto: (rotulo ?? text).slice(0, 2000), at: agora, via: opts.source }, { de: "banqueiro", texto: reply.slice(0, 3000), at: agora, via: opts.source, claude: viaClaude, ...(recibos?.length ? { recibos: recibos.slice(0, 12) } : {}), ...(cartoes && Object.keys(cartoes).length ? { cartoes } : {}) }], 120);
    }).catch(() => {});
  };
  /** foto e PDF só o Claude lê: sem ele, a resposta diz o que fazer */
  const semLeitura = async (motivo: string | null): Promise<RunResult> => {
    // quem não cuida da configuração não tem o que ligar: a mensagem não manda ninguém para os Ajustes
    const reply = motivo === "teto da pessoa"
      ? `Este mês eu já li muitos arquivos seus e cheguei no limite de leitura. Ele volta em ${formatDay(monthFirst(addMonths(monthKeyOf(today), 1)))}.\n\nPara seguir agora, baixe o extrato em *CSV* ou *OFX* no app do banco e mande aqui: esses eu leio sem limite.`
      : !admin
      ? "Ainda não consigo ler fotos e PDFs por aqui. Tente de novo mais tarde. Enquanto isso, escreva o gasto, por exemplo: gastei 87,40 no mercado."
      : motivo === "limite atingido"
        ? `O limite de gasto do Claude acabou, então não consigo ler fotos e PDFs agora. ${ai.periodo === "mensal" ? `Ele volta sozinho em ${formatDay(monthFirst(addMonths(monthKeyOf(today), 1)))}; para voltar antes, aumente` : "Aumente"} o limite em Gestão → O app → Claude. Enquanto isso, escreva o valor, por exemplo: gastei 87,40 no mercado.`
        : "Para eu ler fotos e PDFs, ligue o Claude em Gestão → O app → Claude. Enquanto isso, escreva o valor, por exemplo: gastei 87,40 no mercado.";
    await registrar(reply);
    return { reply, changed: false, headline: "", intents: [], claude: false };
  };
  if (opts.anexo && !(ai.ligado && ai.key)) { ouvirTeto(ai.motivo); return semLeitura(ai.motivo); }
  // a pergunta que o leitor do app não entendeu por inteiro ("quanto gastei com mercado antes do feriado?"): o Claude só
  // traduz o que somar e de quando a quando (não vê os lançamentos), e a conta é do app. Com um limite por mês
  const lancou = (xs: Intent[]) => xs.some((i) => LANCAMENTO.has(i.kind));
  const perguntaSolta =
    !opts.soCerebro && !opts.anexo && !opts.intents && !extratoColado && perguntaDoPassado(fold(text)) && (lancou(pre) || pre.every((i) => i.kind === "desconhecido") || (pre.length === 1 && pre[0].kind === "consulta" && nomeComDuvida(pre[0].filtro)));
  if (perguntaSolta && ai.ligado && ai.key) {
    const mes = monthKeyOf(today);
    const usadas = doc.perguntasLivres?.mes === mes ? doc.perguntasLivres.n : 0;
    if (!admin && usadas >= PERGUNTAS_POR_MES) {
      const reply = `Você já fez ${PERGUNTAS_POR_MES} perguntas livres neste mês. Elas voltam em ${formatDay(monthFirst(addMonths(mes, 1)))}.\nAs mais diretas seguem sem limite, por exemplo: *quanto gastei com mercado desde outubro?* ou *quantas vezes pedi iFood esse mês?*`;
      await registrar(reply);
      return { reply, changed: false, headline: "", intents: [], claude: false };
    }
    try {
      const r = await comReserva({ today, model: ai.model, pessoa: quemUsa, usd: estimarPergunta(ai.model) }, () => aiPergunta(semSegredos(text), { today, categorias: todasCategorias(doc.categoriasProprias) }, { apiKey: ai.key as string, model: ai.model }));
      await claudeRespondeu();
      if (r.plano) {
        intents = [{ kind: "livre", plano: r.plano }];
        viaClaude = true;
        await mutate((d) => {
          const n = d.perguntasLivres?.mes === mes ? d.perguntasLivres.n : 0;
          d.perguntasLivres = { mes, n: n + 1 };
        }).catch(() => {});
      }
    } catch (e: any) {
      falha = await falhou(e, "claude: pergunta livre (usei o leitor próprio)");
      // sem vaga no modelo principal, segue: a leitura de sempre ainda tenta o modelo leve
      if (falha) intents ??= pre;
    }
  }
  // Extrato colado em texto: o Claude (ou o leitor próprio) agrupa; o que se repete todo mês vira cadastro
  let gruposExtrato: GrupoExtrato[] | null = null;
  let lancsExtrato: LancamentoExtrato[] = [];
  /** o que cada mês do extrato mostrou, por categoria (para o retrato); null = tira dos grupos do leitor próprio */
  let resumoExtrato: ParcelaRetrato[] | null = null;
  /** de qual banco é o extrato (os gastos lançados por ele guardam o banco) */
  let bancoExtrato: string | null = null;
  /** as faturas do cartão que vieram no arquivo (as compras delas são do cartão, não da conta) */
  let faturasLidas: FaturaDoClaude[] = [];
  /** o saldo da conta no fim do extrato (o começo pergunta se é esse mesmo) */
  let saldoLido: { valor: number; data: string } | null = null;
  /** os lançamentos de cada mês do arquivo, para guardar os meses de antes do app */
  let lidosExtrato: ExtratoMontado["lidos"] = [];
  /** os valores das linhas do extrato que ficaram de fora: a pessoa sabe quantas foram e quanto somam */
  const foraDoExtrato = [...(opts.extratoArquivo?.lido.fora ?? [])];
  let mesesLidosAgora: string[] | null = null;
  /** as páginas do PDF que não deu para ler */
  let faltaram: string[] = [];
  const usarExtrato = (e: ExtratoMontado) => {
    gruposExtrato = e.grupos;
    lancsExtrato = e.lancamentos;
    resumoExtrato = e.resumo;
    bancoExtrato = e.banco ? nomeBanco(e.banco) : null;
    saldoLido = e.saldo;
    lidosExtrato = e.lidos;
    mesesLidosAgora = e.meses;
    foraDoExtrato.push(...(e.fora ?? []));
  };
  let pdfComSenha = false;
  /** o que já estava cadastrado quando o extrato foi conferido (outro arquivo pode cadastrar no meio) */
  let conhecidosAntes: Set<string> | null = null;
  if (opts.releitura && doc.extrato) {
    // "só tenho esse extrato": com um mês só, o que o nome já diz que é de todo mês (salário, aluguel) entra na lista
    gruposExtrato = doc.extrato.grupos;
    intents = [];
  }
  // o arquivo do banco: os valores são os dele; o Claude (ou o leitor próprio) só diz quem é cada nome
  let textoDoExtrato = text;
  // como a pessoa contou que recebe ("a comissão cai dia 20, no banco vem como Loja Azul"): quem lê o extrato usa
  const rendaDita = opts.anexo || opts.extratoArquivo || pareceExtrato(text) ? fontesParaLeitura(doc.fontes, doc.sobre) : "";
  if (opts.extratoArquivo && !intents) {
    const { lido, texto } = opts.extratoArquivo;
    let nomes = new Map<string, NomeLido>();
    let cartao = false;
    let doArquivo: PedacoLido | null = null;
    const categoriaDele = (n: string) => { const c = categorizarCom(n, doc.regrasCategoria); return c === "Outros" ? undefined : c; };
    if (ai.ligado && ai.key) {
      try {
        const inicio = Date.now();
        const pessoa = await nomeDeQuemUsa().catch(() => undefined);
        const apiKey = ai.key;
        const r = await comReserva({ today, model: ai.model, pessoa: quemUsa, documento: true, usd: estimarDocumento({ nomes: new Set(lido.linhas.map((l) => l.descricao)).size }) }, async () => {
          const n = await aiNomes(lido.linhas, today, { apiKey, pessoa, ...(rendaDita ? { renda: rendaDita } : {}) });
          // muitos meses: o revisor olha o que é cada nome vendo tudo junto (os valores são os do arquivo)
          const v = n.cartao ? null : await aiRevisarArquivo(pedacoDoArquivo(lido, n.nomes, categoriaDele), today, { apiKey, pessoa, inicio, ...(rendaDita ? { renda: rendaDita } : {}) });
          return { ...n, v, costUsd: n.costUsd + (v?.costUsd ?? 0), ...(v ? { registro: v.registro } : {}) };
        });
        nomes = r.nomes;
        cartao = r.cartao;
        viaClaude = true;
        if (r.v) doArquivo = r.v.p;
        await claudeRespondeu();
      } catch (e: any) {
        falha = await falhou(e, "claude: nomes do extrato (usei o leitor próprio)");
      }
    }
    // era a fatura do cartão com cara de extrato: segue pelo leitor de texto, que sabe separar
    if (cartao) textoDoExtrato = texto;
    else {
      usarExtrato(montarExtrato([doArquivo ?? pedacoDoArquivo(lido, nomes, categoriaDele)], today));
      bancoExtrato ??= bancoDoTexto(texto);
      intents = [];
    }
  }
  if (!opts.anexo && !intents && pareceExtrato(textoDoExtrato)) {
    if (ai.ligado && ai.key) {
      try {
        const comoLer = { apiKey: ai.key, pessoa: await nomeDeQuemUsa().catch(() => undefined), ...(rendaDita ? { renda: rendaDita } : {}) };
        const r = await comReserva({ today, model: ai.model, pessoa: quemUsa, documento: true, usd: estimarDocumento({ letras: textoDoExtrato.length }) }, () => aiExtrato(textoDoExtrato, today, comoLer));
        usarExtrato(r);
        faturasLidas = r.faturas;
        viaClaude = true;
        await claudeRespondeu();
      } catch (e: any) {
        falha = await falhou(e, "claude: extrato (usei o leitor próprio)");
      }
    }
    if (!gruposExtrato) {
      const lido = lerExtratoCompleto(textoDoExtrato, today);
      gruposExtrato = lido.grupos;
      lancsExtrato = lido.lancamentos;
      saldoLido = lido.saldo;
      // os meses que o texto traz também ficam guardados, com a categoria que o nome diz
      const montado = montarExtrato([pedacoDosGrupos(lido.grupos, lido.saldo, (n) => { const c = categorizarCom(n, doc.regrasCategoria); return c === "Outros" ? undefined : c; })], today);
      lidosExtrato = montado.lidos;
      foraDoExtrato.push(...(montado.fora ?? []));
    }
    bancoExtrato ??= bancoDoTexto(textoDoExtrato);
    intents = [];
    rotulo = opts.rotulo ?? `Extrato colado (${text.split(/\n/).filter((l) => l.trim()).length} linhas)`;
  }
  // quem pensa: o modelo da configuração; se ele falhar (ocupado, demorou, recusou), o leve responde no lugar dele, para
  // a pessoa nunca ficar sem resposta. Passou do teto do mês, é direto o leve. Foto e PDF têm a reserva deles (ai.ts)
  // comprida demais para uma conversa: a lista de gastos o app lê inteira, linha por linha; do resto, o Claude lê o começo
  const comprida = !opts.anexo && !extratoColado && !opts.semPergunta && text.length > LETRAS_DA_CONVERSA;
  // senha, CPF, cartão e chave Pix não saem do app nem ficam escritos na conversa
  const semSegredo = semSegredos(text);
  const corte = comprida ? soOComeco(semSegredo) : null;
  const paraLer = corte?.lido ?? semSegredo;
  if (paraLer !== text && !extratoColado) rotulo = semSegredos(rotulo ?? text);
  const cerebros = !ai.ligado || !ai.key || opts.semCerebro || (comprida && listaDeGastos(text, pre)) ? [] : opts.anexo || ai.leve ? [ai.model] : [...new Set([ai.model, MODELO_LEVE])];
  const agoraDela = opts.agora ?? new Date();
  const falas = opts.anexo || !cerebros.length ? [] : conversaRecente(doc.conversa, agoraDela);
  const espera = opts.anexo || !cerebros.length ? null : oQueEspera(doc, today, agoraDela);
  // mudar o que ela já tem, por um plano que o app confere: por enquanto só no modo teste, e para os outros o pedido é o de sempre
  const itens = noModoTeste() && !opts.anexo && cerebros.length ? itensDoPlano(doc, c0, today) : null;
  const gastos = itens ? gastosDaLista(doc, today, paraLer, falas.filter((x) => x.de === "ela").map((x) => x.texto)) : null;
  const dividas = itens ? dividasDela(doc, today) : [];
  const quadro = opts.anexo || intents || !cerebros.length ? "" : quadroDaPessoa(doc, ds0, c0, today, Boolean(itens));
  let doCerebro: Intent[] | null = null;
  for (const [vez, model] of cerebros.entries()) {
    if (intents || doCerebro) break;
    try {
      const contexto: AiContext = {
        today,
        hora: opts.hora ?? hourIn(agoraDela),
        contasEmAberto: [...cur0.recorrentes.filter((r) => !r.pago).map((r) => r.recurring.conta), ...cur0.avulsas.filter((b) => !b.pago).map((b) => b.conta)],
        ganhos: cur0.incomes.map((i) => i.descricao),
        clt,
        anotados: anotadosParaIa(c0, cur0, doc, today, gastos?.vao.map((g) => g.id)),
        categorias: todasCategorias(doc.categoriasProprias),
        ...(opts.anexo ? {} : { quadro, conversa: falas, ...(espera?.texto ? { esperando: espera.texto, contextos: espera.contextos } : {}), ...(itens ? { itens } : {}), ...(gastos ? { gastos } : {}), ...(dividas.length ? { dividas } : {}) }),
        agenda: proximosCompromissos(doc, today, 120).slice(0, 20).map((x) => `${x.titulo} (${x.data.slice(8, 10)}/${x.data.slice(5, 7)}${x.hora ? ` ${x.hora}` : ""})`),
      };
      const comoLer = { apiKey: ai.key as string, model, anexo: opts.anexo, ...(vez ? { rapido: true } : {}), ...(opts.anexo ? { pessoa: await nomeDeQuemUsa().catch(() => undefined), ...(rendaDita ? { renda: rendaDita } : {}) } : {}) };
      const usd = opts.anexo ? estimarDocumento({ anexo: opts.anexo }) : estimarMensagem(model, paraLer, contexto);
      const r = await comReserva(
        { today, model, pessoa: quemUsa, documento: Boolean(opts.anexo), usd },
        () => aiParse(paraLer, contexto, { ...comoLer, reservado: usd, ...(opts.anexo ? {} : { diaNovo: (nome: string, dia: number, mes?: string) => (DE_TODO_MES.test(fold(text)) ? null : comDiaNovo(nome, dia, doc.incomes, today, mes ?? mesDoDia(text, dia, today))) }) }),
      );
      if (vez || ai.leve) ouvir({ semCerebro: true });
      r.intents = comOCredito(r.intents, pre, doc, text);
      const voltou = gastos && opts.veio && !r.plano?.mudancas.length && !r.comando ? estornoSemValor(r.intents, gastos.vao, paraLer) : null;
      if (voltou) { doCerebro = [{ kind: "conversa", texto: voltou.texto, espera: voltou }]; opts.veio!.comando = undefined; opts.veio!.fala = undefined; await claudeRespondeu(); continue; }
      // ("não, foram 250", logo depois do pagamento: ele é trocado. O gasto comum também, se foi lido como outro gasto, ou se ninguém entendeu)
      const corrige = itens && opts.veio ? corrigeOUltimo(doc, paraLer, today, agoraDela) : null;
      if (corrige && (corrige.daDivida || (!r.plano?.mudancas.length && !r.volta && r.intents.every((i) => i.kind === "gasto" || i.kind === "desconhecido" || i.kind === "conversa") && (r.intents.length || !r.comando)))) { doCerebro = [{ kind: "mudancas", pedido: corrige.pedido }]; opts.veio!.comando = undefined; opts.veio!.fala = undefined; await claudeRespondeu(); continue; }
      // (o que ela já gastou segue o caminho dele: as conferências daqui para baixo são das contas e do que ela recebe)
      const dosGastos = gastos && opts.veio && r.plano ? separarGastos(r.plano, r.intents, gastos.vao, paraLer) : null, doGasto = dosGastos?.linhas ?? [], tinhaPlano = Boolean(r.plano);
      if (dosGastos) { r.plano = dosGastos.plano; r.intents = dosGastos.acoes; }
      // (o que ela deve também: a parcela que está nas contas é uma conta, e o resto é da dívida)
      if (itens && opts.veio && r.plano && dividas.length) { const x = separarDividas(r.plano, r.intents, r.comando, dividas, itens, paraLer, today); r.plano = x.plano; r.intents = x.acoes; r.comando = x.comando; doGasto.push(...x.linhas); }
      const soGastos = tinhaPlano && !r.plano;
      // ("ele pagou", com "O valor está certo?" no ar: é da mesma coisa, e o que estava na pergunta vai junto)
      const daAberta = itens && opts.veio && !r.plano?.mudancas.length && !doGasto.length ? feitoDaAberta([...r.intents, ...(r.comando ? parseMessage(r.comando, today) : [])], r.comando ? "" : paraLer, doc, itens, today) : null;
      if (daAberta) { r.plano = daAberta; r.intents = r.intents.filter((i) => i.kind === "retorno"); r.comando = undefined; r.fala = undefined; }
      // ("ainda não paguei a luz", lido como paga: a ação sai, e o plano pergunta. O contrário do que ela disse nunca é gravado)
      const frases = itens && opts.veio ? (r.comando ?? "").split("; ").filter(Boolean).map((x) => ({ x, l: parseMessage(x, today) })) : [], contra = itens && opts.veio ? contraAFrase(r.intents, r.plano, paraLer, itens) : null, dasFrases = contra ? frases.map((y) => ({ ...y, c: contraAFrase(y.l, r.plano, paraLer, itens!) })) : [];
      if (contra && [contra, ...dasFrases.map((y) => y.c)].some((c) => c.linhas.length || c.tira.length || c.diz.length || c.acoes.length < (c === contra ? r.intents.length : dasFrases.find((y) => y.c === c)!.l.length))) {
        const linhas = [...contra.linhas, ...dasFrases.flatMap((y) => y.c.linhas)].filter((m, k, l) => l.findIndex((o) => o.faz === m.faz && o.campo === m.campo && o.itens[0] === m.itens[0]) === k), diz = [...new Set([...contra.diz, ...dasFrases.flatMap((y) => y.c.diz)])];
        r.comando = dasFrases.filter((y) => y.c.acoes.length === y.l.length).map((y) => y.x).join("; ") || undefined;
        r.intents = [...contra.acoes, ...(diz.length ? [{ kind: "conversa" as const, texto: diz.join(" ") }] : [])]; r.fala = undefined;
        if (r.plano || linhas.length) r.plano = { naoDeu: r.plano?.naoDeu ?? "", mudancas: [...(r.plano?.mudancas ?? []).filter((m) => !contra.tira.includes(m)), ...linhas] };
      }
      // ("foram 150", com 200 já anotados e a pergunta no ar: é no lugar, e não mais 150)
      const troca = itens && opts.veio ? trocaDaParte(paraLer, { acoes: r.intents, plano: r.plano }, doc, itens, agoraDela) : null, volta = itens && opts.veio && !troca ? comAPergunta(paraLer, r.plano, doc, itens, agoraDela) : null, doPlano = troca?.plano ?? volta?.plano ?? r.plano ?? (soGastos ? { mudancas: [], naoDeu: "" as const } : undefined);
      if (doPlano && itens && opts.veio) {
        // "confundi, 22 é o imposto. O aluguel tava certo": o que estava no ar volta primeiro, e o plano é lido com a conta já como era
        const base = r.volta ? structuredClone(doc) : doc; if (r.volta) voltarAntes(base, r.volta, text);
        const deles = r.volta ? itensDoPlano(base, computeAll(datasetOf(base), today), today) : itens;
        const { plano: lido, antes, depois, comando } = juntarAoPlano({ acoes: troca?.acoes ?? r.intents, comando: r.comando, sobrou: r.sobrou, dela: doc, agora: agoraDela }, doPlano, deles, paraLer, today), { plano, parte = {} } = comAsPartes(lido, deles, { texto: paraLer, parte: { ...parteDaConversa(paraLer, lido, base, deles, agoraDela), ...volta?.parte, ...troca?.extra.parte, ...Object.fromEntries(Object.entries(opts.jaDisse ?? {}).filter(([c]) => deles.some((i) => i.codigo === c && temParte(i)))) } }), leve = Boolean(vez) || ai.leve;
        const pedido = { ...pedidoComGastos(plano, doGasto, deles, gastos?.vao ?? [], paraLer, falas.filter((x) => x.de === "ela").map((x) => x.texto), r.volta ? dividasDela(base, today) : dividas), ...troca?.extra, ...(Object.keys(parte).length ? { parte } : {}), ...(leve ? { leve: true as const } : {}), ...(r.volta || comando || [...antes, ...depois].some((i) => i.kind !== "retorno" && i.kind !== "conversa") ? { comOutras: true as const } : {}) };
        doCerebro = [...(r.volta ? [{ kind: "desfazer" as const, volta: r.volta, comoEra: text }] : []), ...antes, ...(plano.mudancas.length || plano.naoDeu || doGasto.length ? [{ kind: "mudancas" as const, pedido }] : []), ...depois];
        // o pagamento que não é do plano segue a regra de sempre: a parte que ela disse, e uma semana de cada vez na conta de toda semana
        doCerebro = quantasSemanas(doMesQueVirou(soUmaParte(doCerebro, text), text, doc, today, agoraDela), text, doc, agoraDela);
        if (doGasto.length) doCerebro = segurar(base, doCerebro, today);
        opts.veio.comando = comando;
        opts.veio.fala = r.fala;
        await claudeRespondeu();
        continue;
      }
      intents = estornoComoEntrada(r.intents, pre);
      // "1.500 em 5x de 300" lido como 5 vezes de 1.500: vale a frase dela
      if (!opts.anexo) intents = conferirParcelas(intents, numerosDaPergunta(text));
      if (!opts.anexo) intents = doMesPedido(intents, text, today);
      if (!opts.anexo && text.length < 1500) intents = semInventar(intents, text, { quadro, conversa: conversaParaConferir(falas) });
      const comAviso = (fala?: string) => [fala, corte?.aviso].filter(Boolean).join("\n\n") || undefined;
      if (opts.veio) { opts.veio.comando = r.comando; opts.veio.fala = comAviso(r.fala); opts.veio.reserva = r.reserva && comAviso(r.reserva); }
      // "a luz vai dar 200 sexta", "o João vai me devolver 100": ainda não aconteceu, mesmo que tenha vindo como gasto ou ganho
      if (!opts.anexo) intents = tirouParaPagar(intents, pre) ?? intents;
      const ainda = opts.anexo ? null : aindaVai(intents, text, pre, r.comando, today, cur0.recorrentes.map((x) => x.recurring.conta));
      if (ainda) { intents = ainda.intents; if (opts.veio) { opts.veio.comando = ainda.comando; opts.veio.fala = undefined; } }
      // "paguei 200 a mais no empréstimo", lido como "pagar a conta": a parcela do mês mudava de valor ou sumia. O que é a mais
      // desce só da dívida, e a parcela fica como está
      const pagou = !opts.anexo && opts.veio && doc.dividas?.length ? pagouDaDivida(text, doc.dividas.map((x) => x.nome), today) : null, extra = pagou?.aMais ? pagou : null;
      const igual = (a: number, b: number) => Math.abs(a - b) < 0.005, daMesma = (i: Intent, frase: string) => { const ps = fold(frase).split(" "); return "descricao" in i && fold(i.descricao ?? "").split(" ").some((x) => x.length > 3 && ps.includes(x)); };
      if (extra && opts.veio) {
        const iguais = intents.filter((i) => (i.kind === "gasto" || i.kind === "pagar") && i.valor != null && igual(i.valor, extra.valor));
        const ela = iguais.find((i) => daMesma(i, extra.frase)) ?? iguais[0], temParcela = /\bparcela\b/.test(fold(text));
        intents = intents.filter((i) => i !== ela && i.kind !== "conversa" && i.kind !== "desconhecido" && (temParcela || i.kind !== "pagar" || i.valor != null || !daMesma(i, extra.frase)));
        opts.veio.comando = [...(opts.veio.comando ?? "").split("; ").filter((x) => x && (temParcela || !/^(?:paguei|quitei)\b.*\b(?:parcela|divida)\b/.test(fold(x)))), extra.frase].join("; ");
        opts.veio.fala = undefined;
      }
      // "paguei 500 do empréstimo dia 20", lido como conta ou gasto, sem a parcela nas contas do mês: é a dívida que desce, e não um
      // gasto solto
      const dela = (i: Intent) => ((i.kind === "gasto" && !i.noCartao && !i.parcelas) || (i.kind === "pagar" && !(i.valor != null && dividaNoCredito(text, doc, today)))) && i.valor != null
        ? dividaSemConta(doc, i.descricao ?? "", cur0.key) ?? (pagou && igual(pagou.valor, i.valor) && daMesma(i, pagou.frase) ? dividaSemConta(doc, pagou.nome, cur0.key) : null) : null;
      const abates = !opts.anexo && opts.veio && doc.dividas?.length && intents.length < LISTA_GRANDE ? intents.flatMap((i) => { const nome = dela(i); return nome && "valor" in i ? [{ i, valor: i.valor as number, nome }] : []; }) : [];
      if (abates.length && opts.veio) {
        const ditas = (opts.veio.comando ?? "").split("; ").filter(Boolean), jaDita = (v: number) => ditas.some((x) => /\bdivida\b/.test(fold(x)) && valoresDaFrase(x).some((y) => igual(y, v)));
        intents = intents.filter((i) => !abates.some((x) => x.i === i) && i.kind !== "conversa" && i.kind !== "desconhecido");
        opts.veio.comando = [...ditas, ...abates.filter((x) => !jaDita(x.valor)).map((x) => `paguei ${emReais(x.valor)} da dívida do ${x.nome}`)].join("; ");
        opts.veio.fala = undefined;
      }
      // "esquece a comissão", lido como "apagar": quem trata é o app, que pergunta antes. Lido assim, saía até a que já caiu
      const pede = opts.anexo ? null : lerSobreMim(text), nomesDosGanhos = [...doc.incomes.filter((x) => !x.auto).map((x) => x.descricao), ...(doc.fontes ?? []).map((x) => x.nome)];
      const ganhoFora = (i: Intent) => i.kind === "apagar" && (i.mes == null || i.mes === cur0.key) && (i.alvo == null || i.alvo === "ganho") && nomesDosGanhos.some((x) => mesmoAssunto(x, i.descricao || (pede?.tipo === "esquecer" && pede.o) || ""));
      if (!opts.anexo && opts.veio && intents.some(ganhoFora)) {
        const sobram = intents.filter((i) => !ganhoFora(i) && i.kind !== "conversa" && i.kind !== "desconhecido");
        const esquece = (sobram.length ? text.split(/[,;]\s+|\n+|\s+e\s+/) : [text]).find((x) => { const s = lerSobreMim(x); return s?.tipo === "esquecer" && s.o; });
        if (esquece) {
          intents = sobram;
          opts.veio.comando = [...(opts.veio.comando ?? "").split("; ").filter((x) => x && !/^(?:esquec|apag)/i.test(x)), esquece.trim()].join("; ");
          opts.veio.fala = undefined;
        }
      }
      // "sim, menos o uber", lido só como "sim": o uber não entra. Sem saber qual é, nada é gravado e a lista continua
      const lido = opts.veio?.comando ?? "", menos = pend?.intents.length && /(?:^|; )sim$/i.test(lido) && !/(?:^|; )(?:tira )?o \d{1,2}(?: (?:é|e|eh|foi|são|sao) |$|;)/i.test(lido) ? simMenos(fold(text).replace(/\s+/g, " ").trim(), pend.intents) : null;
      if (menos && opts.veio) {
        opts.veio.comando = !menos.tirar.length ? undefined : menos.tirar.length < pend!.intents.length ? lido.replace(/sim$/i, `sim, menos ${menos.tirar.map((n) => `o ${n}`).join(" e ")}`) : "cancela";
        if (!menos.tirar.length) { intents = [{ kind: "conversa", texto: "Ainda não gravei nada. O que eu tiro da lista? Pode mandar o número, por exemplo: *tira o 2*." }]; opts.veio.fala = undefined; }
      }
      if (!opts.anexo) intents = comContaDoAno(intents, pre);
      if (opts.veio && pre.some((i) => i.kind === "contaFixa" && i.anual)) opts.veio.fala = undefined;
      if (r.volta) intents = [{ kind: "desfazer", volta: r.volta, comoEra: text }, ...intents];
      viaClaude = true;
      await claudeRespondeu();
      faturasLidas = r.faturas ?? [];
      if (faturasLidas.length) rotulo = opts.anexo?.mime.includes("pdf") ? "Fatura do cartão em PDF" : "Print da fatura do cartão";
      if (r.extrato && (r.extrato.grupos.length || r.extrato.lancamentos.length || r.extrato.lidos.some((l) => l.lancs.length) || !r.faturas?.length)) {
        usarExtrato(r.extrato);
        faltaram = r.faltaram ?? [];
        rotulo = opts.anexo?.mime.includes("pdf") ? "Extrato em PDF" : "Print do extrato";
      }
    } catch (e: any) {
      if (e instanceof SemVaga) {
        // não coube no teto: o modelo leve ainda pode caber; senão, a leitura do app. Foto e PDF esperam a vez
        if (!opts.anexo) continue;
        if (e.motivo !== "ocupado") return semLeitura(e.motivo);
        falha = "ocupado";
        break;
      }
      // PDF com senha: não é falha do Claude, é o arquivo
      pdfComSenha = temSenha(e) || Boolean(e?.status === 400 && opts.anexo?.mime.includes("pdf") && Buffer.from(opts.anexo.base64, "base64").includes("/Encrypt"));
      const tipo = tipoDaFalha(e);
      // o outro ainda pode responder (a não ser que o problema seja a chave ou o crédito, que é o mesmo para os dois)
      if (vez < cerebros.length - 1 && tipo !== "chave" && tipo !== "credito") { console.warn(`claude: mensagem (${tipo}): o modelo leve responde`); continue; }
      if (!pdfComSenha) falha = await anotarFalhaClaude(e, opts.anexo ? "claude: foto ou arquivo" : "claude: mensagem (usei o leitor próprio)");
      break;
    }
  }
  // o plano vai direto para quem confere e grava: as regras que leem o texto não mexem nele
  if (doCerebro) {
    const { veio, ...resto } = opts, r = await responder(text, { ...resto, soCerebro: undefined, rotulo: rotulo ?? paraLer, intents: doCerebro });
    // a frase de gente só vai com o que foi feito: antes de "Posso mudar?" ou de "Não mudei nada", ela confunde
    // (a oferta de "todo mês", ou de "só em dezembro", não é pergunta: já foi feito)
    const nao = doCerebro.find((i) => i.kind === "mudancas"), perto = !r.gravou && nao ? coisaPerto(veio?.fala, nao.pedido) : null;
    if (veio && (!r.gravou || r.botoes?.some((b) => !b.texto.startsWith(TODO_MES) && (r.botoes!.length > 1 || !/^só em /.test(b.texto))))) veio.fala = undefined;
    const fala = veio?.fala;
    return { ...(perto ? await mexerNaResposta(r, (t) => comOQueNaoDa(t, perto, nao!.pedido)) : fala && nao ? await mexerNaResposta(r, (t) => semORepetido(t, fala)) : r), claude: true };
  }
  if (cerebros.length && !intents) ouvir({ semCerebro: true });
  // o mesmo ganho, no mesmo valor, lido como novo em janeiro: junto da frase que muda a data, ou no lugar dela, contava duas vezes
  if (viaClaude && intents && opts.veio && !opts.anexo) {
    const frase = (opts.veio.comando ?? "").split("; ").find((x) => / passam? para /.test(fold(x))), a = lerAdiamento(frase ?? text, today), q = a && quemAdia(a, doc, c0, cur0, today, frase && text);
    // não deu para mudar: "passei tudo para janeiro" não sai junto
    if (frase && q && "texto" in q) opts.veio.fala = undefined;
    const dele = q && "ids" in q ? c0.months.flatMap((m) => m.incomes.filter((g) => q.ids.includes(g.id))) : [];
    // ("ainda recebo mais uma aula de 300" é outra, e não a mesma)
    const aMais = [...fold(numerosFalados(text)).matchAll(/\b(?:mais (?:uma?|\d[\d.,]*)|outr[oa])((?: [^ ,;:.!]+){1,4})/g)].map((x) => x[1]);
    const dobra = (i: Intent) => i.kind === "ganhoFixo" && !aMais.some((x) => bestMatch(i.descricao, [x], (y) => y) || valoresDaFrase(x).includes(i.valor)) && i.parcelas === 1 && !i.vem && i.aPartirDe === a?.mes && (!frase || i.dia === a?.dia) && dele.some((g) => bestMatch(i.descricao, [g], (x) => semOMes(x.descricao)) && [g.falta, g.ganho].some((v) => Math.abs(v - i.valor) < 0.005));
    if (intents.some(dobra)) {
      intents = intents.filter((i) => !dobra(i));
      if (!frase) { intents.unshift(q as Intent); opts.veio.fala = undefined; }
    }
    // só conversou, sem fazer nada nem perguntar ("Certo, conto em janeiro"): a data muda de verdade, e quem responde é o app
    if (q && !a!.oQue && !opts.veio.comando && intents.length && intents.every((i) => i.kind === "conversa" && !i.texto.includes("?"))) {
      intents = ["ids" in q ? q : { kind: "conversa", texto: q.texto }];
      opts.veio.fala = undefined;
    }
  }
  // "deixa como tava", depois de mudar duas vezes a mesma coisa: volta ao que era antes das duas (só onde existe o plano). Sem ninguém para
  // ler, vale a frase dela
  const queria = noModoTeste() && !opts.anexo && !doc.listaPendente ? [text, rotulo ?? "", ...(intents ?? []).flatMap((i) => (i.kind === "desconhecido" ? [i.texto] : []))].find(pedeComoEra) : undefined, oLido = queria ? intents ?? (cerebros.length ? null : pre) : null;
  if (oLido?.length && !viaClaude && oLido.every((i) => i.kind === "desconhecido")) intents = [{ kind: "desfazer", comoEra: queria }];
  else if (oLido?.some((i) => i.kind === "desfazer")) intents = oLido.map((i) => (i.kind === "desfazer" && !i.apagar && !i.volta ? { ...i, comoEra: queria } : i));
  // ninguém respondeu, ou quem respondeu não entendeu nem perguntou: a leitura do app assume
  const naoLeu = !intents || (viaClaude && !opts.veio?.comando && intents.length > 0 && intents.every((i) => i.kind === "desconhecido" && i.texto === paraLer));
  if (opts.soCerebro && naoLeu) return { reply: "", changed: false, headline: "", intents: [], claude: false, semCerebro: true };
  // uma ação e uma frase juntas: a mesma coisa entra uma vez só, e o que estava em aberto se resolve antes
  // "errado, paguei 500 da tia no cartão", depois do pix, e quem leu anotou outro pagamento (ou só conversou): é o mesmo, e só a forma muda
  const repetiu = viaClaude && intents && opts.veio && !opts.anexo ? repetiuComOutraForma(text, doc, listaCartoes(doc.settings).map((x) => x.nome)) : null;
  if (repetiu && intents!.filter((i) => i.kind === "pagar" || i.kind === "gasto").length <= 1 && intents!.every((i) => i.kind === "pagar" || i.kind === "gasto" || i.kind === "desconhecido" || (i.kind === "conversa" && !/\?[\s*_.]*$/.test(i.texto))) && (opts.veio!.comando ?? "").split("; ").every((x) => !x || /^(?:paguei|passei|gastei|foi) /i.test(x))) {
    opts.veio!.comando = opts.veio!.fala = undefined;
    return runTextJunto(repetiu.frase, { ...opts, veio: undefined, soCerebro: undefined, semCerebro: "comando", rotulo: opts.rotulo ?? text, repetiu });
  }
  if (viaClaude && opts.veio?.comando && opts.veio.juntar && intents?.length) intents = await opts.veio.juntar(intents);
  // só o que o app faz sozinho: quem pediu a leitura manda fazer
  if (viaClaude && opts.veio?.comando && !intents?.length) return { reply: "", changed: false, headline: "", intents: [], claude: true };
  if (opts.soCerebro && pend?.intents.length && intents && !(opts.veio?.primeiro && DA_LISTA.test(fold(opts.veio.comando ?? "")))) {
    const valendo = Date.now() - Date.parse(pend.em) < 86400000;
    const soFalou = intents.every((i) => SO_PERGUNTA.has(i.kind) || ["conversa", "retorno", "fontes", "separar", "jeito", "desconhecido"].includes(i.kind) || (i.kind === "contaStatus" && i.tipo === "pergunta"));
    if (valendo) notaDaLista = soFalou ? aListaEspera(pend.intents.length) : aListaSaiu(pend.intents.length);
    if (!valendo || !soFalou) await mutate((d) => { d.listaPendente = undefined; });
  }
  // "tô de olho num videogame, 3.500": quem lê entendeu a compra; a conta (à vista, em quantas vezes, em que dia) é do
  // coordenador, com o que entra e o que sai de cada data
  const compra = viaClaude && !opts.anexo ? intents?.find((i) => i.kind === "possoGastar") : undefined;
  const alem = (intents ?? []).filter((i) => i !== compra);
  if (compra && alem.every((i) => (i.kind === "fontes" && !i.fontes.length) || i.kind === "retorno")) {
    const g = compra;
    // o valor pode ser o da parcela ("moto por 400 em 36 vezes"): quem sabe é a frase dela
    const mensal = porMesDito(fold(text));
    const vezesDitas = mensal?.vezes ?? (Number(fold(text).match(/\b(?:em|de)\s+(\d{1,2})\s*(?:x\b|vezes|parcelas)/)?.[1] ?? 0) || null);
    const { responderCoordenador } = await import("./coordenadorConversa");
    const { guardarNaConversa } = await import("./consultorConversa");
    const coord = await responderCoordenador(text, today, { tipo: "comprar", preco: mensal?.valor ?? g.valor, descricao: (g.descricao ?? "").slice(0, 40), vezes: vezesDitas, ...(mensal ? { mensal: true as const } : {}) }).catch(() => null);
    if (coord) {
      // o que mais ela contou na mesma mensagem ("tenho dois filhos", "vou decidir até segunda") também fica guardado
      if (alem.length) {
        const linhas = await mutate((d) => {
          const ds = datasetOf(d), c = computeAll(ds, today), cur = c.overview.atual ?? c.months[c.months.length - 1];
          const rs = alem.map((i) => execute(i, d, c, cur, opts.source, today, clt)).filter((r): r is Step => typeof r !== "string");
          ops.log(d, opts.source, "Guardou o que você contou", rs.flatMap((r) => r.undo));
          return rs.map((r) => r.line).filter(Boolean);
        }).catch(() => []);
        if (linhas.length) coord.reply = `${coord.reply}\n\n${linhas.join("\n")}`;
      }
      await guardarNaConversa(rotulo ?? text, coord, opts.source);
      return { reply: coord.reply, changed: false, headline: "", intents: intents ?? [], claude: true, ...(coord.cartao ? { coordenador: { cartao: coord.cartao, legenda: coord.legenda } } : {}), ...(coord.cartoes.botoes?.length ? { botoes: coord.cartoes.botoes } : {}) };
    }
  }
  // a fatura do cartão: cadastra o cartão (se ainda não está aqui), põe as compras na fatura do mês e pergunta se é ele
  let daFatura: RespostaFatura | null = null;
  if (faturasLidas.length) {
    const lidas = faturasLidas;
    daFatura = await mutate((d) => {
      const r = aplicarFaturas(d, lidas, { source: opts.source, hoje: today });
      if (r.changed) ops.atividade(d);
      return r;
    });
    if (!gruposExtrato?.length && !lancsExtrato.length) {
      // no começo, o livre sai uma vez só, no fim das perguntas
      const depois = daFatura.changed && !guiado ? computeAll(datasetOf(await readDoc()), today) : null;
      const mesAgora = depois ? depois.overview.atual ?? depois.months[depois.months.length - 1] : null;
      const reply = [daFatura.reply, mesAgora ? livreTexto(mesAgora, today) : ""].filter(Boolean).join("\n\n");
      await registrar(reply, undefined, daFatura.botoes ? { botoes: daFatura.botoes } : undefined);
      return { reply, changed: daFatura.changed, headline: daFatura.headline, intents: [], claude: viaClaude, ...(daFatura.botoes ? { botoes: daFatura.botoes } : {}) };
    }
  }
  if (!intents && opts.anexo) {
    // a culpa não é da foto quando o Claude nem respondeu: diz o motivo certo
    const ehPdf = opts.anexo.mime.includes("pdf");
    const ESCREVA = ehPdf ? "" : "Enquanto isso, escreva o valor, por exemplo: gastei 87,40 no mercado.";
    const reply = (
      pdfComSenha
        ? "Este PDF está com senha, então não consigo abrir. Baixe o extrato ou a fatura direto no app do banco (lá costuma vir sem senha), ou abra o PDF no celular e mande um print de cada página. Não precisa me dizer a senha."
      : falha === "ocupado" || falha === "demorou"
        // o nome de quem lê por trás só interessa a quem cuida do app
        ? `Não consegui ler agora: ${admin ? TEXTO_FALHA[falha] : falha === "ocupado" ? "a leitura está sobrecarregada" : "a leitura demorou demais"}. Mande ${ehPdf ? "o arquivo" : "a foto"} de novo daqui a alguns minutos. ${ESCREVA}`
        : falha === "chave" || falha === "credito"
          ? admin
            ? `Não consegui ler: ${TEXTO_FALHA[falha]}. Veja em Gestão → O app → Claude. ${ESCREVA}`
            : `Ainda não consigo ler fotos e PDFs por aqui. ${ESCREVA}`
          : falha
            ? `Não consegui ler este arquivo agora. Mande de novo daqui a pouco. ${ESCREVA}`
            : ehPdf ? "Não consegui ler este PDF. Baixe de novo no app do banco, ou mande um print de cada página."
            : `Não consegui ler a foto. Tente outra mais nítida. ${ESCREVA}`).trim();
    await registrar(reply);
    return { reply, changed: false, headline: "", intents: [], claude: false };
  }
  // sem ninguém para escrever a resposta: o que o próprio app entendeu das fontes vale mais que o leitor de gastos
  // a explicação de como ela separa, que ninguém leu melhor: aceita um pouco mais do que na primeira leitura
  const separou = !intents && !opts.anexo && !dasFontes ? lerSeparacao(text, sabeParaSeparar(doc), true) : null;
  const seSepara = separou && perguntaSeSepara(separou, doc.regrasCategoria);
  if (seSepara) {
    // "sim" escrito vale o botão
    if (seSepara.botoes.length) await mutate((d) => { d.esperando = { nome: "Grupo", entrada: false, em: new Date().toISOString(), sim: seSepara.botoes[0].texto }; });
    await registrar(seSepara.texto, undefined, { botoes: seSepara.botoes });
    return { reply: seSepara.texto, changed: false, headline: "", intents: [], claude: false, botoes: seSepara.botoes };
  }
  if (separou && separou.tipo !== "ver") intents = [{ kind: "separar", pedido: separou }];
  if (!intents) {
    // a senha que veio junto não é valor nem descrição
    const claro = opts.anexo ? text : passeiEhPaguei(motivoCurto(semSenha(text) || text), doc);
    // "ah foi 32 e teve padaria 8", depois do "Quanto foi?": o valor que faltava e mais um gasto
    const comMais = opts.anexo ? null : respostaComMais(claro, doc, today, opts.agora ?? new Date());
    if (comMais) await mutate((d) => { delete d.esperando; });
    const contas = opts.anexo ? null : comMais ?? contasQuePago(claro) ?? ganhosQueVieram(claro);
    // "800", depois de uma pergunta de sim ou não: não responde a pergunta, e não dá para saber se saiu ou entrou
    const e = doc.esperando;
    const soNumero = Boolean(e?.sim || e?.semAnotar) && /^\s*(?:r\$ ?)?\d[\d.,]*(?: reais)?[\s.!]*$/i.test(claro) && !doc.conversa.some((x) => Date.parse(x.at) > Date.parse(e!.em) + 15_000);
    const daBaixa = opts.anexo ? null : valorDaBaixa(claro, doc, today, opts.agora ?? new Date());
    const proprio = contas ?? daBaixa ?? ((soNumero || SO_UM_VALOR_APROXIMADO.test(fold(claro))) && !opts.anexo ? [{ kind: "desconhecido" as const, texto: text }] : parseMessage(claro, today));
    // um pedaço da explicação não encaixou: só grava se o leitor de sempre achou um ganho para cada valor; senão, pergunta
    const quantos = new Set(fold(claro).replace(/\bdias? \d{1,2}\b/g, " ").match(/\d[\d.,]*/g) ?? []).size;
    intents = !fontesLidas || fontesLidas.completo ? dasFontes ?? proprio
      : proprio.length === quantos && proprio.every((i) => i.kind === "ganhoFixo") ? proprio : [{ kind: "desconhecido", texto: text }];
    // "meu sapato é 38" e "vendi 12 mil, minha comissão é 5%": o número não é o que entrou nem o que saiu
    if (!dasFontes && !esperado && !opts.anexo && intents.length && (((claro.match(/\bdia \d/gi) ?? []).length > 1 && intents.length === 1 && intents[0].kind === "gasto") || (intents.length === 1 && intents[0].kind === "pagar" && intents[0].valor == null && valoresDaFrase(claro).length > 0) || (podeNaoSerDinheiro(claro) && intents.every((i) => ["corrigir", "gasto", "contaFixa", "pagar"].includes(i.kind))) || (/%|\bpor cento\b/.test(claro) && intents.some((i) => i.kind === "contrato" || i.kind === "recebimento")) || (intents.every((i) => i.kind === "ajuda" || i.kind === "consulta") && /\b(?:nao aguento|cansei|odeio)\b/.test(fold(claro))))) intents = [{ kind: "desconhecido", texto: text }];
    // "emprestei 50 pro Bruno. quanto posso gastar hoje?": duas frases, cada uma lida inteira (parser.ts)
    const emprestou = !opts.anexo && !aviso && !dasFontes && proprio.length > 1 && proprio[0].kind === "emprestimo" ? proprio.filter((i, n) => !n || SO_PERGUNTA.has(i.kind) || (i.kind === "gasto" && categorizarCom(i.descricao, doc.regrasCategoria) !== "Outros") || (i.kind === "recebimento" && i.valor != null && !nomeEstranho(i.de))) : null;
    if (emprestou) {
      intents = emprestou;
      if (emprestou.length < proprio.length && (/\?/.test(claro) || (claro.match(/\d+/g) ?? []).length > 1)) notaDaLista = [notaDaLista, "O resto da mensagem eu não entendi. Me manda separado?"].filter(Boolean).join("\n\n");
    }
    // e uma pergunta não vira anotação
    if (aviso || (!dasFontes && !esperado && !emprestou && (ehPergunta(claro) || (contaUmaSituacao(claro) && !intents.every((i) => i.kind === "ganhoFixo" && i.vem))) && intents.some((i) => ["gasto", "contaFixa", "recebimento", "pagar", "ganhoFixo", "contrato", "emprestimo", "guardar"].includes(i.kind)))) intents = [{ kind: "desconhecido", texto: text }];
    // só anota o que está claro: "meu pai deposita 400 pra mim" não é um gasto, "almoço 28 janta 35" são dois
    // (a conta de todo ano com outro gasto na frase já vem separada: cortar de novo soltaria o "já paguei 600" dela)
    const anualEMais = intents.length > 1 && intents.some((i) => i.kind === "contaFixa" && i.anual);
    if (!dasFontes && !esperado && !contas && !emprestou && !anualEMais && !opts.anexo && !opts.aproximacao && !claro.trim().includes("\n")) intents = lerComCerteza(claro, intents, (t) => parseMessage(t, today))
      // "minha renda é assim: 3 mil do salário dia 5 e 800 de aluguel que recebo dia 12": tudo lido, com nome, valor e dia
      ?? (lidas?.completo && !lidas.sobrou ? [{ kind: "fontes" as const, fontes: lidas.fontes.flatMap(fixoEmDias) }] : [{ kind: "desconhecido" as const, texto: text }]);
    // "ce acha q da pra i no cinema": ninguém leu a gíria, e por extenso dá. Só para pergunta: por aqui nada é anotado
    if (!opts.anexo && proprio.every((i) => i.kind === "desconhecido") && intents.every((i) => i.kind === "desconhecido")) {
      const extenso = perguntaPorExtenso(claro), lida = extenso === claro.trim() ? [] : parseMessage(extenso, today);
      if (lida.length && lida.every((i) => i.kind === "consulta" || i.kind === "possoGastar" || i.kind === "pergunta")) intents = lida;
      else if (lida.length) intents = [{ kind: "desconhecido", texto: extenso }];
    }
  }
  // "comissão 900 dia 20", no dia 12: ainda vai cair (antes entrava como já recebido hoje)
  if (!viaClaude && !opts.intents && !opts.anexo && intents.length === 1 && intents[0].kind === "recebimento" && intents[0].valor && intents[0].de && !/\b(?:recebi|caiu|entrou|ganhei|veio|chegou|pag(?:ou|aram)|depositou|depositaram)\b/.test(fold(text))) {
    const n = Number(fold(text).match(/\bdia (\d{1,2})\b(?!\s*\/)/)?.[1] ?? 0);
    if (n > Number(today.slice(8, 10)) && n <= 31) intents = [{ kind: "ganhoFixo", descricao: intents[0].de, valor: intents[0].valor, dia: n, parcelas: 1 }];
  }
  // "na verdade 2.600", "vem 2.600", lido como um ganho de uma vez só com o nome do salário que ainda não caiu: é ele, e não outro
  if (!opts.intents && !opts.anexo && !gruposExtrato && !esperado) intents = comOMesDito(oMesmoGanho(semValorDoNome(intents, text, doc, today), text, doc, today, opts.agora), text, today);
  // "paguei sim", depois de "Quando pagar, mande *paguei condomínio*": é ele. Se quem leu achou a conta, ou perguntou, vale a leitura dele
  const soSim = !opts.intents && !opts.anexo && !gruposExtrato && !esperado && intents.every((i) => i.kind === "desconhecido" || (i.kind === "conversa" && !/\?[\s*_.]*$/.test(i.texto)) || ((i.kind === "pagar" || i.kind === "gasto") && semNomeDeConta(i.descricao, doc))) ? pagueiSim(text, doc, today, [...vencidasParaAvisar(c0, today), ...contasAbertasDoMes(cur0)], opts.agora) : null;
  if (soSim) {
    intents = soSim;
    if (opts.veio) opts.veio.fala = undefined;
  }
  // "paguei 500 da tia no cartão": o gasto ia para a fatura e a dívida ficava igual. Com a parcela nas contas do mês, é a conta que é paga
  const naFatura = !opts.intents && !opts.anexo && !gruposExtrato && !esperado && intents.length === 1 && (intents[0].kind === "pagar" || intents[0].kind === "gasto") && intents[0].daCompra == null ? dividaNoCredito(text, doc, today) : null;
  if (naFatura && (intents[0].kind === "pagar" || intents[0].kind === "gasto") && Math.abs(naFatura.valor - (intents[0].valor ?? 0)) < 0.005) {
    const { valor, divida } = naFatura, daFrase = pre.length === 1 ? pre[0] : null, compra = [intents[0], daFrase].map((i) => (i?.kind === "gasto" ? i : i?.kind === "pagar" ? i.noCartao : undefined)).find(Boolean);
    intents = [{ kind: "gasto", data: intents[0].data, ...compra, valor, descricao: nomeDoPagamento(divida), noCartao: true, daDivida: divida.id }];
  }
  // "o salário só vai cair dia 8": o dia vale mesmo que ninguém tenha guardado (saía só uma frase, e o dia sumia)
  const diaDito = opts.intents || opts.anexo || gruposExtrato || esperado ? null : (intents.some((i) => i.kind !== "desconhecido" && i.kind !== "conversa" && !(i.kind === "ganhoFixo" && !i.vem)) ? null : diaNovoDoGanho(text, doc.incomes, today))
    // ("vou receber o salário dia 9", e quem leu só conversou, ou foi mostrar o que falta receber)
    ?? (intents.every((i) => i.kind === "desconhecido" || i.kind === "conversa" || (i.kind === "consulta" && i.tipo === "receber")) ? diaNovoDito(text, doc, c0, cur0, today) : null);
  if (diaDito) {
    intents = [diaDito];
    if (opts.veio) opts.veio.fala = undefined;
  }
  // "não paguei a luz", "já paguei a luz", "não guardei os 100", e quem leu só conversou ("fica em aberto", "boa, menos uma!"): a
  // resposta prometia, e nada mudava. Vale o que o app leu
  const SO_FALA = ["conversa", "desconhecido"], junto = ["fontes", "retorno"];
  if (!opts.intents && !opts.anexo && !gruposExtrato && !esperado && !opts.veio?.comando && intents.some((i) => SO_FALA.includes(i.kind)) && intents.every((i) => SO_FALA.includes(i.kind) || junto.includes(i.kind))) {
    const recebeu = pre.length === 1 && pre[0].kind === "recebimento" && pre[0].valor != null && /^(?:(?:eu|ja|hoje) )*recebi (?:r\$ ?)?[\d.,]+(?: reais)? d[aeo] [a-z]+[.! ]*$/.test(fold(text).trim()) && !intents.some((i) => i.kind === "conversa" && /\?[\s*_.]*$/.test(i.texto));
    // "paguei a luz, a internet só dia 10": o dia é de uma delas, e as duas ficavam pagas
    const umaVem = pagouEVem(text, doc, today);
    const feito = umaVem ? ("intents" in umaVem ? umaVem.intents : null) : recebeu || mudaAConta(text, pre, c0, cur0, today) ? pre : guardouOuNao(text, doc, cur0.key);
    if (feito) {
      intents = [...feito, ...intents.filter((i) => junto.includes(i.kind))];
      if (opts.veio) opts.veio.fala = undefined;
    }
  }
  // "o salário ainda não caiu", "caiu nada", sem o app ter perguntado: guarda na hora, como a resposta à pergunta, e o dinheiro sai do que
  // dá por dia (projecao.ts). Quem leu já respondeu? A resposta é a dela; senão, a do app
  const doDinheiro = ["consulta", "possoGastar", "pergunta", "gasto", "pagar", "contaStatus", "guardar", "recebimento"];
  const quais = (v: MonthView | undefined, t: string, dia: string) => quaisNaoCairam(t, v?.incomes.filter((i) => !i.auto && i.falta > 0.004) ?? [], dia, outrosNomes(doc, cur0));
  // ("o salário de dezembro não caiu", dito em janeiro: é o do mês que acabou, lido como no último dia dele)
  const passado = c0.months.find((v) => v.key === addMonths(cur0.key, -1)), doPassado = passado && new RegExp(String.raw`\bd[eo] (?:${fold(monthName(passado.key)).split(" ")[0]}|m[eê]s passado)\b`, "i");
  const pelaFrase = (t: string) => (passado && doPassado?.test(t) ? quais(passado, t.replace(doPassado, `de ${monthName(passado.key).split(" ")[0].toLowerCase()}`), passado.last) : quais(cur0, t, today));
  // (com um plano, no modo teste, quem diz qual é o plano, item por item, e não a frase: naoCaiuNoPlano.ts)
  const plano = opts.intents?.find((i): i is Extract<Intent, { kind: "mudancas" }> => i.kind === "mudancas")?.pedido, naFrase = plano ? pelaFrase(plano.texto) : [];
  const dela0 = plano ? itensDela(doc, c0, today) : [], doPlano = plano && !deQualFala(plano, dela0, today) ? naoCaiuNoPlano(plano, dela0, today, naFrase.map((i) => i.id)) : null;
  const lidos: Intent[] = doPlano ? intents.flatMap((i): Intent[] => (i.kind !== "mudancas" ? [i] : doPlano.resto ? [{ ...i, pedido: doPlano.resto }] : [])) : intents;
  const dela = opts.intents || opts.anexo || gruposExtrato || esperado || diaDito || !lidos.every((i) => [...SO_FALA, ...junto, ...doDinheiro].includes(i.kind)) ? [] : pelaFrase(text);
  const deNada = (i: Intent) => i.kind === "recebimento" && i.valor == null && /^nada\b/.test(fold(i.de ?? ""));
  // ("meu salário n caiu", e quem leu achou que caiu: a frase nega, e ele não entra)
  const eDele = (x: string, i: { descricao: string }) => Boolean(bestMatch(x, [i], (y) => y.descricao)), naoCairam = doPlano ? c0.months.flatMap((v) => v.incomes.filter((i) => doPlano.ids.includes(i.id))) : dela.filter((i) => !opts.veio?.comando || !eDele(opts.veio.comando, i));
  const contraria = (x: Intent) => x.kind === "recebimento" && !deNada(x) && naoCairam.some((i) => (x.de ? eDele(x.de, i) : !plano || x.valor == null));
  if (naoCairam.length) {
    // (quanto dá para gastar, na resposta de quem leu, ainda era com esse dinheiro: aí quem responde é o app)
    const comEle = (t?: string) => /R\$\s?\d[^!?\n]*\bpor dia\b|(?:gastar|dá )[^.!?\n]*R\$/i.test(t ?? "");
    if (opts.veio && comEle(opts.veio.fala)) opts.veio.fala = undefined;
    const resto = lidos.filter((i) => i.kind !== "desconhecido" && !deNada(i) && !contraria(i) && !(i.kind === "conversa" && comEle(i.texto))), sozinha = !resto.length && !opts.veio?.comando && !plano?.comOutras;
    // (do plano, a resposta diz de quais ele falou)
    const fala = plano ? falaDoNaoCaiu(naoCairam, naFrase, plano.texto, cur0.key, doPlano?.ficam) : null, semFala = resto.some((i) => i.kind === "conversa") || opts.veio?.fala;
    intents = [{ kind: "naoCaiu", nomes: naoCairam.map((i) => i.descricao), ids: naoCairam.map((i) => i.id), diz: fala?.diz ?? (semFala ? "" : NAO_CAIU_AINDA), ...(sozinha || resto.some((i) => i.kind === "mudancas") ? { texto: plano ? fala?.texto : text } : {}), ...(plano?.parte ? { respondeu: true as const } : {}) }, ...resto];
  }
  // "acho que esse mês vem uns 1.100": ela não tem certeza, e o livre não conta com esse dinheiro antes de cair (previsto.ts)
  const acerto = opts.intents || opts.anexo || gruposExtrato || esperado ? null : depoisDoPalpite(text, doc, today, opts.agora) ?? lerNaoVemMais(text, doc, today, opts.agora);
  const talvez = opts.intents || opts.anexo || gruposExtrato || esperado ? null : acerto ?? soPrevisto(intents, text, { fontes: doc.fontes, incomes: doc.incomes, contas: cur0.recorrentes.map((x) => x.recurring.conta), devem: abertos(doc).map((e) => e.pessoa) }, today);
  if (talvez) {
    // lido como dinheiro certo, ou que já caiu: a frase que veio junto falava disso
    if (opts.veio && (acerto || talvez[0]?.kind === "conversa" || intents.some((i) => i.kind === "recebimento"))) opts.veio.fala = undefined;
    intents = talvez;
  }
  // "me paga 400 todo mês", sem dizer quem: o salário anotado não muda, seja quem for que leu. Pergunta de quem é
  const protegido = opts.intents || opts.anexo || gruposExtrato || esperado ? null : ganhoProtegido(intents, text, cur0.incomes, { conversa: doc.conversa.slice(-1), perguntou: Boolean(doc.esperando?.frase?.includes("{nome}")) }, pre, (n, v, dia) => nomeDoOutroGanho(cur0.incomes, n, v, dia));
  if (protegido) {
    intents = protegido;
    if (opts.veio) opts.veio.fala = undefined; // a frase de quem leu falava da troca que não vai acontecer
  }
  if (intents.some((i) => i.kind === "gasto" || i.kind === "pagar")) intents = intents.map((i) => (i.kind === "guardar" && i.valor < 0 ? { ...i, comGasto: true as const } : i));
  // "o aluguel já paguei?", lido como pago: é pergunta. ("paguei a luz, quanto sobrou?" paga, e pergunta outra coisa)
  if (!opts.intents && !opts.anexo && !gruposExtrato && terminaPerguntando(text) && !/[,;.!\n]/.test(text.trim()) && !perguntaDoPassado(fold(text))) intents = intents.map((i) => (i.kind === "pagar" && i.valor == null && !i.noCartao && i.daCompra == null ? { kind: "contaStatus", conta: i.descricao, tipo: "pergunta" } : i));
  // "a luz já paguei, e a internet?": paga a luz, e pergunta da internet ("quanto sobrou?" não é uma conta)
  const eEsta = !opts.intents && !opts.anexo && !gruposExtrato && terminaPerguntando(text) ? text.replace(/\s+/g, " ").match(/[,;.]\s*(?:e\s+)?(?:[oa]s?\s+)?([^,;.?]{2,40}?)\s*\?\s*$/i)?.[1] : null;
  if (eEsta && !/^(?:quant|qua(?:l|is|ndo)\b|onde\b|como\b|(?:o )?que\b|(?:ainda )?(?:sobr|rest|falt)|posso\b|(?:ja )?da\b)/.test(fold(eEsta))) intents = intents.flatMap((i): Intent[] => (i.kind === "pagar" && i.valor == null && fold(i.descricao).endsWith(fold(eEsta)) && i.descricao.length > eEsta.length + 2 ? [{ ...i, descricao: i.descricao.slice(0, -eEsta.length).replace(/[\s,;]+(?:e\s+)?(?:[oa]s?\s+)?$/i, "") }, { kind: "contaStatus", conta: eEsta, tipo: "pergunta" }] : [i]));
  // uma pergunta nunca vira lançamento ("quanto paguei de juros do 13º?" não é uma conta paga)
  if (!opts.intents && !opts.anexo && intents && !/\b(?:salari|ordenado|fixo|agora|aument|passei|passou|mudou|novo|promo[cv])/.test(fold(text)))
    intents = intents.map((i) => (i.kind === "ganhoFixo" && !i.parcelas && fold(i.descricao) === "salario" ? { ...i, descricao: nomeDoOutroGanho(cur0.incomes, i.descricao, i.valor, i.dia ?? null) ?? i.descricao } : i));
  // "tô com medo de não fechar o mês" nunca fecha o mês, nem quando quem lê se engana
  if (!opts.intents && intents.some((i) => i.kind === "fecharMes") && naoEFechar(fold(text))) {
    const resto = intents.filter((i) => i.kind !== "fecharMes");
    intents = resto.length ? resto : [{ kind: "desconhecido", texto: text }];
  }
  const semAsSenhas = opts.intents || opts.anexo || gruposExtrato ? text : semSenha(text);
  if (!opts.intents && !opts.anexo && !gruposExtrato && nuncaLancamento(fold(semAsSenhas)) && lancou(intents)) intents = [{ kind: "desconhecido", texto: text }];
  else if (semAsSenhas !== text && semSegredos(text) !== text && lancou(intents)) notaDaLista = [notaDaLista, /\b(?:senhas?|pin|cvv|cvc|token|codigo)\b/.test(fold(text)) ? "Senha e código eu nunca preciso saber, e não guardei." : /\b(?:cpf|cnpj|rg|cnh|pis|passaporte|titulo)\b/.test(fold(text)) ? "O número do documento eu não preciso saber, e não guardei." : ""].filter(Boolean).join("\n\n");

  // a resposta ao "já pagou?" do app ("a faxina já paguei", no dia 1º) continua sendo a conta do mês
  const semanasDitas = (l: Intent[]) => quantasSemanas(doMesQueVirou(l, text, doc, today, opts.agora ?? new Date()), text, doc, opts.agora);
  if (!opts.intents && !opts.anexo && !gruposExtrato) intents = faturaQueMudou(semanasDitas(soUmaParte(comACompra(continuaDeTodaSemana(intents, text, doc.recurring, today), text, doc, today, opts.agora ?? new Date()), text)), text, !viaClaude, faturaUnica(doc, today), listaCartoes(doc.settings).map((x) => x.nome));
  // o dia do gasto sem data: de madrugada (até as 5h) ainda é a noite de ontem; de manhã, pode ser o de ontem
  // anotado agora (a pessoa corrige com "foi ontem"). O pagamento por aproximação chega na hora em que o cartão
  // passou: à 0h30 do dia 1 é do dia 1 (e da fatura dele), não da noite de ontem
  let avisoDia = "";
  if (!opts.intents && !opts.anexo && !gruposExtrato && !opts.aproximacao) {
    const hora = opts.hora ?? (opts.today ? 12 : hourIn(opts.agora ?? new Date()));
    const semData = intents.filter((i): i is Extract<Intent, { kind: "gasto" }> => i.kind === "gasto" && i.data === today);
    if (semData.length && !/\bhoje\b/.test(fold(text))) {
      // menos quando ontem é antes do mês em que a pessoa começou no app (quem entrou de madrugada no dia 1): lá o
      // gasto não conta e sumiria da lista (19/12)
      const comecoMes = mesDoComeco(doc);
      if (hora < 5 && !(comecoMes && addDays(today, -1).slice(0, 7) < comecoMes)) {
        for (const g of semData) g.data = addDays(today, -1);
        avisoDia = `De madrugada conta no dia anterior (${formatDay(addDays(today, -1))}). Se foi hoje, mande *foi hoje*.`;
      } else if (hora < 10) avisoDia = "Se foi ontem, mande *foi ontem*.";
    }
  }

  // foto do caderno (várias anotações numa página): mostra numerada antes de gravar. A letra de mão engana,
  // então a pessoa confere, tira ou acerta o valor de uma linha; o que não deu para ler sai escrito
  if (!gruposExtrato && opts.anexo && intents.filter((i) => LANCAMENTO.has(i.kind)).length >= 2) {
    const itens = intents.filter((i) => LANCAMENTO.has(i.kind));
    const semLer = intents.filter((i): i is Extract<Intent, { kind: "desconhecido" }> => i.kind === "desconhecido");
    await mutate((d) => {
      d.listaPendente = { em: new Date().toISOString(), intents: itens };
    });
    const pedacos = semLer.map((i) => i.texto.trim()).filter(Boolean).slice(0, 5).map((t) => `“${t}”`);
    const naoLi = semLer.length ? `Não consegui ler ${semLer.length === 1 ? "1 linha" : `${semLer.length} linhas`}${pedacos.length ? `: ${pedacos.join(", ")}` : ""}. Depois de gravar, escreva ${semLer.length === 1 ? "ela" : "elas"} do seu jeito.` : "";
    const reply = [resumoDaLista(itens, today, [naoLi, "Algum valor saiu errado? Mande, por exemplo, *o 2 é 45,90*."].filter(Boolean).join("\n")), pend?.intents.length && Date.now() - Date.parse(pend.em) < 86400000 ? aListaSaiu(pend.intents.length) : ""].filter(Boolean).join("\n\n");
    await registrar(reply);
    return { reply, changed: false, headline: "", intents: itens, claude: viaClaude };
  }

  // "meu salário veio 2.430", com o deste mês já recebido: veio diferente, ou é outro dinheiro?
  // (o de janeiro que caiu em dezembro tem a pergunta dele, em "recebimento")
  const cedo = intents.length === 1 && intents[0].kind === "recebimento" && intents[0].valor != null && adiantado({ ds: ds0, c: c0, cur: cur0, em: intents[0].data ?? today, today }, intents[0].valor) != null;
  const deNovo = opts.intents || opts.anexo || gruposExtrato || cedo ? null : salarioDeNovo(intents, cur0.incomes, text);
  if (deNovo) {
    await registrar(deNovo.texto, undefined, { botoes: deNovo.botoes });
    return { reply: deNovo.texto, changed: false, headline: "", intents: [], claude: viaClaude, botoes: deNovo.botoes };
  }
  // "luz 210" com a Luz deste mês em aberto: é o pagamento dela? (antes virava um gasto e a conta seguia a pagar: contava duas vezes)
  if (!gruposExtrato && !opts.aproximacao) {
    // "a luz foi 210" com a Luz em aberto é a mesma dúvida; com uma luz já anotada hoje, é a correção dela
    const um = intents.length === 1 && intents[0].kind === "corrigir" && intents[0].seNao?.kind === "gasto" ? intents[0].seNao : null;
    // "a gasolina é 6 reais", "a luz é 180 e a água é 80": diz quanto é, e não que gastou
    const ditos = !opts.anexo && !opts.intents && !esperado && intents.length && intents.every((i) => i.kind === "gasto" || i.kind === "valorDaConta" || i.kind === "pagar" || (i.kind === "corrigir" && i.valorNovo != null && !i.descricaoNova && !i.corrigindo
      // "o aluguel agora é 1.450", de uma conta que ela tem: o cadastro muda, e não só este mês
      && (i.alvo !== "conta_fixa" || !bestMatch(i.descricao ?? "", cur0.recorrentes, (r) => r.recurring.conta)))) ? quantoE(text) : null;
    if (ditos) {
      const doMes = [
        ...cur0.recorrentes.filter((r) => r.previsaoFatura == null && r.recurring.semana == null).map((r) => ({ nome: r.recurring.conta, valor: r2((r.noCartao ?? r.valor) + jaSaiuDela(doc, r.recurring.conta, cur0.key, doc.recurring.find((x) => x.id === r.recurring.id))), pago: r.pago })),
        ...cur0.avulsas.filter((b) => !b.pago && !b.fatura && b.tipo === "Fixa").map((b) => ({ nome: b.conta, valor: b.valor, pago: false })),
      ];
      const haPouco = (nome: string) => doc.bills.some((b) => (b.pago || b.noCartao) && fold(b.conta).trim() === fold(nome).trim() && (diaDoGasto(b) === today || Date.now() - Date.parse(b.createdAt) < 30 * 60_000));
      const x = oQueFazerCom(ditos, doMes, monthName(cur0.key).toLowerCase(), haPouco);
      if (x && !x.valores.length && x.resposta) {
        await registrar(x.resposta, undefined, x.botoes ? { botoes: x.botoes } : undefined);
        const falta = x.ou ? { ou: x.ou } : x.sim ? { sim: x.sim } : x.frase ? { frase: x.frase } : null;
        if (falta) await mutate((d) => { d.esperando = { nome: ditos[0].nome, entrada: false, em: new Date().toISOString(), ...falta }; });
        return { reply: x.resposta, changed: false, headline: "", intents: [], claude: viaClaude, ...(x.botoes ? { botoes: x.botoes } : {}) };
      }
      if (x) {
        intents = x.valores.map((v) => ({ kind: "valorDaConta", conta: v.conta, valor: v.valor, data: today }));
        if (x.resposta) notaDaLista = [notaDaLista, x.resposta].filter(Boolean).join("\n\n");
      }
    }
    const daConta = um && !ditos && !doc.bills.some((b) => (b.pago || b.noCartao) && diaDoGasto(b) === today && fold(b.conta).trim() === fold(um.descricao).trim()) ? gastoOuConta([um], cur0, text, today, doc) : null;
    const r = typeof daConta === "string" || daConta?.[0]?.kind === "pagar" || daConta?.[0]?.kind === "valorDaConta" ? daConta : gastoOuConta(intents, cur0, text, today, doc, pediuAsContas([...doc.conversa].reverse().find((m) => m.de === "banqueiro")?.texto), viaClaude && !naoLeu && opts.veio ? `${opts.veio.fala ?? ""} ${opts.veio.comando ?? ""}` : null);
    if (typeof r === "string") {
      await registrar(r);
      // "sim" para a pergunta que o app acabou de fazer
      const paguei = r.match(/são o pagamento dela\?[^*]+responda \*(paguei [^*]+)\*/)?.[1];
      if (paguei) await mutate((d) => { d.esperando = { nome: "Conta", entrada: false, em: new Date().toISOString(), sim: paguei }; });
      return { reply: r, changed: false, headline: "", intents: [], claude: viaClaude };
    }
    // quem leu disse "aluguel pago!", e virou a conta, ou a pergunta: a frase dele não vale mais
    // (a pergunta dele sobre outra coisa da lista, "a quinzena é além do salário?", continua)
    if (opts.veio && contasFaladas(text, doc.recurring) && r.map((i) => i.kind).join() !== intents.map((i) => i.kind).join() && !(/\?\s*$/.test(opts.veio.fala ?? "") && intents.every((i) => i.kind !== "gasto" && i.kind !== "pagar"))) opts.veio.fala = undefined;
    intents = r;
  }

  // "uber 25, mercado 90, total 115": o total é a soma, e não mais um gasto
  const semTotal = !gruposExtrato && !opts.anexo && !opts.intents ? semOTotal(intents) : null;
  if (semTotal) intents = semTotal.intents;
  if (semTotal?.aviso) notaDaLista = [notaDaLista, semTotal.aviso].filter(Boolean).join("\n\n");
  // lista grande colada: mostra numerada antes de gravar (evita o vai e volta de corrigir depois)
  if (!gruposExtrato && !opts.anexo && !opts.intents && intents.filter((i) => LANCAMENTO.has(i.kind)).length >= LISTA_GRANDE) {
    const itens = intents;
    await mutate((d) => {
      d.listaPendente = { em: new Date().toISOString(), intents: itens };
    });
    const reply = [resumoDaLista(itens, today), notaDaLista].filter(Boolean).join("\n\n");
    await registrar(reply);
    return { reply, changed: false, headline: "", intents: itens, claude: viaClaude };
  }

  // Extrato: guarda o que leu e cadastra o que se repete (o que já está cadastrado fica como está)
  let cabecalho = "";
  const soPaga = !gruposExtrato && !opts.anexo && !opts.intents ? soComoPaga(`${opts.rotulo ?? ""}\n${text}`, intents, doc.recurring, today) : "";
  let posfacio = [avisoDia, soPaga, notaDaLista].filter(Boolean).join("\n\n");
  let vrDoExtrato = false;
  let posMarcar: (() => Promise<string[]>) | null = null;
  let posGastos = "";
  let linhaDuvidasPos = "";
  let linhaRecebidos = "";
  let linhaAvulsos = "";
  /** o que ela já tinha dito para onde vai, e o extrato trouxe */
  let linhaSeparado = "";
  let retratoNovo: RetratoDados | null = null;
  if (gruposExtrato) {
    const grupos = gruposExtrato;
    const agora = new Date().toISOString();
    const mesesDele = mesesLidosAgora ?? mesesDoArquivo(grupos, today);
    const prep = await mutate((d) => {
      // os meses de antes do app: cada um guardado inteiro, à parte (não mexem no livre, no saldo nem na meta de agora)
      const antigos = new Set<string>();
      if (!opts.releitura) {
        const limite = mesDoComeco(d) ?? d.months.map((m) => m.key).sort()[0] ?? monthKeyOf(today);
        for (const l of lidosExtrato) {
          const g = guardarNoHistorico(d.historico, { ...l, banco: bancoExtrato ?? l.banco }, limite, agora);
          d.historico = g.h;
          bancoExtrato ??= g.banco || null;
          for (const m of g.meses) antigos.add(m);
        }
      }
      let linhaAntigos = linhaDosMeses(d.historico, [...antigos].sort(), bancoExtrato ?? "", today);
      if (guiado && !opts.releitura && (mesesDele.length || saldoLido)) {
        if (mesesDele.length) d.mesesDoExtrato = [...new Set([...(d.mesesDoExtrato ?? mesesLidos(d.extrato)), ...mesesDele])].sort();
        // o dinheiro que entrou este mês: depois do último arquivo, o que não é ganho de todo mês é anotado (comecoConversa.ts)
        const entrou = lancsExtrato.filter((l) => l.entrada && (!l.tipo || l.tipo === "entrada") && l.valor > 0 && l.data.startsWith(monthKeyOf(today)) && l.data <= today && !VOLTOU.test(fold(l.descricao)));
        const jaLidas = [...(d.entradasLidas ?? [])];
        const novasEntradas = entrou.filter((l) => { const i = jaLidas.findIndex((x) => x.data === l.data && Math.abs(x.valor - l.valor) < 0.005 && (x.banco ?? "") === (bancoExtrato ?? "")); if (i >= 0) jaLidas.splice(i, 1); return i < 0; });
        if (novasEntradas.length) d.entradasLidas = [...(d.entradasLidas ?? []), ...novasEntradas.map((l) => ({ data: l.data, descricao: l.descricao, valor: l.valor, ...(bancoExtrato ? { banco: bancoExtrato } : {}) }))].slice(-200);
        const ultimo = [...grupos.flatMap((g) => g.ocorrencias.map((o) => o.data)), ...lidosExtrato.flatMap((l) => l.lancs.map((x) => x.data))].filter((x) => x <= today).sort().pop() ?? today;
        guardarSaldoLido(d, { banco: bancoExtrato ?? "", valor: saldoLido?.valor ?? null, data: saldoLido && saldoLido.data <= today ? saldoLido.data : ultimo });
      }
      d.extrato = mesclarExtrato(d.extrato, grupos, agora);
      // o retrato: guarda o total de cada categoria nos meses do extrato; o card só vai quando a média muda
      const retratoAntes = JSON.stringify(retratoDe(d.retrato, today));
      if (!opts.releitura) d.retrato = guardarRetrato(d.retrato, resumoExtrato ?? parcelasDosGrupos(grupos, d.regrasCategoria), bancoExtrato, agora);
      const retratoAgora = retratoDe(d.retrato, today);
      const retrato = retratoAgora && JSON.stringify(retratoAgora) !== retratoAntes ? retratoAgora : null;
      const meses = [...new Set([...mesesLidos(d.extrato), ...mesesDele])].sort();
      const deTodoMes = recorrentes(semOsGanhosDela(d.extrato, d.incomes, d.settings.diaFixo ?? null), today, Boolean(opts.releitura));
      if (!opts.releitura) reverPorConferir(d, deTodoMes, today);
      const c = computeAll(datasetOf(d), today);
      const cur = c.overview.atual ?? c.months[c.months.length - 1];
      const ja: string[] = [];
      const novos: Intent[] = [];
      const seRepetem: string[] = [];
      for (const it of deTodoMes) {
        if (it.kind === "contaFixa") seRepetem.push(it.conta);
        if (it.kind === "contaFixa") {
          const hit = bestMatch(it.conta, d.recurring.filter((r) => ativaNoMes(r, cur.key)), (r) => r.conta);
          if (hit) { ja.push(hit.conta); continue; }
        }
        if (it.kind === "ganhoFixo") {
          const hit = bestMatch(it.descricao, d.incomes.filter((i) => i.month === cur.key && i.tipo === "Fixo" && !i.auto), (i) => i.descricao);
          if (hit) { ja.push(hit.descricao); continue; }
          // a pessoa já explicou que este dinheiro muda de valor: não vira ganho fixo, entra quando cair
          if (acharFonte(d.fontes, it.descricao)) continue;
        }
        novos.push(it);
      }
      // com meses bastantes: como veio cada dinheiro que a pessoa contou, e o que se repete e ela ainda não explicou
      if (antigos.size >= 3) {
        const fixos = [...d.incomes.filter((i) => i.month === cur.key && i.tipo === "Fixo" && !i.auto).map((i) => i.descricao), ...novos.flatMap((i) => (i.kind === "ganhoFixo" ? [i.descricao] : []))];
        linhaAntigos = [linhaAntigos, linhasDasFontes(d, fixos, today)].filter(Boolean).join("\n\n");
      }
      // os gastos do extrato (deste mês e, no começo do mês, do que acabou) comparados com o que já está anotado:
      // o que não está anotado entra; mesmo valor e nome parecido já estava; mesmo valor com outro nome, pergunta
      const mesHoje = monthKeyOf(today);
      const mesesG = mesesDoExtrato(today).filter((mk) => mk === mesHoje || c.months.some((v) => v.key === mk));
      // o aluguel que tinha entrado como gasto solto (o extrato deste mês chegou antes dos outros) e já é conta fixa
      const soltas = tirarSoltasDasFixas(d, seRepetem.filter((n) => bestMatch(n, d.recurring.filter((r) => ativaNoMes(r, mesHoje)), (r) => r.conta)), mesHoje);
      if (soltas.length) ops.log(d, opts.source, `Extrato: ${soltas.length} ${soltas.length === 1 ? "gasto que já era conta fixa" : "gastos que já eram contas fixas"}`, soltas);
      const jaLancados = mesesG.flatMap((mk) => {
        const mv = c.months.find((v) => v.key === mk);
        if (!mv) return [];
        // as compras que vieram do arquivo da fatura são do cartão de crédito, nunca uma linha do extrato da conta (o Uber
        // no débito não é o Uber da fatura)
        return [...mv.avulsas.filter((b) => !b.fatura), ...mv.comprasCartao.filter((b) => !b.faturaDoBanco), ...d.bills.filter((b) => b.repasse && b.month === mk)].map((b) => ({ mes: mk, dia: b.dia as number | null, valor: b.valor, conta: b.conta }));
      });
      // até que dia iam os gastos anotados à mão (sem os que vieram de extrato ou da fatura em arquivo): a pessoa vê de
      // onde o extrato completou
      const ateAqui = d.bills
        .filter((b) => mesesG.includes(b.month) && b.dia != null && b.origem !== "extrato" && b.origem !== "fatura" && !b.ajusteFatura && !b.previsto && !b.faturaDoBanco)
        .map((b) => isoDate(Number(b.month.slice(0, 4)), Number(b.month.slice(5, 7)), Math.min(b.dia as number, daysInMonth(Number(b.month.slice(0, 4)), Number(b.month.slice(5, 7))))))
        .filter((x) => x <= today)
        .sort()
        .pop() ?? null;
      const fixos = [...d.recurring.map((r) => r.conta), ...novos.flatMap((i) => (i.kind === "contaFixa" ? [i.conta] : []))];
      const noMes = (l: { data: string }) => mesesG.includes(l.data.slice(0, 7));
      // o pagamento da conta que se repete não é gasto solto, mesmo com outro nome na linha do extrato
      const dasFixas = pagamentosDasFixas(d.extrato, seRepetem, mesHoje);
      const lancs = lancsExtrato.filter((l) => {
        const i = l.entrada ? -1 : dasFixas.findIndex((p) => p.data === l.data && Math.abs(p.valor - l.valor) < 0.005);
        if (i >= 0) dasFixas.splice(i, 1);
        return i < 0;
      });
      const cmp = compararComAnotados(lancs, today, jaLancados, fixos);
      const gastos = cmp.novos.filter(noMes);
      const undoG: UndoOp[] = [];
      for (const g of gastos) undoG.push(...ops.addBill(d, gastoDoExtrato(g, bancoExtrato ?? undefined)));
      // a mesma regra da conversa: o hotel sai do que ela separou para a viagem
      const idsGastos = undoG.flatMap((u) => (u.op === "deleteBill" ? [u.id] : [])), linhaDono = mesmaRegra(d, today, undoG);
      if (undoG.length) ops.log(d, opts.source, `Extrato: ${gastos.length} ${gastos.length === 1 ? "gasto lançado" : "gastos lançados"}`, undoG);
      // o estorno sem a compra (de parte dela, ou de compra mais antiga): dinheiro que voltou para o livre, uma vez só
      // (o mesmo extrato colado de novo, ou o estorno já anotado à mão, não entra duas vezes)
      const voltaram = cmp.voltaram.filter(noMes);
      const usados = new Set<number>();
      const estornos = cmp.estornos.filter(noMes).filter((e) => {
        const ja = d.incomes.find((i) => !usados.has(i.id) && i.month === e.data.slice(0, 7) && !i.auto && DEVOLVIDO.test(i.descricao) && Math.abs((i.ganhoManual ?? 0) - e.valor) < 0.006);
        if (ja) usados.add(ja.id);
        return !ja;
      });
      const undoE: UndoOp[] = [];
      for (const e of estornos) {
        const descricao = DEVOLVIDO.test(e.descricao) ? e.descricao : `Estorno (${e.descricao})`;
        undoE.push(...ops.addIncome(d, { month: e.data.slice(0, 7), descricao, tipo: "Outro", valorSistema: null, ganhoManual: e.valor, status: "Recebido", valorRecebido: null, obs: "Do extrato" }));
      }
      if (undoE.length) ops.log(d, opts.source, `Extrato: dinheiro que voltou: ${estornos.map((e) => `${e.descricao} ${money(e.valor)}`).join(", ")}`, undoE);
      const duvidas = cmp.duvidas.filter((x) => noMes(x.l));
      // as perguntas do arquivo de antes que ninguém respondeu continuam na lista (vários extratos mandados em seguida)
      const esperando = (d.duvidasExtrato && Date.now() - Date.parse(d.duvidasExtrato.em) < 3 * 86400000 ? d.duvidasExtrato.itens.map((i) => ({ ...i, banco: i.banco ?? d.duvidasExtrato!.banco })) : [])
        .filter((i) => !lancsExtrato.some((l) => l.data === i.data && Math.abs(l.valor - i.valor) < 0.005));
      if (duvidas.length || esperando.length) {
        d.duvidasExtrato = {
          em: duvidas.length ? agora : d.duvidasExtrato!.em,
          itens: [
            ...esperando,
            ...duvidas.map((x) => ({ data: x.l.data, descricao: x.l.descricao, valor: x.l.valor, ...(x.l.categoria ? { categoria: x.l.categoria } : {}), anotado: x.anotado.conta, diaAnotado: x.anotado.dia, ...(bancoExtrato ? { banco: bancoExtrato } : {}) })),
          ].map((x, i) => ({ ...x, n: i + 1 })),
        };
      } else delete d.duvidasExtrato;
      // o pagamento da fatura que aparece neste extrato: a fatura que já está no app fica como paga
      const casou = casarFaturasPagas(d, today);
      if (casou.undo.length) ops.log(d, opts.source, `Extrato: paga: ${casou.pagas.map((p) => `fatura de ${monthName(p.mes).toLowerCase()}`).join(", ")}`, casou.undo);
      const cartoesAgora = listaCartoes(d.settings);
      const temFaturaDoMes = d.bills.some((b) => b.noCartao && b.faturaDoBanco === mesHoje && !b.parcelaDe) || Object.keys(d.faturasInformadas ?? {}).some((k) => k.startsWith(mesHoje)) || cartoesAgora.some((c) => d.faturasPagas?.[chaveFaturaPaga(mesHoje, c.id)]);
      // anotado com o valor arredondado: mostra o que estava anotado
      const jaAnotados = cmp.jaAnotados.filter((x) => noMes(x.l)).map((x) => (Math.abs(x.anotado.valor - x.l.valor) >= 0.01 ? { ...x.l, obs: `você anotou ${money(x.anotado.valor)}` } : x.l));
      // as contas fixas que aparecem pagas no extrato deste mês
      const pagas = (d.extrato?.grupos ?? [])
        .filter((g) => g.tipo === "saida" && !["fatura_cartao", "transferencia_propria", "investimento", "compra"].includes(g.natureza) && g.ocorrencias.some((o) => mesesG.includes(o.data.slice(0, 7))))
        .map((g) => ({ nome: g.nome, ocorrencias: g.ocorrencias }));
      // o que saiu do extrato este mês mas não é gasto (Pix para pessoas, guardado, fatura, entre contas): só no resumo
      const fora = (tipo: string) => lancsExtrato.filter((l) => l.data.startsWith(mesHoje) && !l.entrada && l.tipo === tipo);
      const naoGasto = {
        pix: fora("pix_pessoa"),
        guardado: r2(fora("investimento").reduce((s, l) => s + l.valor, 0)),
        fatura: r2(fora("fatura_cartao").reduce((s, l) => s + l.valor, 0)),
        proprias: r2(fora("transferencia_propria").reduce((s, l) => s + l.valor, 0)),
      };
      // os ganhos que o extrato mostra que já caíram este mês
      // (dinheiro que volta de aplicação ou de outra conta sua não é ganho)
      // (nem o estorno ou reembolso: é dinheiro de compra que voltou, não marca salário nenhum)
      const recebidos = (d.extrato?.grupos ?? []).filter((g) => g.tipo === "entrada" && !["transferencia_propria", "investimento"].includes(g.natureza) && !VOLTOU.test(fold(g.nome)) && g.ocorrencias.some((o) => mesesG.includes(o.data.slice(0, 7))));
      return { idsGastos, linhaDono, conhecidos: new Set([...d.recurring.map((r) => `c${r.id}`), ...d.incomes.map((i) => `g${i.id}`)]), mesesG, meses, novos, ja: [...new Set(ja)], ateAqui, gastos: gastos.length, listaGastos: gastos, totalGastos: r2(gastos.reduce((s, g) => s + g.valor, 0)), jaAnotados, duvidas: duvidas.length ? d.duvidasExtrato?.itens ?? [] : [], faturasPagas: casou.pagas, temFaturaDoMes, pagas, naoGasto, recebidos, voltaram, estornos, retrato, linhaAntigos };
    });
    // no começo, o retrato não sai a cada arquivo: fica no botão do fim
    retratoNovo = guiado ? null : prep.retrato;
    const nomesPix = [...new Set(prep.naoGasto.pix.map((l) => l.descricao))];
    const partesFora = [
      prep.naoGasto.pix.length ? `${money(r2(prep.naoGasto.pix.reduce((s, l) => s + l.valor, 0)))} em Pix para pessoas (${nomesPix.slice(0, 3).join(", ")}${nomesPix.length > 3 ? "…" : ""})` : "",
      prep.naoGasto.guardado ? `${money(prep.naoGasto.guardado)} que você guardou ou investiu` : "",
      prep.naoGasto.fatura && !prep.faturasPagas.length ? `${money(prep.naoGasto.fatura)} de fatura do cartão${prep.temFaturaDoMes || guiado ? "" : " (mande também o PDF da fatura, que eu ponho as compras dela no mês)"}` : "",
      prep.naoGasto.proprias ? `${money(prep.naoGasto.proprias)} entre contas suas` : "",
    ].filter(Boolean);
    const linhaFora = partesFora.length
      ? `Não contei como gasto: ${partesFora.length > 1 ? `${partesFora.slice(0, -1).join(", ")} e ${partesFora[partesFora.length - 1]}` : partesFora[0]}.${prep.naoGasto.pix.length ? ` Se algum Pix foi gasto, mande, por exemplo: *gastei ${Math.round(prep.naoGasto.pix[0].valor)} com ${prep.naoGasto.pix[0].descricao.split(" ")[0]}*.` : ""}`
      : "";
    const linhaFaltaram = faltaram.length ? `Não consegui ler ${faltaram.length === 1 && !/ a /.test(faltaram[0]) ? "a página" : "as páginas"} ${faltaram.join(", ")} desse PDF. Mande os meses que ficaram nelas num arquivo separado, que eu completo.` : "";
    /** o que o arquivo trouxe de meses passados e o que ficou por ler */
    const linhaMeses = [prep.linhaAntigos, linhaFaltaram].filter(Boolean).join("\n");
    const mesesDosGastos = [...new Set(prep.listaGastos.map((g) => monthName(g.data.slice(0, 7)).toLowerCase()))];
    const soma = (xs: { valor: number }[]) => money(r2(xs.reduce((s, x) => s + x.valor, 0)));
    const linhaGastos = guiado ? [
      prep.gastos ? `Pus ${prep.gastos === 1 ? "1 gasto" : `${prep.gastos} gastos`} de ${mesesDosGastos.join(" e ")} no app: *${money(prep.totalGastos)}*.` : "",
      prep.jaAnotados.length ? `${prep.jaAnotados.length === 1 ? "1 já estava anotado" : `${prep.jaAnotados.length} já estavam anotados`}.` : "",
      prep.voltaram.length ? `Deixei de fora ${soma(prep.voltaram)} que voltaram (estorno ou reembolso).` : "",
      prep.estornos.length ? `Voltaram ${soma(prep.estornos)} de compras: contei de volta no livre.` : "",
      prep.faturasPagas.length ? `Achei o pagamento da fatura: ${prep.faturasPagas.map((p) => `*${p.nome}* de ${monthName(p.mes).toLowerCase()} (${money(p.valor)})`).join(", ")}.` : "",
      linhaFora,
    ].filter(Boolean).join("\n") : [
      prep.gastos ? `${prep.ateAqui ? `Seus gastos anotados aqui iam até *${ddmm(prep.ateAqui)}*. ` : ""}Lancei ${prep.gastos} ${prep.gastos === 1 ? "gasto" : "gastos"} de ${mesesDosGastos.join(" e ")} que ainda não ${prep.gastos === 1 ? "estava anotado" : "estavam anotados"} (${money(prep.totalGastos)}):\n${listaGastos(prep.listaGastos, 10, true)}` : "",
      prep.jaAnotados.length ? `Já estavam anotados, então não lancei de novo:\n${listaGastos(prep.jaAnotados, 10, true)}` : "",
      prep.voltaram.length ? `Não lancei porque o dinheiro voltou (reembolso ou estorno do mesmo valor):\n${listaGastos(prep.voltaram, 10, true)}` : "",
      prep.estornos.length ? `Voltou para a conta e anotei como dinheiro de volta (não é ganho, volta inteiro para o livre):\n${listaGastos(prep.estornos, 10, true)}` : "",
      prep.faturasPagas.length ? `Achei o pagamento da fatura: ${prep.faturasPagas.map((p) => `*${p.nome}* de ${monthName(p.mes).toLowerCase()} (${money(p.valor)})`).join(", ")}. Já está como paga.` : "",
      linhaFora,
    ].filter(Boolean).join("\n\n");
    // mesmo valor de algo anotado, mas outro nome: pergunta antes de lançar
    const linhaDuvidas = prep.duvidas.length
      ? [
          prep.duvidas.length === 1
            ? "Fiquei em dúvida em um: o valor bate com algo que você já anotou, mas o nome é outro."
            : `Fiquei em dúvida em ${prep.duvidas.length}: o valor bate com algo que você já anotou, mas o nome é outro.`,
          ...prep.duvidas.map((i) => `${i.n}. ${ddmm(i.data)} · ${i.descricao} · ${money(i.valor)} (você anotou “${i.anotado}”${i.diaAnotado ? ` no dia ${i.diaAnotado}` : ""})`),
          prep.duvidas.length === 1
            ? "É o mesmo? Responda *é o mesmo* (não lanço) ou *lança* (é outro gasto)."
            : "São os mesmos? Responda *são os mesmos* (não lanço), *lança* (são outros) ou, por exemplo, *lança o 2*.",
        ].join("\n")
      : "";
    // marca como pagas neste mês as contas fixas que o extrato mostra pagas
    const marcarRecebidos = async () => {
      if (!prep.recebidos.length) return [] as string[];
      return mutate((d) => {
        const nomes: string[] = [];
        const avulsos: string[] = [];
        const undoR: UndoOp[] = [];
        // cada entrada serve a um ganho só, em um mês só: o de dezembro que caiu em 2/1 não é também o de janeiro
        const donos = donosDasEntradas(prep.recebidos, d.incomes, d.settings.diaFixo ?? null);
        const deAgora = [...donos].filter(([o]) => prep.mesesG.includes(o.data.slice(0, 7))).map(([, i]) => i.month);
        // no começo do mês, o extrato traz também o fim do mês passado: cada um no seu mês
        for (const mesDele of [...new Set([...prep.mesesG, ...deAgora])].sort()) {
        const feitos = new Set<string>();
        const doOutro = mesDele === monthKeyOf(today) ? "" : ` de ${monthName(mesDele).toLowerCase()}`;
        const abertos = d.incomes.filter((i) => i.month === mesDele && (i.tipo === "Fixo" || (i.tipo === "Outro" && ganhoDeUmaVez(i.descricao))) && !i.auto && i.status !== "Recebido");
        const deQuem: { inc: (typeof abertos)[number]; grupos: unknown[]; entradas: { data: string; valor: number }[] }[] = [];
        for (const g of prep.recebidos) for (const o of g.ocorrencias) {
          const i = abertos.find((x) => x.id === donos.get(o)?.id);
          if (!i || !(prep.mesesG.includes(mesDele) || prep.mesesG.includes(o.data.slice(0, 7)))) continue;
          // a parte que ela já contou ("recebi 1.200", de 1.234,56) continua como ela disse
          if (i.status === "Parcial" && Math.abs(o.valor - (i.valorRecebido ?? 0)) < 0.005 && !temONome(g, i)) continue;
          const ja = deQuem.find((x) => semODia(x.inc.descricao) === semODia(i.descricao)) ?? (deQuem.push({ inc: i, grupos: [], entradas: [] }), deQuem[deQuem.length - 1]);
          ja.grupos.push(g); ja.entradas.push(o);
        }
        for (const g of prep.mesesG.includes(mesDele) ? prep.recebidos : []) {
          const alvo = nomeBeneficio(g.nome) ?? (g.natureza === "salario" ? "Salário" : g.nome);
          // o 13º, as férias e a PLR nunca são o salário: só o que ela anotou com o mesmo nome
          const unico = entradaAParte(g, d.incomes), dele = abertos.filter((i) => (unico ? ganhoDeUmaVez(i.descricao) === unico : i.tipo === "Fixo" && ganhoDeUmaVez(i.descricao) !== TREZE));
          const inc = unico ? dele[0] : dele.find((i) => fold(i.descricao).trim() === fold(alvo).trim()) ?? bestMatch(g.nome, dele, (i) => i.descricao);
          const doMes = g.ocorrencias.filter((o) => o.data.startsWith(mesDele) && o.valor > 0 && !donos.has(o));
          if (!doMes.length) continue;
          if (inc && !feitos.has(inc.descricao)) {
            feitos.add(inc.descricao);
            const ja = deQuem.find((x) => semODia(x.inc.descricao) === semODia(inc.descricao));
            if (!ja) deQuem.push({ inc, grupos: [g], entradas: doMes });
            else if (ja.grupos.includes(g)) ja.entradas.push(...doMes);
            continue;
          }
          if (inc) continue;
          // (no começo, só depois do último arquivo: até lá, o que parece de uma vez só pode ser o salário)
          if (guiado) continue;
          // quem não tem valor fixo (ou vive de comissão): o que entrou este mês e não se repete também é ganho do mês
          const dita = unico ?? nomePelaFonte(g.nome, d.fontes);
          const umaVez = new Set(g.ocorrencias.map((o) => o.data.slice(0, 7))).size < 2;
          if (!dita && (!umaVez || !(d.settings.recebe === "variavel" || d.settings.recebe === "comissao") || /\b(estorn|reembols|devolu|cashback)/.test(fold(g.nome)))) continue;
          for (const o of doMes) {
            // (o 13º de 1.400 não é o salário de 1.400; e "recebi 780 de 13º", ou dito já em janeiro, é o de 782,96 daqui)
            const ja = (i: Doc["incomes"][number]) => unico && ganhoDeUmaVez(i.descricao) === unico ? (i.month === mesDele || (i.month === addMonths(mesDele, 1) && i.status === "Recebido")) && Math.abs((i.ganhoManual ?? 0) - o.valor) <= o.valor * 0.03
              : i.month === mesDele && !(unico && i.tipo === "Fixo") && Math.abs((i.ganhoManual ?? 0) - o.valor) < 0.006;
            if (d.incomes.some((i) => !i.auto && ja(i))) continue;
            undoR.push(...ops.addIncome(d, { month: mesDele, descricao: dita ?? g.nome, tipo: "Outro", valorSistema: null, ganhoManual: o.valor, status: "Recebido", valorRecebido: null, obs: "Do extrato" }));
            avulsos.push(`${dita ?? g.nome} ${money(o.valor)} (${o.data.slice(8, 10)}/${o.data.slice(5, 7)})`);
          }
        }
        for (const { inc, entradas } of deQuem) {
          // o que caiu de verdade este mês (comissão e salário mudam): vale o valor do extrato, não a média
          // (em duas partes, cada uma fica com o seu lançamento; o de janeiro, que caiu em 31/12, não soma no de dezembro)
          const deCada = caiuNoExtrato(inc, d.incomes.filter((i) => i.month === mesDele && i.tipo === "Fixo" && !i.auto), entradas, d.settings.diaFixo ?? null).filter((x) => abertos.some((i) => i.id === x.id));
          if (!deCada.length) continue;
          const caiu = r2(deCada.reduce((t, x) => t + x.valor, 0));
          const mudou = deCada.some((x) => x.valor > 0 && Math.abs(x.valor - (abertos.find((i) => i.id === x.id)!.ganhoManual ?? 0)) > 0.005);
          for (const x of deCada) {
            const jaTinha = d.incomes.find((i) => i.id === x.id)!.valorRecebido ?? 0, quando = entradas.find((e) => Math.abs(e.valor - x.valor) < 0.005) ?? entradas.at(-1)!;
            undoR.push(...ops.updateIncome(d, x.id, { status: "Recebido", valorRecebido: null, ...(mudou && x.valor > 0 ? { ganhoManual: x.valor } : {}) }));
            // (o saldo que ela já tinha mandado pode ser de depois deste dia)
            receberComOSaldo(d, today, x.id, r2(x.valor - jaTinha), quando.data, true);
          }
          nomes.push(`${inc.descricao}${doOutro}${mudou ? ` (${money(caiu)})` : ""}`);
        }
        }
        // o ganho que já tem dono sai do livre, e o gasto do mesmo extrato pode ser dele
        linhaSeparado = [linhaSeparado, mesmaRegra(d, today, undoR, prep.idsGastos)].filter(Boolean).join("\n");
        if (undoR.length) ops.log(d, opts.source, `Extrato: recebidos: ${[...nomes, ...avulsos].join(", ")}`, undoR);
        if (avulsos.length) linhaAvulsos = `Também entrou este mês e eu anotei como recebido:\n${avulsos.slice(0, 10).map((x) => `• ${x}`).join("\n")}${avulsos.length > 10 ? `\n… e mais ${avulsos.length - 10}` : ""}`;
        return nomes;
      });
    };
    const marcarPagas = async () => {
      linhaSeparado = prep.linhaDono;
      const recebidos = await marcarRecebidos();
      linhaRecebidos = [recebidos.length ? `Marquei como recebido${doMesDeHoje(recebidos)}: ${recebidos.map(nomeCurto).join(", ")}.` : "", linhaAvulsos, linhaSeparado ? `Do que você já me disse para onde vai:\n${linhaSeparado.split("\n").map((x) => `• ${x}`).join("\n")}` : ""].filter(Boolean).join("\n\n");
      if (!prep.pagas.length) return [] as string[];
      return mutate((d) => {
        const nomes: string[] = [];
        const undoP: UndoOp[] = [], vencidas = vencidasParaAvisar(computeAll(datasetOf(d), today), today);
        for (const mesDele of prep.mesesG) {
          const doOutro = mesDele === monthKeyOf(today) ? "" : ` de ${monthName(mesDele).toLowerCase()}`;
          const feitas = new Set<number>();
          for (const p of prep.pagas) {
            let doMes = p.ocorrencias.filter((o) => o.data.startsWith(mesDele));
            if (!doMes.length) continue;
            const r = bestMatch(p.nome, d.recurring.filter((x) => ativaNoMes(x, mesDele)), (x) => x.conta);
            if (!r || feitas.has(r.id) || contaPaga(d, r.id, mesDele)) continue;
            const deAntes = mesDele === monthKeyOf(today) ? pagouADeAntes(d, r, mesDele, p.ocorrencias, vencidas) : null;
            if (deAntes) {
              const antes = addMonths(mesDele, -1);
              doMes = doMes.filter((o) => o !== deAntes);
              if (!contaPaga(d, r.id, antes)) {
                undoP.push(...marcarComOSaldo(d, today, `rec:${r.id}:${antes}`, deAntes.data, () => ops.setRecurringPaid(d, r.id, antes, true)).undo);
                Object.assign(contaPaga(d, r.id, antes)!, { soubeEm: contaPaga(d, r.id, antes)!.soubeEm ?? contaPaga(d, r.id, antes)!.paidAt!, paidAt: `${deAntes.data}T12:00:00Z` });
                nomes.push(`${r.conta} de ${monthName(antes).toLowerCase()}`);
              }
            }
            if (!doMes.length) continue;
            // o nome parecido não basta: o valor também (o "Plano de celular" de R$ 45 não paga o "Telefone" de R$ 1.000)
            if (!valorDaContaBate(r, mesDele, doMes.map((o) => o.valor))) continue;
            const dia = doMes.map((o) => o.data).sort().at(-1)!;
            undoP.push(...marcarComOSaldo(d, today, `rec:${r.id}:${mesDele}`, dia, () => ops.setRecurringPaid(d, r.id, mesDele, true)).undo);
            feitas.add(r.id);
            nomes.push(`${r.conta}${doOutro}`);
          }
        }
        if (undoP.length) ops.log(d, opts.source, `Extrato: pagas: ${nomes.join(", ")}`, undoP);
        return nomes;
      });
    };
    // só o saldo, sem movimento: é o que se diz, monte ele a lista do mês ou não (arquivos lidos ao mesmo tempo)
    const contaParada = !grupos.length && !lancsExtrato.length && saldoLido ? `Li o extrato${bancoExtrato ? ` do *${bancoExtrato}*` : ""}: não tem movimento, só o saldo de *${money(saldoLido.valor)}*.` : null;
    if (!prep.novos.length) {
      const pagas = await marcarPagas();
      const extra = guiado
        ? [linhaGastos, pagas.length ? `Marquei como pagas${doMesDeHoje(pagas)}: ${pagas.join(", ")}.` : "", linhaRecebidos].filter(Boolean).join("\n")
        : [linhaGastos, pagas.length ? `Marquei como pagas${doMesDeHoje(pagas)}: ${pagas.join(", ")}.` : "", linhaRecebidos].filter(Boolean).join(" ");
      // extrato só dos últimos dias (para anotar o que faltou): não pede os meses anteriores
      const doDia = prep.gastos > 0 || prep.jaAnotados.length > 0 || prep.duvidas.length > 0 || prep.voltaram.length > 0 || prep.estornos.length > 0;
      const n = foraDoExtrato.length, deFora = n ? `Deixei de fora ${n === 1 ? "1 linha, de" : `${n} linhas, que somam`} *${money(foraDoExtrato.reduce((s, x) => s + x, 0))}*: a data ainda não chegou ou não existe, ou o valor está errado. Confira no banco.` : "";
      const reply = opts.releitura ?? (contaParada
        ? contaParada
        : prep.meses.length === 0
          ? deFora || "Não achei lançamentos com data e valor nesse arquivo. Se for um extrato, tente o PDF do banco ou um print mais nítido."
          : guiado
            ? `Li o extrato de ${mesesEmPalavras(mesesDele, today)}${bancoExtrato ? ` do *${bancoExtrato}*` : ""}.`
          : doDia && !prep.ja.length
            ? "Li o extrato e comparei com o que você já anotou."
          : prep.meses.length === 1
            ? `Li o extrato de ${listaMeses(prep.meses)}. Para eu achar as contas e os ganhos que se repetem todo mês, mande também os extratos dos meses anteriores: 3 no mínimo, e quanto mais, melhor.`
            : `Li os extratos de ${listaMeses(prep.meses)}. ${prep.ja.length ? `O que se repete já estava cadastrado: ${prep.ja.slice(0, 8).join(", ")}.` : "Não achei contas nem ganhos que se repetem todo mês."} Se faltou alguma conta, escreva, por exemplo: *aluguel 1200 dia 5*.`);
      const livreAgora = guiado ? "" : prep.gastos || prep.estornos.length || linhaAvulsos ? await readDoc().then((d) => { const c = computeAll(datasetOf(d), today); const cur = c.overview.atual ?? c.months[c.months.length - 1]; return cur ? livreTexto(cur, today) : ""; }) : "";
      const tudo = [daFatura?.reply ?? "", [reply, linhaMeses].filter(Boolean).join(guiado ? "\n" : "\n\n"), extra, reply === deFora ? "" : deFora, livreAgora, retratoNovo && opts.source !== "whatsapp" ? retratoTexto(retratoNovo) : "", linhaDuvidas || (prep.meses.length && !guiado ? CONFERIR_SALDO : "")].filter(Boolean).join("\n\n");
      await registrar(tudo);
      return { ...(retratoNovo ? { retrato: retratoNovo } : {}), reply: tudo, changed: Boolean(prep.gastos || prep.estornos.length || pagas.length || linhaAvulsos || prep.faturasPagas.length || daFatura?.changed), headline: prep.gastos ? `Lançou ${prep.gastos} do extrato` : "", intents: [], claude: viaClaude };
    }
    posMarcar = marcarPagas;
    posGastos = linhaGastos;
    linhaDuvidasPos = linhaDuvidas;
    intents = prep.novos;
    conhecidosAntes = prep.conhecidos;
    cabecalho = `Li os extratos de ${listaMeses(prep.meses)} e já montei o que se repete todo mês: entra no seu Mês e no Plano.${linhaMeses ? `\n\n${linhaMeses}\n\n` : " "}`;
    if (guiado) cabecalho = [contaParada ?? `Li o extrato${mesesDele.length ? ` de ${mesesEmPalavras(mesesDele, today)}` : ""}${bancoExtrato ? ` do *${bancoExtrato}*` : ""}.`, linhaMeses].filter(Boolean).join("\n");
    if (opts.releitura) cabecalho = opts.releitura;
    if (daFatura) cabecalho = `${daFatura.reply}\n\n${cabecalho}`;
    if (posGastos) cabecalho = `${cabecalho.trimEnd()}${guiado ? "\n" : linhaMeses ? "\n\n" : " "}${posGastos}`;
    cabecalho = cabecalho.trimEnd();
    if (prep.ja.length && !guiado) posfacio = `Já estavam cadastrados: ${prep.ja.slice(0, 8).join(", ")}.`;
    if (retratoNovo && opts.source !== "whatsapp") posfacio = [posfacio, retratoTexto(retratoNovo)].filter(Boolean).join("\n\n");
    vrDoExtrato = prep.novos.some((i) => i.kind === "ganhoFixo" && Boolean(nomeBeneficio(i.descricao)));
  }
  // "adiantei 100 da fatura", lido pelo app ou por quem lê: não é a do mês passado que ficou em aberto
  if (/\b(?:adiant|antecip)(?:ei|amos)\b/.test(fold(text))) intents = intents.map((i) => (i.kind === "pagar" ? { ...i, adiantou: true as const } : i));
  // "paguei o aluguel hoje", "acabei de pagar": saiu depois do saldo que ela mandou
  if (!opts.anexo && !gruposExtrato && disseHoje(text)) intents = intents.map((i) => (i.kind === "pagar" && i.data === today ? { ...i, agora: true as const } : i));
  // e "recebi o salário hoje", "dia 6" (dito no dia 6)
  if (!opts.anexo && !gruposExtrato && caiuHoje(text, today, intents.length > 1)) intents = intents.map((i) => (i.kind === "recebimento" && (!i.data || i.data === today) ? { ...i, agora: true as const } : i));
  // "a diarista do dia 22", com outra do dia 8: o dia vai junto do pedido, e a segunda conta da mesma mensagem não entra por cima da primeira
  if (!opts.anexo && !gruposExtrato) intents = comAsIrmas(comODia(intents, opts.daConta ?? diaDaConta(text, asDoMes(doc, today))), text);
  const lista = intents;

  /** os pedidos que iam abrir um mês fora do alcance (repo.ts), pela ordem deles, e o que está sendo feito agora */
  const foraDoAlcance = new Set<number>();
  let agora = -1;
  const run = (d: Doc) => {
    // vários extratos ao mesmo tempo: o que o outro arquivo acabou de cadastrar não entra de novo
    const lista = conhecidosAntes ? intents.filter((it) => !jaDoExtrato(d, it, today, conhecidosAntes!)) : intents;
    const lines: string[] = [];
    const undo: UndoOp[] = [];
    const cadastro: NonNullable<Step["cadastro"]>[] = [];
    let refezAqui: RunOpts["refez"];
    const recibos: Recibo[] = [], adiadas: (Adiada & { line: string })[] = [];
    const doExtrato: { grupo: "conta" | "ganho"; nome: string; texto: string; undo: UndoOp[] }[] = [];
    const semQualCartao: number[] = [];
    let posCadastro = -1;
    let touched: string | undefined;
    let mudou = false;
    const quietos: string[] = [];
    const feitos = new Map<string, string>();
    /** o que só foi dito, sem mudar nada: não entra no resumo do que foi feito, que aparece no "Desfeito" */
    const soDito = new Set<string>();
    let botoesLivres: Step["botoes"], perguntou = false;
    /** a pergunta de um plano, com o que ela espera: vale até o fim, mesmo que outra parte da mensagem também pergunte */
    let fim: Pick<Step, "botoes"> & { texto: string; espera: Doc["esperando"] } | null = null;
    let tirei = false, mudouUm: Step["item"], trocou: Step["troca"];
    const ficaram: string[] = [], porMenos: NonNullable<Step["botoes"]> = [];
    /** quantas coisas esta mensagem mudou, e se o app ficou em dúvida em alguma: é o que decide o "Errou? Mande desfazer" */
    let coisas = 0, duvida = false;
    const gastosAgora = lista.filter((i): i is Extract<Intent, { kind: "gasto" }> => i.kind === "gasto");
    // a conferência com o banco deixou uma diferença: o gasto anotado logo depois (ou de um dia antes dela) explica um pedaço
    const conf = d.saldos[d.saldos.length - 1];
    const logoDepois = conf ? Date.now() - Date.parse(conf.em) < 2 * 3600e3 : false;
    const explica = conf && gastosAgora.length > 0 && gastosAgora.every((g) => logoDepois || g.data < diaLocal(conf.em)) ? diferencaAberta(d, computeAll(datasetOf(d), today), mesDoComeco(d)) : null;
    // a primeira anotação depois de dias parado
    const parado = gastosAgora.length > 0 && gastosAgora.every((g) => g.data === today) && !(d.atividade.dias[today] > 0) ? diasSemAtualizar(d.atividade.dias, today) : 0;
    // a mesma lista mandada de novo (ou o mesmo gasto tocado duas vezes) não anota em dobro
    // (o que estava só previsto ainda não aconteceu: a compra dá baixa nele)
    const jaAnotado = (it: Extract<Intent, { kind: "gasto" }>, recente = false) =>
      d.bills.some((b) => !(b.previsto && !b.pago) && b.month === monthKeyOf(it.data) && b.dia === parseISO(it.data).d && Math.abs(b.valor - it.valor) < 0.006 && b.noCartao === it.noCartao &&
        (!recente || (fold(b.conta).trim() === fold(it.descricao).trim() && Date.now() - Date.parse(b.createdAt) < 3 * 60_000)));
    const gastosDaLista = lista.filter((i): i is Extract<Intent, { kind: "gasto" }> => i.kind === "gasto");
    // "outro uber 4,98", "mais um", "de novo": a pessoa avisou que é mais um igual (duas corridas do mesmo valor)
    // (no pagamento por aproximação cada pagamento é um: dois cafés iguais seguidos são dois)
    const outraVez = Boolean(opts.aproximacao) || /\b(outr[oa]s?|mais (um|uma)|de novo|outra vez|novamente)\b/.test(fold(text));
    const repetidos = outraVez || opts.refez || gastosDaLista.some((g) => g.muda != null) ? [] : gastosDaLista.length >= 2 ? (gastosDaLista.every((g) => jaAnotado(g)) ? gastosDaLista : []) : gastosDaLista.filter((g) => jaAnotado(g, true) || (noModoTeste() && !opts.anexo && jaPagouADivida(d, g, text)));
    if (repetidos.length) lines.push(repetidos.length > 1
      ? `Esses ${repetidos.length} gastos já estavam anotados (mesmo dia e valor), então não anotei de novo. Se foram outros, mande um por vez.`
      : `Já anotei esse agora há pouco (${money(repetidos[0].valor)} · ${repetidos[0].descricao}), então não anotei de novo. Se foi outro igual, mande *outro ${fold(repetidos[0].descricao).trim()} ${String(repetidos[0].valor).replace(".", ",")}*.`);
    const maisUm = lista.filter((i) => i.kind === "recebimento").length === 1 && chegouMaisUm(text, d);
    const c1 = computeAll(datasetOf(d), today);
    const pedidos = separarPagamentos(lista.map((i) => (i.kind === "recebimento" ? { ...i, ...(maisUm ? { mais: true as const } : {}), de: i.de.replace(maisUm ? /^(?:mais|outr[oa]s?)\s+(?!dinheiro|pagamento|emprego|trabalho|servi[cç]o|empresa|firma)(?=\S)|\s+(?:de novo|outra vez|novamente)$/gi : MAIS_OU_MENOS, "").trim() } : i)), c1, c1.overview.atual ?? c1.months[c1.months.length - 1], today, opts.anexo || gruposExtrato ? "" : text);
    // o dia que não existe, o ano fora do alcance e o valor absurdo: nada disso é anotado, e o app pergunta (absurdo.ts)
    const faltas = quaisFaltam(pedidos, opts.anexo || gruposExtrato ? "" : text, today), semResposta: [Intent, Falta][] = [];
    for (const [n, it] of pedidos.entries()) {
      if (it.kind === "gasto" && repetidos.includes(it)) continue;
      agora = n;
      const falta = faltas[n] ?? (foraDoAlcance.has(n) ? "dia" : null);
      if (falta) { semResposta.push([it, falta]); continue; }
      const c = computeAll(datasetOf(d), today);
      const cur = c.overview.atual ?? c.months[c.months.length - 1];
      const r = execute(it, d, c, cur, opts.source, today, clt);
      if (typeof r === "string") { if (r) { lines.push(r); soDito.add(r); if (it.kind === "conversa" || it.kind === "desconhecido" || /\?/.test(r)) duvida = true; } }
      else {
        // "Foi dia 25 ou hoje?": nada foi anotado ainda, e a frase de quem leu falava da compra feita
        if (r.comOutras && opts.veio) opts.veio.fala = undefined;
        if (r.comOutras && lista.length > 1) {
          r.line = r.comOutras;
          // duas contas pagas pela metade: cada pergunta traz as frases dela, e o botão (ou um "só uma parte") não diria de qual é
          if (perguntou && d.esperando?.pagou) { delete d.esperando; delete r.botoes; botoesLivres = undefined; }
          perguntou = true;
        }
        // "foi no Pix", do pagamento que já estava anotado: diz o que mudou, e o recibo de antes não sai de novo
        const como = opts.refez && lista.length === 1 && r.undo.length ? disseComoPagou(it, d, today, Boolean(opts.eraNoCartao)) : null;
        if (como) { feitos.set(como, r.feito ?? r.line.replace(/\*/g, "")); delete r.feito; r.line = como; delete r.recibo; }
        if (r.fim) fim = { texto: r.fim, botoes: r.botoes, espera: d.esperando };
        if (!r.undo.length) soDito.add(r.line);
        else if (it.kind !== "retorno") coisas++;
        // o plano faz sem perguntar o que está claro: a volta vai sempre junto
        if (it.kind === "mudancas" && r.undo.length) duvida = true;
        if (gruposExtrato && it.kind === "contaFixa" && r.cadastro) r.undo.push(...tirarSoltasDasFixas(d, [it.conta], monthKeyOf(today)));
        if (r.cadastro) {
          if (posCadastro < 0) posCadastro = lines.length;
          cadastro.push(r.cadastro);
          if (gruposExtrato) doExtrato.push({ grupo: r.cadastro.grupo, nome: r.cadastro.nome, texto: r.cadastro.texto, undo: r.undo });
        } else if (r.line) lines.push(r.line);
        if (r.recibo) recibos.push(r.recibo);
        if (r.refez) refezAqui = r.refez;
        if (r.adiou) adiadas.push({ ...r.adiou, line: r.line });
        if (r.botoes) botoesLivres = r.botoes;
        if (r.porMenos) porMenos.push(r.porMenos);
        if (r.qualCartao != null) semQualCartao.push(r.qualCartao);
        undo.push(...r.undo);
        // "levei a TV por 850": era a compra de que falavam, e o assunto fecha
        if (it.kind === "gasto" && r.undo.length && d.ultimaCompra && eACompraFalada(it, d.ultimaCompra)) delete d.ultimaCompra;
        if (r.feito) feitos.set(r.line, r.feito);
        if (r.quieto) quietos.push(r.quieto);
        else if (r.undo.length) mudou = true;
        touched = r.month ?? touched;
        if (r.item && lista.length === 1) mudouUm = r.item;
        if (r.troca && lista.length === 1) trocou = r.troca;
        if (r.tirei) tirei = true;
        if (r.ficou) ficaram.push(...[r.ficou].flat());
      }
    }
    if (adiadas.length > 1) lines.splice(0, lines.length, ...juntarAdiadas(lines, adiadas, computeAll(datasetOf(d), today)));
    const tiradas = tirei ? tiradasDoSaldo(computeAll(datasetOf(d), today), d.saldos, today, true) : null;
    for (const nota of [tiradas && fraseDasTiradas(tiradas), ficaram.length && fraseDoQueFicou(d, computeAll(datasetOf(d), today), ficaram, today), undo.length && lista.length > 1 && lista.every((i) => i.kind === "pagar") && touched && touched < monthKeyOf(today) && asDeHoje(computeAll(datasetOf(d), today), today)]) if (nota) { lines.push(nota); soDito.add(nota); }
    let espera: Esperando | undefined;
    if (semResposta.length) {
      const q = perguntaDoQueFaltou(semResposta.map((x) => x[0]), semResposta.map((x) => x[1]), semResposta.length < pedidos.length, text, today);
      lines.push(q.texto);
      soDito.add(q.texto);
      if (q.refaz) espera = { nome: q.nome, entrada: false, em: new Date().toISOString(), refaz: q.refaz };
      botoesLivres = q.botoes;
      perguntou = duvida = true;
      // a frase de quem leu falava do que não foi anotado
      if (opts.veio) opts.veio.fala = undefined;
    }
    const daListaDeAntes = gruposExtrato ? aindaPorConferir(d, doExtrato) : [];
    if (doExtrato.length || daListaDeAntes.length) {
      // do extrato: a lista numerada para conferir ("sim" ou "tira o 3"), com o que o arquivo de antes trouxe e ninguém
      // conferiu ainda. Numerados de cima para baixo: primeiro o que entra, depois o que sai
      const todos = [...daListaDeAntes, ...doExtrato];
      let itens = [...todos.filter((x) => x.grupo === "ganho"), ...todos.filter((x) => x.grupo === "conta")].map((x, i) => ({ ...x, n: i + 1 }));
      d.revisaoExtrato = { em: new Date().toISOString(), itens };
      // dois arquivos lidos no mesmo instante: o outro pode ter trazido o mês que mostra que isto não se repete, e a
      // revisão dele passou antes de esta conta entrar. Confere de novo com tudo que já foi lido
      if (!opts.releitura && d.extrato) {
        reverPorConferir(d, recorrentes(semOsGanhosDela(d.extrato, d.incomes, d.settings.diaFixo ?? null), today), today);
        itens = (d.revisaoExtrato as Doc["revisaoExtrato"])?.itens ?? [];
        itens.forEach((x, i) => { x.n = i + 1; });
      }
      // no começo guiado, a lista é a pergunta que vem depois (uma vez só, com tudo que os arquivos trouxeram)
      if (!guiado && itens.length) lines.splice(Math.max(0, posCadastro), 0, resumoRevisao(itens));
    } else if (cadastro.length) {
      const resumo = resumoCadastro(cadastro);
      feitos.set(resumo, `cadastro de ${cadastro.slice(0, 6).map((x) => `${x.nome} (${money(x.mensal)})`).join(", ")}${cadastro.length > 6 ? ` e mais ${cadastro.length - 6}` : ""}`);
      lines.splice(posCadastro, 0, resumo);
      // "já", "caiu ontem": a resposta à pergunta do dia que passou
      const passou = perguntaDoDia(cadastro);
      if (passou && lista.length === cadastro.length) botoesLivres = passou.botoes;
      if (passou) d.esperando = { nome: "", entrada: false, em: new Date().toISOString(), ...(passou.sim ? { sim: passou.sim } : {}), um: passou.um };
    }
    // "Foi em qual cartão?" (não na aproximação: ela já pergunta se está certo, com os botões dela)
    const qual = semQualCartao.length && !opts.aproximacao ? perguntaQualCartao(d, semQualCartao) : null;
    if (qual) d.perguntaCartao = { ids: semQualCartao, em: new Date().toISOString() };
    const feitas = lines.filter((l) => !soDito.has(l));
    if (undo.length) ops.log(d, opts.source, mudou ? (lines.length ? (feitas.length ? feitas : lines).map((l) => feitos.get(l) ?? plain(l)).join(" | ") : `Extrato: ${doExtrato.map((x) => x.nome).join(", ")}`) : quietos.join(" e "), undo);
    const refez = refezAqui ?? opts.refez;
    if (undo.length && refez) { d.actions[d.actions.length - 1].refez = refez; mesmoDinheiro(d, undo, refez.volta); }
    if (undo.length && trocou) d.actions[d.actions.length - 1].troca = trocou;
    if (undo.length && mudouUm) d.actions[d.actions.length - 1].item = mudouUm;
    const pagou = lista.flatMap((x) => (x.kind === "pagar" ? [x.data] : []));
    if (undo.length && pagou.length === 1 && pagou[0] < today && (opts.intents || disseQuandoPagou(text))) d.actions[d.actions.length - 1].pagaEm = pagou[0];
    if (espera) d.esperando = espera;
    if (fim) d.esperando = fim.espera;
    // a mesma mensagem anotou outra coisa: o "desfazer" é dela
    if (undo.length && d.esperando?.semAnotar) delete d.esperando.semAnotar;
    // duas contas do ano na mesma mensagem: "já paguei" depois não diz qual delas
    if (d.esperando?.frase?.endsWith(", já paguei {v}") && lista.filter((i) => i.kind === "contaFixa" && i.anual).length > 1) delete d.esperando;
    // o Desfazer do cartão da conversa desfaz este registro (se ele ainda for o último)
    const acao = mudou ? d.actions[d.actions.length - 1]?.id : undefined;
    const dsf = datasetOf(d);
    const cf = computeAll(dsf, today);
    const fm = cf.months.find((v) => v.key === (touched ?? monthKeyOf(today))) ?? cf.overview.atual ?? undefined;
    const aperto = fm ? apertoDoMes(cf, fm, d, today) : null;
    if (mudou) {
      const falta = faltaExplicar(d, cf, mesDoComeco(d), explica);
      if (falta) lines.push(falta);
      else if (parado >= DIAS_PARA_VOLTAR) lines.push(`Ficaram ${parado} dias sem anotar. Quer achar para onde foi o dinheiro deles? Mande *voltei*.`);
    }
    // mexeu no que falta pagar ou receber (conta paga, conta nova, ganho que caiu)? Só aí a resposta traz essa linha
    const era = fm && c1.months.find((v) => v.key === fm.key), so = (k: Intent["kind"][]) => lista.every((i) => k.includes(i.kind));
    const contas = Boolean(gruposExtrato) || (!so(["gasto", "guardar"]) && Boolean(fm) && (lista.some((i) => i.kind === "recebimento") || !era || Math.abs(era.aPagar - fm!.aPagar) > 0.004 || Math.abs(era.aReceber - fm!.aReceber) > 0.004));
    // não soube onde pôr: um nome novo que ficou em Outros
    const semLugar = recibos.some((x) => (x.tipo ?? "gasto") === "gasto" && x.cat === "Outros" && d.bills.filter((b) => fold(b.conta) === fold(x.conta)).length < 2);
    const errou = { anotacoes: d.actions.filter((a) => a.source === "whatsapp").length, coisas, apagou: lista.some((i) => i.kind === "apagar"), duvida: duvida || semLugar || Boolean(qual) || repetidos.length > 0 };
    // a compra no cartão que só cai na fatura de outro mês: não mexe no de hoje, e o recibo diz em qual entra
    const ids = new Set(undo.flatMap((u) => (u.op === "deleteBill" ? [u.id] : u.op === "restoreBill" && !u.row.pago ? [u.row.id] : []))); // a de agora, ou o previsto que aconteceu
    const depois = gruposExtrato ? [] : d.bills.filter((b) => ids.has(b.id) && b.noCartao).flatMap((b) => { const f = faturaDaCompra(b, listaCartoes(d.settings)); return f && f.primeira > monthKeyOf(today) ? [{ valor: b.valor, parcelas: b.parcelas, fatura: f.primeira }] : []; });
    return { lines, changed: mudou, daDivida: !mudou && quietos.length > 0 && undo.some((u) => u.op === "setDividas"), gravou: undo.length > 0, fm, cf, dsf, recibos, metaGuardar: d.settings.metaGuardar, aperto, contei: fm ? paraAFrase(oQuePassouDoDia(cf, fm, d, today).contei) : [], ficam: fm?.key === monthKeyOf(today) ? ficamNaLista(cf, today) : [], acao, qual, contas, errou, depois, fim: fim?.texto, botoesLivres: fim ? fim.botoes : lista.length === 1 || perguntou || cadastro.length === lista.length ? botoesLivres ?? (porMenos.length === 1 && !perguntou ? porMenos : undefined) : porMenos.length === 1 ? porMenos : undefined };
  };

  const muda = lista.some((i) => MUDA.has(i.kind) || (i.kind === "conversa" && (i.contas || i.espera))) || quaisFaltam(lista, opts.anexo || gruposExtrato ? "" : text, today).some(Boolean);
  const gravar = (): Promise<ReturnType<typeof run>> => mutate(run).catch((e) => {
    // nada foi gravado: roda de novo sem o pedido que pedia o mês absurdo, e pergunta o dia dele
    if (!(e instanceof MesForaDoAlcance) || foraDoAlcance.has(agora)) throw e;
    foraDoAlcance.add(agora);
    return gravar();
  });
  const out = muda ? await gravar() : run(await readDoc());

  const desfez = lista.some((i) => i.kind === "desfazer");
  // o que a conversa do app desenha em cartões (o texto continua inteiro: é o do WhatsApp e o do app antigo)
  const cartoes: CartoesConversa = out.acao ? { acao: out.acao } : {};
  let ritmoCartao: RunResult["ritmo"];
  if (out.changed && out.fm) {
    const avisos = await avisarLimites(out.fm.key, today).catch(() => []);
    for (const av of avisos) out.lines.push(`Atenção: ${av.texto}`);
  }
  // passou do valor do dia: o puxão de orelha, uma vez por dia (notificação, e WhatsApp com a janela aberta)
  if (out.changed && out.fm?.key === monthKeyOf(today)) {
    const ritmo = await avisarRitmo(today, opts.source).catch(() => null);
    // pelo WhatsApp vai em card, depois da resposta; na conversa do app, numa linha
    if (ritmo && opts.source === "whatsapp") ritmoCartao = { cartao: ritmo.cartao, texto: `⚠️ *${ritmo.titulo}*\n${ritmo.texto}` };
    else if (ritmo) {
      out.lines.push(`Atenção: ${ritmo.texto}`);
      if (ritmo.numeros) cartoes.ritmo = { ...ritmo.numeros, texto: `Atenção: ${ritmo.texto}` };
    }
  }
  if (posMarcar) {
    const pagas = await posMarcar();
    if (pagas.length) posfacio = `${posfacio ? `${posfacio}\n\n` : ""}Marquei como pagas${doMesDeHoje(pagas)}: ${pagas.join(", ")}.`;
    if (linhaRecebidos) posfacio = `${posfacio ? `${posfacio}\n\n` : ""}${linhaRecebidos}`;
    if (!guiado) posfacio = `${posfacio ? `${posfacio}\n\n` : ""}${CONFERIR_SALDO}`;
    if (linhaDuvidasPos) posfacio = `${posfacio}\n\n${linhaDuvidasPos}`;
    // o que o extrato mostrou que caiu pode mudar o livre (valor real da comissão, ganho que só entrou este mês): o rodapé usa a conta de agora
    if (out.fm) {
      const chave = out.fm.key;
      const agora = computeAll(datasetOf(await readDoc()), today).months.find((v) => v.key === chave);
      if (agora) out.fm = agora;
    }
  }
  if (vrDoExtrato) {
    // o VR veio do extrato: o valor e o dia precisam ser confirmados por ela
    await mutate((d) => {
      d.confirmarVR = true;
    });
    // no começo guiado, o VR é conferido na lista do que se repete
    if (!guiado) posfacio = `${posfacio ? `${posfacio}\n\n` : ""}Sobre o seu VR: você vai receber em dinheiro? Se sim, confere o valor e o dia; se não for isso, mande, por exemplo, *VR 700, cai dia 3*. Se preferir deixar o VR separado do dinheiro do mês, mande *VR separado*.`;
  }
  // "a luz da praia é a sua conta Luz, ou é outra?": ela ainda não entrou
  if (soPaga && out.lines.some((l) => l.includes("Ainda não mudei nada"))) posfacio = posfacio.replace(soPaga, "").replace(/\n{3,}/g, "\n\n").trim();
  let reply = (opts.prefixo ? `${opts.prefixo}\n\n` : "") + (cabecalho ? `${cabecalho}\n\n` : "") + out.lines.join("\n\n") + (posfacio ? `\n\n${posfacio}` : "") + (out.qual ? `\n\n${out.qual.texto}` : "");
  // sem a lista no meio (no começo guiado ela é a pergunta que vem depois), sobram linhas vazias
  if (guiado) reply = reply.replace(/\n{3,}/g, "\n\n").trim();
  let fecho: RunResult["fecho"];
  // agenda, categorias e empréstimos não mexem no livre: sem o rodapé do mês
  const semRodape = lista.length > 0 && lista.every((i) => ["compromisso", "desmarcar", "categoriaNova", "regraCategoria", "emprestimo", "devolucao", "obrigado", "retorno", "conversa", "jeito", "separar", "naoCaiu"].includes(i.kind) || (i.kind === "fontes" && !i.fontes.some((f) => f.fixo && f.de != null)) || (i.kind === "remarcar" && /na sua agenda/.test(reply)) || (i.kind === "contaStatus" && i.tipo === "pergunta"));
  if ((out.changed || desfez) && !semRodape && !(guiado && gruposExtrato)) {
    // anotou gasto de hoje: quanto ainda dá hoje, no lugar do livre do mês (o aviso de ritmo, quando saiu agora, já diz isso)
    const f: Fecho = { mudou: out.changed, mes: out.fm?.key, hoje: out.recibos.some((x) => (x.tipo ?? "gasto") === "gasto" && x.data === today), contas: out.contas, compras: out.depois, recibos: out.recibos.length + lista.filter((i) => i.kind === "gastoPrevisto").length, errou: out.errou };
    if (out.depois.length) reply = reply.replaceAll(`\n${NO_CARTAO}`, "");
    // (o que mudou de data já diz como ficou o livre dos dois meses)
    const fim = fechar(f, lista.every((i) => i.kind === "adiarGanhos") ? null : out.fm, out.aperto, today, opts, reply, Boolean(ritmoCartao || cartoes.ritmo));
    if (fim.rodape) cartoes.rodape = fim.rodape;
    reply += fim.texto;
    fecho = { ...f, texto: fim.texto };
  }
  // (a dívida que mudou sem mexer no mês também tem volta, e ela fica sabendo)
  else if (out.daDivida && !desfez) { const f: Fecho = { mudou: true, mes: out.fm?.key, hoje: false, contas: false, compras: [], recibos: 0, errou: out.errou }, fim = fechar(f, null, out.aperto, today, opts, reply, false); reply += fim.texto; fecho = { ...f, texto: fim.texto }; }
  if (out.fim) reply = [reply.trimEnd(), out.fim].filter(Boolean).join("\n\n");
  // só o resumo: no WhatsApp vai o cartão em imagem (e, se ele falhar, o texto com as linhas em destaque)
  const soResumo = lista.length === 1 && lista[0].kind === "consulta" && (!lista[0].tipo || lista[0].tipo === "resumo") && (!lista[0].mes || lista[0].mes === monthKeyOf(today));
  // "quanto posso gastar": no app, o cartão com o valor por dia (vale só se o texto dele é o mesmo da resposta)
  const gastar = soResumo && out.fm ? cartaoGastar(out.fm, out.metaGuardar, today, out.aperto) : null;
  if (gastar && reply.includes(gastar.texto)) cartoes.gastar = gastar;
  // "quanto dá para gastar hoje?": o que ainda dá hoje (no WhatsApp, no mesmo cartão)
  const soHoje = lista.length === 1 && lista[0].kind === "consulta" && lista[0].tipo === "hoje" && !lista[0].de && !lista[0].mes && !lista[0].mereco && lista[0].vem == null;
  // as perguntas sempre levam os 3 botões: uma coisa que a pessoa ainda não usou, o próximo passo e "Ver tudo"
  const pedeGastar = soResumo && PEDE_GASTAR.test(fold(text));
  const botoes = (soResumo || soHoje) && out.fm ? botoesDaResposta(pedeGastar || soHoje ? "gastar" : "resumo", doc.dicas?.usadas ?? []) : (out.fim ? null : out.qual?.botoes) ?? out.botoesLivres;
  if (botoes) cartoes.botoes = botoes;
  await registrar(reply, out.recibos, cartoes);
  // marcou (ou mudou) algo com hora na agenda: o aviso sai no minuto certo, pela fila
  if (out.changed && lista.some((i) => i.kind === "compromisso" || i.kind === "remarcar")) await (await import("./naHora")).marcarNaHora();
  // no WhatsApp não dá para desenhar o cartão: vai um bloco de texto em destaque no lugar das linhas que ele cobre
  let zap = opts.source === "whatsapp" && out.recibos.length ? `${recibosWhatsApp(out.recibos)}\n\n${semLinhasDoRecibo(reply)}`.trim() : reply;
  let resumo: RunResult["resumo"];
  if (soResumo && opts.source === "whatsapp" && out.fm) {
    const dados = dadosResumo(out.fm, out.metaGuardar, today, out.aperto);
    const antes = (opts.prefixo ? `${opts.prefixo}\n\n` : "") + (cabecalho ? `${cabecalho}\n\n` : "");
    resumo = { dados, legenda: `${antes}${pedeGastar && !dados.faltaGanho ? fraseDoFimDoMes(dados.quando) : legendaResumo(dados)}${dados.faltaGanho ? `\n${FALTA_GANHO}` : ""}` };
    zap = `${antes}${textoResumo(dados, true)}${dados.faltaGanho ? `\n\n${FALTA_GANHO}` : ""}${posfacio ? `\n\n${posfacio}` : ""}`;
  }
  const antesDaResposta = (opts.prefixo ? `${opts.prefixo}\n\n` : "") + (cabecalho ? `${cabecalho}\n\n` : "");
  // no cartão em imagem, o que está separado vai na legenda
  const separado = opts.source === "whatsapp" && out.cf && (resumo || soHoje) ? separadoEmLinha(out.cf) : "";
  const porFora = out.fm && resumo ? guardadoEmLinha(out.fm) : "", antiga = resumo || soHoje ? antigasEmLinha(out.aperto, out.contei, out.ficam) : "";
  for (const x of resumo ? [porFora, separado, antiga].filter(Boolean) : []) { resumo!.legenda += `\n${x}`; zap += `\n\n${x}`; }
  let gastarZap: RunResult["gastar"];
  if (opts.source === "whatsapp" && out.fm && resumo && pedeGastar && gastar) gastarZap = { cartao: gastar, legenda: resumo.legenda };
  if (opts.source === "whatsapp" && out.fm && soHoje && out.fm.key === monthKeyOf(today)) {
    const h = cartaoHoje(out.fm, today, out.aperto);
    const dias = diasAteFim(out.fm, today);
    const linha = h.hoje && h.hoje.gasto > 0.004 ? `Hoje já saíram ${money(h.hoje.gasto)}.` : fraseDoFimDoMes(dias <= 1 ? "último dia do mês" : `faltam ${dias} dias`);
    gastarZap = { cartao: h, legenda: `${antesDaResposta}${linha}${antiga ? `\n${antiga}` : ""}${separado ? `\n${separado}` : ""}${semGanhoNoMes(out.fm, today) ? `\n${FALTA_GANHO}` : ""}` };
  }
  // só o fechamento da semana: no WhatsApp vai o cartão em imagem (e, se ele falhar, o texto)
  let semana: RunResult["semana"];
  const pedidoSemana = lista.length === 1 && lista[0].kind === "consulta" && lista[0].tipo === "semana" ? lista[0] : null;
  const soSemana = Boolean(pedidoSemana) && !pedidoSemana?.semValores;
  const dadosSem = soSemana && opts.source === "whatsapp" && out.cf ? dadosSemana(out.cf, today, out.dsf, out.aperto) : null;
  if (dadosSem) {
    const antes = (opts.prefixo ? `${opts.prefixo}\n\n` : "") + (cabecalho ? `${cabecalho}\n\n` : "");
    semana = { dados: dadosSem, legenda: `${antes}${legendaSemana(dadosSem)}` };
  }
  let semValores: RunResult["semValores"];
  if (pedidoSemana?.semValores && opts.source === "whatsapp" && out.cf) {
    const s = dadosSemana(out.cf, fimDaSemana(today), out.dsf);
    const v = s ? semanaSemValores(s) : null;
    if (v) semValores = { dados: v, legenda: LEGENDA_SEM_VALORES };
  }
  return { reply, ...(out.fim ? { perguntaDoPlano: out.fim } : {}), ...(fecho ? { fecho } : {}), ...(out.gravou ? { gravou: true as const } : {}), ...(zap !== reply ? { whatsapp: zap } : {}), ...(out.recibos.length ? { recibos: out.recibos, ...(out.fm && cartoes.rodape && !semGanhoNoMes(out.fm, today) ? { faixa: { rotulo: cartoes.rodape.rotulo, valor: money(cartoes.rodape.valor) } } : {}) } : {}), ...(resumo ? { resumo } : {}), ...(gastarZap ? { gastar: gastarZap } : {}), ...(botoes ? { botoes } : {}), ...(semana ? { semana } : {}), ...(semValores ? { semValores } : {}), ...(retratoNovo ? { retrato: retratoNovo } : {}), ...(ritmoCartao ? { ritmo: ritmoCartao } : {}), changed: out.changed || desfez, headline: plain(out.lines[0] ?? (gruposExtrato && out.changed ? "Li o seu extrato" : "")).split("\n")[0], intents: lista, claude: viaClaude };
}
