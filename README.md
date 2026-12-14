# Jogo Teste 2 — Ilha Bermuda (completo)

Jogo inteiro do jeito que está pronto na v33: helicóptero pilotável no heliponto (subir/descer, lados, girar, pular de paraquedas), avião de salto afilado/enflechado com cabine do pré-jogo, câmera externa 360° e paraquedas realista, parque,, lobby, perfil,
configurações, personagens, armas, HUD, modos e tudo que foi feito até aqui.
Código aberto, do Erick (ERICK STUDIOS).

## O que tem aqui

- **Código-fonte completo**: `src/`, `index.html`, `tests/`, `android/`
  (manifest, MainActivity, ícones e `build-apk.sh`), `package.json`.
- **Jogo compilado web**: pasta `dist/` (build de produção pronto).
- **APK compilado**: `Ilha-Bermuda-v33-Helicoptero-Aviao.apk`
  (instala no Android, landscape).
- **Modelos e artes**: `public/models/` (personagens .glb) e
  `public/art/` (fundos de carregamento, login, lobby e armas).
- `CREDITOS-ASSETS.md` (licenças), `ROADMAP.md` (histórico).

## Atenção: arquivos .b64 (binários no GitHub)

A ferramenta que postou este repositório só aceita arquivos de texto.
Por isso cada binário (APK, .glb, .jpg, .png) também está aqui como
arquivo `.b64` (o mesmo arquivo em formato texto). Para restaurar os
binários de verdade depois de baixar/clonar:

- Linux/Mac/Git Bash: `bash restaurar-binarios.sh`
- Windows PowerShell: `powershell -ExecutionPolicy Bypass -File restaurar-binarios.ps1`

O script recria o APK, os modelos, as artes e completa a pasta `dist/`.
Se você baixou o **zip completo**, os binários já vêm de verdade dentro
e o script nem é necessário.

## Rodar e compilar

```bash
npm install
npm run dev     # jogar no navegador (desenvolvimento)
npm test        # testes automatizados
npm run build   # gera a pasta dist/ (jogo compilado web)
npm run apk     # compila o APK (precisa Android SDK + Java)
```

Aviso: a chave de assinatura (keystore) não vai no código. Quem compilar
gera uma chave nova, e esse APK não instala por cima das versões do Erick
(o progresso salvo continua só no aparelho dele).

## Para outra IA / editor modificar este jogo

Estrutura padrão de repositório, igual ao jogo-teste: tudo na raiz
(`package.json`, `index.html`, `src/`, `public/`, `android/`, `tests/`).
Para baixar o jogo inteiro e editar:

```bash
git clone https://github.com/WorkF1r3/Jogo-teste2.git
cd Jogo-teste2
bash restaurar-binarios.sh   # recria APK, modelos .glb e artes a partir dos .b64
npm install
npm run dev                  # rodar no navegador
npm test                     # 217 testes automatizados
npm run build                # compilar web -> dist/
npm run apk                  # compilar APK Android (SDK + Java)
```

Mapa do código: `src/main.ts` (telas/lobby/perfil/configurações),
`src/match.ts` (partida/HUD), `src/map/` (mapas), `src/characters.ts` e
`src/hero.ts` (personagens), `src/weapons.ts` (armas), `src/online.ts`
(online por código), `src/store.ts` (progresso salvo no aparelho).
Licença do código: MIT (arquivo `LICENSE`) — pode modificar tudo.
