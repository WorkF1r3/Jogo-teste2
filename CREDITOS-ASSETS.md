# Créditos de assets de terceiros

## Personagem 3D profissional (KayKit)
- Pacote: KayKit — Adventurers Character Pack 1.0
- Autor: Kay Lousberg (www.kaylousberg.com)
- Licença: Creative Commons Zero (CC0) — http://creativecommons.org/publicdomain/zero/1.0/
  Livre para uso pessoal, educacional e comercial (arquivo LICENSE.txt do pacote, conferido).
- Modelos Rogue_Hooded, Knight e Barbarian foram usados nas v20/v21 e
  removidos na v22: no aparelho do Erick o visual chibi parecia anão.
  O personagem atual é procedural adulto original do projeto.
- Autorização: Erick autorizou explicitamente em 2026-12-14 colocar o modelo no jogo.
- Nenhum asset da Garena/Free Fire ou do Sigma foi usado; referência é só de feel/layout.

Todo o restante (código, mapas, nomes, arte procedural) é original do projeto.

## Personagem feminina adulta (v23)
- Modelo base: "Woman Base Mesh" — Grab3D
  (https://grab3d.com/models/characters/woman-base-character/)
- Licença: Creative Commons Zero (CC0 1.0) — uso pessoal e comercial,
  sem atribuição obrigatória (conferida na página do modelo em 2026-12-14).
- Erick autorizou explicitamente colocar modelo baixado de licença livre.
- Alterações nossas: malha simplificada 305.702 -> 24.000 triângulos,
  pernas alongadas (altura final ~1,79m), textura recolorida (top branco,
  shorts bege, cinto preto), rig/esqueleto e animações próprios por código,
  tênis preto e acessórios originais. Rosto/asset da referência do Erick
  NÃO foram copiados; só estilo/proporção/roupa.

## Personagem masculino adulto (v23)
- Modelo base: "Man Base Mesh" — Grab3D, licença CC0 1.0 (mesma fonte e
  autorização do feminino). Alterações nossas: malha simplificada
  262.348 -> 23.998 triângulos, camiseta branca, shorts bege, cinto preto,
  rig/animações próprios, tênis preto original. Selecionável no lobby:
  Vex/Rafa = masculino, Nina/Iara = feminino.

## Armas realistas (v26)
- XM8, MP5, MP40 e demais armas: modelos 3D originais modelados por
  código neste projeto a partir da silhueta pública de armas reais.
  Nenhum asset de jogo (Garena/Free Fire ou outro) foi copiado.

## Fundos de loading/login (v79, arte original)
- Artes originais criadas para o Ilha Bermuda em 2026-12-19
  (`public/art/loading-original.jpg` e `login-original.jpg`):
  soldado(s) de armadura futurista original (pérola/grafite, luz
  ciano/violeta) na base aérea da ilha ao entardecer. Sem texto,
  sem logo, sem personagem/arte de outro jogo.
- Os fundos antigos vindos do repo jogo-teste (loading/login/lobby)
  foram REMOVIDOS do projeto na v79 a pedido do Erick (arte própria,
  nada de arte usada/suspeita). O lobby não usa imagem de fundo:
  é cenário 3D original em `src/scene.ts`.

## Base atlética v68
- Mesmos modelos CC0 Grab3D acima, remodelados pelo projeto em
  `scripts/v68-sculpt-base-models.py` (proporção atlética, textura
  repintada para cueca/top+short íntimo, pés descalços). Nenhum
  asset novo de terceiros e nenhum asset Garena/Free Fire.

## Armadura futurista v69
- Mesmos modelos CC0 Grab3D acima, remodelados de novo a partir da
  fonte original em `scripts/v69-sculpt-realistic-models.py`
  (proporção atlética adulta da referência do Erick sem copiar a
  pessoa, deformação suave por skin weights, base em vertex colors sob armadura futurista original do projeto
  em `src/characters.ts`, conceito da referência do Erick sem copiar
  Halo). A v68 foi
  descartada por visual ruim. Nenhum asset novo de terceiros e
  nenhum asset Garena/Free Fire.

## Armadura refeita v70
- Mesmos modelos CC0 Grab3D acima; armadura original do projeto
  refeita em `src/characters.ts` (cascas curvas e placas chanfradas
  por osso, capacete fechado com viseira, conceito da referência do
  Erick sem copiar Halo). Nenhum asset novo de terceiros e nenhum
  asset Garena/Free Fire.

## Lobby profissional v79
- Cenário 3D original do projeto (céu/mar/serras/hangares/torre/
  palmeiras/palco em `src/scene.ts`) e texturas PBR procedurais
  geradas por código (concreto com junta/desgaste, metal escovado,
  corrugado com ferrugem). Nenhum asset novo de terceiros.
- Fontes gratuitas avaliadas a pedido do Erick: Poly Haven
  (polyhaven.com, texturas/HDRI/modelos CC0, licença conferida na
  página do asset "Concrete Floor 01" em 2026-12-19) e ambientCG
  (CC0). Não entraram nesta build: textura fotográfica pesaria o
  APK e destoaria da armadura estilizada; se um dia entrar, é CC0
  e será registrada aqui com autor e link.
- Nenhum asset Garena/Free Fire; referência é só de feel/layout.
