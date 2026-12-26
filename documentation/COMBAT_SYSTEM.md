# Sistema de combate

Código: `engine/src/battle.ts`. Contrato: `shared/src/battle.ts`. Testes: `engine/test/battle.test.ts`.

## Princípios

- `simulateBattle(entrada)` é uma função pura. A mesma entrada com a mesma seed devolve o mesmo registro, quadro a quadro.
- O motor não conhece sprites nem Godot. Ele devolve um `BattleRecord`: grupos, quadros, ações, linha do tempo e resultado.
- O cliente só encena o registro. O número de soldados vivos em cada quadro vem do servidor, então o que se vê é o que aconteceu.

## Preparação

Cada unidade de cada exército ou guarnição vira um grupo. O defensor divide a guarnição entre defesa externa, muralhas, castelo e reserva. Sem muralha, quem estaria nela luta fora. Atiradores tendem às muralhas e a cavalaria tende ao campo.

Multiplicadores de ataque e defesa:

| Fator | Efeito |
|---|---|
| Tecnologia, arsenal e artefatos | somam percentuais ao reino |
| General | 1,5% por nível, mais as características |
| Experiência da tropa | até +25% |
| Terreno | bônus do bioma para o defensor e fator próprio para a cavalaria |
| Clima | chuva, tempestade, névoa e neve reduzem os atiradores; neve reduz a cavalaria |
| Estratégia | cada opção tem ganho e contrapartida |

## Dano por instante

```
dano = homens × frente × ataque × 0,24 × vantagem × tipo_contra_armadura
       × 10 / (10 + 1,1 × defesa) × cobertura × sorte × variação
```

- **frente**: só parte do exército maior alcança o inimigo: `(inimigos × 0,95 + 18) / combatentes`, com teto de 1.
- **sorte**: sorteada uma vez por lado, de ±15%. **variação**: ±15% por golpe.
- O dano se divide em 65% no alvo principal e 35% nos demais.
- Os dois lados golpeiam ao mesmo tempo; ninguém ganha por agir primeiro.

## Moral

A moral cai conforme a vida perdida e sobe conforme o dano causado. Abaixo de 14 o lado foge (28 para um atacante cauteloso); há uma pequena chance de reagrupar. "Última resistência" nunca foge. A morte do general custa 22 pontos.

## Etapas

| Etapa | O que ocorre |
|---|---|
| `march` | chegada |
| `recon` | estimativa, armadilhas e ataque surpresa de emboscada |
| `clash` | combate externo; os dois primeiros instantes são só de projéteis |
| `siege` | aríete no portão, catapultas e trabucos na muralha, torre e escadas |
| `invasion` | luta nas ameias |
| `inner` | ruas da cidade, com a reserva |
| `keep` | guarda real e dano ao castelo |
| `result` | perseguição, feridos, generais e saque |

Batalhas de campo pulam as etapas de cerco. No cerco prolongado o atacante pode manter posição e continuar na rodada seguinte.

### Fortificações

- Muralha: 420 de vida por nível. Portão: 320 por nível, mais a casa do portão.
- Fosso atrasa e enfraquece o aríete. Torres disparam. Armadilhas ferem a vanguarda (até 9%).
- Uma maioria esmagadora (mais de 2 vezes a defesa, acrescida de 0,5 por nível de muralha) toma as ameias mesmo sem brecha.
- O castelo tem vida própria e o dano persiste entre rodadas.
- Cidade vazia, ou com a defesa em fuga, não segura ninguém: os atacantes entram e golpeiam o castelo.

## Balanceamento medido

Percentual de vitória do atacante em simulações repetidas:

| Cenário | Vitória |
|---|---|
| 100 infantes contra 100, campo aberto | perto de 50% |
| 200 infantes contra 100, campo aberto | mais de 95% |
| 60 cavaleiros leves contra 80 lanceiros | menos de 10% |
| 200 contra 100, muralha de nível 1 | 96% |
| 200 contra 150, muralha de nível 1, sem máquinas | 0% |
| o mesmo, com 3 aríetes | 100% |
| 200 com 3 aríetes contra 150, muralha de nível 3 | 95% |

A lição pretendida: muralhas pedem máquinas de cerco, e lanças pedem algo que não seja cavalaria.

## Segredo

O registro completo só é enviado a quem participou ou enxergava o território no momento. Os demais recebem no máximo o resumo público. A regra fica em `canSeeBattle` e é aplicada pelo servidor.
