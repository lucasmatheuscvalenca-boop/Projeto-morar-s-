# Em andamento

Cópias de segurança do que ainda não foi publicado, para não se perder se a máquina de trabalho sumir. Saem daqui quando cada parte for ao ar.

Para abrir: `gunzip -c parte2.patch.gz | patch -p1`, sobre a versão de cada uma (parte 3a: `ed29ed1`; as outras: `ce02ead`).

- `parte2.patch.gz`: mudar, dividir e apagar o que a pessoa tem a receber (só no modo teste).
- `parte3a.patch.gz`: o mesmo para as contas (só no modo teste). Foi feita sobre uma versão mais antiga: juntar com a parte 2 antes de publicar.
- `dia-1-e-fatura.patch.gz`: as duas partes que vão juntas ao ar, para todos, antes de 1/1: pagar uma conta e deixar a outra para depois; e o total dito da fatura troca o valor antigo, em vez de somar.
- `parte-da-conta.patch.gz`: "paguei 500 do aluguel" pergunta se foi só uma parte. Aplicar depois de `dia-1-e-fatura.patch.gz`.
