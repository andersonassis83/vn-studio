# Arquitetura Técnica — VN Studio (Engine v2.0.0 / Schema v2)

## Princípios Arquiteturais
1. **100% Offline & Zero Dependências Externas**: Toda edição, validação, simulação, geração de mockups SVG, síntese Web Audio e empacotamento ZIP/HTML5 ocorre localmente no navegador.
2. **Formato Único Nativo (`VNProject`)**: O Story SDK, o Validador, a Importação Modular, os Templates e o Exportador compartilham exatamente os mesmos contratos TypeScript de `src/types/vn.ts` e `src/types/assets.ts`.
3. **Separação entre Validação Estrita e Reparo de Contingência**:
   - `projectValidator.ts` (`validateProjectStrict`) **nunca altera** o objeto avaliado; expõe todos os erros estruturais e de lógica narrativa com severidade e coordenadas de navegação (`EditorLocateTarget`).
   - `fallbackRegistry.ts` (`validateAndRepairVNProject`) atua apenas quando o usuário solicita explicitamente fallbacks de contingência ao carregar ou exportar builds jogáveis.

## Fluxo de Dados dos Novos Módulos

```text
  [Arquivo JSON Externo / Manual]
               │
               ▼
   schemaMigration.ts (v1 -> v2)
               │
      ┌────────┴────────────────────────────┐
      ▼                                     ▼
projectValidator.ts                 modularIo.ts
(Diagnóstico não-mutante)       (Preview Diff + Seleção)
      │                                     │
      └───────────► [VNProject Ativo] ◄─────┘
                        │      ▲
         ┌──────────────┼──────┴──────────────────┐
         ▼              ▼                         ▼
  routeSimulator.ts   assetManager.ts      templateManager.ts
  (BFS Headless      (Usos, Mockups SVG,   (Presets editáveis
   com limite)        Manifesto & Replace)  com prefixo seguro)
```

## Paridade com o Runtime (`VNPlayer.tsx`)
O `routeSimulator.ts` reutiliza `shouldDisplayDialogue`, `evaluateChoiceLock` e `evaluateVariableCondition` de `src/utils/storyUtils.ts` e replica:
- Efeitos de linha em diálogos visíveis (`variableEffects`, `itemRewardId`).
- Fusões de receitas (`itemRecipes[]`) acessíveis no inventário.
- Interações PAC (`hotspots[]` com `consumedOnce`, `requiredItemId`, `itemRewardId` e `targetSceneId`).
- Seleção de finais por `endingId` direto ou por `requiredConditions` quando `endingId` está omitido.
- Limites explícitos (`maxStates`, `maxDepth`) com emissão de `inconclusive: true` sempre que o orçamento é atingido.
