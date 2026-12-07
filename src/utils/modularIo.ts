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
  kind: 'scene' | 'character' | 'choice_group' | 'variable' | 'item' | 'recipe' | 'asset' | 'ending';
  id: string;
  label: string;
  summary: string;
  action: 'add' | 'conflict';
  conflictDetail?: string;
  referenceWarnings: string[];
  payload: unknown;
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

  // First pass for scenes if rename is chosen, so internal references between imported scenes stay consistent
  if (preview.moduleType === 'scenes' && conflictStrategy === 'rename') {
    const existingSceneIds = new Set(nextProject.scenes.map((s) => s.id));
    preview.entries.forEach((entry) => {
      if (!selectedSet.has(entry.key) || entry.action !== 'conflict') return;
      const newId = uniqueId(entry.id, existingSceneIds);
      existingSceneIds.add(newId);
      renamedMap[entry.id] = newId;
    });
  }

  preview.entries.forEach((entry) => {
    if (!selectedSet.has(entry.key)) {
      skippedCount++;
      return;
    }

    if (entry.kind === 'scene') {
      const scene = JSON.parse(JSON.stringify(entry.payload)) as VNScene;
      // Rewrite references if any imported scenes were renamed
      if (Object.keys(renamedMap).length > 0) {
        if (renamedMap[scene.id]) scene.id = renamedMap[scene.id];
        if (scene.nextSceneId && renamedMap[scene.nextSceneId]) {
          scene.nextSceneId = renamedMap[scene.nextSceneId];
        }
        (scene.choices || []).forEach((c) => {
          if (renamedMap[c.targetSceneId]) c.targetSceneId = renamedMap[c.targetSceneId];
        });
        (scene.hotspots || []).forEach((h) => {
          if (h.targetSceneId && renamedMap[h.targetSceneId]) h.targetSceneId = renamedMap[h.targetSceneId];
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
        // rename already updated scene.id above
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

      let finalId = charData.characterId;
      if (existingIdx >= 0 && conflictStrategy === 'rename') {
        const existingSet = new Set(nextLib.characters.map((c) => c.id));
        finalId = uniqueId(charData.characterId, existingSet);
        renamedMap[charData.characterId] = finalId;
      }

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
        const sc = nextProject.scenes.find((s) => s.id === app.sceneId);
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
      const targetScene = nextProject.scenes.find((s) => s.id === grp.sceneId);
      if (!targetScene) {
        skippedCount++;
        return;
      }
      if ((targetScene.choices || []).length > 0 && conflictStrategy === 'skip') {
        skippedCount++;
        return;
      }
      if (conflictStrategy === 'overwrite') {
        targetScene.choices = grp.choices || [];
        if (grp.nextSceneId !== undefined) targetScene.nextSceneId = grp.nextSceneId;
      } else {
        // Merge/append choices preserving IDs unless conflicting
        const existingChoiceIds = new Set((targetScene.choices || []).map((c) => c.id));
        const appended = (grp.choices || []).map((c) => {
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
          const existingKeys = new Set(nextProject.variables.map((pv) => pv.key));
          const newKey = uniqueId(v.key, existingKeys);
          renamedMap[v.key] = newKey;
          nextProject.variables.push({ ...v, id: `var_${newKey}`, key: newKey });
        }
      } else {
        nextProject.variables.push(v);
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
          const existingIds = new Set(nextProject.items.map((pi) => pi.id));
          const newId = uniqueId(it.id, existingIds);
          renamedMap[it.id] = newId;
          nextProject.items.push({ ...it, id: newId });
        }
      } else {
        nextProject.items.push(it);
      }
      appliedCount++;
    } else if (entry.kind === 'recipe') {
      const rec = JSON.parse(JSON.stringify(entry.payload)) as VNItemRecipe;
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
      const idx = nextProject.endings.findIndex((e) => e.id === end.id);
      if (idx >= 0) {
        if (conflictStrategy === 'skip') {
          skippedCount++;
          return;
        }
        if (conflictStrategy === 'overwrite') {
          nextProject.endings[idx] = end;
        } else {
          const existingIds = new Set(nextProject.endings.map((e) => e.id));
          const newId = uniqueId(end.id, existingIds);
          renamedMap[end.id] = newId;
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
