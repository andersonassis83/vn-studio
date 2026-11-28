<div align="center">

# 🎭 VN Studio

### **Visual Novel Creation Studio, Node-Graph Engine & Multi-Platform Exporter**

Crie, edite, depure e exporte jogos **Visual Novel** e **Point & Click** completos diretamente no navegador — com execução **100% offline**, áudio procedural via Web Audio API, auditoria automática de roteiro e empacotamento standalone para **PC (Electron/.bat/.sh)**, **Itch.io**, **YouTube Playables** e **Steam**.

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Offline Ready](https://img.shields.io/badge/Runtime-100%25_Offline-10B981?style=for-the-badge)](#-arquitetura--stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](#-licen%C3%A7a)

[✨ Recursos Principais](#-recursos-principais) • [🚀 Início Rápido](#-in%C3%ADcio-r%C3%A1pido) • [✍️ Sintaxe Roteiro Rápido](#%EF%B8%8F-sintaxe-do-roteiro-r%C3%A1pido) • [⌨️ Atalhos](#%EF%B8%8F-atalhos-do-player) • [📦 Exportação](#-exporta%C3%A7%C3%A3o-multiplataforma) • [🗂️ Estrutura](#-estrutura-do-projeto)

</div>

---

## 📖 Visão Geral

O **VN Studio** une o controle estrutural de um **editor visual baseado em nós (Node Canvas)** à produtividade de escrita de scripts inspirados em **Ren'Py**, **TyranoBuilder**, **Visual Novel Maker** e **VNU**. Tudo é armazenado em um schema JSON nativo e tipado, permitindo criar histórias ramificadas com inventário, combinação de itens, variáveis de afinidade, múltiplos finais e galerias de CGs sem depender de servidores externos.

Ao exportar, o projeto é compilado em um pacote **autossuficiente em HTML5 / Desktop**, com engine própria, sintetizador de trilha sonora/SFX integrado e sistema de salvamento persistente.

---

## ✨ Recursos Principais

### 🎨 Fluxo de Criação & Direção de Cena
- **Modo Canvas (Fluxograma Visual)**: Edição de grafo narrativo com *pan & zoom*, *snap-to-grid*, *auto-layout*, minimapa, conexões interativas (fios de escolhas e sequência), histórico **Undo/Redo** e Inspetor Rápido lateral.
- **Editor Duplo (`Blocos ↔ Roteiro Rápido`)**: Alterne a qualquer momento entre edição granular em cartões e escrita contínua em texto plano estilo Ren'Py com sincronização bidirecional.
- **Palco Preview Ao Vivo (16:9)**: Visualize em tempo real cenário, clima, camadas alfa, caixa de diálogo (ADV ou NVL) e personagens enquanto escreve.
- **Posicionamento Drag & Drop**: Arraste personagens diretamente sobre o preview do palco para definir coordenadas livres (`customX` / `customY`), escala e espelhamento horizontal.
- **Sistema Multi-Expressões**: Mapeamento de sprites por emoção (`neutral`, `happy`, `serious`, `shocked`, `sad`, `blush`) no Banco de Mídias com troca automática conforme o orador da linha.
- **Direção Dinâmica no Meio da Cena**: Troca de cenário (`backgroundOverride`), troca de música (`bgmOverride`), efeitos de câmera (`shake`, `zoom`, `flash`), animações de entrada (`characterAction`), transições entre cenas (`fade`, `dissolve`, `slide-left`, `slide-right`, `zoom`) e efeitos climáticos (`rain`, `snow`, `fog`, `embers`, `vignette`).

### 🧩 Mecânicas de Gameplay & Narrativa
- **Modos ADV & NVL**: Alterne por cena entre caixa de diálogo clássica na base (**ADV**) e leitura literária em tela cheia (**NVL**), com 4 estilos visuais de interface (`glass`, `classic`, `cyber`, `minimal`).
- **Modo Point & Click (PAC)**: Posicionamento visual de *hotspots* clicáveis no cenário com detecção de item necessário, recompensas, efeitos em atributos e ocultamento automático no modo **Difícil**.
- **Inventário & Fusão de Itens**: Barra inferior retrátil, inspeção de itens consumíveis e sistema de *crafting* por arrastar-e-soltar (`Item A + Item B ➔ Item C`).
- **Condições Compostas & Interpolação Dinâmica**:
  - Escolhas e linhas de diálogo condicionais com múltiplas regras (`all` / `any`) e trava por item.
  - Interpolação de variáveis em tempo real em qualquer fala ou escolha com `{chave_da_variavel}`.
- **Galeria de Finais & CGs Colecionáveis**: Desbloqueio persistente de múltiplos desfechos e cenas marcadas como ilustração colecionável (`isCollectibleCG`).
- **Abertura de Estúdio (`StudioIntroScreen`)**: Tela de splash inicial configurável com suporte a vídeo MP4 e apresentação vetorial animada em *fallback* automático.

### 🛠️ Depuração, QA Automático & Áudio Offline
- **Testar Daqui (1 Clique)**: Execute o player diretamente de qualquer nó do Canvas, cena ou linha específica do roteiro, pulando telas de introdução.
- **Rollback Estilo Ren'Py**: Retroceda falas e decisões desfazendo alterações de variáveis, inventário e histórico de forma segura.
- **Debug HUD Ao Vivo**: Painel de desenvolvedor durante o *playtest* para saltar entre cenas, editar variáveis em tempo real, conceder/remover itens e inspecionar motivos de bloqueio de escolhas.
- **Auditor Automático de Narrativa (`storyAnalyzer`)**: Calcula a **Saúde Narrativa (%)** do projeto detectando links quebrados, cenas órfãs, becos sem saída, *soft-locks* de itens inalcançáveis, intervalos mínimo/máximo de variáveis e alcançabilidade de finais.
- **Sintetizador Web Audio Procedural (`audioEngine`)**: BGM adaptativa e efeitos sonoros (`click`, `choice`, `chime`, `dramatic`, `typewriter`, `thunder`, `gate_creak`, etc.) gerados 100% offline sem dependência obrigatória de arquivos de áudio externos, com suporte opcional a URLs personalizadas.
- **Autorreparo Inteligente de JSON (`fallbackRegistry`)**: Validação na importação/carregamento com aplicação automática de fallbacks para mídias ou referências ausentes.

---

## 📦 Exportação Multiplataforma

O módulo `gameExporter` gera pacotes prontos para distribuição sem necessidade de compiladores externos para web:

| Plataforma / Alvo | Conteúdo do Pacote Gerado |
| :--- | :--- |
| **HTML5 Standalone** | Arquivo `.html` único com engine, CSS, sprites embutidos, saves em `localStorage` e áudio offline. |
| **PC Local (Desktop)** | Runner offline + scripts de inicialização (`iniciar_jogo_windows.bat`, `iniciar_jogo_mac_linux.sh`), criador de atalho e scaffold **Electron**. |
| **Lojas Web (Itch.io / Portais)** | Pacote ZIP com `index.html` na raiz, `itch.json` (1280x720 responsivo), `manifest.json` e banner de desbloqueio de áudio em iframes. |
| **YouTube Playables** | Build integrada aos hooks do SDK `ytgame` (`firstFrameReady`, `gameReady`, `onAudioStateChange`, `onPause`/`onResume`) + `youtube-playables.json`. |
| **Steam Desktop Scaffold** | Projeto Electron pré-configurado com `electron-builder` (`.exe` portátil/instalador, macOS, Linux AppImage) e guia Steamworks. |

---

## 🚀 Início Rápido

### Pré-requisitos
- **Node.js** `18+` (ou **Bun** `1.1+`)

### Instalação e Execução

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/vn-studio.git
cd vn-studio

# 2. Instale as dependências
npm install
# ou: bun install

# 3. Inicie o servidor de desenvolvimento (porta 3000)
npm run dev
```

Acesse **`http://localhost:3000`** no navegador. O projeto já acompanha histórias de exemplo prontas para jogar, editar e exportar.

### Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o ambiente de desenvolvimento Vite na porta `3000`. |
| `npm run build` | Gera a build de produção otimizada na pasta `dist/`. |
| `npm run preview` | Pré-visualiza a build de produção localmente. |
| `npm run lint` | Executa verificação estrita de tipos TypeScript (`tsc --noEmit`). |
| `npm run clean` | Remove artefatos de build (`dist/`, `server.js`). |

---

## ✍️ Sintaxe do Roteiro Rápido

Na aba **Roteiro & Falas**, alterne para **Roteiro Rápido** para escrever cenas no formato textual:

```text
# Comentários são ignorados pelo parser
Arthur (serious) [sfx: dramatic | cam: shake]: A porta da biblioteca está trancada...
Helena (shocked) [bg: mansion_hall | acao: enter-left]: Espere! Sua coragem atual é {coragem}.
Narrador [bgm: theme_mystery]: Um vento frio atravessa o corredor.
```

**Tags suportadas entre colchetes `[...]`:**
- `sfx:` — Efeito sonoro (`click`, `choice`, `dramatic`, `chime`, `warning`, `page_turn`, `thunder`, etc.)
- `cam:` — Efeito de câmera (`shake`, `zoom`, `flash`)
- `acao:` — Animação do personagem (`enter-left`, `enter-right`, `fade-in`, `bounce`, `shake`, `exit`)
- `bg:` — Troca de cenário no meio da cena (ID de preset ou URL)
- `bgm:` — Troca de trilha sonora no meio da cena

---

## ⌨️ Atalhos do Player

| Tecla / Ação | Função |
| :--- | :--- |
| `Espaço` / `Enter` / `Clique` | Completar efeito typewriter ou avançar para a próxima fala |
| `Seta Esquerda` / `PageUp` / `Scroll ↑` | **Rollback** (voltar à fala/decisão anterior) |
| `A` | Ativar/desativar avanço automático (**Auto-Play**) |
| `L` | Abrir/fechar histórico completo de diálogos (**Backlog**) |
| `H` | Ocultar/restaurar toda a interface para apreciar o cenário |

---

## 🏗️ Arquitetura & Stack

- **Core**: React 19 + TypeScript + Vite 8
- **Estilização**: Tailwind CSS v4 + Lucide Icons + Motion
- **Empacotamento**: JSZip (geração de pacotes ZIP client-side)
- **Áudio**: Web Audio API nativa (sintetizador procedural offline)
- **Persistência**: `localStorage` com schemas versionados e importação/exportação JSON

---

## 🗂️ Estrutura do Projeto

```text
├── public/
│   └── assets/                  # Mídias estáticas (ex: vídeo de apresentação do estúdio)
├── src/
│   ├── components/
│   │   ├── assets/              # AssetLibraryManager & AssetPickerModal (sprites/expressões)
│   │   ├── dashboard/           # Gerenciador de projetos (criar, duplicar, importar JSON)
│   │   ├── editor/
│   │   │   ├── canvas/          # NodeCanvas, CanvasNodeCard, ConnectionLines, MiniMap, Inspector
│   │   │   ├── LiveStagePreview.tsx
│   │   │   ├── ScriptEditor.tsx
│   │   │   ├── HotspotPinEditor.tsx
│   │   │   ├── ItemsEditor.tsx
│   │   │   ├── VariablesEditor.tsx
│   │   │   ├── EndingsEditor.tsx
│   │   │   ├── TitleScreenEditor.tsx
│   │   │   └── JsonDiagnosticsEditor.tsx
│   │   ├── export/              # ExportDistributionModal (PC, Itch.io, YouTube, Steam)
│   │   └── player/              # VNPlayer, StageCharacters, StageLayerRenderer, WeatherLayer, InventoryFooter
│   ├── data/                    # Projetos de exemplo pré-configurados
│   ├── images/
│   │   ├── characters/          # Sprites de personagens com fundo transparente
│   │   └── environments/        # Cenários e planos de fundo
│   ├── types/                   # Contratos TypeScript (vn.ts)
│   └── utils/
│       ├── assetLibraryStorage.ts
│       ├── audioEngine.ts       # Motor Web Audio procedural
│       ├── canvasAutoLayout.ts  # Algoritmo de organização automática do grafo
│       ├── fallbackRegistry.ts  # Validador, reparador de JSON e presets padrão
│       ├── gameExporter.ts      # Compilador standalone HTML5 / Electron / Itch / YouTube
│       ├── storage.ts           # Persistência de projetos, saves, finais e CGs
│       ├── storyAnalyzer.ts     # Analisador de grafo narrativo e detector de soft-locks
│       └── storyUtils.ts        # Interpolação {var}, condições e parser de Roteiro Rápido
├── index.html
├── package.json
└── vite.config.ts
```

---

## 🤝 Contribuindo

Contribuições são muito bem-vindas! Se você quiser melhorar o editor visual, adicionar novos temas de interface ou expandir os alvos de exportação:

1. Faça um **Fork** do repositório
2. Crie uma branch para sua feature (`git checkout -b feat/minha-melhoria`)
3. Valide a tipagem e a build (`npm run lint && npm run build`)
4. Faça o commit das alterações (`git commit -m 'feat: adiciona minha melhoria'`)
5. Envie para sua branch (`git push origin feat/minha-melhoria`) e abra um **Pull Request**

---

## 📄 Licença

Este projeto está sob a licença **MIT**. Consulte ou adicione o arquivo `LICENSE` na raiz do repositório para mais detalhes.

<div align="center">
  <sub>Desenvolvido com foco em autonomia criativa, narrativa interativa e execução offline.</sub>
</div>
