# Ilha Bermuda — Android (v54: Mapa Organizado + Barragem)

**v54 (atual):** mapa inteiro remontado organizado, incorporando a auditoria/otimização da v53. **Regiões com relevo próprio:** Serra Norte montanhosa (Observatório/Peak/Mill a 16–19 m, cordilheira contínua), Planalto da Fábrica alto, Planície Central/Vilarejo plana e reta, Costa Baixa com Porto e Praia Azul, base aérea plana a oeste, parque plano a leste e **Cidadezinha do Cabo** nova no canto leste (6 casinhas em grade). **Asfalto fazendo sentido:** avenidas nomeadas ligando tudo (Serra, Central reta, eixo norte-sul, anel oeste, grade do vilarejo/cidadezinha, retângulo da praia), sem diagonal aleatória por seed e sem rua terminando na água; pontes ligam o grafo de rota. **Barragem da Lagoa** nova: parede segurando a lagoa, vertedouro descendo para a baía com espuma animada, ponte de crista norte-sul ligando Clock Tower ao Porto e cruzando a Ponte Oceânica em nível. **Parque refeito:** asfalto para no portão, dentro só piso do parque (eixo entrada→praça, ramais alinhados, caminho do portal norte em L, tapete vermelho, praça de ladrilho). Zona/airdrop/bots miram terra firme. **Gráfico sem trocar de motor:** ambiente IBL do céu da ilha, sombra com alvo preso à grade de texels (sem tremular), alcance de sombra/exposição por qualidade e anisotropia até 16 no aparelho forte — trocar o Three.js exigiria reescrever todos os sistemas sem ganho garantido no WebView. 364+ testes automatizados. Não testado no Ace 2 Pro nem entre dois celulares reais.

**v53:** auditoria geral pedida pelo Erick ("procure erros e corrija, otimize o jogo e deixe ele o melhor possível"), sem regredir o aprovado. **Otimização:** índice espacial de colisores — antes cada passo de cada personagem/bot varria os 3.130 colisores do mapa (2.066 paredes + 290 cilindros + 608 lajes + 166 rampas), 3 passadas por subpasso; agora consulta só a vizinhança de 24 m (colisão medida ~5x mais rápida, resultado idêntico em teste de equivalência). Apoio físico amostrado uma vez (antes o campo de estrada era calculado 4x por passo). Tiro/visão de bot não copia mais a lista de paredes a cada chamada. Partida encerrada libera geometrias/materiais/texturas na GPU (antes vazava a cada partida). Lobby carrega só o modelo do personagem em uso. Minimapa quadrado de verdade (512x512; antes 720x591 esticado no CSS quadrado distorcia) e HUD sem reconstruir DOM à toa. **Erros corrigidos:** nome de clã com HTML executava na tela do clã (sanitizado + escapado); save corrompido zerava o progresso em silêncio (agora tem backup e recupera); loja CS/zumbi podia nascer vazia na 2ª partida; X da pausa/editor de HUD deixava a partida pausada sem menu; timer online duplicava a cada "continuar infinito"; teclado da partida vazava pro lobby; música do lobby tocava na partida e tiros não tinham teto de vozes; missões diárias viravam às 21h (UTC) em vez da meia-noite local; WebView podia servir cache velho após atualizar o APK; mapa que falha ao montar volta ao lobby em vez de travar no loading; voltar do Android fecha o perfil. 357 testes automatizados. Não testado no Ace 2 Pro nem entre dois celulares reais.

**v52:** marcador do mapa grande corrigido de verdade + squad com nome/distância. Erick reportou que apertar no canto do mapa não marcava: a causa era o arrasto de câmera do HUD capturando o ponteiro (`setPointerCapture` no HUD) e roubando o `pointerup` do canvas — a marca só entrava ao soltar, então nunca entrava. Agora a marca entra **já no apertar** em qualquer canto (arrastar de verdade vira pan e desfaz a marca do toque; toque na marca ou botão remove; fechar o mapa não apaga), com distância em metros + rota no aviso, pin, minimapa, mapa grande e HUD. O canvas do mapa grande agora fica na **proporção real da ilha (1145x800)**, sem ficar quadrado/esticado, e o zoom 1 mostra a ilha inteira incluindo a base aérea. **Squad estilo BR mobile**: lista com número colorido, nome, HP, **distância em metros** e seta de direção; marcador na tela sobre a direção do companheiro (nome + metros, grudado na borda se atrás); minimapa com número+nome+metros (pin na borda fora do zoom) e mapa grande com nome + metros — vale para bots e online. Não testado no Ace 2 Pro nem entre dois celulares reais.


**v51:** três correções pedidas pelo Erick. **Asfalto dos cruzamentos** (onde era rotatória): saiu o disco circular com textura em outra escala e o anel amarelo; agora a malha do cruzamento segue as bocas das ruas, arredonda só os cantos, usa a mesma escala de textura da rua e linha de borda branca só nos cantos — faixa de pedestre fora da área do cruzamento, apoio = asfalto sem degrau. **Controles de voo sem inversão**: causa era o vetor lateral do helicóptero espelhado (joystick p/ direita deslizava p/ esquerda), inclinação (bank) contrária à curva no caça/helicóptero e a curva do caça parando no meio ao segurar o joystick (câmera fixa cancelava o comando); agora joystick do helicóptero é relativo à câmera, segurar o lado no caça gira a câmera junto, arrastar vertical mexe a câmera de voo e a moto inclina p/ dentro da curva. **Marcador com rota**: toque em qualquer canto do mapa grande marca e FICA marcado (fechar o mapa não apaga; toque na marca ou botão remove), linha amarela traça a rota preferindo asfalto e pontes (Ponte Sul/Ponte do Parque/Renan/plataforma) com trecho final pelo campo, distância em metros em linha reta + pela rota no pin, no minimapa (pin na borda quando fora do zoom), no mapa grande e no HUD com seta de direção girando com a câmera. Não testado no Ace 2 Pro nem entre dois celulares reais.

**v50:** a pedido do Erick, **rotatórias removidas** — cruzamentos viraram **asfalto contínuo com curvas suaves** (disco em anéis no campo único de altura, centro livre p/ carro e a pé, sem ilha/placa; faixa de pedestre mantida nas bocas). **Hangares refeitos em arco contínuo arredondado**: casca cilíndrica única fora/dentro (antes 9 placas espaçadas que pareciam monte de telhado solto), fechamento semicircular, nervuras acompanhando o arco, terças, claraboias, corrugação, janelas, porta corrediça aberta em painéis, luz interna, piso marcado, cones/andaime/caixas. **Aviões refeitos detalhados**: caça pilotável, cargueiro e hélice com fuselagem torneada (lathe), asas trapezoidais extrudadas, derivas extrudadas, canopy com moldura, entradas de ar, bocais com pétalas, nacelles com fan/spinner, trem de pouso com rodas de verdade e luzes de navegação. Colisão/loot/FPS de celular fraco mantidos (LOD). Não testado no Ace 2 Pro do Erick nem entre dois celulares reais.

**v49:** mapa aumentado na ponta oeste com a **Base Aérea Águia do Sul** original (nome no minimapa/mapa grande/zona): aeroporto militar GRANDE com **pista de 260 m** marcada e iluminada, taxiway, pátio de concreto, **3 hangares enormes abertos** (entrar e loot garantido: armas/colete nv3/capacete nv3) com **avião decorativo dentro de cada um** (cargueiro grande, caça e avião a hélice), mais aviões decorativos de vários tipos/tamanhos no pátio, **2 tanques de guerra decorativos** no portão, torre de controle alta com radar girando, quartéis, tanques de combustível, cerca militar com portão/guarita/torres de guarda, estrada de acesso, helicóptero/jipe/caminhão/moto da base. Na pista, **caça furtivo original pilotável** (formato inspirado, sem copiar modelo): acelera na pista, segura SUBIR p/ decolar, voa pelo mapa inteiro inclinando nas curvas, **botão de atirar dispara o canhão** (acerta inimigos e veículos), DESCER + reduzir p/ pousar, sair no ar = paraquedas. Colisão completa, LOD de detalhe p/ celular fraco. 334 testes automatizados. Não testado no Ace 2 Pro do Erick nem entre dois celulares reais.

**v48:** estradas refeitas a partir dos prints reais do Erick (placas de asfalto levantadas cortando o personagem no meio perto de Peak/Mercado). Causa: cada trecho desenhava a própria placa com média local e o apoio físico escolhia só o trecho mais perto; nos cruzamentos/curvas uma placa ficava sobre a outra. Agora visual, terreno nivelado e apoio (pé/suspensão) leem **um campo único de altura da pista**: asfalto a no máximo 0,09 m do terreno nivelado no centro das ruas, sem degrau dentro das rotatórias e transição grama→asfalto suave. **26 rotatórias** nos cruzamentos de 3+ ruas (Peak, Bimasakti, Cabo Leste, Ponte Sul etc.) com ilha central de meio-fio/grama/flores, faixa circular tracejada, placa azul central, placas de preferência e **faixas de pedestre zebra com linha de retenção** nas bocas das ruas; rotatórias das pontes ficam antes das rampas. Onde a pista nivelada passa bem acima do terreno cru, ganha **pontezinha/muro de relevo** com contenção de concreto, pilares e guarda-corpo. Minimapa/mapa grande mostram as rotatórias. Velocidades controladas estilo FF: corrida 6,9 m/s = 25 km/h (antes 10,5 = 38 km/h), andar 4,7, agachar 2,9, deitar 1,7, nado rápido 6,3; esportivo 83 km/h, moto 79, pickup 65, jeep 63, tuktuk/caminhão 54, barco 61, helicóptero 86, com aceleração que amansa perto do topo, freio forte, boost moderado e direção mais mansa em velocidade. 327 testes automatizados. Não testado no Ace 2 Pro do Erick nem entre dois celulares reais.

**v47:** slots de arma configurados como o Erick pediu: **principal 1 e principal 2** só para armas longas (AR/SMG e categorias coerentes rifle/escopeta/sniper/XM8/MP5/MP40), **último slot só pistola ou Mini Uzi**. No Battle Royale/explorar cai com a **Mini Uzi 20+100 no último slot** e as duas principais livres; pegar AR/SMG enche principal 1 depois a 2, terceira principal substitui a principal ativa (ou a 1 se estiver na secundária/corpo a corpo) e a antiga cai como loot; pegar pistola substitui só a Mini Uzi no último slot e vice-versa; pegar a mesma arma vira munição sem duplicar. Corpo a corpo/soco continua separado (botão de soco, tecla 4, online `slot3`), fora dos 3 slots. CS/zumbi começam de pistola no último slot, lojas/treino/online seguem a mesma regra, HUD/editor rotulam Principal 1/2 (AR ou SMG) e Último slot (pistola ou Mini Uzi). 319 testes automatizados. Não testado no Ace 2 Pro do Erick nem entre dois celulares reais.

**v46:** lançador não voa ao encostar: toque sobe em cima da plataforma, arraste a câmera para apontar com trajetória amarela + anel de pouso + ângulo/distância no HUD, toque **LANÇAR** para voar na direção escolhida (controle no ar e pouso seguro) ou **Cancelar** para descer; vale também para convidado online. Botão correr virou **corrida automática por toque** (AUTO acende no HUD; toque de novo, puxar joystick para trás, atirar ou agachar desliga). Seletor de armas no formato do print do Erick na partida e no editor: painel superior com munição grande, AUTO/SEMI, nome e silhueta branca da arma ativa + barrinha; 3 slots translúcidos com silhueta inclinada, reserva embaixo à esquerda, barrinha e ∞ no corpo a corpo; ao pegar uma arma ela entra no slot, vira a ativa e silhueta/nome/munição mudam na hora; toque no slot troca. 312 testes automatizados. Não testado no Ace 2 Pro do Erick nem entre dois celulares reais.

**v45:** ponte direta Cabo Leste <-> Parque Estrela do Sul (saída alternativa, pilares/grades/rampas/colisão/minimapa), estrada que caía na água corrigida, estradas niveladas com acostamento, pisos das casas sem afundar (térreo/1º andar/escada/porta, jogador e bots). 306 testes automatizados. Não testado no Ace 2 Pro do Erick.

**v39:** **chapéu grátis** no guarda-roupa (boné, bucket,
chapéu de aba e gorro, 8 cores, salvo e online; some sob o capacete),
**capacete loot nv1/2/3** refeito arredondado seguindo o crânio
(casco, saia, aba curva, nervura, trilhos, orelha/nuca/bochecha,
viseira reta levantada no nv3, fita no queixo) e **colete loot
nv1/2/3** novo rente ao torso (corpo curvo peito/cintura, placas
segmentadas frente/costas, alças de ombro, faixa lateral, bolsos,
gola/ombreiras no nv3): 50/75/100 de escudo e dano no corpo
10%/18%/28% menor, no loot, caixa especial, CS/zumbi e online;
bots variam chapéu/capacete/colete. 260 testes automatizados.
Não testado no Ace 2 Pro do Erick.


**v38:** roupas refeitas em tecido arredondado seguindo o
corpo (perfil por anéis ombro/peito/cintura/quadril, dobra radial e
sombreamento por vértice) — camisa/top com gola/decote, mangas,
costuras, barra e dobras; **calça longa** nova no guarda-roupa
(bermuda ou calça, grátis, salva e online) com cós, cinto, passantes,
botão, braguilha/zíper, bolsos frontal/traseiro, costura lateral,
vinco e bainha; tênis detalhado (sola, biqueira, língua, cadarço
cruzado, ilhós). Cores grátis mantidas, base sempre vestida, bots
variam bermuda/calça. 254 testes automatizados. Não testado no
Ace 2 Pro do Erick.

**v37:** causa da arma na esquerda era o rig dos modelos com
nomes de osso espelhados (R no lado esquerdo anatômico) — corrigido:
gatilho/coronha na mão/ombro direitos, esquerda no apoio, todas as
armas/poses, IK de dois ossos. Só **Aurora e Atlas** (v23 limpos,
sem bolha, tênis preto sola branca), antigos migram; **guarda-roupa
grátis** no cofre/perfil/personagens: roupa principal equipável/
desequipável (base sempre vestida), cores de camisa/top, bermuda,
tênis, olhos, pele, cabelo + estilos de cabelo; bots variam cores/
pele/cabelo; lobby com personagem mais para frente/perto. Movimento
natural: respiração idle, cabelo preso balançando, transições suaves.
**Minimapa maior** vista de cima do mapa real (terreno/estradas/
locais/parque), zoom local ~200m, setinha com cone de visão, tiro
inimigo até 150m = bolinha vermelha por ~3,5s. 249 testes
automatizados. Não testado no Ace 2 Pro do Erick.

**v36:** personagem limpo sem “bolhas” (roupa/capacete/
mochila refeitos sem elipsoides; lobby sem mochila, capacete só com
loot e viseira reta), HUD da partida/editor fiel ao formato do print
do Erick (grade de armas/itens, equipe, fogo grande translúcido, HP
no centro), arma ancorada na mão direita com esquerda no apoio,
colisão varrida (cantos/paredes), câmera que encurta antes de
teto/laje, pés na altura do asfalto, mira convergindo p/ centro da
tela, dano de atropelamento, modo **Explorar Bermuda** (sem bots/
zona) e mato/asfalto mais detalhados. 243 testes automatizados.
Não testado no Ace 2 Pro do Erick.

**v35:** movimentação/animação realistas passo a passo —
acelera/freia com inércia, vira com limite angular e inclinação,
andar/correr/agachar/deitar/nadar/pular/cair/pousar com transições
suaves, arma com duas mãos (baixa/pronta/no ombro, recuo e recarga),
sem deformar o corpo para agachar. Jogador, bots e online usam a
mesma mobilidade; câmera com balanço leve e altura por postura.

**v34:** limpeza geral — **sem skins** de personagem/arma/veículo e
sem mochilas fantasia; personagem na roupa padrão feminina/masculina,
**capacete loot nível 1/2/3** (reduz headshot 25/40/55%) e **mochila
realista nível 1/2/3** (alças/bolso/fecho). **Só o mapa Ilha Bermuda**
(Vale/Terra/Aurora removidos; CS/zumbi/treino em arenas/locais da ilha).
Paraquedas **ram-air retangular** (células, cordas, slider). Cai com
**Mini Uzi fraca e 120 munições** (20 + 100, recarga consome reserva).
Parede de gel produz **1 a cada 50s** (máx. 4, HUD com contagem).
HUD no formato do print do Erick (original): minimapa topo esquerda,
VIVOS/ABATES topo direita, armas/itens direita, atirar grande, HP embaixo,
editor **HUD 1/HUD 2** com todos os botões movimentáveis (gelo, granada,
mapa, equipe, microfone, aviso de abate), Transparência/Tamanho salvos,
resetar/salvar; **mapa grande** com marca de ponto, zoom, equipe, rota do
avião e zona. Save antigo migra sem perder moedas/progresso.

Projeto **novo e só Android/APK**, feito do zero: splash do estúdio
(Erick Studios) → carregamento → login convidado → lobby/perfil/configurações
→ **partida battle royale completa** (avião, paraquedas, loot, 19 bots,
mira que gruda ajustável, zona segura, airdrop e tela de campeão) +
**Parte 3**: veículos/barcos dirigíveis, tirolesas e lançadores utilizáveis,
granada, Parede Tempestade, 3 personagens com habilidades e passe de missões.
**Parte 4**: Contra Squad 4x4 por rounds com loja de compra, Treino de Mira
com alvos/desafios/calibração e acessórios (mira telescópica, silenciador,
carregador estendido). **Parte 5**: skins de arma/veículo/personagem na
Loja/Cofre (só visual), eventos temporários (desafio do dia, moedas em dobro
no fim de semana, Festival Contra Squad com skin exclusiva), login diário de
7 dias, roleta gratuita diária e o **Porto Tempestade**, segundo mapa
original do Contra Squad (cais com contêineres). **Parte 6**: Ranqueada
local com ligas Bronze→Lenda da Ilha, temporada de 30 dias e bots mais
fortes por liga; clã local offline com missões semanais, nível e moldura;
e **Iara Sonda**, 4º personagem com habilidade ativa (Pulso Sonda revela
rivais no minimapa). Ranqueada/clã são locais contra bots. **Parte 7**
(offline): **Noite dos Infectados** 🧟, modo zumbi cooperativo — você + 3
aliados bots defendendo o Porto Tempestade à noite por 10 ondas (Fácil/
Normal/Pesadelo), com barricadas reparáveis, estações de compra com pontos,
Caixa Surpresa, derrubado/resgate, 5 tipos de infectado (comum, corredor,
tanque, cuspidor ácido e o Chefão do Cais nas ondas 5 e 10), extração ao
vencer e modo infinito opcional. Ranqueada não vale neste modo; online é
etapa futura.

Do projeto antigo foi reaproveitado **somente o mapa** (`src/map/`): terreno,
texturas procedurais, dados do mundo e builders. Todo o resto — telas, lobby,
personagem, armas, bots, áudio e o app Android — é código novo, com marca e
arte originais (sem nome/logo/assets de terceiros).

## Estrutura
- `src/main.ts` — telas, lobby e HUD da partida
- `src/match.ts` — motor da partida (avião, bots, loot, combate, zona)
- `src/matchLogic.ts` — lógica pura testável (armas, mira, zona, recompensas)
- `src/movement.ts` — mobilidade/animação v35 (inércia, virada, postura, passada, pouso)
- `src/modesLogic.ts` — lógica pura da Parte 4 (loja do CS, acessórios, treino)
- `src/cosmetics.ts` — equipamentos v34 (mochilas realistas, eventos, login diário, roleta, arenas CS)
- `src/meta.ts` — lógica pura da Parte 6 (ligas/pontos/temporada + clã local)
- `src/zombieLogic.ts` — lógica pura da Parte 7 (dificuldades, infectados, ondas, loja, recompensas)
- `src/scene.ts` — palco 3D do lobby + mapa
- `src/hero.ts` — personagens originais (Vex, Nina Névoa, Rafa Rocha, Iara Sonda)
- `src/progression.ts` — personagens/habilidades + passe de missões (lógica pura)
- `src/store.ts` — perfil convidado + configurações (salvos no aparelho)
- `src/map/` — **o mapa reaproveitado** (única parte do projeto antigo)
- `tests/` — testes automatizados da partida (Node)
- `android/` — app Android nativo (WebView tela cheia landscape, sem Gradle)

## Testar e gerar o APK
Requer Node, JDK 21 e Android SDK (platform 35 + build-tools 35):

```bash
npm install
npm test
bash android/build-apk.sh caminho/Ilha-Bermuda-Parte7-Zumbis.apk
```

O script compila o jogo, empacota com aapt2/javac/d8, alinha e assina
(chave debug local em `android/debug.keystore`). Mesmo pacote e assinatura das
Partes 1-6: instala por cima sem apagar apelido/moedas/progresso.
