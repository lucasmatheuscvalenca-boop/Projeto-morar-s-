# Em andamento

Cópias de segurança do que ainda não foi publicado, para não se perder se a máquina de trabalho sumir. Saem daqui quando cada parte for ao ar.

Para abrir: `gunzip -c parte2.patch.gz | patch -p1`, sobre a versão de cada uma (parte 3a: `ed29ed1`; parte 2: `ce02ead`).

- `parte2.patch.gz`: mudar, dividir e apagar o que a pessoa tem a receber (só no modo teste).
- `parte3a.patch.gz`: o mesmo para as contas (só no modo teste). Foi feita sobre uma versão mais antiga: juntar com a parte 2 antes de publicar.
- `parte-da-conta.patch.gz`: "paguei 500 do aluguel" pergunta se foi só uma parte (para todos). Aplicar sobre a versão de 30/12 com o dia 1º e o total da fatura.
