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

[✨ Recursos Principais](#-recursos-principais) • [📦 Story SDK & Automação Offline](#-story-sdk--automa%C3%A7%C3%A3o-via-arquivos) • [🚀 Início Rápido](#-in%C3%ADcio-r%C3%A1pido) • [✍️ Sintaxe Roteiro Rápido](#%EF%B8%8F-sintaxe-do-roteiro-r%C3%A1pido) • [📦 Exportação](#-exporta%C3%A7%C3%A3o-multiplataforma) • [🗂️ Estrutura](#-estrutura-do-projeto)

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
- **Modos ADV & NVL**: Em **ADV**, a caixa de diálogo e as escolhas ficam ancoradas na região inferior do palco preservando a visualização de personagens e cenários; em **NVL**, a leitura literária rola em tela cheia com escolhas integradas ao fluxo, com 4 estilos visuais (`glass`, `classic`, `cyber`, `minimal`).
- **Escolhas Indisponíveis & `showWhenLocked`**: Por padrão, escolhas cujas condições ou item obrigatório não sejam atendidos ficam ocultas do jogador. Cada escolha pode habilitar opcionalmente `showWhenLocked` para aparecer desabilitada com mensagem personalizada; mudanças de estado reavaliam as condições ao vivo e cenas sem nenhuma opção disponível exibem aviso com opção de **Rollback**.
- **Atributos & Visibilidade Estrita**: O jogador vê apenas variáveis com `visibleToPlayer !== false` (com fixação opcional no rodapé via `showInFooter`), em painel rolável de atributos; variáveis internas ficam isoladas exclusivamente no **Debug HUD**.
- **Modo Point & Click (PAC), Revisitação Dinâmica & Estados**: Posicionamento visual de *hotspots* com condições compostas (`all`/`any` combinando variáveis, itens e eventos), visibilidade dinâmica (ocultos por padrão salvo `showWhenLocked`), destinos condicionais prioritários (`conditionalTargets[]`) para revisitação pelo mesmo acesso espacial sem duplicar pontos, estados narrativos (`pacStates`: introdução, pendências, confronto e encerramento ambiental sem frases genéricas obrigatórias), diálogos `once`/`intro` e ocultamento automático no modo **Difícil**.
- **Inventário Global, Ciclo de Vida & Crafting Seletivo**: Quando habilitada (`showInventoryFooter !== false`), a mochila permanece acessível em qualquer modo ou cena com filtros por categoria e badges neutros (**Permanente**, **Descartável**, **Usável**, **Combinável**) sem revelar receitas antecipadamente. Itens suportam `lifecycle: "permanent" | "disposable"`, consumo seletivo em escolhas/hotspots/diálogos (`consumeRequiredItem`, `itemRemovals`) e controle individual por ingrediente no crafting (`consumeItemA`/`consumeItemB`) em qualquer ordem.
- **FX Dinâmicos & Direção de Cena**: Diretivas `fxEffects` em diálogos, escolhas e hotspots permitem ativar, modificar e resetar clima, iluminação (`warm`, `cold`, `dark`, `sunset`, `emerald`, `crimson`, `noir`) e camadas customizadas (`layerOps`) com persistência (`dialogue`, `scene`, `global`) e duração opcional (`durationMs`) sem duplicar cenas.
- **Condições Compostas & Interpolação Dinâmica**:
  - Escolhas, hotspots e linhas de diálogo condicionais com múltiplas regras (`all` / `any`), trava por múltiplos itens e histórico de eventos (`requiredHotspotIds`).
  - Interpolação de variáveis em tempo real em qualquer fala ou escolha com `{chave_da_variavel}`.
- **Galeria de Finais & CGs Colecionáveis**: Desbloqueio persistente de múltiplos desfechos e cenas marcadas como ilustração colecionável (`isCollectibleCG`).
- **Abertura de Estúdio (`StudioIntroScreen`)**: Tela de splash inicial configurável com suporte a vídeo MP4 e apresentação vetorial animada em *fallback* automático.

### 🛠️ Depuração, Validação Estrita, Simulador & Áudio Offline
- **Validador Determinístico & JSON Schema Draft 2020-12 (`projectValidator`)**: Audita projetos manuais, colados ou importados (sem exceções com entradas malformadas) validando registros aninhados, enums, `schemaVersion`, IDs duplicados, referências quebradas, loops sem saída, becos sem saída, condições contraditórias, finais inalcançáveis e mídias ausentes. Separa validação de reparo: alterações sugeridas são exibidas em *diff* explícito antes de aplicar, sem redirecionar destinos quebrados silenciosamente, com opção de **Importar como Cópia** em colisões de ID e alertas em falhas de `localStorage`.
- **Simulador Headless de Rotas (`routeSimulator`)**: Executa todas as bifurcações sem renderização audiovisual compartilhando as regras determinísticas de `storyUtils` (`applyUseItem`, `applyCombineItems`, `applyChoiceEffects`, `applyHotspotEffects`, `evaluateChoiceLock`, `findNextDisplayableDialogueIndex` e `resolveEndingForScene`). Modela uso opcional de itens, crafting não forçado (respeitando `settings.showInventoryFooter`), fases separadas (`enter` vs `explore`) que evitam reexecução de falas de entrada em loops PAC, soft-locks reais e resolução de finais no limite de profundidade, sinalizando análises inconclusivas ao atingir orçamento máximo.
- **Importação & Exportação Modular (`modularIo`)**: Exporte e importe parcialmente **Cenas e Diálogos**, **Personagens e Expressões**, **Escolhas e Ramificações**, **Variáveis e Condições** (incluindo `endingConditions`), **Inventário e Receitas**, **Assets** ou **Finais**. Valida dependências exclusivamente sobre o conjunto efetivo selecionado, propaga renomeações (`rename`) para todas as referências afetadas e nunca sobrescreve conteúdo não selecionado.
- **Asset Manager Centralizado (`assetManager`)**: Rastreia exatamente onde cada mídia é usada, permite **substituição global** em todo o projeto, gera **mockups SVG automáticos** offline para recursos ausentes e exporta um **Manifesto JSON** (`id`, `category`, `specs`, `status`, `usages`).
- **Templates Reutilizáveis (`templateManager`)**: Presets editáveis, importáveis e exportáveis para investigação PAC, relacionamentos/afinidade, inventário + fusão, exploração hub, enigmas compostos e finais condicionais.
- **Testar Daqui (1 Clique), Rollback & Debug HUD Ao Vivo**: Execute a partir de qualquer cena/linha (iniciando variáveis/inventário de estado limpo e sinalizando opções totalmente bloqueadas), volte decisões com Rollback consistente entre saves e altere itens/variáveis no **Debug HUD** com reavaliação imediata de diálogos condicionais, escolhas, crafting e hotspots (sem confundir posse de itens com histórico independente de eventos PAC), em interface responsiva com rolagem localizada (`100dvh`).
- **Múltiplos Salvamentos, Autosave & Proteção de Dados**: Tanto no preview quanto no HTML5 exportado, o runtime oferece **6 slots manuais independentes (01–06)** e **1 slot de autosave independente (AUTO)** configurável pelo autor (`settings.autosaveEnabled`), preservando cena, linha de diálogo, inventário, variáveis, hotspots consumidos, diálogos vistos, visitas, efeitos FX persistentes, observações PAC, histórico, dificuldade e tempo de gameplay. Os cards exibem apenas slot, cena, data, horário, tempo jogado e miniatura (sem revelar variáveis internas ou spoilers), com isolamento por projeto, migração automática de formatos legados, confirmações antes de sobrescrever/excluir e preservação dos saves ao iniciar nova partida.
- **Modo de Apreciação Visual**: Oculte temporariamente caixa de diálogo, escolhas, hotspots e HUD (`H` ou botão de olho) para admirar cenários e personagens completos; clique na tela ou pressione `H`/`Esc` para restaurar a interface com autoplay pausado e sem avançar diálogos ou selecionar escolhas acidentalmente.
- **Sintetizador Web Audio Procedural (`audioEngine`)**: BGM e SFX gerados 100% offline sem dependência externa.

---

## 📦 Story SDK & Automação via Arquivos

O **VN Studio** opera **100% offline** e não depende de APIs ou serviços externos. Para permitir criação e automação por ferramentas externas usando exclusivamente o **formato JSON nativo** (Schema `v2` com migrações automáticas para projetos `v1`), exporte o pacote **Story SDK (`.zip`)** na aba **SDK, QA & JSON** ou no modal de exportação:

| Arquivo no SDK ZIP | Conteúdo |
| :--- | :--- |
| `project.schema.json` | JSON Schema Draft 2020-12 completo do formato nativo (`VNProject`, campos opcionais, tipos, enums e referências). |
| `capabilities.json` | Catálogo oficial de mecânicas, modos, efeitos e limites suportados pela versão atual da engine. |
| `project.template.json` | Estrutura mínima válida pronta para iniciar um novo projeto. |
| `mechanics-reference.md` | Guia técnico completo de configuração de cenas, diálogos, condições, PAC, inventário e finais. |
| `asset-guide.md` | Especificações de imagens (PNG alpha, 16:9), áudio, splash de estúdio e mockups. |
| `examples/*.json` | Exemplos válidos isolados por mecânica (PAC, relacionamentos, crafting, condições, finais, NVL, mecânicas expandidas) + projeto completo. |

### Fluxo Recomendado de Automação Externa
1. Baixe o **Story SDK (`.zip`)** diretamente pelo editor.
2. Gere ou edite arquivos `.json` seguindo `project.schema.json` e `capabilities.json` (ou pacotes parciais para importação modular).
3. Importe na aba **SDK, QA & JSON** para validar no **Validador Determinístico** e testar toda a progressão no **Simulador Headless de Rotas** antes de publicar.

---

## 📦 Exportação Multiplataforma

O módulo `gameExporter` realiza **auditoria prévia de portabilidade** (sinalizando URLs externas `http(s)` ou recursos não portáveis antes da geração), serializa o JSON com escape seguro dentro de `<script>` (`safeSerializeJsonForHtmlScript`), materializa todas as mídias locais e sprites de expressões em Data URIs (HTML único) ou pasta `assets/` (ZIPs) e gera pacotes prontos para distribuição sem necessidade de compiladores externos para web:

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
| `npm test` | Executa a suíte de testes automatizados (`tsx --test tests/vnStudio.test.ts`). |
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
│   │   │   ├── JsonDiagnosticsEditor.tsx  # Hub SDK, Validador, Simulador, Modular I/O & Templates
│   │   │   ├── RouteSimulatorPanel.tsx
│   │   │   ├── ModularIoPanel.tsx
│   │   │   └── TemplatesPanel.tsx
│   │   ├── export/              # ExportDistributionModal (PC, Itch.io, YouTube, Steam, SDK)
│   │   └── player/              # VNPlayer, StageCharacters, StageLayerRenderer, WeatherLayer, InventoryFooter
│   ├── data/                    # Projetos de exemplo e catálogo de mechanicTemplates.ts
│   ├── images/
│   │   ├── characters/          # Sprites de personagens com fundo transparente
│   │   └── environments/        # Cenários e planos de fundo
│   ├── types/                   # Contratos TypeScript (vn.ts, assets.ts)
│   └── utils/
│       ├── assetLibraryStorage.ts
│       ├── assetManager.ts      # Manifesto JSON, substituição global, auditoria de usos e mockups SVG
│       ├── audioEngine.ts       # Motor Web Audio procedural
│       ├── canvasAutoLayout.ts  # Algoritmo de organização automática do grafo
│       ├── fallbackRegistry.ts  # Reparador estrutural de contingência e presets
│       ├── gameExporter.ts      # Compilador standalone HTML5 / Electron / Itch / YouTube
│       ├── modularIo.ts         # Exportação separada e importação parcial com preview de conflitos
│       ├── projectValidator.ts  # Validador determinístico sem mutação silenciosa
│       ├── routeSimulator.ts    # Simulador headless com limite de exploração
│       ├── schemaMigration.ts   # Versionamento e migração determinística v1 -> v2
│       ├── storage.ts           # Persistência de projetos, saves, finais e CGs
│       ├── storyAnalyzer.ts     # Analisador auxiliar de grafo narrativo
│       ├── storySdk.ts          # Gerador do pacote Story SDK (.zip) e Schema Draft 2020-12
│       ├── storyUtils.ts        # Regras compartilhadas de runtime (condições, efeitos, inventário, finais) e Roteiro Rápido
│       └── templateManager.ts   # Persistência e aplicação segura de templates
├── docs/
│   └── TECHNICAL_ARCHITECTURE.md
├── tests/
│   └── vnStudio.test.ts
├── CHANGELOG.md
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
