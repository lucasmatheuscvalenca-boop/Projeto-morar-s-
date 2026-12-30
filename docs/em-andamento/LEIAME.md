# Em andamento

Cópias de segurança do que ainda não foi publicado, para não se perder se a máquina de trabalho sumir. Saem daqui quando cada parte for ao ar.

Para abrir: `gunzip -c parte2.patch.gz | patch -p1`, sobre a versão de cada uma (parte 3a: `ed29ed1`; as outras: `ce02ead`).

- `parte2.patch.gz`: mudar, dividir e apagar o que a pessoa tem a receber (só no modo teste).
- `parte3a.patch.gz`: o mesmo para as contas (só no modo teste). Foi feita sobre uma versão mais antiga: juntar com a parte 2 antes de publicar.
- `parteB-dia-1.patch.gz`: pagar uma conta e deixar a outra para depois (para todos; tem de ir ao ar antes de 1/1).
- `fatura-total.patch.gz`: o total dito da fatura troca o valor antigo, em vez de somar (para todos).
