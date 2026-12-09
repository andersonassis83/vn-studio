# Changelog

Todas as mudanças relevantes do **VN Studio** são documentadas neste arquivo.

## [2.0.0] — Schema v2, Story SDK & Ferramentas Offline de Engenharia Narrativa

### Adicionado
- **Versionamento de Schema (`schemaMigration.ts`)**: Introduzidos `ENGINE_VERSION = "2.0.0"` e `CURRENT_SCHEMA_VERSION = 2` no `VNProject`, com migração determinística automática para projetos legados (`v1 -> v2`) preservando links e lógica narrativa.
- **Story SDK (`storySdk.ts`)**: Exportação em `.zip` contendo `project.schema.json` (JSON Schema Draft 2020-12), `capabilities.json`, `project.template.json`, `mechanics-reference.md`, `asset-guide.md` e pasta `examples/` com exemplos válidos por mecânica.
- **Validador Determinístico (`projectValidator.ts`)**: Validação estrita não-mutante classificando ocorrências em `error`, `warning` e `info` (schema, tipos, IDs duplicados, referências inválidas, cenas inacessíveis, loops sem saída vs ciclos navegáveis, condições contraditórias, soft-locks de itens, finais inalcançáveis e mídias ausentes), com botão **Localizar no Editor** e exportação de relatório JSON.
- **Importação e Exportação Modular (`modularIo.ts` & `ModularIoPanel.tsx`)**: Exportação isolada e importação parcial com *diff preview*, detecção de conflitos (`skip`, `rename`, `overwrite`), preservação de IDs e proteção contra sobrescrita não selecionada para Cenas, Personagens, Escolhas, Variáveis, Inventário/Receitas, Assets e Finais.
- **Asset Manager Centralizado (`assetManager.ts` & `AssetLibraryManager.tsx`)**: Rastreamento de usos por recurso (`usages`), substituição global entre cenas/diálogos/itens/finais, mockups SVG offline automáticos para mídias ausentes e exportação de Manifesto JSON.
- **Templates Reutilizáveis (`mechanicTemplates.ts`, `templateManager.ts` & `TemplatesPanel.tsx`)**: Catálogo editável, importável e exportável para Investigação PAC, Relacionamento/Afinidade, Inventário + Fusão, Exploração Hub, Enigmas Compostos e Finais Condicionais.
- **Simulador Headless de Rotas (`routeSimulator.ts` & `RouteSimulatorPanel.tsx`)**: Exploração limitada de estados usando exatamente as regras do runtime (`shouldDisplayDialogue`, `evaluateChoiceLock`, fusões de inventário, hotspots PAC e `triggerEnding`), com sinalização explícita de análises inconclusivas e exportação de relatório JSON.
- **Testes Automatizados (`tests/vnStudio.test.ts`)**: Cobertura via `npm test` para migrações, Story SDK, Validador, I/O Modular, Asset Manager, Templates e Simulador Headless.

### Corrigido
- Corrigida referência de item requerida no hotspot da grade (`item_chave_bronze` -> `item_chave_portao`) no projeto de exemplo `SAMPLE_PROJECT_VESPER`.
- Removida dependência textual de fluxo externo de LLM na central de JSON, unificando a automação externa exclusivamente via Story SDK e arquivos JSON offline.

### Refinado (Paridade, Exportação Segura, Validação & Simulação)
- **Paridade de Runtime (`storyUtils.ts`, `VNPlayer.tsx`, `gameExporter.ts`, `routeSimulator.ts`)**: Unificadas funções determinísticas (`buildInitialVariables`, `applyVariableEffects`, `evaluateChoiceLock`, `areAllChoicesLocked`, `findNextDisplayableDialogueIndex`, `resolveEndingForScene`, `applyUseItem`, `applyCombineItems`, `applyChoiceEffects`, `applyHotspotEffects`) com suporte aos 6 operadores de comparação, `endingId` explícito, finais condicionais e cenas Point & Click sem uso de estado defasado nas transições de hotspots.
- **Exportação Offline Segura (`gameExporter.ts`, `ExportDistributionModal.tsx`)**: Escape seguro de JSON dentro de tags `<script>` (`safeSerializeJsonForHtmlScript` contra `</script>`, `<!--`, `-->`, `\u2028`, `\u2029`), materialização de todas as mídias e sprites de expressões (em Data URIs no HTML único ou `assets/` nos ZIPs), remoção de dependências externas obrigatórias e auditoria pré-exportação para URLs/vídeos não portáveis.
- **Validação Schema Draft 2020-12 & Importação Segura (`projectValidator.ts`, `fallbackRegistry.ts`, `storage.ts`, `ProjectList.tsx`, `JsonDiagnosticsEditor.tsx`)**: Validação aninhada integrada (sem exceções com entradas malformadas), separação entre diagnóstico e reparo com *diff* explícito antes de aplicar, preservação de `choice.targetSceneId` quebrado por padrão, estratégia de **Importar como Cópia** em colisões de ID e notificação de erros/quota do `localStorage`.
- **Importação Modular (`modularIo.ts`, `ModularIoPanel.tsx`)**: Validação de dependências aplicada somente sobre a seleção efetiva, preview/aplicação de `endingConditions` e propagação completa de IDs renomeados entre cenas, variáveis, itens, receitas, personagens e finais.
- **Simulador & Safeguards de UX (`routeSimulator.ts`, `VNPlayer.tsx`, `ItemsEditor.tsx`, `TitleScreenEditor.tsx`)**: Ações opcionais de uso e fusão de itens sem auto-crafting forçado, fases `enter` vs `explore` sem reexecução de falas em loops PAC, resolução de finais em `depth === maxDepth` mantendo limites inconclusivos, alerta quando todas as escolhas estão bloqueadas, indicador de playtest direto, controle de `showInventoryFooter`, reset de rollback ao carregar save e atualização reativa ao limpar galerias.
- **Story SDK & Suíte de Regressão (`storySdk.ts`, `tests/vnStudio.test.ts`)**: Sincronização de schema, `capabilities.json` e guias documentando limites de `min`/`max`, `quantity`, `custom_trigger` e portabilidade de exportação, com cobertura automatizada Draft 2020-12 de todos os exemplos e testes de paridade cross-runtime.

