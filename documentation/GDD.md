# THRONE: documento de design

## Conceito

Estratégia medieval para 2 a 8 jogadores em um mapa compartilhado. Todos planejam em segredo e ao mesmo tempo; a rodada se resolve e as batalhas são encenadas em pixel art. Ninguém comanda soldados durante a luta: o que decide é a preparação.

## O que o jogo quer provocar

| Sensação | Sistema que a sustenta |
|---|---|
| Crescer de vila a império | castelo em cinco estágios e construções visíveis no mapa |
| Incerteza justa | sorte limitada a ±15% e previsão de chance antes de atacar |
| Medo do vizinho | neblina, estimativas vagas e espionagem |
| A facada nas costas | tratados podem ser quebrados, com custo de reputação |
| O cerco épico | muralha, portão, ruas e castelo em etapas |
| A queda por descuido | fome, dívida, moral e revoltas |

## Ciclo

1. **Ler** o relatório da rodada e assistir às batalhas.
2. **Decidir** entre investir, defender, negociar ou atacar.
3. **Ordenar** obras, tropas, marchas, pesquisa, espiões e expedições. Os recursos ficam reservados na hora.
4. **Confirmar** e aguardar os rivais.

## Decisões de design

- **Reserva imediata.** Uma ordem reserva custo e tropas. Não é possível gastar a mesma moeda duas vezes nem descobrir a falta só no fim da rodada.
- **Previsão honesta.** A renda prevista é a renda recebida. A chance de batalha usa só o que o reino sabe; informação velha engana.
- **Muralha pede máquina.** Números sozinhos não tomam uma cidade murada. Isso dá função às máquinas de cerco e tempo ao defensor.
- **Guerra revela a capital inimiga**, mas não suas tropas nem obras. Evita guerras sem alvo e mantém o valor da espionagem.
- **Terras em paz são fechadas.** Passagem é moeda de negociação. Em guerra, só fortificações e exércitos bloqueiam.
- **Traição permitida, nunca gratuita.** Rompe tratados, inicia guerra e fica pública na reputação.
- **Vassalagem como saída.** O derrotado segue jogando, com tributo, e pode se rebelar.
- **IA sem trapaça.** Usa as mesmas ordens, validações e neblina.

## Ritmo

| Predefinição | Rodadas | Perfil |
|---|---|---|
| Conflito Rápido | 18 | recursos fartos, mapa pequeno, obras aceleradas |
| Era dos Reinos | 35 | equilíbrio entre economia, diplomacia e guerra |
| Conquista dos Reinos | sem limite | até restar um reino |

## Identidade

- Pixel art com base 960×540, contornos escuros, luz vinda da esquerda e a paleta do projeto.
- Interface de madeira, pedra, pergaminho e metal. O ouro marca o que é importante.
- Oito cores de reino em bandeiras, uniformes, fronteiras e castelos.
- Trilha própria: alaúde e flauta na gestão, cordas graves na diplomacia, tambores e metais na guerra. A tensão sobe quando um inimigo se aproxima.

## Referências

Números e tabelas: [GAME_RULES.md](GAME_RULES.md). Combate: [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md). Técnica: [ARCHITECTURE.md](ARCHITECTURE.md).
