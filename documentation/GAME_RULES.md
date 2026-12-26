# Regras do THRONE

> Arquivo gerado por `node tools/export-rules.mjs` a partir de `shared/src/content`. Não edite à mão.
> Fórmulas de combate: [COMBAT_SYSTEM.md](COMBAT_SYSTEM.md).

## A rodada

Todos planejam ao mesmo tempo e em segredo. Quando todos confirmam, ou o relógio do servidor zera, a rodada é resolvida nesta ordem:

1. **Economia**: as ordens são pagas, a renda prevista entra e as tropas recebem.
2. **Espionagem**: os espiões agem antes de os exércitos partirem.
3. **Movimento e batalhas**: marchas, interceptações, emboscadas e cercos.
4. **Masmorras e eventos**.
5. **Consequências**: obras, feridos, população, moral, revoltas, tratados e condições de vitória.

A previsão de renda mostrada na tela usa a mesma função que resolve a rodada.

## Economia

- **Imposto**: população × alíquota × 0,75 de ouro, multiplicado pela moral. Acima de 15% derruba a moral; abaixo, melhora.
- **Administração**: cada reino governa 3 territórios mais o bônus de castelo, prefeitura e tecnologias. Cada território excedente tira 7% da arrecadação (mínimo de 40%).
- **Armazém**: 700 de cada recurso mais os bônus. Ouro tem quatro vezes esse limite.
- **Tropas**: guarnições custam 80% da manutenção; exércitos em campo custam 100%.
- **Fome e dívida**: cada rodada seguida pesa mais na moral. A partir da segunda há deserção, e a partir da segunda rodada de fome há mortes.

## Moral

| Moral | Estado |
|---|---|
| 90 a 100 | Excepcional |
| 70 a 89 | Satisfeita |
| 50 a 69 | Estável |
| 30 a 49 | Insatisfeita |
| 10 a 29 | Revoltosa |
| 0 a 9 | Colapso social |

A cada rodada a moral anda 35% do caminho até o valor-alvo, que soma impostos, cultura, fome, soldos atrasados, guerra, superlotação, ocupação e eventos. Moral baixa e pouca guarnição causam revoltas.

## Recursos

| Recurso | Uso |
|---|---|
| Ouro | Move tudo: obras, tropas, diplomacia e comércio. |
| Madeira | Construções, máquinas de cerco e navios. |
| Pedra | Castelos, torres e muralhas. |
| Ferro | Armas, armaduras e tropas de elite. |
| Alimentos | Sustentam o povo e os exércitos. |
| Conhecimento arcano | Pesquisa e estruturas mágicas. |
| Influência | Diplomacia, acordos e espionagem. |

## Biomas

| Bioma | Marcha | Defesa | Emboscada | Cavalaria | Descrição |
|---|---|---|---|---|---|
| Planície | ×1 | +0% | 0% | ×1.2 | Campos abertos, boas colheitas e terreno ideal para cavalaria. |
| Floresta | ×1.5 | +10% | 35% | ×0.8 | Madeira em abundância e esconderijos para emboscadas. |
| Montanha | ×2 | +25% | 25% | ×0.65 | Passagens estreitas, defesa natural e minério. |
| Pântano | ×2 | +8% | 20% | ×0.6 | Marcha lenta, criaturas e doenças. |
| Deserto | ×1.5 | +0% | 5% | ×1 | Recursos escassos, oásis e ruínas antigas. |
| Terras nevadas | ×1.8 | +12% | 10% | ×0.75 | Nevascas e marcha penosa, com recursos raros. |

## Construções

O custo de cada nível é o do nível anterior multiplicado pelo crescimento da obra. Terras em cerco não constroem.

### Administrativas

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Castelo | 5 | 200 ouro, 150 madeira, 200 pedra | 2 | Centro administrativo e último refúgio do reino. |
| Prefeitura | 3 | 150 ouro, 100 madeira, 60 pedra | 1 | Organiza a coleta de impostos e permite governar mais terras. |
| Mercado | 3 | 100 ouro, 80 madeira | 1 | Permite trocar recursos e gera renda. |
| Armazém | 3 | 100 madeira, 40 pedra | 1 | Guarda mais recursos e protege parte deles de saques. |
| Casa do conselho | 3 | 160 ouro, 80 madeira, 80 pedra | 1 | Diplomatas e tratados especiais. |

### Econômicas

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Fazenda | 4 | 40 ouro, 50 madeira | 1 | Campos cultivados que alimentam o reino. |
| Moinho | 3 | 80 ouro, 90 madeira, 20 pedra | 1 | Mói o grão e multiplica a colheita local. |
| Serraria | 4 | 50 ouro, 30 madeira | 1 | Transforma floresta em madeira. |
| Pedreira | 4 | 60 ouro, 60 madeira | 1 | Corta blocos de pedra da rocha viva. |
| Mina | 4 | 80 ouro, 70 madeira, 20 pedra | 1 | Extrai ferro e outros minerais. |
| Ferraria | 3 | 100 ouro, 60 madeira, 40 pedra, 30 ferro | 1 | Forja armas e reduz o custo de equipar tropas. |
| Oficina | 3 | 140 ouro, 140 madeira, 30 ferro | 1 | Constrói máquinas de cerco. |
| Porto | 3 | 140 ouro, 150 madeira, 30 pedra | 1 | Comércio e transporte por água entre territórios costeiros. |

### Militares

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Quartel | 3 | 80 ouro, 80 madeira, 20 pedra | 1 | Treina infantaria e lanceiros. |
| Campo de arqueiros | 3 | 80 ouro, 110 madeira | 1 | Treina arqueiros e besteiros. |
| Estábulo | 3 | 130 ouro, 120 madeira, 80 alimentos | 1 | Cria montarias e treina cavalaria. |
| Academia militar | 3 | 260 ouro, 120 madeira, 160 pedra, 40 ferro | 1 | Forma cavaleiros de elite e oficiais. |
| Arsenal | 3 | 200 ouro, 80 madeira, 80 pedra, 80 ferro | 1 | Melhora armas e armaduras de todo o exército. |
| Campo de treinamento | 3 | 110 ouro, 100 madeira | 1 | Tropas recrutadas aqui já chegam experientes. |
| Torre de vigia | 3 | 40 ouro, 60 madeira, 30 pedra | 1 | Amplia a visão e revela emboscadas e espiões. |
| Quartel-general | 3 | 260 ouro, 140 madeira, 140 pedra | 1 | Comando central: exércitos mais rápidos e coesos. |

### Defensivas

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Muralhas | 4 | 60 ouro, 40 madeira, 140 pedra | 1 | Pedra entre o inimigo e o seu povo. |
| Torres de arqueiros | 3 | 90 ouro, 60 madeira, 90 pedra | 1 | Disparam sem parar contra invasores. |
| Portão fortificado | 3 | 70 ouro, 50 madeira, 90 pedra, 20 ferro | 1 | Reforça a entrada contra aríetes. |
| Fosso | 2 | 90 ouro, 40 madeira, 40 pedra | 1 | Atrasa máquinas de cerco e o assalto às muralhas. |
| Armadilhas | 3 | 50 ouro, 60 madeira, 10 ferro | 1 | Estacas e fossos ocultos ferem a vanguarda inimiga. |
| Baluarte | 3 | 220 ouro, 280 pedra, 40 ferro | 1 | Fortificação avançada que cobre toda a muralha. |

### Sociais

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Taverna | 3 | 70 ouro, 80 madeira | 1 | Alegra o povo e atrai aventureiros e mercenários. |
| Igreja | 3 | 100 ouro, 50 madeira, 80 pedra | 1 | Conforta o povo e traz influência religiosa. |
| Hospital | 3 | 120 ouro, 60 madeira, 60 pedra | 1 | Recupera feridos e contém epidemias. |
| Praça central | 3 | 110 ouro, 80 pedra | 1 | Festas, feiras e orgulho do reino. |
| Moradias | 4 | 50 ouro, 80 madeira | 1 | Mais casas, mais gente, mais impostos. |
| Biblioteca | 3 | 130 ouro, 90 madeira, 40 pedra | 1 | Copistas e estudiosos aceleram a pesquisa. |

### Especiais

| Construção | Níveis | Custo inicial | Rodadas | Função |
|---|---|---|---|---|
| Torre arcana | 3 | 200 ouro, 140 pedra, 20 ferro | 1 | Destila conhecimento arcano das estrelas. |
| Academia de magia | 3 | 320 ouro, 200 pedra, 40 conhecimento arcano | 1 | Estuda segredos que mudam o rumo das guerras. |
| Templo antigo | 3 | 300 ouro, 260 pedra, 60 conhecimento arcano | 1 | Erguido sobre ruínas, concede bênçãos raras. |
| Monumento real | 3 | 350 ouro, 320 pedra, 40 ferro | 2 | Sua glória gravada em pedra. Gera prestígio a cada rodada. |
| Maravilha do reino | 1 | 3500 ouro, 2000 madeira, 3000 pedra, 700 ferro, 200 conhecimento arcano, 150 influência | 6 | Obra monumental que pode encerrar a disputa pelo trono. |

O castelo evolui em cinco estágios visuais: Fortaleza de madeira, Castelo de pedra, Castelo fortificado, Castelo com torres e muralhas, Fortaleza real monumental.

## Unidades

| Unidade | Tipo | Vida | Ataque | Defesa | Alcance | Velocidade | Dano | Armadura | Custo | Forte contra |
|---|---|---|---|---|---|---|---|---|---|---|
| Milícia | infantaria | 8 | 3 | 1 | 0 | 3 | impacto | leve | 1 ouro, 1 alimentos | nenhum |
| Infantaria | infantaria | 14 | 5 | 4 | 0 | 3 | corte | média | 4 ouro, 1 ferro, 1 alimentos | lanças ×1.35 |
| Lanceiro | lanças | 13 | 4.5 | 4 | 0 | 3 | perfuração | média | 3 ouro, 2 madeira, 1 alimentos | cavalaria ×2.2 |
| Arqueiro | atiradores | 10 | 6.5 | 1.5 | 6 | 3 | perfuração | leve | 4 ouro, 2 madeira, 1 alimentos | infantaria ×1.1, lanças ×1.15 |
| Besteiro | atiradores | 10 | 9.5 | 2 | 5 | 2.5 | perfuração | média | 7 ouro, 2 madeira, 2 ferro, 1 alimentos | cavalaria ×1.25, infantaria ×1.2 |
| Cavalaria leve | cavalaria | 15 | 6 | 2 | 0 | 6 | corte | leve | 8 ouro, 4 alimentos | atiradores ×1.7 |
| Cavalaria pesada | cavalaria | 24 | 10 | 6 | 0 | 4.5 | corte | pesada | 15 ouro, 5 ferro, 5 alimentos | infantaria ×1.4, atiradores ×1.7 |
| Cavaleiro de elite | cavalaria | 36 | 14 | 9 | 0 | 4 | corte | pesada | 32 ouro, 12 ferro, 8 alimentos | infantaria ×1.4, atiradores ×1.5 |
| Mercenário | infantaria | 16 | 7 | 4 | 0 | 3 | corte | média | 14 ouro | lanças ×1.2 |
| Aríete | cerco | 120 | 2 | 8 | 0 | 2 | cerco | estrutura | 45 ouro, 60 madeira, 10 ferro | nenhum |
| Catapulta | cerco | 70 | 45 | 2 | 9 | 1.8 | cerco | estrutura | 80 ouro, 80 madeira, 30 pedra, 15 ferro | nenhum |
| Trabuco | cerco | 80 | 40 | 2 | 12 | 1.4 | cerco | estrutura | 150 ouro, 140 madeira, 60 pedra, 30 ferro | nenhum |
| Torre de cerco | cerco | 200 | 0 | 10 | 0 | 1.5 | cerco | estrutura | 90 ouro, 120 madeira, 20 ferro | nenhum |

### Monstros

| Criatura | Vida | Ataque | Defesa | Descrição |
|---|---|---|---|---|
| Aventureiro | 30 | 10 | 5 | Exploradores de masmorras em busca de fama e ouro. |
| Bandido | 10 | 4.5 | 2 | Salteadores que dominam terras sem dono. |
| Goblin | 12 | 5 | 1 | Pequenos, covardes e numerosos. |
| Esqueleto | 16 | 6 | 3 | Não sentem medo nem cansaço. |
| Orc | 32 | 10 | 4 | Brutos sedentos por batalha. |
| Troll | 280 | 55 | 7 | Regenera feridas e esmaga escudos. |
| Dragão | 1500 | 190 | 14 | Antigo, orgulhoso e coberto de escamas. |

## Marcha e suprimento

- A unidade mais lenta dita o ritmo; terreno, rios, clima e estação pesam.
- Terras amigas aceleram a marcha. Terras de quem está em paz com você são fechadas.
- Em guerra é possível atravessar terra inimiga sem muralha, castelo ou exército.
- Um exército está abastecido se houver caminho livre de até 3 passos até terra amiga. Sem isso gasta provisões e, depois, perde moral e homens.
- Portos ligam territórios amigos pelo mar.

## Tecnologias

### Economia

| Tecnologia | Exige | Custo | Rodadas | Efeito |
|---|---|---|---|---|
| Agricultura avançada | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +20% alimentos |
| Mineração | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +20% pedra e ferro |
| Comércio | Agricultura avançada | 200 ouro, 40 conhecimento arcano | 3 | +15% ouro e trocas melhores |
| Administração | Mineração | 200 ouro, 40 conhecimento arcano | 3 | +15% impostos, +4 territórios |
| Logística | Comércio, Administração | 350 ouro, 80 conhecimento arcano | 4 | +15% velocidade, -20% consumo dos exércitos |

### Militar

| Tecnologia | Exige | Custo | Rodadas | Efeito |
|---|---|---|---|---|
| Metalurgia | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +6% ataque; besteiros |
| Armaduras | Metalurgia | 200 ouro, 40 conhecimento arcano | 3 | +10% defesa |
| Armas avançadas | Armaduras | 350 ouro, 80 conhecimento arcano | 4 | +12% ataque |
| Cavalaria pesada | Metalurgia | 200 ouro, 40 conhecimento arcano | 3 | +10% cavalaria; cavalaria pesada e elite |
| Engenharia de cerco | Metalurgia | 200 ouro, 40 conhecimento arcano | 3 | +20% dano de cerco; catapultas e trabucos |

### Defesa

| Tecnologia | Exige | Custo | Rodadas | Efeito |
|---|---|---|---|---|
| Muralhas reforçadas | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +25% resistência de muralhas e portões |
| Armadilhas | nenhum | 100 ouro, 15 conhecimento arcano | 2 | Libera armadilhas; +1 nível efetivo |
| Torres avançadas | Muralhas reforçadas | 200 ouro, 40 conhecimento arcano | 3 | +30% dano das torres |
| Fortificações | Torres avançadas | 350 ouro, 80 conhecimento arcano | 4 | +10% defesa em fortificações |
| Defesa contra cerco | Torres avançadas, Armadilhas | 350 ouro, 80 conhecimento arcano | 4 | -25% dano de cerco sofrido |

### Conhecimento

| Tecnologia | Exige | Custo | Rodadas | Efeito |
|---|---|---|---|---|
| Cartografia | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +1 visão e -15% custo de terreno |
| Medicina | nenhum | 100 ouro, 15 conhecimento arcano | 2 | +20% feridos recuperados, menos epidemias |
| Diplomacia | Cartografia | 200 ouro, 40 conhecimento arcano | 3 | +6 influência por rodada, espiões melhores |
| Alquimia | Medicina | 200 ouro, 40 conhecimento arcano | 3 | +10% ouro, +10% dano de cerco |
| Magia | Diplomacia, Alquimia | 550 ouro, 140 conhecimento arcano | 5 | +30% conhecimento, +8% ataque e defesa |

## Diplomacia

| Tratado | Descrição |
|---|---|
| Paz | Encerra a guerra entre os reinos. |
| Não agressão | Ninguém ataca durante o prazo combinado. |
| Aliança | Defesa mútua, passagem livre e visão compartilhada. |
| Comércio | Troca de recursos a cada rodada pelo prazo combinado. |
| Apoio militar | Ambos entram em guerra contra um alvo comum. |
| Cessão territorial | Entrega um território em troca de recursos. |
| Vassalagem | O vassalo paga tributo e recebe proteção. |
| Resgate | Liberta um prisioneiro mediante pagamento. |

Atacar quem tem pacto com você é permitido: conta como **traição**, rompe os tratados, inicia a guerra e derruba sua reputação perante todos.

## Espionagem

| Missão | Custo | Dificuldade | Efeito |
|---|---|---|---|
| Investigar exércitos | 40 ouro, 6 influência | 25% | Revela tropas e posições. |
| Descobrir recursos | 30 ouro, 5 influência | 20% | Revela o tesouro inimigo. |
| Identificar construções | 30 ouro, 5 influência | 20% | Mapeia as construções da capital. |
| Descobrir alianças | 50 ouro, 8 influência | 30% | Expõe tratados secretos. |
| Sabotar estrutura | 90 ouro, 15 influência | 45% | Danifica uma construção inimiga. |
| Roubar recursos | 60 ouro, 15 influência | 45% | Desvia parte do tesouro. |
| Plantar informação falsa | 60 ouro, 10 influência | 30% | O alvo verá suas forças maiores do que são por 3 rodadas. |
| Detectar planos | 70 ouro, 12 influência | 40% | Descobre para onde marcham os exércitos do alvo. |

Um espião capturado vira prisioneiro: quem o prende pode executar, libertar ou negociar resgate.

## Masmorras

| Masmorra | Biomas | Criaturas | Chefe | Artefatos possíveis |
|---|---|---|---|---|
| Cripta esquecida | Planície, Floresta, Pântano | Esqueleto | Guardião da Cripta | Relíquia de proteção, Tomo arcano |
| Mina abandonada | Montanha, Terras nevadas | Goblin | Chefe Mastiga-Pedra | Escudo ancestral |
| Fortaleza amaldiçoada | Planície, Montanha, Terras nevadas | Esqueleto, Orc | Castelão Maldito | Espada dos antigos reis, Escudo ancestral |
| Caverna de dragões | Montanha, Deserto, Terras nevadas | Goblin, Orc | Vharok, o Rubro | Coração de dragão, Coroa da prosperidade |
| Templo antigo | Deserto, Pântano | Esqueleto, Goblin | Ídolo Desperto | Cálice da colheita, Tomo arcano |
| Ruínas élficas | Floresta, Planície | Goblin, Orc | Guardião de Raízes | Bússola élfica, Cálice da colheita |
| Catacumbas subterrâneas | Planície, Deserto, Pântano, Floresta | Esqueleto, Goblin | Rei dos Ossos | Coroa da prosperidade, Espada dos antigos reis |

## Artefatos

| Artefato | Efeito | Duração |
|---|---|---|
| Coroa da prosperidade | +15% ouro e povo mais feliz. | permanente |
| Espada dos antigos reis | +10% ataque de todas as tropas. | permanente |
| Escudo ancestral | +10% defesa de todas as tropas. | permanente |
| Relíquia de proteção | +30% resistência das muralhas por 10 rodadas. | 10 rodadas |
| Tomo arcano | +8 conhecimento por rodada e pesquisa mais rápida. | permanente |
| Coração de dragão | Exércitos sem medo: +15 de moral e +8% ataque. | permanente |
| Bússola élfica | Marcha 20% mais rápida e enxerga mais longe. | permanente |
| Cálice da colheita | +25% alimentos por 12 rodadas. | 12 rodadas |

## Características de generais

| Característica | Descrição |
|---|---|
| Estrategista | Lê o campo de batalha antes de todos. |
| Agressivo | Investidas devastadoras, menos cautela. |
| Defensivo | Cede terreno a preço de sangue. |
| Inspirador | As tropas lutam até o fim ao seu lado. |
| Impiedoso | Persegue quem foge e não faz prisioneiros. |
| Especialista em cerco | Nenhuma muralha resiste por muito tempo. |

## Eventos

| Evento | Alcance | Efeito |
|---|---|---|
| Inverno rigoroso | mundo | Neve cobre as estradas: -30% alimentos e marcha mais lenta. |
| Seca | mundo | Os rios minguam: -25% alimentos. |
| Epidemia | reino | A peste se espalha e leva parte da população. |
| Praga agrícola | reino | As lavouras apodrecem: -40% alimentos. |
| Rebelião | reino | Rebeldes tomam em armas um dos seus territórios. |
| Descoberta de minério | reino | Um novo veio enriquece as minas de um território. |
| Ataque de monstros | reino | Criaturas atacam um território desprotegido. |
| Mercadores estrangeiros | reino | Caravanas exóticas: ouro extra e trocas melhores. |
| Migração populacional | reino | Famílias inteiras chegam em busca de vida nova. |
| Dragão nos céus | mundo | Uma sombra cruza os territórios e o povo treme. |
| Descoberta de ruínas | mundo | Uma nova masmorra foi encontrada. |
| Casamento entre nobres | reino | Festa real: influência, moral e prestígio. |
| Festa da colheita | reino | Celeiros cheios e povo em festa. |
| Fome | reino | Sem alimentos, o povo morre ou parte. |
| Protestos | reino | O povo toma as ruas contra os impostos. |
| Chegada de refugiados | reino | Gente que foge da guerra busca abrigo no seu reino. |
| Celebração de vitória | reino | O reino comemora o triunfo do exército. |

## Vitória

A primeira condição ativa que alguém atingir encerra a partida. No limite de rodadas vence a maior pontuação.

| Condição | Como |
|---|---|
| Dominação militar | Elimine ou submeta todos os rivais. |
| Dominação territorial | Controle a porcentagem definida do mapa. |
| Vitória econômica | Acumule a riqueza definida. |
| Vitória diplomática | Alcance a influência definida com pactos com metade dos reinos. |
| Prestígio | Acumule prestígio com obras, conquistas e feitos. |
| Maravilhas | Conclua as maravilhas exigidas. |
| Sobrevivência | Seja o último reino independente. |

Pontuação final: territórios × 40 + prestígio × 1,5 + patrimônio × 0,08 + poder militar × 0,35 + diplomacia.

## Predefinições

| Predefinição | Rodadas | Planejamento | Mapa | Descrição |
|---|---|---|---|---|
| Conflito Rápido | 18 | 90 s | pequeno | 18 rodadas, recursos fartos e expansão acelerada. |
| Era dos Reinos | 35 | 120 s | médio | 35 rodadas com economia equilibrada, diplomacia e guerras. |
| Conquista dos Reinos | sem limite | 180 s | grande | Sem limite de rodadas. Progressão completa até restar um reino. |
