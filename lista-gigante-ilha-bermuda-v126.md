# Ilha Bermuda — Lista gigante do que falta pro jogo ficar pronto e funcional

Base auditada: v114 (bundle, = v112 + selo); partes 1–9 feitas nas v115–v123; v124 pedido direto do Erick (soco/HUD fixo emulador); v125 pedidos diretos (botões em qualquer lugar, minimapa quadrado, base militar, míssil, gráfico otimizado); v126 pedido direto (engine leve, qualidade máxima, 60 FPS em qualquer celular, nada borrado). Pesquisa pública de sistemas BR
(guias PUBG/Apex/Warzone/Remain, 2026-12-23) confirmou o núcleo: queda/loot/
zona, knock+revive em squad, finalizar caído, caixa do eliminado lootável,
espectador, loja da partida/revive comprado, ping/chat/voz, contratos/missões
na partida (opcional), respawn/recall (opcional, decidir) — tudo original. Referência de sistemas: Battle
Royale mobile estilo Free Fire 2018/2019, tudo original ERICK STUDIOS —
mecânica parecida, arte/nome/personagens próprios. Ordem = partes, uma por
versão, verificando entrada em todos os modos + 2ª partida antes de entregar.

## Já existe e funciona (não refazer)
- BR 50 (solo/duo/squad), Ilha de Espera + outdoor TOP 3, avião/queda/paraquedas,
  zona em fases, airdrop de avião, loot/coletas 3 slots, gel 7→12, granada,
  slots de arma (2 principais + pistola/Mini Uzi + soco/katana/faca/panela no último slot).
- Tiro hitscan com headshot, capacete 25/40/55%, colete 10/18/28% + escudo,
  queda de dano por distância, mira que gruda peito→cabeça (subir capa),
  sensibilidade por mira (geral/ferro/2x/4x/8x), HUD editável 34 itens
  (mover/tamanho/transparência/ocultar/📌fixar por botão e todos/modo
  emulador joystick fixo/HUD 1 e 2/cancelar/desfazer/copiar/snap/reset
  botão e HUD, salvo; aba Contexto pros contextuais).
- Veículos: carro/moto/caminhão/lancha/heli/caça com HP, dano a tiro/granada/
  míssil, batida danifica o veículo, atropelamento com dano+arremesso,
  destruição com explosão/visual queimado/vidro quebrado, carro afunda,
  passageiros por assento, míssil com cratera.
- Contra Squad 4x4 por rounds com compra, Zumbis 10 ondas + chefão + revive,
  Treino com alvos/desafios, Explorar sem inimigos.
- Online sala privada por código (até 4 humanos + bots, host autoritativo,
  reconexão), lobby com amigos/passe/missões/eventos/jornal/clã local/
  ranked local/perfil/personagens, TOP 3 do passe no outdoor da espera.
- Gráficos: qualidade por aparelho, resolução Automática/720p/1080p/2K/4K,
  FPS 30–144/Ilimitado, Ultra nítido, otimização v104–v112.

## Parte 1 — v115 Dano de Impacto (FEITA nesta versão)
- [x] Dano de queda no solo (prédio/torre/penhasco) pro jogador: impacto
  >13 tira vida (teto 120), pulo normal não dói, lançador/tirolesa/heli
  continuam sem dano e a isenção não vaza pra queda seguinte.
- [x] Dano de queda igual pra bots e convidado humano online.
- [x] Dano de batida no motorista: bater forte (carro/lancha/heli/caça)
  tira vida de quem dirige, além do dano no veículo; batida leve não dói.

## Parte 2 — v116 Loot Real dos Bots (FEITA nesta versão)
- [x] Bots não lootam mais falso: nada de arma do nada em ~3s nem apagar
  loot a 26m através de parede. Bot procura arma primária visível
  (linha de visão, até 85m; fora da zona só até 14m), anda até ela e só
  equipa aquela arma ao chegar a ≤2,2m. Sem loot visível, fica de
  Mini Uzi. Escudo grátis que vinha junto também saiu.
- [x] Loja sem arbitragem infinita: 50 gemas→200 moedas (era 600;
  500 moedas→100 gemas→400 moedas, loop perde em vez de lucrar).

## Parte 3 — v117 Knock e Revive (FEITA nesta versão)
- [x] Knock/revive no BR duo/squad: aliado/jogador caem com timer de 30s
  (solo e sem aliado de pé = morte direta, como antes); jogador resgata
  segurando o botão, aliado bot vai até o caído e levanta, humano online
  resgata pelo mesmo botão; levanta com 60 de vida; banner caído + botão
  de resgate no HUD do BR; câmera de caído.
- [x] Finalizar caído: tiro/explosão no caído acelera o timer; timer
  zerado = morte final com caixa.
- [x] Caixa do eliminado com tudo: arma, capacete, colete, granadas,
  gel, escudo, kit e moedas (host e convidado online).
- [x] Explosão respeita parede/gel (linha de visão) pra bot e jogador.

## Parte 4 — v118 Trava de Transição Online (FEITA nesta versão)
- [x] Start duplicado não duplica partida: toque duplo em começar/criar/
  entrar travado, start repetido ignorado, reconexão ressincroniza uma
  vez só na mesma partida (token de transição invalida carregamento velho).
- [x] Erro de mapa sem sessão órfã: anfitrião cancela pra todos e volta
  pra sala com aviso; convidado sai da sala limpo com aviso.
- [x] Voltar Android (e seta da tela) com partida ativa: confirmação
  sair/fica, saída limpa, nunca lobby com partida zumbi atrás.
- [x] Convidado com timeout de host morto: silêncio de 12s detecta,
  tenta voltar (teto de tentativas) e sai com aviso em vez de congelar.
- [x] Convidado novo no meio da partida: aviso claro que entra na
  próxima, espera na sala (chat/pronto) e é liberado quando acaba.
  Protocolo online v15: todos precisam do mesmo APK (v118).

## Parte 5 — v119 Loot nas Casas e Andares (FEITA nesta versão)
- [x] Loot com altura de suporte real (térreo, 1º andar, varanda, prédio,
  plataforma, ponte, barragem), não só terreno: validação de todos os
  pontos (suporte embaixo, espaço livre, sem parede/móvel/laje baixa) e
  varredura final — 644 pontos, 0 inválidos no teste headless.
- [x] Loot dentro das casas: 92 no térreo + 91 no 1º andar das 72 casas
  (arma no térreo, item bom no andar, extra em ~55% das casas com arma
  melhor no andar) + 64 nos andares dos prédios grandes (apartamentos,
  factory, clock tower, observatório, porto/navio, plataforma, barragem,
  tirolesa). Loot externo mantido (397 pontos).
- [x] Coleta considera altura e parede: não coleta através de laje/parede
  de outro andar/cômodo (jogador e convidado); bot não persegue loot de
  andar de cima nem de dentro de casa sem caminho — ignora e procura outro.
- [x] Airdrop pousa no suporte certo (alvo evita casa/telhado); caixa do
  eliminado e item trocado caem no piso onde o dono estava, andar incluso.
- [x] Online: loot igual nos dois (mesma seed), caixa sincroniza altura e
  conteúdo. Protocolo v16: todos precisam do mesmo APK (v119).

## Parte 6 — v120 HUD Editável Completo (FEITA nesta versão)
- [x] Editor com 35 itens (eram 21): entraram som/marcador/chat, pausa,
  HP/escudo, caixa de munição e, na aba Contexto, botão de contexto
  (veículo/tirolesa/lançador + cancelar/resgate/reparo/loja na mesma
  posição), heli/caça, nado, pronto/pular/paraquedas, chip do veículo e
  chip da luneta — placeholders editáveis aplicados quando aparecem.
- [x] Cancelar descarta tudo (inclusive X/fora), desfazer com histórico,
  reset do botão selecionado e do HUD inteiro, copiar HUD1↔HUD2,
  ocultar/mostrar botão (fantasma no editor, invisível e sem toque na
  partida), snap de 1% + centro com guias. Layouts antigos HUD1/HUD2
  preservados/migrados; editor compacto com painel visível em paisagem.

## Parte 7 — v121 Veículo a Tiro Igual (FEITA nesta versão)
- [x] Guest danifica veículo a tiro igual ao host (mesma esfera/dano
  Yg×1.15, hitmarker pro guest, veículo próprio fora do raio); antes o
  tiro do guest em veículo vazio sumia e ocupante tomava dano cheio.
- [x] Bot danifica veículo a tiro: veículo no caminho bloqueia o tiro
  e toma dano (fator de dano do bot), erro que acerta o veículo também
  danifica; veículo do próprio time não toma dano do bot (FF igual),
  mas bloqueia. Antes bot atirava através do veículo.
- [x] Divisão motorista/veículo igual pros três: ocupante (motorista
  ou passageiro, host/bot/guest) toma 30% e o veículo 140% do dano,
  com as mesmas isenções (zona/queda/batida/afogamento/explosão/
  atropelamento). Passageiro do host entrou na divisão.
- [x] Destruição ejeta TODOS os ocupantes (motorista, passageiro e bot
  sentado) com 28 de explosão, sem dano de área duplicado; crédito/FF
  do atirador (host/bot/guest) na explosão, granada/míssil e canhão.
  HP/destruído já sincronizava pro guest. Protocolo v17: todos
  precisam do mesmo APK (v121).

## Parte 8 — v122 Pausa ao Minimizar (FEITA nesta versão)
- [x] Offline (BR solo/duo/squad, Contra Squad, Zumbis, Treino,
  Explorar e ilha de espera): minimizar/trocar de app pausa de
  verdade — simulação, zona, timers (knock/resgate, gel, cooldowns,
  airdrop), bots e física não avançam escondido; inputs presos são
  limpos (joystick, tiro, câmera, granada, teclas, corrida
  automática); áudio suspende. Ao voltar, tela de pausa existente e
  só retoma no Continuar, sem salto de tempo/teleporte/dano. Já
  pausado manualmente não duplica nem troca o overlay.
- [x] Host online: minimizar avisa os convidados na hora (banner
  "anfitrião minimizou o jogo, aguardando voltar…" + estado no
  snapshot) e pausa pra todos; ao voltar ressincroniza, mostra a
  tela de pausa e o Continuar manda banner de retomada, sem salto
  de zona/timers. Ficar fora além do timeout de host morto (12s,
  v118) mantém a saída limpa dos convidados.
- [x] Convidado online: minimizar avisa o host/time ("minimizou o
  jogo (ausente)" no feed/toast), movimento/tiro zerados no host,
  personagem continua atingível (sem invencibilidade); ao voltar
  avisa, ressincroniza colando no estado do host, inputs limpos.
  Protocolo v18: todos precisam do mesmo APK (v122).

## Parte 9 — v123 Sem Pausa, Joystick Solto (FEITA nesta versão)
Correção do Erick (2026-12-25): jogo online não tem botão de pausa.
- [x] Sem pausa em nenhum modo: engrenagem abre Configurações/HUD/Sair
  com a partida rolando (host não pausa pra todos, offline bots/zona
  seguem, personagem vulnerável). Minimizar não abre tela de pausa nem
  pausa: limpa inputs, áudio suspende, convidado ausente/atingível,
  host avisa e ressincroniza ao voltar sem salto. Protocolo v19:
  todos precisam do mesmo APK (v123).
- [x] Joystick flutuante: apertou em área livre do lado esquerdo (ou
  direito, se configurado) ele nasce centrado no dedo e arrasta;
  soltou, volta apagado pro canto. Respeita tamanho/escala/
  transparência/oculto do editor HUD; segundo dedo vira câmera.
- [x] Botão de atirar com bolinha externa (anel) e bolinha dentro: a
  de dentro acompanha o arrastar (subir capa continua) e volta ao
  centro ao soltar.

## v124 Soco no Tiro, Botões Fixos (FEITA nesta versão — pedido direto)
- [x] Soco NÃO removido: sem botão de soco separado, slots de arma
  quatro — grandão em cima (arma ativa/munição), slots embaixo e o
  último embaixo à direita é o soco/arma branca (👊/🗡️/🔪/🍳).
  Aguardando print do Erick pra ajuste fino desse layout.
- [x] Soco é o botão de atirar sem arma/faca na mão, igual FF: slot
  corpo a corpo ativo ou slot de arma vazio, o atirar vira 👊/faca e
  golpeia; coletar katana/faca/panela equipa no último slot.
- [x] Personalizar HUD: tamanho e opacidade por botão (já existiam) +
  📌 fixar/desfixar cada botão naquele local (fixado não arrasta no
  editor; ex.: fixar o Correr) e fixar/desfixar todos, salvo por
  HUD 1/2, copiar/desfazer/cancelar preservam, layout antigo migra.
- [x] 🖥️ Modo emulador/PC (editor HUD e Configurações > Controles):
  joystick fixo no local do editor em vez de nascer no dedo, pra
  mapeamento de teclas não quebrar; vale na hora e fica salvo.
  Protocolo online v20: todos precisam do mesmo APK (v124).

## v125 Botões Livres e Base Militar (FEITA nesta versão — pedidos diretos)
- [x] Botões em qualquer lugar da tela: pular/agachar (e os outros 32
  itens) arrastam pro outro lado passando da metade, salvam e funcionam
  no toque em qualquer lado. Só joystick (andar) e Correr mantêm o
  limite antigo. Selecionar botão + 📌 fixar naquele local continua:
  fixado bloqueado não arrasta (inclusive o andar), desfixar libera;
  tamanho/opacidade/modo emulador da v124 intactos.
- [x] Minimapa quadradinho quadrado tamanho Free Fire (135×135 no teste
  800×450), não retangular; ícones do lado acompanham.
- [x] Dois caças pilotáveis dentro dos hangares (central e sul, virados
  pra saída) + caça da pista; helicóptero na base militar (heliponto);
  tanque pilotável novo na base (900 HP, lento/pesado, 2 lugares,
  canhão explosivo no botão de atirar, host e convidado).
- [x] Caça detecta alvo (carro/bot na mira, com linha de visão, sem
  atravessar parede), mostra 🎯 nome+distância no HUD e o botão do
  míssil acende; míssil persegue o alvo escolhido e o dano direto
  destrói carro/jipe/moto. Carro andando rápido de lado pode esquivar
  (curva do míssil limitada); míssil bate em parede, chão e árvore
  (tronco) e explode ali, sem atravessar.
- [x] Modo gráfico ⚡ Otimizado novo (celular, mira 60 FPS): resolução,
  densidade, distância e partículas leves sem borrar o Ultra; prepara
  a otimização pra um mapa bem maior no futuro.
- [ ] FUTURO (anotado, NÃO fazer agora): modo guerra estilo Rússia x
  Ucrânia — mapa bem maior destruído, bases longe uma da outra, tanque
  na linha de frente. Só depois que o Erick mandar; por ora só a
  otimização acima prepara o terreno.
  Protocolo online v21: todos precisam do mesmo APK (v125).

## v126 Engine Leve, Sem Borrão (FEITA nesta versão, pedido direto)
- [x] Engine avaliada: Three.js/WebGL direto no WebView, sem
  pós-processamento, geometria estática mesclada em chunks +
  InstancedMesh, warmup de shaders. Trocar de engine (Unity/Godot)
  reescreveria o jogo e quebraria o que funciona; gargalo medido era
  draw call/triângulo de chunk além da neblina + escala dinâmica que
  borrava a imagem quando o FPS caía.
- [x] Nada borrado: resolução/pixelRatio escolhidos nunca caem
  sozinhos (manual e Automático). Se o FPS apertar, encurta só a
  distância do que a neblina já esconde (chunk/props/veículo) e volta
  sozinho; Ultra/Alto com piso alto pra não dar pop-in.
- [x] Chunk estático visível até 85% da neblina no chão (borda já
  apagada pela neblina); do avião/queda alcance total mantido.
- [x] Sombra: Ultra igual (a cada 2 frames), Alto 3, abaixo da meta 4.
- [x] Antialias ligado também em aparelho forte; fraco continua leve.
- [x] ⚡ Otimizado com meta cravada em 60 FPS; Automático nunca cai
  pro Mínimo borrado (piso no Baixo).
  Protocolo online v22: todos precisam do mesmo APK (v126).

## P0 — funcional quebrado/faltando (próximas partes, nesta ordem)
10. Save: perfil sem playerId zera progresso em vez de migrar; escolhas
    (personagem/mapa) resetadas a cada login; modo mudado sem salvar.

## P1 — sistemas de Battle Royale que faltam
11. Voz online de verdade (mic hoje é só visual) + chat rápido funcional.
12. Veículo: fumaça/fogo conforme HP, vidro quebra antes da destruição,
    conserto (kit) e/ou respawn de veículo destruído/afundado, lancha
    destruída afunda, heli/caça na água afundam, combustível (decidir),
    pneu furado (decidir), passageiro com dano de explosão balanceado
    (hoje toma dano de área cheio), batida também em passageiro/bot.
13. Barril explosivo e fogo (burn/DoT), melee sem atravessar parede/gel,
    atropelamento lento sem som de dano falso.
14. Bots: cobertura, deitar, revive de aliado, disputar airdrop, usar
    veículo/tirolesa/lançador, loot de cura/colete/capacete, inimigo vs
    inimigo consistente, dano de queda/afogamento (queda feita na v115).
15. Espectador ao morrer em squad/online (assistir aliado), tela de morte
    com quem matou/arma/dano, histórico da partida.
16. Loja da partida (máquina de venda: cura, gel, munição, revive de aliado
    com moeda da partida) — sistema clássico que falta.
17. Lobby completo sem sobrepor: amigos (convite direto, não só abrir
    online), passe (níveis/grátis x pago claros), roupas grátis e pagas
    de verdade (hoje catálogo só "padrão" e loja de personagem vazia),
    jornal com abas (novidades/atualizações/eventos) e botões que abrem a
    tela certa, textos velhos ("Parte 8/13", "armadura futurista") fora.
18. Personagens: modelo 3D pronto que o Erick vai procurar (licença/rig/
    peso conferidos), roupas que seguem o corpo sem clipar, movimento
    100% (prioridade antiga: correr/agachar/deitar arrastando/nadar).
19. Sons que faltam: passos, motor contínuo carro/barco, nado/splash,
    tirolesa, batida por intensidade, queda/impacto.
20. Mapa: casas com loot dentro/andares, portas que abrem, vidro de casa
    quebrável, colisão auditada (entrar/clipar), árvores realistas sem
    pesar, parque congelado, terreno/oceano nunca sumindo por FPS.

## P2 — progressão e retenção
21. Ranked/clã de verdade online (hoje locais contra bots, rotulados),
    temporada com recompensa, histórico de partidas, estatísticas.
22. Passe com trilha grátis/paga visual, missões que contam certo em todos
    os modos, eventos datados, login diário, roleta sem farm.
23. Amigos: lista, convite pra sala, entrar na sala do amigo, bloquear.
24. Perfil: banner/avatar/tags salvando, mostrar patente/personagem.
25. Configurações: gráfico/sensibilidade/HUD/áudio completos e salvos,
    qualidade automática que sobe/desce sem borrar Ultra.

## P3 — polimento e prova
26. FPS medido no Ace 2 Pro e num celular fraco real (meta 60 no fraco,
    até 120+ no dele conforme a tela), sem travar avião/queda/1º tiro.
27. Online testado entre dois celulares reais; PC só quando ele pedir.
28. Textos/termos honestos (dados que trafegam no online), versão visível
    no lobby sempre, APK completo instalável em qualquer celular e por
    cima preservando progresso, .bin→.apk avisado.
29. GitHub só quando o Erick mandar salvar.

## Regras que não mudam
- Original sempre: nada de Garena/Free Fire (nome, logo, personagem, mapa,
  som, arte). "Copia mas não faz igual": mecânica/HUD/movimento parecidos,
  assets próprios.
- Sem futurista/robô, personagem humanoide de roupa normal, nunca nu.
- Uma parte por versão, entrada verificada em todos os modos + 2ª partida,
  sem trocar terreno/mapa/partida por FPS.
