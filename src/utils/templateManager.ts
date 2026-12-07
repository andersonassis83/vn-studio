/**
 * VN Studio - Reusable Template Manager
 * Supports persistence of custom user templates, editing overrides, JSON import/export,
 * and safe non-colliding insertion into an active VNProject.
 */

import { CURRENT_SCHEMA_VERSION, ENGINE_VERSION, VNProject } from '../types/vn';
import {
  BUILT_IN_MECHANIC_TEMPLATES,
  MechanicTemplate,
  MechanicTemplateCategory,
} from '../data/mechanicTemplates';

const STORAGE_KEY_TEMPLATES = 'vn_studio_custom_templates_v1';

export interface TemplateApplyOptions {
  idPrefix: string; // e.g., "cap2_" to prevent ID collisions when reusing a template multiple times
  connectFromSceneId?: string; // Optional existing scene ID to add a choice linking into the template's first scene
  connectChoiceText?: string;
}

export interface TemplateApplyResult {
  updatedProject: VNProject;
  addedScenes: number;
  addedVariables: number;
  addedItems: number;
  addedRecipes: number;
  addedEndings: number;
  entrySceneId: string;
}

export function getCustomTemplates(): MechanicTemplate[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY_TEMPLATES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomTemplates(list: MechanicTemplate[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY_TEMPLATES, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function getAllMechanicTemplates(): MechanicTemplate[] {
  return [...BUILT_IN_MECHANIC_TEMPLATES, ...getCustomTemplates()];
}

export function saveOrUpdateCustomTemplate(template: MechanicTemplate): MechanicTemplate[] {
  const custom = getCustomTemplates();
  const clean: MechanicTemplate = {
    ...JSON.parse(JSON.stringify(template)),
    isBuiltIn: false,
  };
  const idx = custom.findIndex((t) => t.id === clean.id);
  if (idx >= 0) {
    custom[idx] = clean;
  } else {
    custom.unshift(clean);
  }
  saveCustomTemplates(custom);
  return getAllMechanicTemplates();
}

export function deleteCustomTemplate(templateId: string): MechanicTemplate[] {
  const filtered = getCustomTemplates().filter((t) => t.id !== templateId);
  saveCustomTemplates(filtered);
  return getAllMechanicTemplates();
}

export function exportTemplateToJsonString(template: MechanicTemplate): string {
  return JSON.stringify(
    {
      format: 'vn-studio-template',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      engineVersion: ENGINE_VERSION,
      template,
    },
    null,
    2
  );
}

const VALID_CATEGORIES = new Set<MechanicTemplateCategory>([
  'investigation',
  'relationship',
  'inventory',
  'exploration',
  'enigma',
  'endings',
]);

export function parseAndValidateTemplateJson(rawJson: string): {
  valid: boolean;
  template?: MechanicTemplate;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'O JSON do template não é um objeto válido.' };
    }
    const candidate = (
      parsed.format === 'vn-studio-template' && parsed.template ? parsed.template : parsed
    ) as Partial<MechanicTemplate>;

    if (!candidate.name || !Array.isArray(candidate.scenes) || candidate.scenes.length === 0) {
      return {
        valid: false,
        error: 'Template inválido: é obrigatório informar "name" e pelo menos 1 cena em "scenes[]".',
      };
    }

    const normalized: MechanicTemplate = {
      id: candidate.id || `tpl_custom_${Date.now()}`,
      name: String(candidate.name),
      category: VALID_CATEGORIES.has(candidate.category as MechanicTemplateCategory)
        ? (candidate.category as MechanicTemplateCategory)
        : 'investigation',
      description: String(candidate.description || 'Template importado pelo usuário.'),
      engineSupported: true,
      author: String(candidate.author || 'Criador'),
      version: String(candidate.version || '1.0.0'),
      isBuiltIn: false,
      variables: Array.isArray(candidate.variables) ? candidate.variables : [],
      items: Array.isArray(candidate.items) ? candidate.items : [],
      itemRecipes: Array.isArray(candidate.itemRecipes) ? candidate.itemRecipes : [],
      scenes: candidate.scenes,
      endings: Array.isArray(candidate.endings) ? candidate.endings : [],
    };

    return { valid: true, template: normalized };
  } catch (err) {
    return { valid: false, error: `Erro de sintaxe JSON: ${(err as Error).message}` };
  }
}

/**
 * Inserts a MechanicTemplate into an active VNProject, safely prefixing scene/item/recipe/ending IDs
 * so the same template can be reused multiple times without overwriting existing elements.
 */
export function applyTemplateToProject(
  project: VNProject,
  template: MechanicTemplate,
  options: TemplateApplyOptions
): TemplateApplyResult {
  const next = JSON.parse(JSON.stringify(project)) as VNProject;
  next.items = next.items || [];
  next.itemRecipes = next.itemRecipes || [];

  const rawPrefix = (options.idPrefix || '').trim().replace(/[^a-zA-Z0-9_]/g, '_');
  const existingSceneIds = new Set(next.scenes.map((s) => s.id));
  const existingItemIds = new Set(next.items.map((i) => i.id));
  const existingEndingIds = new Set(next.endings.map((e) => e.id));
  const existingVarKeys = new Set(next.variables.map((v) => v.key));

  const mapSceneId = new Map<string, string>();
  const mapItemId = new Map<string, string>();
  const mapEndingId = new Map<string, string>();

  const makeUnique = (base: string, taken: Set<string>): string => {
    let candidate = rawPrefix ? `${rawPrefix}${base}` : base;
    let counter = 2;
    while (taken.has(candidate)) {
      candidate = `${rawPrefix}${base}_${counter}`;
      counter++;
    }
    taken.add(candidate);
    return candidate;
  };

  // Pre-compute mapped IDs
  template.scenes.forEach((sc) => {
    mapSceneId.set(sc.id, makeUnique(sc.id, existingSceneIds));
  });
  template.items.forEach((it) => {
    mapItemId.set(it.id, makeUnique(it.id, existingItemIds));
  });
  template.endings.forEach((en) => {
    mapEndingId.set(en.id, makeUnique(en.id, existingEndingIds));
  });

  // 1. Merge variables (reuse existing variable key if already declared in project!)
  let addedVariables = 0;
  template.variables.forEach((v) => {
    if (!existingVarKeys.has(v.key)) {
      existingVarKeys.add(v.key);
      next.variables.push({
        ...JSON.parse(JSON.stringify(v)),
        id: `var_${Date.now()}_${addedVariables}`,
      });
      addedVariables++;
    }
  });

  // 2. Add items
  let addedItems = 0;
  template.items.forEach((it) => {
    const newId = mapItemId.get(it.id)!;
    next.items!.push({
      ...JSON.parse(JSON.stringify(it)),
      id: newId,
    });
    addedItems++;
  });

  // 3. Add recipes with remapped item IDs
  let addedRecipes = 0;
  const existingRecipeIds = new Set(next.itemRecipes.map((r) => r.id));
  template.itemRecipes.forEach((rec) => {
    const newRecId = makeUnique(rec.id, existingRecipeIds);
    next.itemRecipes!.push({
      ...JSON.parse(JSON.stringify(rec)),
      id: newRecId,
      itemAId: mapItemId.get(rec.itemAId) || rec.itemAId,
      itemBId: mapItemId.get(rec.itemBId) || rec.itemBId,
      resultItemId: mapItemId.get(rec.resultItemId) || rec.resultItemId,
    });
    addedRecipes++;
  });

  // 4. Add endings
  let addedEndings = 0;
  template.endings.forEach((end) => {
    const newEndId = mapEndingId.get(end.id)!;
    next.endings.push({
      ...JSON.parse(JSON.stringify(end)),
      id: newEndId,
    });
    addedEndings++;
  });

  // 5. Add scenes positioned neatly below existing canvas nodes
  const maxY = next.scenes.reduce((acc, s) => Math.max(acc, s.canvasPosition?.y ?? 100), 100);
  const baseYOffset = maxY + 280;
  let addedScenes = 0;

  template.scenes.forEach((sc, idx) => {
    const clone = JSON.parse(JSON.stringify(sc)) as typeof sc;
    clone.id = mapSceneId.get(sc.id)!;
    if (clone.nextSceneId && mapSceneId.has(clone.nextSceneId)) {
      clone.nextSceneId = mapSceneId.get(clone.nextSceneId);
    }
    if (clone.endingId && mapEndingId.has(clone.endingId)) {
      clone.endingId = mapEndingId.get(clone.endingId);
    }
    clone.dialogues = (clone.dialogues || []).map((d, dIdx) => ({
      ...d,
      id: `${clone.id}_d_${dIdx + 1}`,
      requiredItemId: d.requiredItemId ? mapItemId.get(d.requiredItemId) || d.requiredItemId : undefined,
      itemRewardId: d.itemRewardId ? mapItemId.get(d.itemRewardId) || d.itemRewardId : undefined,
    }));
    clone.choices = (clone.choices || []).map((c, cIdx) => ({
      ...c,
      id: `${clone.id}_c_${cIdx + 1}`,
      targetSceneId: mapSceneId.get(c.targetSceneId) || c.targetSceneId,
      requiredItemId: c.requiredItemId ? mapItemId.get(c.requiredItemId) || c.requiredItemId : undefined,
      itemRewards: c.itemRewards?.map((id) => mapItemId.get(id) || id),
      itemRemovals: c.itemRemovals?.map((id) => mapItemId.get(id) || id),
    }));
    clone.hotspots = (clone.hotspots || []).map((h, hIdx) => ({
      ...h,
      id: `${clone.id}_h_${hIdx + 1}`,
      targetSceneId: h.targetSceneId ? mapSceneId.get(h.targetSceneId) || h.targetSceneId : undefined,
      requiredItemId: h.requiredItemId ? mapItemId.get(h.requiredItemId) || h.requiredItemId : undefined,
      itemRewardId: h.itemRewardId ? mapItemId.get(h.itemRewardId) || h.itemRewardId : undefined,
    }));
    clone.canvasPosition = {
      x: (sc.canvasPosition?.x ?? 80 + idx * 360),
      y: baseYOffset + (sc.canvasPosition?.y ?? 0),
    };

    next.scenes.push(clone);
    addedScenes++;
  });

  const entrySceneId = mapSceneId.get(template.scenes[0].id) || template.scenes[0].id;

  // Optional connection from an existing scene
  if (options.connectFromSceneId) {
    const sourceScene = next.scenes.find((s) => s.id === options.connectFromSceneId);
    if (sourceScene) {
      sourceScene.choices = sourceScene.choices || [];
      sourceScene.choices.push({
        id: `c_tpl_${Date.now()}`,
        text: options.connectChoiceText?.trim() || `Iniciar: ${template.name}`,
        targetSceneId: entrySceneId,
      });
    }
  }

  next.updatedAt = Date.now();
  return {
    updatedProject: next,
    addedScenes,
    addedVariables,
    addedItems,
    addedRecipes,
    addedEndings,
    entrySceneId,
  };
}
