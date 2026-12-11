# Arquitetura Técnica — VN Studio (Engine v2.0.0 / Schema v2)

## Princípios Arquiteturais
1. **100% Offline & Zero Dependências Externas**: Toda edição, validação Draft 2020-12, simulação, geração de mockups SVG, síntese Web Audio e empacotamento ZIP/HTML5 ocorre localmente no navegador.
2. **Formato Único Nativo (`VNProject`)**: O Story SDK, o Validador, a Importação Modular, os Templates e o Exportador compartilham exatamente os mesmos contratos TypeScript de `src/types/vn.ts` e `src/types/assets.ts`.
3. **Separação entre Validação Estrita e Reparo de Contingência**:
   - `projectValidator.ts` (`validateProjectStrict` + `validateAgainstJsonSchema2020_12`) **nunca altera** o objeto avaliado, tolera entradas malformadas sem lançar exceções e expõe erros estruturais/narrativos com coordenadas de navegação (`EditorLocateTarget`).
   - `fallbackRegistry.ts` (`validateAndRepairVNProject` + `computeProjectRepairDiff`) preserva destinos de escolhas quebrados por padrão e exibe *diff* explícito antes de aplicar qualquer reparo ou importação.

## Fluxo de Dados dos Módulos

```text
  [Arquivo JSON Externo / Manual]
               │
               ▼
   schemaMigration.ts (v1 -> v2)
               │
      ┌────────┴──────────────────────────────────┐
      ▼                                           ▼
projectValidator.ts                          modularIo.ts
(Draft 2020-12 + Não-Mutante)       (Seleção Efetiva + Rename)
      │                                           │
      └───────────────► [VNProject Ativo] ◄───────┘
                            │      ▲
             ┌──────────────┼──────┴──────────────────┐
             ▼              ▼                         ▼
      routeSimulator.ts   assetManager.ts      gameExporter.ts
      (Fases enter/explore (Usos, Mockups SVG,  (Escape seguro,
       & crafting opcional) Manifesto & Replace) Expressões & ZIP)
```

## Paridade Determinística (`storyUtils.ts` ↔ `VNPlayer` ↔ `gameExporter` ↔ `routeSimulator`)
- `storyUtils.ts` centraliza a semântica determinística: `buildInitialVariables`, `isVariableVisibleToPlayer`, `isVariableShownInFooter`, `applyVariableEffects` (retornando `visibleChanges` filtrado por `visibleToPlayer`, sem clamping em `min`/`max`), `evaluateVariableCondition` (todos os 6 operadores `>=`, `<=`, `==`, `!=`, `>`, `<`), `evaluateChoiceLock`, `evaluateSceneChoices` (oculta escolhas bloqueadas por padrão salvo `showWhenLocked === true` e sinaliza `allLocked`), `areAllChoicesLocked`, `shouldDisplayDialogue`, `findNextDisplayableDialogueIndex`, `resolveEndingForScene`, `applyUseItem`, `applyCombineItems`, `applyChoiceEffects` e `applyHotspotEffects`.
- `VNPlayer.tsx` e `gameExporter.ts` mantêm layout `100dvh` com ancoragem inferior em `adv`, leitor rolável em `nvl`, barra de inventário global (`z-30`/`z-40`) com suporte a fusão por arrastar ou toque/clique, isolamento de variáveis internas para Debug HUD e reavaliação dinâmica em mudanças de estado.
- `routeSimulator.ts` utiliza estados com fase (`enter` vs `explore`) para não reexecutar diálogos de entrada durante exploração PAC, trata `use_item` e `craft` como transições opcionais habilitadas apenas quando `settings.showInventoryFooter !== false`, detecta *soft-locks* quando não há saídas válidas (ignorando inspeções sem alteração de estado e destinos inválidos) e resolve finais no limite `depth === maxDepth` preservando sinalização de análises inconclusivas (`maxStates` / `maxDepth`).
- `gameExporter.ts` audita dependências portáveis (`auditProjectPortability`), serializa JSON em HTML de forma segura (`safeSerializeJsonForHtmlScript`), embute sprites de expressões no `CHAR_ASSETS` e materializa mídias locais como Data URIs ou subpasta `assets/` em builds ZIP offline.
