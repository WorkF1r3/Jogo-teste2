# Roadmap Ilha Bermuda (pedidos do Erick, parte por parte)

Regras fixas: branding ERICK STUDIOS / Ilha Bermuda original (sem nome/logo/
personagens/skins/mapa/assets da Garena); mesmo package/assinatura, instala
por cima preservando progresso; landscape; otimizado p/ celular; testes
automatizados a cada parte; assets grátis só com licença livre verificada e
registrada aqui — sem certeza, procedural/original.

## Feito na v68 (base atlética descalça, SEM GitHub)
- Aurora/Atlas CC0 remodelados: proporção adulta atlética, rosto
  detalhado/piscando, pés descalços; Atlas cueca branca, Aurora
  top + short íntimo apropriado. Roupa/guarda-roupa depois.
- Mochila visual removida, capacidade invisível mantida.
- Gel limite 7 → 8/9/10/11 → 12 a cada 3 min; coleta depois.
- APK v68, versionCode 73, instala por cima; zip local, sem GitHub.
- Mapa/parque congelados; não testado no Ace 2 Pro.

## Feito na v66 (deitado rastejando, SEM GitHub)
- Pose deitada refeita dentro do esqueleto (sem girar o grupo):
  corpo horizontal, contato peito/quadril/joelho/cotovelo medido
  na malha real, marcha cruzada joelho×cotovelo, arma à frente,
  frente/trás/lado, transição agachar↔deitar sem enterrar.
- Auditoria de poses: sentar sem estalo, passada sem afundar,
  joelho de marcha menor, nado parado sem remar.
- Versão visível no lobby (selo v66.0), sem cache velho.
- APK v66, versionCode 71, instala por cima; zip local, sem GitHub.

## Feito na v65 (passada por distância, SEM GitHub)
- Fase da passada pela distância/ciclo, amplitude pela velocidade;
  agachar sem afundar pé; virada com peso; pouso rápido; mão de
  apoio pelo foregrip real; nado sem sobrescrever; bot agacha.
- APK v65, versionCode 70, instala por cima; zip local, sem GitHub.

## Feito na v64 (movimento natural + rosto, SEM GitHub)
- Suavização de pose por quaternion, velocidade exponencial com
  inércia, corrida com voo/joelho/braço, cabeça estabilizada,
  olhar idle orgânico, arma com mola de bob.
- Expressões faciais leves: piscar, foco, boca da corrida, careta,
  sorriso idle; bots só de perto.
- Modelos CC0 pesquisados (Quaternius low-poly / MakeHuman rig novo):
  não trocados p/ não regredir visual/guarda-roupa aprovados.
- APK v64, versionCode 69, instala por cima; zip local atualizado,
  GitHub NÃO atualizado (só quando o Erick mandar).

## Feito na v63 (personagem, movimento e combate)
- Passada refeita: pé acompanha o corpo (antes patinava >2×), curvas
  de apoio/balanço, virar parado, arrancar/parar com inclinação,
  lado/trás, agachar fundo, pulo/caída, IK sem alocação por frame.
- Tiro: cadência por acumulador igual em 30/60/120 Hz, buffer semi,
  ADS em ~160 ms sem salto, recuo vetorial + tranco corpo/arma/câmera,
  clarão em camadas + luz, tracer aditivo, impacto por material,
  cápsula ejetada, som direcional; bots/aliados/online iguais,
  convidado com tiro predito.
- Recarga/saque coreografados com a mão esquerda, sway da arma,
  bob de câmera na passada. Parque congelado, mapa intocado.
- APK v63, versionCode 68, mesmo package/assinatura, instala por cima;
  GitHub Jogo-teste2 + zip completo atualizados. Não testado no
  Ace 2 Pro nem entre dois celulares reais.

## Feito na v62 (voo suave, sem piscar)
- Câmera de veículo com feed-forward: sem encaixe por atraso em voo
  (era o helicóptero andando/travando); rotor só envia nível ao mudar.
- stepHelicopter/stepFighterJet em subpassos ≤1/90 s (dt variável
  30/60/120/jitter com deriva pequena em teste) e colisão deslizante:
  raspar em estrutura mantém velocidade tangencial, dano só pela
  componente contra o obstáculo.
- Pavimento da base sem sobreposição coplanar: pátio não invade mais
  a taxiway (divisa de duas cores piscando), ligações só pista→taxiway,
  faixa amarela na divisa, heliponto/piso do hangar com degrau.
- Varredura de sobreposição do mapa inteiro: crista da barragem sem
  parede/asfalto coplanares, laje/concreto com polygonOffset; parque
  congelado fora da varredura de correções.
- APK v62, versionCode 67, mesmo package/assinatura, instala por cima;
  GitHub Jogo-teste2 + zip completo atualizados. Não testado no
  Ace 2 Pro nem entre dois celulares reais.

## Feito na v61 (performance, vegetação)
- Vegetação partida em células de 150 m (158 InstancedMesh): frustum
  culling e shadow culling reais; mesmas 8.039 instâncias/404 mil tris
  no total, média no frustum −57% (Ultra) e −76% (Mínimo), sombra
  Alto −85%/Ultra −72% (medido headless, não é FPS de aparelho).
- Densidade por degrau em todas as categorias, piso 0,5 p/
  árvore/palmeira/pedra e 0,75 poste, colisor acompanha a instância.
- meshOptimizer só emite color/uv quando o material lê (keepUv nos
  veículos p/ o material queimado): geometria do mapa −38 MB.
- AutoQualityController: sobe de volta com folga de frame time
  sustentada + cooldown; FramePacer por deadline (90@120Hz≈90);
  meta efetiva única (saver/tela); fraco nasce 30 FPS; LOD de bot
  pelo degrau; pool de tracers.
- APK v61, versionCode 66, mesmo package/assinatura, sem GitHub,
  parque congelado. Não testado no Ace 2 Pro.

## Feito na v60 (carros realistas, cabeça dentro)
- Encaixe sentado medido na bbox real dos modelos (topo 1,84 m):
  originDrop/lean por modelo, esportivo assento 0,38 + reclinação
  0,30 + teto 1,52 (folga 0,10 m), cotovelos dentro do vidro,
  mãos do motorista no volante, passageiro/bots/online idem.
- Detalhes realistas originais fundidos (porta, grade, DRL, placa,
  escape, painel/console, bancos, roda 5 raios, vidro/pintura).
- APK v60, versionCode 65, mesmo package/assinatura, sem GitHub,
  parque congelado. Não testado no Ace 2 Pro.

## Feito na v59 (barragem baixo, carro, postura, nado, assentos)
- Parte de baixo da barragem sólida; porto desenterrado; pilares sólidos.
- Veículo OBB varrido; assento do motorista; câmera sem cortar.
- Crouch/prone colisão/transição; nado suave; z-fighting corrigido.
- Vidro em todos; exército 4, esportivo/moto 2, Saveiro 2+caçamba;
  bots aliados e passageiro online sentam nos lugares.
- vc64, instala por cima; sem GitHub; parque congelado.
- Próximo ciclo: performance (vegetação por célula, geometria, qualidade automática).

## Feito na v58 (plataforma, veículos e tirolesas)
- Cruzamento barragem×Ponte Oceânica aberto nos dois sentidos (sem ferro);
  crista -> plataforma -> heliponto -> helicóptero alcançável.
- Objetos da região sólidos; velocidade por modelo; atropelamento com voo.
- Lançador gira/inclina acompanhando a mira; 5 tirolesas longe, fora da rua.
- vc63, instala por cima; sem GitHub; parque congelado.

## Feito na v57 (curvas, pontes e janelas)
- Quina grau-2 com fillet bissetriz (sem 90° seco); Porto sem grampo.
- Cruzamento enxuto sem blob; zebra com folga dos dois lados.
- Cabeceiras Renan/barragem/Oceânica niveladas com rampa visual+apoio;
  varredura de apoio nos dois sentidos de todas as pontes.
- Janela de casa/apartamento com vão no colisor, sem vidro falso;
  varanda/chaminé/jardim com colisor.
- Otimização: scratch no campo de pista, asfalto com menos vértices.
- vc62, instala por cima; sem GitHub; parque congelado.

## Feito na v56 (rua fora das casas)
- Invariante rua×estrutura medido: asfalto não entra em casa/prédio.
- Curva estável sem barriga por índice; asfalto até o portão do parque.
- Escada/cornija/telhado: apoio = visual.
- vc61, instala por cima; sem GitHub neste ciclo.

## Feito na v55 (volta ao antigo: estradas/casas bug por bug)
- Jogo novo/Unity de teste ignorado a pedido do Erick; sem GitHub nesta versão.
- Estradas spline curvas, asfalto contínuo sem rotatória, canto sem buraco,
  aterro na borda da lagoa, mapa/rota/postes na mesma curva.
- Casas com piso térreo rente ao chão (só cor, sem degrau), lotes planos,
  escada normal; parque congelado.
- Vila Duas Serras original: rua cheia de casas entre duas montanhas.
- Gráfico: luz/IBL/sombra/material melhores, sem prometer GTA6.
- vc60, instala por cima preservando tudo.

## Feito na v54 (mapa remontado organizado + barragem)
- Regiões: Serra Norte montanhosa, planalto alto, planície plana/reta,
  costa baixa (porto/praia), base aérea e parque planos, Cidadezinha
  do Cabo nova no canto leste.
- Asfalto por avenidas ligando tudo; sem diagonal aleatória, sem rua
  na água; pontes no grafo de rota do marcador.
- Barragem da Lagoa: parede, vertedouro animado, ponte de crista,
  cruzamento em nível com a Ponte Oceânica, colisão/apoio firmes.
- Parque: asfalto só até o portão; piso interno refeito e alinhado.
- Zona/airdrop/bots em terra firme; barcos em água aberta.
- Gráfico: IBL do céu, sombra estável, exposição/anisotropia por
  qualidade — sem trocar de motor (ganho real sem regredir sistemas).
- Auditoria v53 incorporada; vc59, instala por cima preservando tudo.

## Feito na v53 (auditoria geral + otimização)
- Índice espacial de colisores (células de 24 m): passo de
  personagem/bot/veículo consulta só a vizinhança; colisão ~5x mais
  rápida com resultado idêntico (teste de equivalência). Apoio físico
  com amostragem única de terreno/estrada. Tiro/visão sem copiar a
  lista de paredes. Dispose da partida libera GPU. Lobby carrega só
  o personagem em uso. Minimapa 512x512 quadrado sem distorção.
- Erros: XSS pelo nome do clã fechado; save com backup/recuperação;
  loja da 2ª partida; X da pausa/editor; timer online duplicado;
  teclado vazando pro lobby; música do lobby na partida; teto de
  vozes de tiro; missões no dia local; cache velho da WebView;
  loading do mapa com volta ao lobby; voltar fecha o perfil.
- 357 testes automatizados, vc58, instala por cima preservando tudo.

## Feito na v52 (marcador do mapa + squad com distância)
- Causa do marcador morto: HUD capturava o ponteiro e roubava o
  pointerup do canvas. Marca agora entra no apertar, qualquer canto,
  metros + rota; arrastar = pan; toque na marca/botão remove.
- Mapa grande na proporção real 1145x800 (sem quadrado/esticado),
  zoom 1 com a ilha inteira incl. base aérea.
- Squad: nome + HP + distância em metros + seta na lista; marcador
  na tela (nome/metros, borda se atrás); minimapa e mapa grande com
  nome + metros. Bots e online no mesmo snapshot.

## Feito na v51 (asfalto + controles de voo + marcador com rota)
- Cruzamento sem cara de rotatória: malha segue as bocas das ruas,
  cantos arredondados, mesma escala de textura, sem disco/anel amarelo.
- Avião/helicóptero sem inversão: lateral do helicóptero corrigido e
  relativo à câmera, bank p/ o lado da curva, curva do caça contínua
  segurando o joystick, câmera de voo responde ao arrasto vertical.
- Marcador fica marcado, distância reta + rota em metros, rota pelo
  asfalto/pontes até qualquer canto, seta de direção no HUD, pin na
  borda do minimapa.

## Feito na v50 (hangar arredondado + sem rotatória)
- Rotatórias removidas: cruzamento de asfalto contínuo, curvas suaves,
  centro livre, faixa de pedestre mantida, apoio nivelado.
- Hangares em arco contínuo (casca única, nervuras, claraboias, porta
  corrediça, luz interna) e aviões detalhados (fuselagem torneada, asas
  extrudadas, trem com rodas) — caça pilotável, cargueiro e hélice.

## Feito na v34 (limpeza + HUD)
- Removidas TODAS as skins (personagem/arma/veículo) e mochilas fantasia;
  roupa padrão feminina/masculina, capacete loot nv1/2/3 encaixado,
  mochila realista nv1 pequena/nv2 média/nv3 grande. Save antigo migra
  (skin volta padrão, mochila vira realista do mesmo nível, moedas ficam).
- Só Ilha Bermuda: Vale/Terra/Aurora e seleção de mapa removidos;
  CS/zumbi/treino em arenas/locais dentro da Bermuda.
- Paraquedas ram-air retangular (células, cordas, tirantes, slider).
- Mini Uzi inicial fraca: 20 no pente + 100 reserva = 120, sem infinita.
- Parede de gel: +1 a cada 50s, máx. 4, HUD x/4 com contagem.
- HUD formato do print (original): editor HUD 1/HUD 2, selecionar botão,
  Transparência %, Tamanho %, arrastar tudo (atirar/gelo/granada/mapa/
  equipe/microfone/aviso de abate/vivos-abates), salvar/resetar;
  mapa grande com marca, zoom, equipe, rota e zona.
- Próxima parte imediata: movimentação/mobilidade/animações realistas
  (duas mãos na arma, deitar, nadar, suavidade sem deformar).

## Feito até a Parte 9
- P1–P8: lobby, BR, veículos, Contra Squad, skins/eventos, ranqueada/clã,
  zumbis, online por sala. P8 corrigida (boot Android 8–10).
- P9: sensibilidade (causa: HUD sem pointer-events), colisão física completa
  (paredes/móveis/árvores/pedras/veículos), lunetas 2x/4x/8x com visor preto
  e retículo por arma, parede de gel (começa 1, recarga 28s, máx 4),
  lobby estilo 2019 + perfil moderno, HUD customizável, skins Robô
  Tempestade e Guerreiro da Ilha, gerenciador de skins (apagar/baixar),
  CS com barreira vermelha + zona + arena Torre do Relógio (recorte do mapa),
  zona segura visível ~20min, 50 jogadores com LOD de bots, locais novos
  Mercado da Ilha e Vila do Farol, otimização (pixel ratio, LOD).

## Feito na Parte 10
- Mapa novo original "Vale da Brasa" (feel industrial/vulcânico compacto,
  10 locais nomeados, ~44 estruturas com colisão, veículos/tirolesas/
  lançadores, loot, zona própria, 50 jogadores) + seleção de mapa no lobby
  BR (Ilha Bermuda / Vale da Brasa / aleatório, preferência salva) +
  minimapa por mapa + tema cinza/brasa. Tudo procedural, nenhum asset de
  terceiros. APK v11.0-parte10, versionCode 16, mesmo package/assinatura.

## Feito na Parte 11
- 6 skins novas originais (Ninja da Névoa, Astronauta Orbital, Pirata da
  Tempestade, Cavaleiro da Aurora, DJ Neon, Soldado do Deserto) + arma
  (Brasa Viva, Sombra Ninja, Tesouro Pirata, Órbita Zero) + veículo (Cromo
  Robô, Areia do Deserto, Aurora do Cavaleiro), raridade/preço em moedas,
  evento Semana das Skins. Gerenciador ⬇️ completo (personagem/arma/veículo,
  tamanhos, baixar/apagar/baixar todas/apagar todas, estado salvo; sem
  servidor, pacotes locais ativáveis — honesto na tela).
- Personagens/bots reformados estilo 2018: proporção humana, rosto com
  olhos, cabelo em mechas, roupa em camadas, cotovelos/joelhos, corrida e
  mira com duas mãos. HUD 2018: armas empilhadas (cima/baixo) à direita com
  nome/munição, botão de soco 👊 com dano (também online), itens, vida
  segmentada; armas e soco customizáveis no editor de HUD.
- Perfil refeito moderno: banner com skin, nível, Booyah/K/D, conquistas,
  patente/guilda, skins em destaque equipáveis, atalhos sem botão morto.
- APK v12.0-parte11, versionCode 17, mesmo package/assinatura, 113 testes.

## Feito na Parte 12
- Mapa novo original "Terra Nova" (cidade moderna vertical: Centro Aurora,
  Torre Horizonte, Bairro do Vidro, Shopping Cristal, Porto Novo, Parque
  Neon, Jardim do Sul, Campus Aurora, Estação Central, Mirante do
  Amanhecer, Vila Clara; ~49 estruturas com colisão, 14 veículos,
  7 tirolesas, 7 lançadores, loot, zona própria, 50 jogadores) + seleção
  de mapa com 3 mapas/aleatório + minimapa/tema por mapa (céu azul,
  parque verde). Personagem/bots com joelheira/cotoveleira. Tudo
  procedural. APK v13.0-parte12, versionCode 18, mesmo package/assinatura,
  117 testes.

## Feito na Parte 13
- Battle Royale online em sala privada por código: esquadrão de até 4
  humanos + bots completando 50, mapas selecionáveis (Bermuda/Vale/Terra
  Nova), avião/paraquedas, loot, zona, parede de gel com recarga, chat/
  pronto, queda/reconexão de convidado (vira bot e volta), host sair
  encerra com aviso, resultado/recompensa por jogador sem duplicar.
  Protocolo v13 (todos com o mesmo APK). Registro real na sinalização
  pública testado entre dois pares de teste; partida entre dois celulares
  reais ainda não testada.
- FPS/otimização: qualidade Automática (ajusta resolução/sombras/
  densidade pelo FPS real) além de Baixo/Médio/Alto/Ultra, contador FPS
  opcional, LOD de bots por qualidade, snapshot de rede compacto.
- APK v14.0-parte13, versionCode 19, mesmo package/assinatura.

## Feito na Parte 14
- Convidado dirige veículo/lancha no BR online: entra/sai pelo botão de
  contexto, anfitrião simula (host autoritativo), velocímetro no HUD,
  veículo ocupado não é roubado, cair da conexão libera o veículo, sem
  tiro no volante. CS/zumbis não têm veículos. Protocolo v14 (mesmo APK).
- 4 skins novas originais (Bombeiro da Ilha, Mergulhador do Abismo,
  Cowboy do Sertão, Espião Sombra) + arma (Trovão Azul, Rosa Choque) +
  veículo (Táxi da Ilha, Resgate Vermelho), gerenciador baixar/apagar.
- Personagem/bots: colete tático, luvas, respiração no idle, HUD/lobby
  estilo 2018 mais limpo (velocímetro, slots). Mapa refinado: Posto de
  Resgate do Farol + Armazém Norte do Mercado + 2 veículos, com colisão.
- APK v15.0-parte14, versionCode 20, mesmo package/assinatura.

## Feito na Parte 15
- 4 skins novas originais (Viking do Gelo, Médico de Campo, Gladiador da
  Arena, Ciborgue 2099) com peças 3D próprias + arma (Veneno Verde, Ouro
  Negro) + veículo (Viatura Neon, Lava Viva), gerenciador baixar/apagar.
- Personagem/bots: faixa na calça, munhequeira, colar, rolo na mochila,
  sobrancelha e bolsos de colete nos bots. HUD/lobby/perfil estilo 2018
  mais vivo (slots arma cima/baixo, soco, sombras/brilho), cores do jogo
  mais vivas (exposição 1.18, lobby mais claro).
- Locais novos bem elaborados: Usina da Lava (Vale da Brasa) e Estádio
  Aurora (Terra Nova), 5 estruturas cada com colisão, loot, veículos,
  tirolesa e lançador ligando ao resto do mapa, nome no minimapa.
- Bug corrigido: textos ainda diziam "20 sobreviventes" (agora 50).
- APK v16.0-parte15, versionCode 21, mesmo package/assinatura.

## Feito na Parte 16 (polimento final pré-compilação)
- Varredura completa: textos desatualizados corrigidos (versão no lobby
  ainda dizia Parte 13, notícia Parte 10, convite online Parte 13,
  subtítulos de POI com "(Parte 15)"), ids de cosméticos únicos, todo
  estilo de roupa desenhado no herói, 3 mapas gerando mundo são.
- 4 skins finais originais (Samurai Sakura, Faraó da Areia, Piloto Ás,
  Guardião da Floresta) com peças 3D próprias + arma (Sakura Samurai,
  Areia do Faraó) + veículo (Caça da Ilha, Floresta do Guardião),
  gerenciador baixar/apagar. HUD/lobby polimento final estilo 2018.
- APK v17.0-parte16, versionCode 22, mesmo package/assinatura, 138 testes.

## APK FINAL ÚNICO COMPLETO ✅
- Pedido do Erick em 2026-12-13 ("no final compila tudo e deixa um APK
  só") cumprido: `Ilha-Bermuda-Completo.apk` (430 KB, v18.0-completo,
  versionCode 23, package com.erick.ilhbermuda.parte1, label
  "Ilha Bermuda", minSdk 26, landscape sensorLandscape verificado no
  APK, mesma assinatura das Partes 1–16, zipalign/apksigner OK).
  Instala por cima preservando apelido/moedas/progresso.
- Contém tudo das Partes 1–16: splash ERICK STUDIOS, convidado, lobby
  2019, perfil moderno, sensibilidade, HUD customizável arma cima/
  baixo/soco, lunetas 2x/4x/8x, parede de gel com recarga, colisão,
  3 mapas com seleção, 50 jogadores, zona ~20min, CS barreira
  vermelha, zumbis, treino, ranqueada, clã, eventos, todas as skins +
  gerenciador baixar/apagar, online BR/CS/zumbis por código, qualidade
  automática/FPS. 140/140 testes automatizados.
- Não testado em aparelho real nem entre dois celulares; visual
  procedural tem limite vs Free Fire profissional.

## Próximo passo (só com veredito do Erick no aparelho)
1. FPS/visual/sensibilidade guiados pelo teste real dele.
2. Modelo .glb com esqueleto/animação de licença livre verificada se
   valer; mais skins/mapas graduais. Sem copiar assets da Garena.

## v21 (2026-12-14) — veredito do Erick no Ace 2 Pro
FPS bom (não regredir). Corrigido: personagem KayKit anão -> escala adulta
alongada ~1,95m + armadura futurista original (colete/visor/ombreiras);
água bugada (andava sobre ela) -> nadar/mergulhar com oxigênio e botões
no HUD; sensibilidade separada geral/ADS/2x/4x/8x; HUD refeito no
layout FF2019. 154/154 testes. Aguardando novo veredito no aparelho:
escala do personagem, nado, sensibilidade, HUD e FPS/Hz.

## v22 (2026-12-14) — veredito do Erick na v21
KayKit alongado continuava anão/capa errada -> personagem procedural
humanoide adulto original (~1,86m, ~7 cabeças, ombros largos, colete/
visor futurista), bots na mesma proporção, capa segmentada atrás fluindo
(mochila escondida), modelos .glb chibi removidos do pacote. HUD: três
slots em cima (primária/secundária/corpo a corpo, toque troca, online
slot2) e botão de atirar fixo que aperta e arrasta pra cima subindo a
mira pra capa/headshot (captura de ponteiro, sem soltar o tiro).
159/159 testes. Não testado no aparelho; aguardando veredito/screenshot.

## v23 (2026-12-14) — referência do Erick
Feminina/masculino humanos adultos CC0 (Grab3D), ~1,79/1,80m, roupa da
referência (top branco, shorts bege, cinto, tênis preto). Erick: "ficou
melhor". 162/162 testes.

## v24 (2026-12-14) — todos humanos, roupas e mochilas
Pedido: tirar todos os personagens quadrados e botar os humanos novos
em todos. Herói, bots BR/CS, online, treino e zumbis usam Aurora/Atlas
com roupa completa por skin (24 visuais) e mochilas personalizadas
nível 1/2/3 (10 estilos, loja/perfil/gerenciador baixar-apagar, online
leva roupa+mochila). Peças fundidas por osso: herói <=17 meshes, bot
LOD <=16. Lobby/tela inicial do repo jogo-teste e armas realistas 3D
(XM8/MP5/MP40 originais/licença livre) ficam para as partes seguintes,
nesta ordem. Aguardando veredito no Ace 2 Pro.

## v25 (2026-12-14) — tela inicial/carregamento/lobby do repo jogo-teste
Layout/fluxo portados do TitleScreen/LobbyScreen do repo do Erick
(recriado em código nosso vanilla, sem React/Tailwind e sem copiar
arquivos do repo): splash ERICK STUDIOS, carregamento com etapas do
repo, login convidado sobre key art, lobby com placa de identidade
carmesim, moedas/gemas, BERMUDA MAX, banner de evento rotativo,
menu esquerdo LOJA/MENU PREMIUM/PASSE DE ELITE/MISSÕES/EVENTOS,
lista de amigos à direita, chat/Pose/3D, barra B|COFRE|ARMAS|
PREDEFINIÇÃO|LAB|MAPA, card BR RANQUEADO, cubo 1/2/4 e DECOLAR.
Ligado aos dados/modos/personagem v24 existentes; partida/HUD/
sensibilidade/mapa intactos. 169/169 testes. Próxima parte: armas
realistas 3D XM8/MP5/MP40 (originais/licença livre) seguradas de
forma realista. Aguardando veredito no Ace 2 Pro.

## v28 (2026-12-14) — perfil igual ao repo jogo-teste
Erick: ao apertar em perfil, abrir o mesmo perfil do diretório dele,
editável, com ranking igual ao de lá, parecido com Free Fire sem cópia.
Perfil refeito tela cheia sobre o personagem 3D (antes era modal com
palco emoji): faixa superior moedas/gemas/patente, menu lateral com as
8 abas do repo trocando o corpo do cartão, palco central com emblemas
e ações, cartão à direita com banner dourado, avatar/nível/apelido
editável/curtidas/UID, medalhas CS/BR alternáveis, bio+tags editáveis
e salvas, sequência de login, vitrine de arma com arte do repo
comprimida, medalhões do passe. ÁLBUM: banner/tema/avatar/guilda/
traje/mochilas. Dados reais, nenhuma aba morta, landscape sem corte.
188/188 testes. Não testado no Ace 2 Pro.

## v29 (2026-12-14) — configurações igual ao repo jogo-teste
Erick: ao apertar em configurações, abrir a mesma tela do diretório
dele, estilo Free Fire bem feito. Configurações reconstruídas no
formato do SettingsModal.tsx do repo: cabeçalho escuro com borda
amarela, conta local com ID copiável, HUD personalizado com tamanho/
opacidade, interruptores vida/vivos-abates/controles e prévia ao vivo,
predefinições de qualidade, grade de otimização (meta FPS 60/90/120,
economia de bateria, mostrar FPS), sensibilidade geral/ADS/lunetas,
mira assistida, joystick, áudio volume/música/mudo, idioma PT-BR,
restaurar padrão/concluir. Tamanho e visibilidade do HUD novos em
Settings e aplicados à partida. Tudo salvo e valendo na hora,
landscape sem corte, nenhum botão morto. Só configurações: resto
v28/FPS/personagens/lobby/perfil intactos.

## v30 (2026-12-14) — mapa maior + Parque Estrela do Sul
Erick: aumentar o mapa Bermuda e adicionar parque de diversões no
final da ilha, com roda-gigante girando, carrossel e brinquedos em
geral. Ilha cresceu para leste (Sentosa estendida até ~x520, só na
Bermuda; outros mapas intactos) com estrada nova até a entrada.
Parque Estrela do Sul (original) na ponta leste: roda-gigante de 44m
girando com 12 cabines sempre em pé, carrossel com 8 cavalos que
sobem/descem, montanha-russa com carrinho andando, bate-bate, torre
de queda com gôndola, barco viking balançando, 5 barracas, bilheteria,
arco com placa, cerca com entrada, praça com fonte, postes e luzes
coloridas. Local nomeado com loot, veículos/lancha, tirolesa de
Sentosa, lançador de volta, minimapa/zona/limites atualizados,
colisão em tudo e rampas/plataformas acessíveis. Performance: parque
fundido com cores por vértice = 36 meshes/~31k tris + LOD de detalhe.
198/198 testes. Não testado no Ace 2 Pro.

## v31 (2026-12-14) — parque mais bonito e realista
Erick: melhorar a qualidade do parque, gráficos mais realistas, com
pisos, lâmpadas na roda-gigante bem decorada, luzes no carrossel e
cavalos mais realistas. Materiais por superfície (metal pintado,
acetinado/lona, fosco/concreto-madeira, vidro transparente, brilho)
com texturas procedurais (ladrilho, tábuas, grama, ruído fino).
Pisos decorados: praça de ladrilho com mosaico, tapete vermelho da
entrada, decks de madeira, piso xadrez do carrossel, grade luminosa
do bate-bate, calçada das barracas. Fileiras de lâmpadas acesas nos
dois aros da roda-gigante, borda do toldo listrado do carrossel,
placa da entrada e cordões das barracas. Cavalos bem modelados
(corpo arredondado, focinho, orelhas, olhos, crina em mechas, sela
com manta, rédea, pernas em galope com cascos, rabo curvado)
subindo/descendo. Cabines de vidro com moldura e banco, treliças,
fonte com jatos animados e água ondulando, árvores/cercas-vivas/
canteiros, postes com globo de vidro. Performance: parque fundido
por superfície = 68 meshes/~91k tris + LOD de detalhe. 204/204
testes. Não testado no Ace 2 Pro.

## Feito na v32 (avião e paraquedas)
- Pré-jogo dentro da cabine do avião: contagem de 25s procurando
  jogadores, passageiros visíveis sentados/no corredor, botão
  "Estou pronto" (todos prontos decola em 3s), arrastar olha a cabine
  com a sensibilidade das configurações. Online: convidado espera na
  mesma cabine e marca pronto p/ o anfitrião.
- Depois da contagem, avião cargueiro original detalhado voando sobre
  o mapa (fuselagem, cabine de vidro, janelas, 4 hélices girando,
  rampa aberta com luz verde, pintura ERICK STUDIOS, luzes de
  navegação) com câmera EXTERNA: arrastar gira 360° ao redor/ao lado
  do avião vendo o mapa embaixo e quem já pulou (HUD a bordo/já
  pularam/rota + minimapa com rota e paraquedas). Som de motor só no
  voo, desliga ao pular.
- Paraquedas em formato real: velame segmentado em gomos de duas
  cores, saia, respiro, 16 cordas, tirantes, arnês com fivelas e
  alças; abre inflando suave e balança. Bots idem com LOD.
- APK v32.0-aviao-paraquedas, versionCode 37, mesmo package/assinatura.

## Feito na v33 (helicóptero pilotável + avião reformado)
- Causa do helicóptero parado: modelo e física existiam, mas a
  partida excluía o helicóptero do botão de entrar e só chamava a
  física de veículo terrestre. Agora: prompt "Pilotar" no heliponto,
  rotor gira ao entrar (com som), botões SUBIR/DESCER no HUD,
  joystick frente/trás/lados, arrastar gira com a sensibilidade das
  configurações, inclina ao voar/deslizar, pousa suave perto do chão
  e sai a pé; no ar, botão vira "Pular de paraquedas". Colisão com
  solo/prédios, teto de altitude, minimapa com 🚁, convidado online
  também pilota e pula (anfitrião simula).
- Avião de salto reformado: fuselagem alongada afilada por estações
  (nariz em ogiva, cauda subindo e afinando), asas enflechadas e
  afiladas com pontas/winglets, estabilizadores e leme enflechados,
  4 motores afilados com hélices. Sem bloco retangular nem nariz
  esfera. Cabine do pré-jogo, câmera externa e paraquedas intactos.
- APK v33.0-helicoptero-aviao, versionCode 38, mesmo
  package/assinatura, 217/217 testes. Não testado no Ace 2 Pro.


## Feito na v34 (limpeza, capacete, mochila e HUD)
- Sem skins de personagem/arma/veículo e sem mochilas fantasia;
  roupa padrão feminina/masculina, capacete loot 1/2/3 e mochila
  realista 1/2/3. Só Ilha Bermuda; paraquedas ram-air retangular;
  Mini Uzi inicial com 120 munições; gel +1 a cada 50s; HUD/editor
  HUD 1/HUD 2 movimentável com transparência/tamanho e mapa grande
  com marca/zoom. APK v34, versionCode 39, 227/227 testes.

## Feito na v35 (movimentação e animação realistas)
- Nova lógica pura `src/movement.ts`: aceleração/freio com inércia,
  controle aéreo leve, virada com limite angular, mistura suave de
  agachar/deitar, cadência/amplitude da passada pela velocidade real,
  inclinação ao virar/andar de lado e absorção de pouso.
- Feminina/masculino/bots: andar/correr com quadril/joelho/pé,
  agachar flexionando sem escalar/deformar, deitar rastejando com
  cabeça erguida e cotovelos apoiados, nadar crawl com rolamento do
  tronco/respiração/pernada e mergulho ondulante, pular/cair/pousar,
  sentado em veículo/cabine.
- Arma com duas mãos em alturas contínuas (baixa correndo, pronta
  andando, no ombro mirando), acompanhando mira vertical, balanço da
  corrida, virada, postura, recuo e recarga (mão esquerda no
  carregador). Bots e humanos online usam a mesma mobilidade.
- Câmera com altura misturada por postura, balanço leve ao correr,
  mergulho de pouso e FOV de sprint; sensibilidade das configurações
  preservada. Sem meshes novas (FPS/draw calls protegidos).
- APK v35.0-movimentacao-animacao, versionCode 40, mesmo
  package/assinatura, 233/233 testes. Não testado no Ace 2 Pro.

## Feito na v36 (personagem limpo, HUD do print, colisão e exploração)
- “Bolha” era peça elipsoide (esfera achatada) em roupa/capacete/
  mochila + mochila sempre no lobby e capacete/mochila na maioria
  dos bots. Roupa refeita com cilindros/caixas, capacete militar
  baixo com viseira reta só quando pega loot, mochila em caixas,
  lobby limpo sem mochila, bots com equipamento esparso.
- HUD partida/editor no formato do print (original): minimapa
  quadrado, ícones redondos ao lado, equipe numerada embaixo,
  VIVOS/ABATES + grade munição/3 armas/4 itens à direita, fogo
  grande translúcido com bala original, HP fino no centro.
- Arma ancorada no osso da mão direita (sem flutuar/atrasar),
  mão esquerda calibrada no apoio por comprimento da arma,
  feminina/masculino/bots, todas as armas incl. Mini Uzi.
- Colisão varrida em subpassos (não atravessa canto/parede em
  velocidade), apoio na altura do asfalto (perna não entra na
  estrada), câmera encurta antes de parede/teto/laje (sem preto
  dentro de casa), escada de casa sobe/desce testada.
- Mira converge p/ centro da tela; atropelamento dá dano por
  velocidade/massa; Explorar Bermuda sem bots/zona com veículos/
  helicóptero/parque; mato mais denso e asfalto com relevo.
- APK v36.0-personagem-hud-colisao, versionCode 41, mesmo
  package/assinatura, 243 testes. Não testado no Ace 2 Pro.

## Feito na v37 (arma mão direita, Aurora/Atlas, guarda-roupa, minimapa)
- Causa arma esquerda: nomes de osso do rig espelhados (R em +X =
  esquerda anatômica com frente +Z); troca L/R na leitura do rig,
  IK dois ossos, gatilho direita/esquerda apoio todas armas/poses.
- Só Aurora/Atlas v23 limpos (sem bolha, tênis preto sola branca,
  bordas de roupa/cinto com mais segmentos); Rafa/Iara migram.
- Guarda-roupa grátis cofre/perfil/personagens: principal equipável/
  desequipável (base sempre vestida), cores camisa/top, bermuda,
  tênis, olhos, pele, cabelo e estilos; salvo, lobby/partida/online;
  bots variam cores/pele/cabelo. Lobby personagem mais perto.
- Respiração idle, cabelo balança (mola), transições suaves.
- Minimapa maior foto de cima real (altura/estradas/locais/parque),
  zoom local ~200m, setinha+cone visão, sem fundo vermelho, tiro
  inimigo <=150m bolinha vermelha ~3,5s. Mapa todo só no mapa grande.
- APK v37, versionCode 42, mesmo package/assinatura, 249 testes.
  Não testado no Ace 2 Pro.

## Feito na v38 (roupas realistas arredondadas + calça longa)
- Camisa/top era cilindro reto sem ombro/peito/cintura: refeita em
  tubo de tecido com perfil por anéis seguindo o corpo, dobra radial,
  sombreamento por vértice, gola careca/decote com viés, mangas com
  ombro e punho, alças seguindo o ombro, costuras pespontadas, barra.
- Calça longa no guarda-roupa (bermuda/calça grátis, salvo, online,
  save/código antigo migra p/ bermuda): cós, cinto, passantes, fivela,
  botão, braguilha com zíper, bolsos frontal diagonal e traseiro,
  costura lateral, vinco frontal, joelho/panturrilha/tornozelo, bainha.
- Tênis detalhado: sola/entressola arredondadas, biqueira, calcanhar,
  língua, cadarço cruzado, ilhós, faixa lateral. Cores grátis mantidas,
  base sempre vestida, bots variam bermuda/calça, LOD leve.
- APK v38, versionCode 43, mesmo package/assinatura, 254 testes.
  Não testado no Ace 2 Pro.

## Feito na v39 (chapéu, capacete e colete arredondados)
- Chapéu grátis no guarda-roupa: boné (copa com painéis/costuras,
  aba curva, botão, faixa com fivela), bucket (aba caída), chapéu
  de aba larga ondulada com faixa/laço e gorro canelado com pompom;
  8 cores, salvo, online, bots variam; capacete substitui o chapéu.
- Capacete loot nv1/2/3 refeito seguindo o crânio: casco em calota,
  saia rente descendo atrás/laterais, aba frontal curva, nervura,
  respiros, trilho lateral, orelha (nv2+), nuca curva, bochecha e
  viseira reta levantada (nv3), fita no queixo com fivela.
- Colete loot nv1/2/3 novo rente ao torso: corpo curvo seguindo
  peito/cintura/ombros, placas segmentadas frente/costas, fitas,
  alças de ombro acolchoadas com fivela, faixa lateral; nv2 com
  abdômen, bolsos com tampa e zíper; nv3 com gola, ombreiras e aba
  inferior. Escudo 50/75/100, dano no corpo -10%/-18%/-28%; loot,
  caixa especial (nv3), compra CS/zumbi (nv2), bots e online.
- APK v39, versionCode 44, mesmo package/assinatura, 260 testes.
  Não testado no Ace 2 Pro.

## Feito na v40 (estilo 2019 + qualquer celular)
- Perfil automático do aparelho fraco/médio/forte (núcleos, RAM, GPU,
  tela): fraco nasce no Baixo com teto Médio no Automático e meta
  sugerida 30 FPS; médio 60; forte (Ace 2 Pro) Alto até Ultra/120.
- Meta de FPS 30/60/90/120 nas configurações, resolução dinâmica fina
  (0,7–1,0 sobre o degrau) antes de trocar de degrau, antialias desligado
  no fraco, sombra simples, fog/distância, densidade de vegetação,
  partículas/efeitos e animação de água/folhagem por degrau, anisotropia
  de textura 2/4/8 por perfil. Gameplay/HUD/personagem iguais.
- APK v40, versionCode 45, mesmo package/assinatura, 267 testes.
  Não testado em celular fraco real nem no Ace 2 Pro.

## Feito na v41 (mira, movimentação e barrinha de armas)
- Mira: tiro pelo centro exato da tela (sem paralaxe de perto), primeiro
  tiro sem chute prévio, recuo por arma depois do tiro com teto e
  recuperação, dispersão dinâmica (parado/agachado/mirando fecha;
  correr/pular/rajada abre), crosshair abre/fecha com a dispersão real.
- Assistência: arrasto do dedo primeiro, magnetismo depois; alvo favorece
  a cabeça quando o arrasto sobe pra capa, sem puxar de volta pro peito.
  Sensibilidade por modo menos pesada (ADS 78%, 2x 58%, 4x 42%, 8x 30%).
- Movimentação: joystick analógico com zona morta e diagonal limitada,
  empurrar tudo pra frente corre, lateral/trás mais lentos, atirar/mirar/
  curar seguram, botão de correr levanta, deitado->agachado->em pé.
  Mesma regra p/ local, convidado no anfitrião e previsão do convidado.
- Barrinha no formato do print: munição grande, AUTO/SEMI, silhueta
  original da arma ativa, slots com silhueta + reserva + pente, corpo a
  corpo com ∞, saque rápido por arma (pistola 0,14s, sniper 0,38s),
  troca por toque/1-2-3/roda do mouse.
- APK v41, versionCode 46, mesmo package/assinatura, 276 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.

## Feito na v42 (mira suave)
- Causa provável da mira ruim: assistência puxava a mira a cada
  pointermove (a 120Hz virava grude/tremedeira), câmera perseguia a
  posição com atraso (tiro atrás do dedo), teto de pitch de só 31°
  pra cima (subir capa batia no teto) e recálculo de alvo/paredes
  a cada evento de toque.
- Agora: magnetismo por dt (não por evento): atirando gruda forte
  no peito (cone 6° no padrão 70, taxa 13/s), arrastar pra cima no
  botão de atirar transfere o grude pra cabeça (16/s) sem soltar e
  sem puxar de volta; freio do arrasto com cache 30Hz, câmera sem
  perseguição, tiro na direção imediata do dedo,
  pitch até 60° pra cima/66° pra baixo, sensibilidade linear
  24°/100px (ADS 85%, 2x 62%, 4x 45%, 8x 32%), arrastar no botão
  de atirar com vertical +18%, eventos coalescidos do toque,
  dispersão/recuo menores e recuperação mais rápida.
- APK v42, versionCode 47, mesmo package/assinatura, 287 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.

## Feito na v43 (minimapa ilha inteira)
- Minimapa do Battle Royale mostra a Ilha Bermuda TODA vista de cima
  (imagem tipo foto gerada do terreno real: água/areia/grama/pedra,
  estradas reais, telhados e locais nomeados, parque na ponta leste),
  sem zoom local e sem cortar costa/plataforma. Retangular na
  proporção da ilha (975x800m), maior e legível no HUD/editor.
- Setinha do jogador com cone do ângulo de visão, equipe, zona
  atual/próxima, marcações, rota do avião/paraquedas, airdrop e
  bolinha vermelha de tiro inimigo até 150m continuam. Mapa grande
  continua abrindo ao tocar, com marcação e zoom.
- Imagem base em cache (só marcadores por frame), sem pesar no FPS.
- APK v43, versionCode 48, mesmo package/assinatura, 293 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.

## Feito na v44 (minimapa local amarelo)
- Minimapa volta a ser zoom focado na região do jogador (~200 m),
  acompanhando ele andando (no parque, só o quadradinho do parque),
  imagem de cima recortada do cache da ilha inteira. Apertar abre o
  mapa grande com a ilha toda, marcação e zoom.
- Telhados/estruturas (incl. parque) amarelo/areia no minimapa e no
  mapa grande; vermelho só para tiro inimigo/dano.
- APK v44, versionCode 49, mesmo package/assinatura, 298 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.

## Feito na v45 (ponte do parque, estradas e pisos)
- Estrada de Cabo Leste nao entra mais na agua: no sul movido para terra
  e rota refeita; nenhuma estrada termina em agua/abismo sem ponte.
- Ponte do Parque (saida alternativa Cabo Leste <-> Parque Estrela do
  Sul): tabuleiro arqueado, rampas nas cabeceiras, pilares, grades,
  postes, placas, colisao carro/moto/a pe, entrada norte do parque,
  destaque amarelo no minimapa/mapa grande.
- Estradas niveladas (apoio = asfalto visual), acostamento mais largo.
- Pisos das casas: casas em encosta niveladas (porta nao enterrada),
  varanda/rampa da porta maiores, pe afundado no piso recupera para a
  laje, subir piso/escada cola o pe no apoio (jogador, bots e online).
- APK v45, versionCode 50, mesmo package/assinatura, 306 testes.

## Feito na v46 (lançador apontável, corrida automática e seletor de armas)
- Lançador: subir não lança mais instantâneo. O jogador fica em cima da
  plataforma, arrasta a câmera para apontar, vê trajetória tracejada
  amarela, anel do pouso previsto, ângulo e distância no HUD; botão
  LANÇAR voa na direção escolhida com controle no ar e pouso seguro,
  Cancelar desce ao lado. Pular/atirar/agachar não lançam sem querer.
  Convidado online monta/aponta/lança/cancela com o anfitrião simulando.
- Corrida automática: toque no botão correr (AUTO) liga e o personagem
  continua correndo para frente; toque de novo, puxar o joystick para
  trás, atirar ou agachar desliga. HUD mostra o estado aceso/apagado.
  Vale para local e convidado online.
- Seletor de armas no formato do print do Erick, na partida e no editor
  HUD 1/HUD 2: painel superior largo translúcido com munição grande
  (pente/reserva), AUTO/SEMI, nome e silhueta branca da arma ativa,
  barrinha fina embaixo; abaixo 3 slots com silhueta inclinada, reserva
  no canto inferior esquerdo, barrinha do pente e ∞ no corpo a corpo.
  Silhueta ativa não some mais em tela baixa. Ao pegar uma arma, ela
  entra no slot livre (ou substitui a ativa se cheio), vira a ativa e
  silhueta/nome/munição mudam imediatamente; toque no slot troca.
- APK v46, versionCode 51, mesmo package/assinatura, 312 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.


## Feito na v47 (duas principais e pistola/Mini Uzi)
- Slots 1 e 2: armas principais AR/SMG (e categorias longas coerentes:
  rifle, escopeta, sniper, XM8, MP5, MP40). Último slot: só pistola
  ou Mini Uzi. Corpo a corpo/soco separado (botão próprio, tecla 4,
  roda do mouse e ação online slot3), fora dos 3 slots de arma.
- Spawn Battle Royale/explorar: Mini Uzi 20+100=120 no último slot,
  principais livres. CS/zumbi: pistola no último slot. Treino: rifle
  na principal 1, principal 2 livre, pistola no último slot.
- Pickup/loja: principal entra na primeira principal livre; com as
  duas cheias substitui a principal ativa (ou a principal 1 se o
  jogador estiver na secundária/corpo a corpo) e a substituída cai
  como loot. Pistola/Mini Uzi sempre substituem só o último slot.
  Pegar/comprar a mesma arma não duplica: vira munição/recarga.
- HUD/editor rotulam Principal 1/2 (AR ou SMG) e Último slot
  (pistola ou Mini Uzi); seletor muda silhueta/nome/munição ao pegar
  ou trocar. Online convidado/espelho usam os mesmos 3 slots + melee.
- APK v47, versionCode 52, mesmo package/assinatura, 319 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.


## Feito na v48 (estradas, rotatórias, faixas e velocidade)
- Causa dos prints do Erick: placas de asfalto sobrepostas nos
  cruzamentos/curvas e apoio físico escolhendo só o trecho mais perto,
  cortando o personagem no meio.
- Campo único de altura da pista para visual, terreno nivelado e apoio;
  asfalto/terreno a <=0,09 m no centro, sem degrau na rotatória,
  borda grama/asfalto suave.
- 26 rotatórias (3+ ruas): ilha central meio-fio/grama/flores, faixa
  circular tracejada, placa azul, preferência, zebra + retenção nas
  bocas; minimapa/mapa grande; rotatória antes da rampa das pontes.
- Pontezinha/muro de relevo com contenção/pilares/guarda-corpo onde a
  pista nivelada passa acima do terreno cru.
- Velocidade controlada: corrida 25 km/h (antes 38), andar 17,
  esportivo 83, moto 79, pickup 65, caminhão 54 km/h; aceleração
  amansa no topo, freio forte, curva mansa em velocidade.
- APK v48, versionCode 53, mesmo package/assinatura, 327 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.

## Feito na v49 (Base Aérea Águia do Sul + caça pilotável)
- Mapa aumentado na ponta oeste: aeroporto militar GRANDE original,
  pista de 260 m, taxiway, pátio, 3 hangares enormes abertos com
  avião decorativo dentro de cada um e loot garantido.
- Aviões decorativos de vários tipos/tamanhos no pátio, 2 tanques de
  guerra decorativos, torre com radar, quartéis, combustível, cerca
  com portão/guarita/torres de guarda, estrada de acesso.
- Caça furtivo original pilotável na pista: decola, voa pelo mapa,
  inclina nas curvas, atira com o botão de atirar (canhão), pousa;
  sair no ar = paraquedas. Helicóptero/jipe/caminhão/moto da base.
- Minimapa/mapa grande/zona com a base nomeada; colisão completa;
  LOD de detalhe p/ celular fraco.
- APK v49, versionCode 54, mesmo package/assinatura, 334 testes.
  Não testado no Ace 2 Pro nem entre dois celulares reais.
