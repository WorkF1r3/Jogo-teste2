# Jogo Teste 2 — Ilha Bermuda (completo)

Jogo inteiro do jeito que está pronto na v29: mapa, lobby, perfil,
configurações, personagens, armas, HUD, modos e tudo que foi feito até aqui.
Código aberto, do Erick (ERICK STUDIOS).

## O que tem aqui

- **Código-fonte completo**: `src/`, `index.html`, `tests/`, `android/`
  (manifest, MainActivity, ícones e `build-apk.sh`), `package.json`.
- **Jogo compilado web**: pasta `dist/` (build de produção pronto).
- **APK compilado**: `Ilha-Bermuda-v29-Configuracoes-JogoTeste.apk`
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
