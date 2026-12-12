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
- `storyUtils.ts` centraliza a semântica determinística: `buildInitialVariables`, `isVariableVisibleToPlayer`, `isVariableShownInFooter`, `applyVariableEffects`, `evaluateVariableCondition` (6 operadores), `getItemLifecycle`, `itemHasAnyRecipe` (sem spoilers), `shouldConsumeRecipeIngredient`, `collectRequiredItemIds`, `evaluateCompoundConditions` (`all`/`any` sobre variáveis, itens e `requiredHotspotIds`), `resolveConditionalTarget`, `evaluateHotspotState`, `evaluateChoiceLock`, `evaluateSceneChoices`, `areAllChoicesLocked`, `shouldDisplayDialogue` (`once` e supressão de `intro` em revisita), `findNextDisplayableDialogueIndex`, `resolveEndingForScene`, `applyUseItem`, `applyCombineItems`, `applyChoiceEffects`, `applyHotspotEffects`, `getLightingOverlayStyle`, `resolveFxState`, `resolveEffectiveSceneFx` e `resolvePacSceneStatus`.
- `VNPlayer.tsx` e `gameExporter.ts` mantêm layout `100dvh`, ancoragem inferior em `adv`, leitor rolável em `nvl`, barra de inventário global com filtros por categoria e badges neutros (sem destaque de pares de receita), isolamento de variáveis internas para Debug HUD, persistência de `completedDialogueIds`, `visitedSceneIds` e `activeFx` (inclusive em save/load e rollback) e reavaliação dinâmica em mudanças de estado.
- `projectValidator.ts` audita referências de `conditionalTargets`, `requiredItemIds`, `requiredHotspotIds`, `itemRemovals` e `fxEffects.layerOps`, e sinaliza `PREMATURE_ITEM_CONSUMPTION_RISK` quando um item de fonte única é consumido enquanto ainda é exigido em outro ponto.
- `routeSimulator.ts` utiliza estados com fase (`enter` vs `explore`), `completedDialogueIds` e `visitedSceneIds` para não reexecutar diálogos de entrada/`once` em revisitas ou loops PAC, resolve destinos condicionais (`conditionalTargets`) nos hotspots, trata `use_item` e `craft` como ações opcionais e sinaliza análises inconclusivas ao atingir os limites computacionais.
- `gameExporter.ts` audita dependências portáveis (`auditProjectPortability`), serializa JSON em HTML de forma segura (`safeSerializeJsonForHtmlScript`), embute sprites de expressões no `CHAR_ASSETS` e materializa mídias locais como Data URIs ou subpasta `assets/` em builds ZIP offline.
