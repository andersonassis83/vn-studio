/**
 * VN Studio - Modular Import & Export Engine
 * Separately exports and partially imports:
 * 1. Scenes & Dialogues ('scenes')
 * 2. Characters & Expressions ('characters')
 * 3. Choices & Branching ('choices')
 * 4. Variables & Conditions ('variables')
 * 5. Inventory & Recipes ('inventory')
 * 6. Assets ('assets')
 * 7. Endings ('endings')
 *
 * Guarantees diff/conflict preview before applying, preserves IDs & references,
 * and never overwrites unselected project data.
 */

import {
  CURRENT_SCHEMA_VERSION,
  ENGINE_VERSION,
  VNChoice,
  VNEnding,
  VNInventoryItem,
  VNItemRecipe,
  VNProject,
  VNScene,
  VNVariable,
  VNVariableCondition,
} from '../types/vn';
import { AssetCharacter, VNAssetLibrary } from '../types/assets';
import { getAssetLibrary, saveAssetLibrary } from './assetLibraryStorage';

export type ModularCategory =
  | 'scenes'
  | 'characters'
  | 'choices'
  | 'variables'
  | 'inventory'
  | 'assets'
  | 'endings';

export type ConflictResolutionStrategy = 'skip' | 'overwrite' | 'rename';

export interface ModularExportPackage {
  format: 'vn-studio-module';
  moduleType: ModularCategory;
  schemaVersion: number;
  engineVersion: string;
  exportedAt: string;
  sourceProjectId: string;
  sourceProjectTitle: string;
  data: {
    scenes?: VNScene[];
    characters?: Array<{
      characterId: string;
      name: string;
      avatar?: string;
      role?: string;
      color?: string;
      expressions?: AssetCharacter['expressions'];
      stageAppearances?: Array<{ sceneId: string; character: NonNullable<VNScene['charactersOnStage']>[number] }>;
    }>;
    choicesByScene?: Array<{
      sceneId: string;
      sceneTitle: string;
      nextSceneId?: string;
      choices: VNChoice[];
    }>;
    variables?: VNVariable[];
    endingConditions?: Array<{ endingId: string; requiredConditions?: VNVariableCondition[] }>;
    items?: VNInventoryItem[];
    itemRecipes?: VNItemRecipe[];
    assets?: Partial<VNAssetLibrary>;
    endings?: VNEnding[];
  };
}

export interface ModularPreviewEntry {
  key: string;
  kind:
    | 'scene'
    | 'character'
    | 'choice_group'
    | 'variable'
    | 'ending_condition'
    | 'item'
    | 'recipe'
    | 'asset'
    | 'ending';
  id: string;
  label: string;
  summary: string;
  action: 'add' | 'conflict';
  conflictDetail?: string;
  referenceWarnings: string[];
  payload: unknown;
}

export interface ModularDependencyIssue {
  entryKey: string;
  entryLabel: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface ModularImportPreview {
  valid: boolean;
  error?: string;
  moduleType: ModularCategory;
  sourceTitle: string;
  entries: ModularPreviewEntry[];
  totalAdd: number;
  totalConflicts: number;
}

export interface ModularApplyResult {
  updatedProject: VNProject;
  updatedLibrary?: VNAssetLibrary;
  appliedCount: number;
  skippedCount: number;
  renamedMap: Record<string, string>;
}

/**
 * Extracts and builds a clean modular export JSON package for the selected category.
 */
export function buildModularExportPackage(
  project: VNProject,
  category: ModularCategory,
  library?: VNAssetLibrary
): ModularExportPackage {
  const lib = library || getAssetLibrary();

  const base: ModularExportPackage = {
    format: 'vn-studio-module',
    moduleType: category,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    exportedAt: new Date().toISOString(),
    sourceProjectId: project.id,
    sourceProjectTitle: project.title,
    data: {},
  };

  if (category === 'scenes') {
    base.data.scenes = JSON.parse(JSON.stringify(project.scenes || []));
  } else if (category === 'characters') {
    const byCharId = new Map<
      string,
      NonNullable<ModularExportPackage['data']['characters']>[number]
    >();

    lib.characters.forEach((c) => {
      byCharId.set(c.id, {
        characterId: c.id,
        name: c.name,
        avatar: c.avatar,
        role: c.role,
        color: c.color,
        expressions: c.expressions ? { ...c.expressions } : undefined,
        stageAppearances: [],
      });
    });

    (project.scenes || []).forEach((scene) => {
      (scene.charactersOnStage || []).forEach((st) => {
        const existing = byCharId.get(st.characterId) || {
          characterId: st.characterId,
          name: st.name,
          avatar: st.characterImage,
          stageAppearances: [],
        };
        if (!existing.avatar && st.characterImage) existing.avatar = st.characterImage;
        existing.stageAppearances = existing.stageAppearances || [];
        existing.stageAppearances.push({ sceneId: scene.id, character: { ...st } });
        byCharId.set(st.characterId, existing);
      });
    });

    base.data.characters = Array.from(byCharId.values());
  } else if (category === 'choices') {
    base.data.choicesByScene = (project.scenes || []).map((s) => ({
      sceneId: s.id,
      sceneTitle: s.title,
      nextSceneId: s.nextSceneId,
      choices: JSON.parse(JSON.stringify(s.choices || [])),
    }));
  } else if (category === 'variables') {
    base.data.variables = JSON.parse(JSON.stringify(project.variables || []));
    base.data.endingConditions = (project.endings || [])
      .filter((e) => e.requiredConditions && e.requiredConditions.length > 0)
      .map((e) => ({
        endingId: e.id,
        requiredConditions: JSON.parse(JSON.stringify(e.requiredConditions)),
      }));
  } else if (category === 'inventory') {
    base.data.items = JSON.parse(JSON.stringify(project.items || []));
    base.data.itemRecipes = JSON.parse(JSON.stringify(project.itemRecipes || []));
  } else if (category === 'assets') {
    base.data.assets = JSON.parse(JSON.stringify(lib));
  } else if (category === 'endings') {
    base.data.endings = JSON.parse(JSON.stringify(project.endings || []));
  }

  return base;
}

/**
 * Parses a modular JSON file (or full VNProject JSON) and previews additions, updates, conflicts, and reference checks.
 */
export function previewModularImport(
  targetProject: VNProject,
  rawInput: unknown,
  overrideCategory?: ModularCategory,
  library?: VNAssetLibrary
): ModularImportPreview {
  const lib = library || getAssetLibrary();

  let parsedObj: Record<string, unknown>;
  try {
    parsedObj =
      typeof rawInput === 'string'
        ? (JSON.parse(rawInput) as Record<string, unknown>)
        : (rawInput as Record<string, unknown>);
  } catch (err) {
    return {
      valid: false,
      error: `JSON inválido: ${(err as Error).message}`,
      moduleType: overrideCategory || 'scenes',
      sourceTitle: 'Desconhecido',
      entries: [],
      totalAdd: 0,
      totalConflicts: 0,
    };
  }

  if (!parsedObj || typeof parsedObj !== 'object' || Array.isArray(parsedObj)) {
    return {
      valid: false,
      error: 'O conteúdo deve ser um objeto JSON válido.',
      moduleType: overrideCategory || 'scenes',
      sourceTitle: 'Desconhecido',
      entries: [],
      totalAdd: 0,
      totalConflicts: 0,
    };
  }

  const isModularPkg = parsedObj.format === 'vn-studio-module' && typeof parsedObj.data === 'object';
  const moduleType: ModularCategory =
    overrideCategory ||
    (isModularPkg ? (parsedObj.moduleType as ModularCategory) : 'scenes');

  const sourceTitle =
    (isModularPkg
      ? (parsedObj.sourceProjectTitle as string)
      : (parsedObj.title as string)) || 'Arquivo Externo';

  const dataObj = isModularPkg
    ? ((parsedObj.data || {}) as ModularExportPackage['data'])
    : ({
        scenes: parsedObj.scenes as VNScene[] | undefined,
        variables: parsedObj.variables as VNVariable[] | undefined,
        endingConditions: Array.isArray(parsedObj.endings)
          ? (parsedObj.endings as VNEnding[])
              .filter((e) => e?.id && Array.isArray(e.requiredConditions) && e.requiredConditions.length > 0)
              .map((e) => ({
                endingId: e.id,
                requiredConditions: e.requiredConditions,
              }))
          : undefined,
        items: parsedObj.items as VNInventoryItem[] | undefined,
        itemRecipes: parsedObj.itemRecipes as VNItemRecipe[] | undefined,
        endings: parsedObj.endings as VNEnding[] | undefined,
        choicesByScene: Array.isArray(parsedObj.scenes)
          ? (parsedObj.scenes as VNScene[]).map((s) => ({
              sceneId: s.id,
              sceneTitle: s.title,
              nextSceneId: s.nextSceneId,
              choices: s.choices || [],
            }))
          : undefined,
      } as ModularExportPackage['data']);

  const entries: ModularPreviewEntry[] = [];
  const existingSceneIds = new Set((targetProject.scenes || []).map((s) => s.id));
  const existingVarKeys = new Set((targetProject.variables || []).map((v) => v.key));
  const existingItemIds = new Set((targetProject.items || []).map((i) => i.id));
  const existingRecipeIds = new Set((targetProject.itemRecipes || []).map((r) => r.id));
  const existingEndingIds = new Set((targetProject.endings || []).map((e) => e.id));

  if (moduleType === 'scenes') {
    const list = Array.isArray(dataObj.scenes) ? dataObj.scenes : [];
    const importedIds = new Set(list.map((s) => s.id));
    list.forEach((scene) => {
      if (!scene?.id) return;
      const warnings: string[] = [];
      (scene.choices || []).forEach((c) => {
        if (
          c.targetSceneId &&
          !existingSceneIds.has(c.targetSceneId) &&
          !importedIds.has(c.targetSceneId)
        ) {
          warnings.push(`Escolha "${c.text}" referencia cena inexistente "${c.targetSceneId}"`);
        }
      });
      if (
        scene.nextSceneId &&
        !existingSceneIds.has(scene.nextSceneId) &&
        !importedIds.has(scene.nextSceneId)
      ) {
        warnings.push(`nextSceneId referencia cena inexistente "${scene.nextSceneId}"`);
      }

      const conflict = existingSceneIds.has(scene.id);
      entries.push({
        key: `scene:${scene.id}`,
        kind: 'scene',
        id: scene.id,
        label: scene.title || scene.id,
        summary: `${(scene.dialogues || []).length} falas · ${(scene.choices || []).length} escolhas · ${(scene.hotspots || []).length} hotspots`,
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Já existe cena com ID "${scene.id}" no projeto` : undefined,
        referenceWarnings: warnings,
        payload: scene,
      });
    });
  } else if (moduleType === 'characters') {
    const list = Array.isArray(dataObj.characters) ? dataObj.characters : [];
    const existingCharIds = new Set(lib.characters.map((c) => c.id));
    list.forEach((ch) => {
      if (!ch?.characterId) return;
      const warnings: string[] = [];
      (ch.stageAppearances || []).forEach((st) => {
        if (!existingSceneIds.has(st.sceneId)) {
          warnings.push(`Aparição em palco referencia cena "${st.sceneId}" ausente no projeto atual`);
        }
      });
      const conflict = existingCharIds.has(ch.characterId);
      entries.push({
        key: `char:${ch.characterId}`,
        kind: 'character',
        id: ch.characterId,
        label: ch.name || ch.characterId,
        summary: `${Object.keys(ch.expressions || {}).length} expressões · ${(ch.stageAppearances || []).length} cenas em palco`,
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Personagem "${ch.characterId}" já existe no Banco de Mídias` : undefined,
        referenceWarnings: warnings,
        payload: ch,
      });
    });
  } else if (moduleType === 'choices') {
    const groups = Array.isArray(dataObj.choicesByScene) ? dataObj.choicesByScene : [];
    groups.forEach((grp) => {
      if (!grp?.sceneId) return;
      const warnings: string[] = [];
      const targetScene = (targetProject.scenes || []).find((s) => s.id === grp.sceneId);
      if (!targetScene) {
        warnings.push(`Cena alvo "${grp.sceneId}" não existe no projeto destino.`);
      }
      (grp.choices || []).forEach((c) => {
        if (c.targetSceneId && !existingSceneIds.has(c.targetSceneId)) {
          warnings.push(`Escolha "${c.text}" aponta para cena ausente "${c.targetSceneId}".`);
        }
      });
      const hasExistingChoices = Boolean(targetScene && (targetScene.choices || []).length > 0);
      entries.push({
        key: `choices:${grp.sceneId}`,
        kind: 'choice_group',
        id: grp.sceneId,
        label: `Escolhas de "${grp.sceneTitle || grp.sceneId}"`,
        summary: `${(grp.choices || []).length} escolhas${grp.nextSceneId ? ` · next: ${grp.nextSceneId}` : ''}`,
        action: hasExistingChoices ? 'conflict' : 'add',
        conflictDetail: hasExistingChoices
          ? `A cena "${grp.sceneId}" já possui escolhas cadastradas`
          : undefined,
        referenceWarnings: warnings,
        payload: grp,
      });
    });
  } else if (moduleType === 'variables') {
    const vars = Array.isArray(dataObj.variables) ? dataObj.variables : [];
    const importedVarKeys = new Set(vars.map((v) => v?.key).filter(Boolean));
    vars.forEach((v) => {
      if (!v?.key) return;
      const conflict = existingVarKeys.has(v.key);
      entries.push({
        key: `var:${v.key}`,
        kind: 'variable',
        id: v.key,
        label: `${v.name} (${v.key})`,
        summary: `Inicial: ${v.initialValue} · Faixa: [${v.min ?? '-∞'} .. ${v.max ?? '+∞'}]`,
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Variável com chave "${v.key}" já existe no projeto` : undefined,
        referenceWarnings: [],
        payload: v,
      });
    });

    const endConds = Array.isArray(dataObj.endingConditions) ? dataObj.endingConditions : [];
    endConds.forEach((ec) => {
      if (!ec?.endingId) return;
      const targetEnding = (targetProject.endings || []).find((e) => e.id === ec.endingId);
      const warnings: string[] = [];
      if (!targetEnding) {
        warnings.push(`Final destino "${ec.endingId}" não existe no projeto atual.`);
      }
      (ec.requiredConditions || []).forEach((cond) => {
        if (!existingVarKeys.has(cond.variableKey) && !importedVarKeys.has(cond.variableKey)) {
          warnings.push(`Condição referencia variável inexistente "${cond.variableKey}".`);
        }
      });
      const hasExistingConds = Boolean(
        targetEnding && Array.isArray(targetEnding.requiredConditions) && targetEnding.requiredConditions.length > 0
      );
      entries.push({
        key: `ending_cond:${ec.endingId}`,
        kind: 'ending_condition',
        id: ec.endingId,
        label: `Condições do Final "${targetEnding?.title || ec.endingId}"`,
        summary: `${(ec.requiredConditions || []).length} regra(s) de desbloqueio`,
        action: hasExistingConds ? 'conflict' : 'add',
        conflictDetail: hasExistingConds
          ? `O final "${ec.endingId}" já possui condições configuradas`
          : undefined,
        referenceWarnings: warnings,
        payload: ec,
      });
    });
  } else if (moduleType === 'inventory') {
    const itemsList = Array.isArray(dataObj.items) ? dataObj.items : [];
    const recipesList = Array.isArray(dataObj.itemRecipes) ? dataObj.itemRecipes : [];
    const importedItems = new Set(itemsList.map((i) => i.id));

    itemsList.forEach((it) => {
      if (!it?.id) return;
      const conflict = existingItemIds.has(it.id);
      entries.push({
        key: `item:${it.id}`,
        kind: 'item',
        id: it.id,
        label: it.name || it.id,
        summary: `Categoria: ${it.category}${it.usable ? ' · Usável' : ''}`,
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Item "${it.id}" já cadastrado no projeto` : undefined,
        referenceWarnings: [],
        payload: it,
      });
    });

    recipesList.forEach((rec) => {
      if (!rec?.id) return;
      const warnings: string[] = [];
      [rec.itemAId, rec.itemBId, rec.resultItemId].forEach((refId) => {
        if (!existingItemIds.has(refId) && !importedItems.has(refId)) {
          warnings.push(`Referencia item inexistente "${refId}"`);
        }
      });
      const conflict = existingRecipeIds.has(rec.id);
      entries.push({
        key: `recipe:${rec.id}`,
        kind: 'recipe',
        id: rec.id,
        label: `Receita: ${rec.itemAId} + ${rec.itemBId} → ${rec.resultItemId}`,
        summary: rec.consumeIngredients === false ? 'Preserva ingredientes' : 'Consome ingredientes',
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Receita "${rec.id}" já cadastrada` : undefined,
        referenceWarnings: warnings,
        payload: rec,
      });
    });
  } else if (moduleType === 'assets') {
    const assetsData = (dataObj.assets || parsedObj) as Partial<VNAssetLibrary>;
    const banks: Array<{ bank: keyof Pick<VNAssetLibrary, 'characters' | 'backgrounds' | 'effects' | 'audio' | 'sfx'>; label: string }> = [
      { bank: 'characters', label: 'Personagem' },
      { bank: 'backgrounds', label: 'Cenário' },
      { bank: 'effects', label: 'Efeito' },
      { bank: 'audio', label: 'BGM' },
      { bank: 'sfx', label: 'SFX' },
    ];
    banks.forEach(({ bank, label }) => {
      const existingIds = new Set((lib[bank] as Array<{ id: string }>).map((x) => x.id));
      const list = Array.isArray(assetsData[bank]) ? (assetsData[bank] as Array<{ id: string; name?: string }>) : [];
      list.forEach((assetItem) => {
        if (!assetItem?.id) return;
        const conflict = existingIds.has(assetItem.id);
        entries.push({
          key: `asset:${bank}:${assetItem.id}`,
          kind: 'asset',
          id: assetItem.id,
          label: `[${label}] ${assetItem.name || assetItem.id}`,
          summary: `Banco: ${bank}`,
          action: conflict ? 'conflict' : 'add',
          conflictDetail: conflict ? `Asset "${assetItem.id}" já existe no banco "${bank}"` : undefined,
          referenceWarnings: [],
          payload: { bank, item: assetItem },
        });
      });
    });
  } else if (moduleType === 'endings') {
    const list = Array.isArray(dataObj.endings) ? dataObj.endings : [];
    list.forEach((end) => {
      if (!end?.id) return;
      const warnings: string[] = [];
      (end.requiredConditions || []).forEach((c) => {
        if (!existingVarKeys.has(c.variableKey)) {
          warnings.push(`Condição referencia variável inexistente "${c.variableKey}"`);
        }
      });
      const conflict = existingEndingIds.has(end.id);
      entries.push({
        key: `ending:${end.id}`,
        kind: 'ending',
        id: end.id,
        label: end.title || end.id,
        summary: `Tipo: ${end.type}`,
        action: conflict ? 'conflict' : 'add',
        conflictDetail: conflict ? `Final "${end.id}" já existe no projeto` : undefined,
        referenceWarnings: warnings,
        payload: end,
      });
    });
  }

  return {
    valid: true,
    moduleType,
    sourceTitle,
    entries,
    totalAdd: entries.filter((e) => e.action === 'add').length,
    totalConflicts: entries.filter((e) => e.action === 'conflict').length,
  };
}

/**
 * Validates dependencies exclusively over the effective post-selection set
 * (existing project entities + non-skipped selected entries from the preview).
 */
export function validateModularSelectionDependencies(
  targetProject: VNProject,
  preview: ModularImportPreview,
  selectedKeys: string[],
  conflictStrategy: ConflictResolutionStrategy
): ModularDependencyIssue[] {
  const issues: ModularDependencyIssue[] = [];
  if (!preview.valid) return issues;

  const selectedSet = new Set(selectedKeys);
  const effectiveSceneIds = new Set((targetProject.scenes || []).map((s) => s.id));
  const effectiveVarKeys = new Set((targetProject.variables || []).map((v) => v.key));
  const effectiveItemIds = new Set((targetProject.items || []).map((i) => i.id));
  const effectiveEndingIds = new Set((targetProject.endings || []).map((e) => e.id));

  preview.entries.forEach((entry) => {
    if (!selectedSet.has(entry.key)) return;
    if (entry.action === 'conflict' && conflictStrategy === 'skip') return;

    if (entry.kind === 'scene') effectiveSceneIds.add(entry.id);
    if (entry.kind === 'variable') effectiveVarKeys.add(entry.id);
    if (entry.kind === 'item') effectiveItemIds.add(entry.id);
    if (entry.kind === 'ending') effectiveEndingIds.add(entry.id);
  });

  preview.entries.forEach((entry) => {
    if (!selectedSet.has(entry.key)) return;
    if (entry.action === 'conflict' && conflictStrategy === 'skip') return;

    if (entry.kind === 'scene') {
      const sc = entry.payload as VNScene;
      if (sc.nextSceneId && !effectiveSceneIds.has(sc.nextSceneId)) {
        issues.push({
          entryKey: entry.key,
          entryLabel: entry.label,
          severity: 'error',
          message: `nextSceneId referencia cena ausente/não selecionada "${sc.nextSceneId}".`,
        });
      }
      (sc.choices || []).forEach((ch) => {
        if (ch.targetSceneId && !effectiveSceneIds.has(ch.targetSceneId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'error',
            message: `Escolha "${ch.text}" aponta para cena ausente/não selecionada "${ch.targetSceneId}".`,
          });
        }
        if (ch.requiredItemId && !effectiveItemIds.has(ch.requiredItemId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'warning',
            message: `Escolha "${ch.text}" exige item ausente "${ch.requiredItemId}".`,
          });
        }
      });
      (sc.hotspots || []).forEach((hp) => {
        if (hp.targetSceneId && !effectiveSceneIds.has(hp.targetSceneId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'error',
            message: `Hotspot "${hp.title}" aponta para cena ausente/não selecionada "${hp.targetSceneId}".`,
          });
        }
        if (hp.itemRewardId && !effectiveItemIds.has(hp.itemRewardId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'warning',
            message: `Hotspot "${hp.title}" concede item ausente "${hp.itemRewardId}".`,
          });
        }
      });
      if (sc.isEnding && sc.endingId && !effectiveEndingIds.has(sc.endingId)) {
        issues.push({
          entryKey: entry.key,
          entryLabel: entry.label,
          severity: 'warning',
          message: `Cena final aponta para endingId "${sc.endingId}" ausente no projeto.`,
        });
      }
    } else if (entry.kind === 'choice_group') {
      const grp = entry.payload as NonNullable<ModularExportPackage['data']['choicesByScene']>[number];
      if (!effectiveSceneIds.has(grp.sceneId)) {
        issues.push({
          entryKey: entry.key,
          entryLabel: entry.label,
          severity: 'error',
          message: `Cena destino "${grp.sceneId}" não existe no projeto atual.`,
        });
      }
      (grp.choices || []).forEach((ch) => {
        if (ch.targetSceneId && !effectiveSceneIds.has(ch.targetSceneId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'error',
            message: `Escolha "${ch.text}" aponta para cena ausente "${ch.targetSceneId}".`,
          });
        }
      });
    } else if (entry.kind === 'recipe') {
      const rec = entry.payload as VNItemRecipe;
      [rec.itemAId, rec.itemBId, rec.resultItemId].forEach((itemId) => {
        if (!effectiveItemIds.has(itemId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'error',
            message: `Receita referencia item ausente ou desmarcado "${itemId}".`,
          });
        }
      });
    } else if (entry.kind === 'ending_condition') {
      const ec = entry.payload as { endingId: string; requiredConditions?: VNVariableCondition[] };
      if (!effectiveEndingIds.has(ec.endingId)) {
        issues.push({
          entryKey: entry.key,
          entryLabel: entry.label,
          severity: 'error',
          message: `Final "${ec.endingId}" não existe no projeto atual.`,
        });
      }
      (ec.requiredConditions || []).forEach((cond) => {
        if (!effectiveVarKeys.has(cond.variableKey)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'warning',
            message: `Condição utiliza variável ausente ou desmarcada "${cond.variableKey}".`,
          });
        }
      });
    } else if (entry.kind === 'ending') {
      const end = entry.payload as VNEnding;
      (end.requiredConditions || []).forEach((cond) => {
        if (!effectiveVarKeys.has(cond.variableKey)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'warning',
            message: `Final utiliza variável ausente "${cond.variableKey}".`,
          });
        }
      });
    } else if (entry.kind === 'character') {
      const ch = entry.payload as NonNullable<ModularExportPackage['data']['characters']>[number];
      (ch.stageAppearances || []).forEach((st) => {
        if (!effectiveSceneIds.has(st.sceneId)) {
          issues.push({
            entryKey: entry.key,
            entryLabel: entry.label,
            severity: 'warning',
            message: `Aparição em palco referencia cena ausente "${st.sceneId}".`,
          });
        }
      });
    }
  });

  return issues;
}

/**
 * Applies ONLY the user-selected entries from a ModularImportPreview,
 * preserving IDs/references and respecting conflictResolutionStrategy without touching unselected items.
 */
export function applyModularImport(
  project: VNProject,
  preview: ModularImportPreview,
  selectedKeys: string[],
  conflictStrategy: ConflictResolutionStrategy,
  library?: VNAssetLibrary
): ModularApplyResult {
  const selectedSet = new Set(selectedKeys);
  const nextProject = JSON.parse(JSON.stringify(project)) as VNProject;
  const nextLib = JSON.parse(JSON.stringify(library || getAssetLibrary())) as VNAssetLibrary;

  let appliedCount = 0;
  let skippedCount = 0;
  const renamedMap: Record<string, string> = {};
  let libTouched = false;

  const uniqueId = (baseId: string, existing: Set<string>): string => {
    let idx = 1;
    let candidate = `${baseId}_imp_${idx}`;
    while (existing.has(candidate)) {
      idx++;
      candidate = `${baseId}_imp_${idx}`;
    }
    return candidate;
  };

  // Pre-pass: reserve renamed IDs before applying dependents so internal cross-references stay intact
  if (conflictStrategy === 'rename') {
    const existingSceneIds = new Set(nextProject.scenes.map((s) => s.id));
    const existingVarKeys = new Set(nextProject.variables.map((v) => v.key));
    const existingItemIds = new Set((nextProject.items || []).map((i) => i.id));
    const existingEndingIds = new Set(nextProject.endings.map((e) => e.id));
    const existingCharIds = new Set(nextLib.characters.map((c) => c.id));

    preview.entries.forEach((entry) => {
      if (!selectedSet.has(entry.key) || entry.action !== 'conflict') return;
      if (entry.kind === 'scene') {
        const newId = uniqueId(entry.id, existingSceneIds);
        existingSceneIds.add(newId);
        renamedMap[entry.id] = newId;
      } else if (entry.kind === 'variable') {
        const newKey = uniqueId(entry.id, existingVarKeys);
        existingVarKeys.add(newKey);
        renamedMap[entry.id] = newKey;
      } else if (entry.kind === 'item') {
        const newId = uniqueId(entry.id, existingItemIds);
        existingItemIds.add(newId);
        renamedMap[entry.id] = newId;
      } else if (entry.kind === 'ending') {
        const newId = uniqueId(entry.id, existingEndingIds);
        existingEndingIds.add(newId);
        renamedMap[entry.id] = newId;
      } else if (entry.kind === 'character') {
        const newId = uniqueId(entry.id, existingCharIds);
        existingCharIds.add(newId);
        renamedMap[entry.id] = newId;
      }
    });
  }

  const remapVarRecord = (rec?: Record<string, number>): Record<string, number> | undefined => {
    if (!rec) return rec;
    const out: Record<string, number> = {};
    Object.entries(rec).forEach(([k, val]) => {
      out[renamedMap[k] || k] = val;
    });
    return out;
  };

  const remapConditions = (conds?: VNVariableCondition[]): VNVariableCondition[] | undefined => {
    if (!conds) return conds;
    return conds.map((c) => ({
      ...c,
      variableKey: renamedMap[c.variableKey] || c.variableKey,
    }));
  };

  preview.entries.forEach((entry) => {
    if (!selectedSet.has(entry.key)) {
      skippedCount++;
      return;
    }

    if (entry.kind === 'scene') {
      const scene = JSON.parse(JSON.stringify(entry.payload)) as VNScene;
      if (Object.keys(renamedMap).length > 0) {
        if (renamedMap[scene.id]) scene.id = renamedMap[scene.id];
        if (scene.nextSceneId && renamedMap[scene.nextSceneId]) {
          scene.nextSceneId = renamedMap[scene.nextSceneId];
        }
        if (scene.endingId && renamedMap[scene.endingId]) {
          scene.endingId = renamedMap[scene.endingId];
        }
        (scene.dialogues || []).forEach((d) => {
          if (d.itemRewardId && renamedMap[d.itemRewardId]) {
            d.itemRewardId = renamedMap[d.itemRewardId];
          }
          if (d.requiredItemId && renamedMap[d.requiredItemId]) {
            d.requiredItemId = renamedMap[d.requiredItemId];
          }
          if (d.condition && renamedMap[d.condition.variableKey]) {
            d.condition.variableKey = renamedMap[d.condition.variableKey];
          }
          d.variableEffects = remapVarRecord(d.variableEffects);
        });
        (scene.choices || []).forEach((c) => {
          if (renamedMap[c.targetSceneId]) c.targetSceneId = renamedMap[c.targetSceneId];
          if (c.requiredItemId && renamedMap[c.requiredItemId]) c.requiredItemId = renamedMap[c.requiredItemId];
          if (c.condition && renamedMap[c.condition.variableKey]) {
            c.condition.variableKey = renamedMap[c.condition.variableKey];
          }
          c.conditions = remapConditions(c.conditions);
          c.variableEffects = remapVarRecord(c.variableEffects) || {};
          c.itemRewards = c.itemRewards?.map((id) => renamedMap[id] || id);
          c.itemRemovals = c.itemRemovals?.map((id) => renamedMap[id] || id);
        });
        (scene.hotspots || []).forEach((h) => {
          if (h.targetSceneId && renamedMap[h.targetSceneId]) h.targetSceneId = renamedMap[h.targetSceneId];
          if (h.itemRewardId && renamedMap[h.itemRewardId]) h.itemRewardId = renamedMap[h.itemRewardId];
          if (h.requiredItemId && renamedMap[h.requiredItemId]) h.requiredItemId = renamedMap[h.requiredItemId];
          h.variableEffects = remapVarRecord(h.variableEffects);
        });
      }

      const existingIdx = nextProject.scenes.findIndex((s) => s.id === entry.id);
      if (existingIdx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.scenes[existingIdx] = scene;
          appliedCount++;
          return;
        }
        nextProject.scenes.push(scene);
        appliedCount++;
      } else {
        nextProject.scenes.push(scene);
        appliedCount++;
      }
    } else if (entry.kind === 'character') {
      const charData = JSON.parse(
        JSON.stringify(entry.payload)
      ) as NonNullable<ModularExportPackage['data']['characters']>[number];
      const existingIdx = nextLib.characters.findIndex((c) => c.id === charData.characterId);

      if (existingIdx >= 0 && conflictStrategy === 'skip') {
        skippedCount++;
        return;
      }

      const finalId =
        existingIdx >= 0 && conflictStrategy === 'rename'
          ? renamedMap[charData.characterId] || charData.characterId
          : charData.characterId;

      const assetChar: AssetCharacter = {
        id: finalId,
        name: charData.name,
        role: charData.role || 'Importado',
        avatar: charData.avatar || '',
        sourceType: 'local',
        color: charData.color || '#38bdf8',
        expressions: charData.expressions,
        tags: ['importado'],
        createdAt: Date.now(),
      };

      if (existingIdx >= 0 && conflictStrategy === 'overwrite') {
        nextLib.characters[existingIdx] = { ...nextLib.characters[existingIdx], ...assetChar };
      } else {
        nextLib.characters.unshift(assetChar);
      }
      libTouched = true;

      // Apply stageAppearances only into matching scenes without wiping other characters
      (charData.stageAppearances || []).forEach((app) => {
        const targetSceneId = renamedMap[app.sceneId] || app.sceneId;
        const sc = nextProject.scenes.find((s) => s.id === targetSceneId);
        if (!sc) return;
        sc.charactersOnStage = sc.charactersOnStage || [];
        const stCopy = { ...app.character, characterId: finalId };
        const stIdx = sc.charactersOnStage.findIndex((c) => c.id === stCopy.id);
        if (stIdx >= 0) {
          if (conflictStrategy === 'overwrite') sc.charactersOnStage[stIdx] = stCopy;
        } else {
          sc.charactersOnStage.push(stCopy);
        }
      });
      appliedCount++;
    } else if (entry.kind === 'choice_group') {
      const grp = JSON.parse(JSON.stringify(entry.payload)) as NonNullable<
        ModularExportPackage['data']['choicesByScene']
      >[number];
      const resolvedSceneId = renamedMap[grp.sceneId] || grp.sceneId;
      const targetScene = nextProject.scenes.find((s) => s.id === resolvedSceneId);
      if (!targetScene) {
        skippedCount++;
        return;
      }
      if ((targetScene.choices || []).length > 0 && conflictStrategy === 'skip') {
        skippedCount++;
        return;
      }
      const remappedChoices = (grp.choices || []).map((c) => ({
        ...c,
        targetSceneId: renamedMap[c.targetSceneId] || c.targetSceneId,
        requiredItemId: c.requiredItemId ? renamedMap[c.requiredItemId] || c.requiredItemId : c.requiredItemId,
        conditions: remapConditions(c.conditions),
        condition: c.condition
          ? { ...c.condition, variableKey: renamedMap[c.condition.variableKey] || c.condition.variableKey }
          : undefined,
        variableEffects: remapVarRecord(c.variableEffects) || {},
      }));
      if (conflictStrategy === 'overwrite') {
        targetScene.choices = remappedChoices;
        if (grp.nextSceneId !== undefined) {
          targetScene.nextSceneId = renamedMap[grp.nextSceneId] || grp.nextSceneId;
        }
      } else {
        const existingChoiceIds = new Set((targetScene.choices || []).map((c) => c.id));
        const appended = remappedChoices.map((c) => {
          if (!existingChoiceIds.has(c.id)) return c;
          const newCid = uniqueId(c.id, existingChoiceIds);
          existingChoiceIds.add(newCid);
          renamedMap[c.id] = newCid;
          return { ...c, id: newCid };
        });
        targetScene.choices = [...(targetScene.choices || []), ...appended];
      }
      appliedCount++;
    } else if (entry.kind === 'variable') {
      const v = JSON.parse(JSON.stringify(entry.payload)) as VNVariable;
      const idx = nextProject.variables.findIndex((pv) => pv.key === v.key);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.variables[idx] = v;
        } else {
          const newKey = renamedMap[v.key] || v.key;
          nextProject.variables.push({ ...v, id: `var_${newKey}`, key: newKey });
        }
      } else {
        nextProject.variables.push(v);
      }
      appliedCount++;
    } else if (entry.kind === 'ending_condition') {
      const ec = JSON.parse(JSON.stringify(entry.payload)) as {
        endingId: string;
        requiredConditions?: VNVariableCondition[];
      };
      const targetEndingId = renamedMap[ec.endingId] || ec.endingId;
      const targetEnding = nextProject.endings.find((e) => e.id === targetEndingId);
      if (!targetEnding) {
        skippedCount++;
        return;
      }
      const hasExisting = Boolean(
        Array.isArray(targetEnding.requiredConditions) && targetEnding.requiredConditions.length > 0
      );
      if (hasExisting && conflictStrategy === 'skip') {
        skippedCount++;
        return;
      }
      const nextConditions = remapConditions(ec.requiredConditions) || [];
      if (conflictStrategy === 'overwrite' || !hasExisting) {
        targetEnding.requiredConditions = nextConditions;
      } else {
        // Rename/merge without discarding existing conditions
        targetEnding.requiredConditions = [
          ...(targetEnding.requiredConditions || []),
          ...nextConditions,
        ];
      }
      appliedCount++;
    } else if (entry.kind === 'item') {
      const it = JSON.parse(JSON.stringify(entry.payload)) as VNInventoryItem;
      nextProject.items = nextProject.items || [];
      const idx = nextProject.items.findIndex((pi) => pi.id === it.id);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.items[idx] = it;
        } else {
          const newId = renamedMap[it.id] || it.id;
          nextProject.items.push({ ...it, id: newId });
        }
      } else {
        nextProject.items.push(it);
      }
      appliedCount++;
    } else if (entry.kind === 'recipe') {
      const rawRec = JSON.parse(JSON.stringify(entry.payload)) as VNItemRecipe;
      const rec: VNItemRecipe = {
        ...rawRec,
        itemAId: renamedMap[rawRec.itemAId] || rawRec.itemAId,
        itemBId: renamedMap[rawRec.itemBId] || rawRec.itemBId,
        resultItemId: renamedMap[rawRec.resultItemId] || rawRec.resultItemId,
      };
      nextProject.itemRecipes = nextProject.itemRecipes || [];
      const idx = nextProject.itemRecipes.findIndex((pr) => pr.id === rec.id);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.itemRecipes[idx] = rec;
        } else {
          const existingIds = new Set(nextProject.itemRecipes.map((pr) => pr.id));
          const newId = uniqueId(rec.id, existingIds);
          renamedMap[rec.id] = newId;
          nextProject.itemRecipes.push({ ...rec, id: newId });
        }
      } else {
        nextProject.itemRecipes.push(rec);
      }
      appliedCount++;
    } else if (entry.kind === 'asset') {
      const payload = entry.payload as {
        bank: 'characters' | 'backgrounds' | 'effects' | 'audio' | 'sfx';
        item: { id: string };
      };
      const arr = nextLib[payload.bank] as Array<{ id: string }>;
      const idx = arr.findIndex((a) => a.id === payload.item.id);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          arr[idx] = JSON.parse(JSON.stringify(payload.item));
        } else {
          const existingIds = new Set(arr.map((a) => a.id));
          const newId = uniqueId(payload.item.id, existingIds);
          renamedMap[payload.item.id] = newId;
          arr.unshift({ ...JSON.parse(JSON.stringify(payload.item)), id: newId });
        }
      } else {
        arr.unshift(JSON.parse(JSON.stringify(payload.item)));
      }
      libTouched = true;
      appliedCount++;
    } else if (entry.kind === 'ending') {
      const end = JSON.parse(JSON.stringify(entry.payload)) as VNEnding;
      end.requiredConditions = remapConditions(end.requiredConditions);
      const idx = nextProject.endings.findIndex((e) => e.id === end.id);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.endings[idx] = end;
        } else {
          const newId = renamedMap[end.id] || end.id;
          nextProject.endings.push({ ...end, id: newId });
        }
      } else {
        nextProject.endings.push(end);
      }
      appliedCount++;
    }
  });

  if (libTouched && typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    saveAssetLibrary(nextLib);
  }

  nextProject.updatedAt = Date.now();
  return {
    updatedProject: nextProject,
    updatedLibrary: libTouched ? nextLib : undefined,
    appliedCount,
    skippedCount,
    renamedMap,
  };
}
