/**
 * VN Studio - Narrative Runtime Utilities
 * Variable interpolation ({var}), multi-condition evaluation, and bidirectional Ren'Py-like Quick Script parser.
 */

import {
  VNActiveFxState,
  VNChoice,
  VNConditionalTarget,
  VNDialogue,
  VNEnding,
  VNFxDirective,
  VNHotspot,
  VNInventoryItem,
  VNItemLifecycle,
  VNItemRecipe,
  VNLightingPreset,
  VNProject,
  VNScene,
  VNStageLayer,
  VNVariable,
  VNVariableCondition,
  VNWeatherEffect,
} from '../types/vn';
import { PRESET_CHARACTERS } from './fallbackRegistry';

/**
 * Builds the initial variables map from project variable declarations.
 */
export function buildInitialVariables(project: VNProject): Record<string, number> {
  const map: Record<string, number> = {};
  (project.variables || []).forEach((v) => {
    if (v && v.key) {
      map[v.key] = v.initialValue ?? 0;
    }
  });
  return map;
}

/**
 * Returns true if a variable may appear in player-facing UI (Attributes sheet, ending summary, toasts).
 * Internal variables (visibleToPlayer === false) must only appear in Debug HUD.
 */
export function isVariableVisibleToPlayer(
  variable: Pick<VNVariable, 'visibleToPlayer'>
): boolean {
  return variable.visibleToPlayer !== false;
}

/**
 * Returns true if a variable may appear pinned in the player's inventory footer.
 * Requires BOTH visibleToPlayer !== false AND showInFooter !== false.
 */
export function isVariableShownInFooter(
  variable: Pick<VNVariable, 'visibleToPlayer' | 'showInFooter'>
): boolean {
  return isVariableVisibleToPlayer(variable) && variable.showInFooter !== false;
}

/**
 * Applies numeric variable deltas deterministically (unclamped arithmetic;
 * min/max on VNVariable are used strictly as UI progress gauge bounds).
 */
export function applyVariableEffects(
  variables: Record<string, number>,
  effects?: Record<string, number>,
  projectVariables?: VNVariable[]
): {
  variables: Record<string, number>;
  changes: string[];
  visibleChanges: string[];
} {
  const next = { ...variables };
  const changes: string[] = [];
  const visibleChanges: string[] = [];
  if (!effects) return { variables: next, changes, visibleChanges };

  Object.entries(effects).forEach(([key, delta]) => {
    if (typeof delta !== 'number' || Number.isNaN(delta)) return;
    const current = next[key] ?? 0;
    next[key] = current + delta;
    const varDef = projectVariables?.find((v) => v.key === key);
    const sign = delta > 0 ? `+${delta}` : `${delta}`;
    const label = `${sign} ${varDef?.name || key}`;
    changes.push(label);
    if (!varDef || isVariableVisibleToPlayer(varDef)) {
      visibleChanges.push(label);
    }
  });

  return { variables: next, changes, visibleChanges };
}

/**
 * Replaces {variableKey} tokens in dialogue/narration text with live runtime values.
 */
export function interpolateVariables(
  text: string,
  variables: Record<string, number>,
  projectVariables?: VNVariable[]
): string {
  if (!text || !text.includes('{')) return text;

  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, rawKey) => {
    const key = String(rawKey).trim();
    if (key in variables) {
      return String(variables[key]);
    }
    const found = projectVariables?.find(
      (v) => v.key.toLowerCase() === key.toLowerCase()
    );
    if (found) {
      if (found.key in variables) return String(variables[found.key]);
      return String(found.initialValue);
    }
    return match;
  });
}

/**
 * Evaluates a single VNVariableCondition against runtime variables.
 */
export function evaluateVariableCondition(
  cond: VNVariableCondition | undefined,
  variables: Record<string, number>
): boolean {
  if (!cond || !cond.variableKey) return true;
  const val = variables[cond.variableKey] ?? 0;
  switch (cond.operator) {
    case '>=':
      return val >= cond.value;
    case '<=':
      return val <= cond.value;
    case '==':
      return val === cond.value;
    case '!=':
      return val !== cond.value;
    case '>':
      return val > cond.value;
    case '<':
      return val < cond.value;
    default:
      return true;
  }
}

/**
 * Determines an item's effective lifecycle ('permanent' | 'disposable').
 * Honors explicit item.lifecycle; otherwise derives cleanly from consumeOnUse / category.
 */
export function getItemLifecycle(
  item: Pick<VNInventoryItem, 'lifecycle' | 'consumeOnUse' | 'category'>
): VNItemLifecycle {
  if (item.lifecycle === 'permanent' || item.lifecycle === 'disposable') {
    return item.lifecycle;
  }
  if (item.consumeOnUse || item.category === 'consumable') {
    return 'disposable';
  }
  return 'permanent';
}

/**
 * Neutral spoiler-free indicator: returns true if the item participates as an ingredient
 * in any recipe, without leaking partner items or crafting results.
 */
export function itemHasAnyRecipe(
  itemId: string,
  recipes: VNItemRecipe[] | undefined
): boolean {
  if (!itemId || !Array.isArray(recipes) || recipes.length === 0) return false;
  return recipes.some((r) => r.itemAId === itemId || r.itemBId === itemId);
}

/**
 * Resolves whether ingredient slot 'A' or 'B' should be consumed in a recipe.
 * Individual consumeItemA/consumeItemB flags override legacy consumeIngredients (default: true).
 */
export function shouldConsumeRecipeIngredient(
  recipe: Pick<VNItemRecipe, 'consumeIngredients' | 'consumeItemA' | 'consumeItemB'>,
  slot: 'A' | 'B'
): boolean {
  if (slot === 'A' && typeof recipe.consumeItemA === 'boolean') {
    return recipe.consumeItemA;
  }
  if (slot === 'B' && typeof recipe.consumeItemB === 'boolean') {
    return recipe.consumeItemB;
  }
  return recipe.consumeIngredients !== false;
}

export interface CompoundConditionSpec {
  condition?: VNVariableCondition;
  conditions?: VNVariableCondition[];
  conditionLogic?: 'all' | 'any';
  requiredItemId?: string;
  requiredItemIds?: string[];
  requiredHotspotIds?: string[];
  conditionFailedMessage?: string;
  requiredItemFailedMessage?: string;
}

/**
 * Collects unique required item IDs from legacy requiredItemId and requiredItemIds array.
 */
export function collectRequiredItemIds(
  spec: Pick<CompoundConditionSpec, 'requiredItemId' | 'requiredItemIds'>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (spec.requiredItemId && spec.requiredItemId.trim()) {
    seen.add(spec.requiredItemId);
    out.push(spec.requiredItemId);
  }
  if (Array.isArray(spec.requiredItemIds)) {
    spec.requiredItemIds.forEach((id) => {
      if (id && id.trim() && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    });
  }
  return out;
}

/**
 * Evaluates compound conditions combining variables, inventory items, and triggered hotspot/event IDs
 * under deterministic ALL ('all', default) or ANY ('any') logic.
 */
export function evaluateCompoundConditions(
  spec: CompoundConditionSpec,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  projectItems?: VNInventoryItem[]
): {
  passed: boolean;
  reason?: string;
  failedKind?: 'item' | 'condition' | 'hotspot';
} {
  const requiredItems = collectRequiredItemIds(spec);
  const requiredHotspots = Array.isArray(spec.requiredHotspotIds)
    ? spec.requiredHotspotIds.filter((id) => Boolean(id && id.trim()))
    : [];
  const allVarConditions: VNVariableCondition[] = [];
  if (spec.condition && spec.condition.variableKey) {
    allVarConditions.push(spec.condition);
  }
  if (Array.isArray(spec.conditions)) {
    spec.conditions.forEach((c) => {
      if (c && c.variableKey) allVarConditions.push(c);
    });
  }

  const totalChecks =
    requiredItems.length + requiredHotspots.length + allVarConditions.length;
  if (totalChecks === 0) {
    return { passed: true };
  }

  const logic = spec.conditionLogic === 'any' ? 'any' : 'all';

  const checkItem = (itemId: string) => inventory.includes(itemId);
  const checkHotspot = (hsId: string) => triggeredHotspots.includes(hsId);
  const checkVar = (c: VNVariableCondition) => evaluateVariableCondition(c, variables);

  if (logic === 'any') {
    const anyItem = requiredItems.some(checkItem);
    const anyHotspot = requiredHotspots.some(checkHotspot);
    const anyVar = allVarConditions.some(checkVar);
    if (anyItem || anyHotspot || anyVar) {
      return { passed: true };
    }
    if (spec.conditionFailedMessage) {
      return { passed: false, reason: spec.conditionFailedMessage, failedKind: 'condition' };
    }
    if (requiredItems.length > 0 && allVarConditions.length === 0 && requiredHotspots.length === 0) {
      const names = requiredItems
        .map((id) => projectItems?.find((i) => i.id === id)?.name || id)
        .join(' OU ');
      return {
        passed: false,
        reason: spec.requiredItemFailedMessage || `Requer item: ${names}`,
        failedKind: 'item',
      };
    }
    const parts: string[] = [];
    requiredItems.forEach((id) => {
      parts.push(`Item: ${projectItems?.find((i) => i.id === id)?.name || id}`);
    });
    requiredHotspots.forEach((id) => parts.push(`Evento: ${id}`));
    allVarConditions.forEach((c) => parts.push(`${c.variableKey} ${c.operator} ${c.value}`));
    return {
      passed: false,
      reason: `Requer: ${parts.join(' OU ')}`,
      failedKind: allVarConditions.length > 0 ? 'condition' : requiredItems.length > 0 ? 'item' : 'hotspot',
    };
  }

  // 'all' logic: check items first for clear UX message, then hotspots, then variables
  const missingItem = requiredItems.find((id) => !checkItem(id));
  if (missingItem) {
    const itemName =
      projectItems?.find((i) => i.id === missingItem)?.name || missingItem;
    return {
      passed: false,
      reason: spec.requiredItemFailedMessage || `Requer item: ${itemName}`,
      failedKind: 'item',
    };
  }

  const missingHotspot = requiredHotspots.find((id) => !checkHotspot(id));
  if (missingHotspot) {
    return {
      passed: false,
      reason: spec.conditionFailedMessage || `Requer interação anterior: ${missingHotspot}`,
      failedKind: 'hotspot',
    };
  }

  const failedVar = allVarConditions.find((c) => !checkVar(c));
  if (failedVar) {
    const summary = allVarConditions
      .map((c) => `${c.variableKey} ${c.operator} ${c.value}`)
      .join(' E ');
    return {
      passed: false,
      reason: spec.conditionFailedMessage || `Requer: ${summary}`,
      failedKind: 'condition',
    };
  }

  return { passed: true };
}

/**
 * Resolves conditional destinations deterministically by list priority.
 * Returns the first matching conditional target's scene ID, or fallbackSceneId.
 */
export function resolveConditionalTarget(
  targets: VNConditionalTarget[] | undefined,
  fallbackSceneId: string | undefined,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  projectItems?: VNInventoryItem[]
): {
  targetSceneId?: string;
  matchedConditionalTarget?: VNConditionalTarget;
} {
  if (Array.isArray(targets)) {
    for (const target of targets) {
      if (!target || !target.targetSceneId) continue;
      const check = evaluateCompoundConditions(
        target,
        variables,
        inventory,
        triggeredHotspots,
        projectItems
      );
      if (check.passed) {
        return {
          targetSceneId: target.targetSceneId,
          matchedConditionalTarget: target,
        };
      }
    }
  }
  return {
    targetSceneId: fallbackSceneId || undefined,
  };
}

/**
 * Evaluates a Point-and-Click hotspot's dynamic visibility, lock status, and resolved destination.
 * Locked hotspots are hidden by default unless hotspot.showWhenLocked === true.
 */
export function evaluateHotspotState(
  hotspot: VNHotspot,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  projectItems?: VNInventoryItem[]
): {
  consumed: boolean;
  visible: boolean;
  isLocked: boolean;
  reason?: string;
  resolvedTargetSceneId?: string;
  matchedConditionalTarget?: VNConditionalTarget;
} {
  const consumed = Boolean(
    hotspot.consumedOnce && triggeredHotspots.includes(hotspot.id)
  );
  if (consumed) {
    return {
      consumed: true,
      visible: false,
      isLocked: false,
      resolvedTargetSceneId: hotspot.targetSceneId,
    };
  }

  const check = evaluateCompoundConditions(
    hotspot,
    variables,
    inventory,
    triggeredHotspots,
    projectItems
  );
  const isLocked = !check.passed;
  const visible = !isLocked || hotspot.showWhenLocked === true;
  const resolved = resolveConditionalTarget(
    hotspot.conditionalTargets,
    hotspot.targetSceneId,
    variables,
    inventory,
    triggeredHotspots,
    projectItems
  );

  return {
    consumed: false,
    visible,
    isLocked,
    reason: isLocked ? check.reason : undefined,
    resolvedTargetSceneId: resolved.targetSceneId,
    matchedConditionalTarget: resolved.matchedConditionalTarget,
  };
}

/**
 * Evaluates legacy `condition`, multi-rule `conditions`, `requiredItemId`, `requiredItemIds`,
 * and `requiredHotspotIds` on a VNChoice using shared compound logic.
 */
export function evaluateChoiceLock(
  choice: VNChoice,
  variables: Record<string, number>,
  inventory: string[],
  projectItems?: VNInventoryItem[],
  triggeredHotspots: string[] = []
): {
  isLocked: boolean;
  reason?: string;
} {
  const res = evaluateCompoundConditions(
    choice,
    variables,
    inventory,
    triggeredHotspots,
    projectItems
  );
  return {
    isLocked: !res.passed,
    reason: res.passed ? undefined : res.reason,
  };
}

/**
 * Evaluates all choices in a scene, applying default hiding for locked choices
 * unless choice.showWhenLocked === true is explicitly opted in.
 */
export function evaluateSceneChoices(
  choices: VNChoice[] | undefined,
  variables: Record<string, number>,
  inventory: string[],
  projectItems?: VNInventoryItem[],
  triggeredHotspots: string[] = []
): {
  evaluated: Array<{
    choice: VNChoice;
    lock: { isLocked: boolean; reason?: string };
    visible: boolean;
  }>;
  visibleChoices: Array<{
    choice: VNChoice;
    lock: { isLocked: boolean; reason?: string };
  }>;
  unlockedCount: number;
  lockedCount: number;
  hiddenLockedCount: number;
  allLocked: boolean;
} {
  const list = choices || [];
  const evaluated = list.map((choice) => {
    const lock = evaluateChoiceLock(
      choice,
      variables,
      inventory,
      projectItems,
      triggeredHotspots
    );
    const visible = !lock.isLocked || choice.showWhenLocked === true;
    return { choice, lock, visible };
  });
  const visibleChoices = evaluated
    .filter((entry) => entry.visible)
    .map(({ choice, lock }) => ({ choice, lock }));
  const unlockedCount = evaluated.filter((entry) => !entry.lock.isLocked).length;
  const lockedCount = evaluated.length - unlockedCount;
  const hiddenLockedCount = evaluated.filter(
    (entry) => entry.lock.isLocked && !entry.visible
  ).length;
  return {
    evaluated,
    visibleChoices,
    unlockedCount,
    lockedCount,
    hiddenLockedCount,
    allLocked: evaluated.length > 0 && unlockedCount === 0,
  };
}

/**
 * Returns true if the scene has at least one choice and every single choice is locked under current state.
 */
export function areAllChoicesLocked(
  choices: VNChoice[] | undefined,
  variables: Record<string, number>,
  inventory: string[],
  projectItems?: VNInventoryItem[],
  triggeredHotspots: string[] = []
): boolean {
  return evaluateSceneChoices(
    choices,
    variables,
    inventory,
    projectItems,
    triggeredHotspots
  ).allLocked;
}

/**
 * Checks whether a conditional VNDialogue should be displayed or skipped.
 * Honors once-only tracking, PAC intro revisit suppression, compound variable/item/hotspot conditions.
 */
export function shouldDisplayDialogue(
  dialogue: VNDialogue,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  completedDialogueIds: string[] = [],
  options?: { isRevisit?: boolean; repeatIntroOnRevisit?: boolean }
): boolean {
  if (dialogue.once && completedDialogueIds.includes(dialogue.id)) {
    return false;
  }
  if (
    dialogue.role === 'intro' &&
    options?.isRevisit &&
    options?.repeatIntroOnRevisit !== true &&
    completedDialogueIds.includes(dialogue.id)
  ) {
    return false;
  }
  const check = evaluateCompoundConditions(
    dialogue,
    variables,
    inventory,
    triggeredHotspots
  );
  return check.passed;
}

/**
 * Finds the next displayable dialogue index at or after `startIdx`.
 * Returns -1 when no displayable line remains.
 */
export function findNextDisplayableDialogueIndex(
  scene: VNScene | undefined,
  startIdx: number,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  completedDialogueIds: string[] = [],
  visitedSceneIds: string[] = []
): number {
  if (!scene || !scene.dialogues || scene.dialogues.length === 0) return -1;
  const isRevisit = visitedSceneIds.includes(scene.id);
  const repeatIntroOnRevisit = scene.pacStates?.repeatIntroOnRevisit === true;
  for (let i = Math.max(0, startIdx); i < scene.dialogues.length; i++) {
    if (
      shouldDisplayDialogue(
        scene.dialogues[i],
        variables,
        inventory,
        triggeredHotspots,
        completedDialogueIds,
        { isRevisit, repeatIntroOnRevisit }
      )
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Resolves the target VNEnding consistently across VNPlayer, HTML Exporter, and Route Simulator.
 * Priority: explicit endingId -> first conditional ending matching all 6 operators -> first project ending.
 */
export function resolveEndingForScene(
  project: VNProject,
  endingId?: string,
  variables: Record<string, number> = {}
): VNEnding | undefined {
  const endings = project.endings || [];
  if (endings.length === 0) return undefined;

  if (endingId) {
    const explicit = endings.find((e) => e.id === endingId);
    if (explicit) return explicit;
  }

  const conditional = endings.find((e) => {
    if (!e.requiredConditions || e.requiredConditions.length === 0) return false;
    return e.requiredConditions.every((cond) =>
      evaluateVariableCondition(cond, variables)
    );
  });

  return conditional || endings[0];
}

/**
 * Returns true only when an item is explicitly usable and has an actionable effect,
 * consumption behavior, or dedicated useMessage (hiding "Usar" for inspection/combination-only items).
 */
export function isItemActionableForUse(item?: VNInventoryItem | null): boolean {
  if (!item || item.usable !== true) return false;
  const hasVarEffects = Boolean(
    item.variableEffectsOnUse &&
      Object.entries(item.variableEffectsOnUse).some(
        ([, val]) => typeof val === 'number' && !Number.isNaN(val)
      )
  );
  const consumesOnUse =
    item.consumeOnUse === true || item.lifecycle === 'disposable';
  const hasUseMessage = Boolean(item.useMessage && item.useMessage.trim().length > 0);
  return hasVarEffects || consumesOnUse || hasUseMessage;
}

/**
 * Applies using a usable inventory item deterministically.
 * Confirms `used: true` only when the item is usable, owned, actionable, and not blocked
 * by current attribute limits; otherwise preserves item and state untouched.
 */
export function applyUseItem(
  item: VNInventoryItem,
  variables: Record<string, number>,
  inventory: string[],
  projectVariables?: VNVariable[]
): {
  used: boolean;
  blocked?: boolean;
  reason?: string;
  variables: Record<string, number>;
  inventory: string[];
  changes: string[];
  visibleChanges: string[];
  message: string;
} {
  if (!item || item.usable !== true) {
    const reason = 'Este item serve apenas para inspeção ou combinação.';
    return {
      used: false,
      blocked: true,
      reason,
      variables: { ...variables },
      inventory: [...inventory],
      changes: [],
      visibleChanges: [],
      message: reason,
    };
  }

  if (!inventory.includes(item.id)) {
    const reason = 'Este item não está na sua mochila no momento.';
    return {
      used: false,
      blocked: true,
      reason,
      variables: { ...variables },
      inventory: [...inventory],
      changes: [],
      visibleChanges: [],
      message: reason,
    };
  }

  if (!isItemActionableForUse(item)) {
    const reason = 'Este item não possui efeito de uso direto neste contexto.';
    return {
      used: false,
      blocked: true,
      reason,
      variables: { ...variables },
      inventory: [...inventory],
      changes: [],
      visibleChanges: [],
      message: reason,
    };
  }

  const effectEntries = Object.entries(item.variableEffectsOnUse || {}).filter(
    ([, delta]) => typeof delta === 'number' && !Number.isNaN(delta)
  );
  if (effectEntries.length > 0 && projectVariables && projectVariables.length > 0) {
    const nonZeroEntries = effectEntries.filter(([, delta]) => delta !== 0);
    if (nonZeroEntries.length > 0) {
      const allBlockedByLimits = nonZeroEntries.every(([key, delta]) => {
        const varDef = projectVariables.find((v) => v.key === key);
        if (!varDef) return false;
        const current = variables[key] ?? varDef.initialValue ?? 0;
        if (delta > 0 && typeof varDef.max === 'number' && current >= varDef.max) {
          return true;
        }
        if (delta < 0 && typeof varDef.min === 'number' && current <= varDef.min) {
          return true;
        }
        return false;
      });
      if (allBlockedByLimits) {
        const targetNames = nonZeroEntries
          .map(([key]) => projectVariables.find((v) => v.key === key)?.name || key)
          .join(', ');
        const reason = `Não é possível usar "${item.name}" agora: ${targetNames} já está no limite.`;
        return {
          used: false,
          blocked: true,
          reason,
          variables: { ...variables },
          inventory: [...inventory],
          changes: [],
          visibleChanges: [],
          message: reason,
        };
      }
    }
  }

  const eff = applyVariableEffects(
    variables,
    item.variableEffectsOnUse,
    projectVariables
  );
  const shouldConsume =
    item.consumeOnUse === true || item.lifecycle === 'disposable';
  const nextInv = shouldConsume
    ? inventory.filter((id) => id !== item.id)
    : [...inventory];

  return {
    used: true,
    blocked: false,
    variables: eff.variables,
    inventory: nextInv,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    message: item.useMessage || `Item usado: ${item.name}!`,
  };
}

/**
 * Applies item fusion (crafting) deterministically in any ingredient order (A+B or B+A).
 * Supports individual consumeItemA / consumeItemB flags with backward compatibility for consumeIngredients.
 */
export function applyCombineItems(
  recipes: VNItemRecipe[] | undefined,
  catalog: VNInventoryItem[] | undefined,
  itemAId: string,
  itemBId: string,
  inventory: string[]
): {
  fused: boolean;
  recipe?: VNItemRecipe;
  inventory: string[];
  consumedItems: string[];
  message: string;
} {
  const itemA = (catalog || []).find((i) => i.id === itemAId);
  const itemB = (catalog || []).find((i) => i.id === itemBId);

  const recipe = (recipes || []).find(
    (r) =>
      (r.itemAId === itemAId && r.itemBId === itemBId) ||
      (r.itemAId === itemBId && r.itemBId === itemAId)
  );

  if (!recipe) {
    return {
      fused: false,
      inventory: [...inventory],
      consumedItems: [],
      message: `Não é possível combinar "${itemA?.name || itemAId}" com "${itemB?.name || itemBId}".`,
    };
  }

  const resultItem = (catalog || []).find((i) => i.id === recipe.resultItemId);
  const consumeA = shouldConsumeRecipeIngredient(recipe, 'A');
  const consumeB = shouldConsumeRecipeIngredient(recipe, 'B');
  const consumedSet = new Set<string>();
  if (consumeA) consumedSet.add(recipe.itemAId);
  if (consumeB) consumedSet.add(recipe.itemBId);

  let next = inventory.filter((id) => !consumedSet.has(id));
  if (!next.includes(recipe.resultItemId)) {
    next.push(recipe.resultItemId);
  }

  return {
    fused: true,
    recipe,
    inventory: next,
    consumedItems: Array.from(consumedSet),
    message:
      recipe.message ||
      `✦ Fusão Realizada: ${itemA?.name || itemAId} + ${itemB?.name || itemBId} ➔ ${resultItem?.name || recipe.resultItemId}!`,
  };
}

/**
 * Applies all choice side effects (variables, itemRewards, itemRemovals, consumeRequiredItem) synchronously.
 */
export function applyChoiceEffects(
  choice: VNChoice,
  variables: Record<string, number>,
  inventory: string[],
  projectVariables?: VNVariable[]
): {
  variables: Record<string, number>;
  inventory: string[];
  changes: string[];
  visibleChanges: string[];
  addedItems: string[];
  removedItems: string[];
} {
  const eff = applyVariableEffects(variables, choice.variableEffects, projectVariables);
  let nextInv = [...inventory];
  const addedItems: string[] = [];
  const removedItems: string[] = [];

  const toRemove = new Set<string>(choice.itemRemovals || []);
  if (choice.consumeRequiredItem) {
    collectRequiredItemIds(choice).forEach((id) => toRemove.add(id));
  }

  if (toRemove.size > 0) {
    nextInv = nextInv.filter((id) => {
      if (toRemove.has(id)) {
        removedItems.push(id);
        return false;
      }
      return true;
    });
  }

  if (choice.itemRewards && choice.itemRewards.length > 0) {
    choice.itemRewards.forEach((id) => {
      if (id && !nextInv.includes(id)) {
        nextInv.push(id);
        addedItems.push(id);
      }
    });
  }

  return {
    variables: eff.variables,
    inventory: nextInv,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    addedItems,
    removedItems,
  };
}

/**
 * Evaluates and applies a Point-and-Click hotspot interaction synchronously,
 * including compound conditions, selective item consumption, and deterministic conditional destinations.
 */
export function applyHotspotEffects(
  hotspot: VNHotspot,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[],
  projectVariables?: VNVariable[],
  projectItems?: VNInventoryItem[]
): {
  blocked: boolean;
  reason?: string;
  variables: Record<string, number>;
  inventory: string[];
  triggeredHotspots: string[];
  changes: string[];
  visibleChanges: string[];
  collectedItemId?: string;
  removedItems: string[];
  resolvedTargetSceneId?: string;
  matchedConditionalTarget?: VNConditionalTarget;
} {
  const check = evaluateCompoundConditions(
    hotspot,
    variables,
    inventory,
    triggeredHotspots,
    projectItems
  );
  if (!check.passed) {
    return {
      blocked: true,
      reason: check.reason || 'Ação indisponível no momento.',
      variables: { ...variables },
      inventory: [...inventory],
      triggeredHotspots: [...triggeredHotspots],
      changes: [],
      visibleChanges: [],
      removedItems: [],
    };
  }

  let nextInv = [...inventory];
  const removedItems: string[] = [];
  const toRemove = new Set<string>(hotspot.itemRemovals || []);
  if (hotspot.consumeRequiredItem) {
    collectRequiredItemIds(hotspot).forEach((id) => toRemove.add(id));
  }
  if (toRemove.size > 0) {
    nextInv = nextInv.filter((id) => {
      if (toRemove.has(id)) {
        removedItems.push(id);
        return false;
      }
      return true;
    });
  }

  let collectedItemId: string | undefined;
  if (hotspot.itemRewardId && !nextInv.includes(hotspot.itemRewardId)) {
    nextInv.push(hotspot.itemRewardId);
    collectedItemId = hotspot.itemRewardId;
  }

  const eff = applyVariableEffects(variables, hotspot.variableEffects, projectVariables);
  const nextTriggered = [...triggeredHotspots];
  if (hotspot.consumedOnce && !nextTriggered.includes(hotspot.id)) {
    nextTriggered.push(hotspot.id);
  }

  // Evaluate conditional destinations using updated state (post-effects & post-inventory)
  const target = resolveConditionalTarget(
    hotspot.conditionalTargets,
    hotspot.targetSceneId,
    eff.variables,
    nextInv,
    nextTriggered,
    projectItems
  );

  return {
    blocked: false,
    variables: eff.variables,
    inventory: nextInv,
    triggeredHotspots: nextTriggered,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    collectedItemId,
    removedItems,
    resolvedTargetSceneId: target.targetSceneId,
    matchedConditionalTarget: target.matchedConditionalTarget,
  };
}

/**
 * Returns deterministic CSS lighting overlay values for a lighting preset.
 */
export function getLightingOverlayStyle(
  lighting?: VNLightingPreset,
  customColor?: string,
  customOpacity?: number
): { background: string; opacity: number; mixBlendMode: string } | null {
  if (!lighting || lighting === 'none') {
    if (customColor) {
      return {
        background: customColor,
        opacity: typeof customOpacity === 'number' ? Math.max(0, Math.min(1, customOpacity)) : 0.28,
        mixBlendMode: 'multiply',
      };
    }
    return null;
  }

  const presets: Record<
    Exclude<VNLightingPreset, 'none'>,
    { background: string; opacity: number; mixBlendMode: string }
  > = {
    warm: { background: 'rgba(245, 158, 11, 0.35)', opacity: 0.75, mixBlendMode: 'soft-light' },
    cold: { background: 'rgba(56, 189, 248, 0.32)', opacity: 0.75, mixBlendMode: 'color' },
    dark: { background: 'rgba(2, 6, 23, 0.78)', opacity: 0.72, mixBlendMode: 'multiply' },
    sunset: { background: 'linear-gradient(180deg, rgba(249,115,22,0.38) 0%, rgba(159,18,57,0.42) 100%)', opacity: 0.85, mixBlendMode: 'soft-light' },
    emerald: { background: 'rgba(16, 185, 129, 0.3)', opacity: 0.7, mixBlendMode: 'color' },
    crimson: { background: 'rgba(220, 38, 38, 0.38)', opacity: 0.78, mixBlendMode: 'multiply' },
    noir: { background: 'rgba(15, 23, 42, 0.88)', opacity: 0.9, mixBlendMode: 'saturation' },
  };

  const base = presets[lighting];
  if (!base) return null;
  return {
    background: customColor || base.background,
    opacity: typeof customOpacity === 'number' ? Math.max(0, Math.min(1, customOpacity)) : base.opacity,
    mixBlendMode: base.mixBlendMode,
  };
}

/**
 * Applies a VNFxDirective cleanly to the current VNActiveFxState.
 * Semantics:
 * - resetFx: clears overrides back to scene baseline.
 * - persistence: 'dialogue' (reverted on next line/scene), 'scene' (cleared on scene change), 'global' (survives scene changes).
 * - durationMs: optional expiry timestamp (expiresAt) for temporary atmospheric bursts.
 */
export function resolveFxState(
  currentScene: VNScene | undefined,
  currentFx: VNActiveFxState | undefined,
  directive: VNFxDirective | undefined,
  nowMs: number = Date.now()
): VNActiveFxState | undefined {
  if (!directive) return currentFx;
  if (directive.resetFx) return undefined;

  const base: VNActiveFxState = {
    ...(currentFx || {}),
    layerOverrides: { ...(currentFx?.layerOverrides || {}) },
  };

  if (directive.weatherEffect !== undefined) {
    base.weatherEffect = directive.weatherEffect;
  }
  if (directive.lighting !== undefined) {
    base.lighting = directive.lighting;
  }
  if (directive.lightingColor !== undefined) {
    base.lightingColor = directive.lightingColor;
  }
  if (directive.lightingOpacity !== undefined) {
    base.lightingOpacity = directive.lightingOpacity;
  }
  if (Array.isArray(directive.layerOps)) {
    const overrides = base.layerOverrides || {};
    directive.layerOps.forEach((op) => {
      if (!op || !op.layerId) return;
      const sceneLayer = currentScene?.customLayers?.find((l) => l.id === op.layerId);
      const prev = overrides[op.layerId] || {};
      const currentEnabled = prev.enabled !== undefined ? prev.enabled : sceneLayer?.enabled !== false;
      const currentOpacity = prev.opacity !== undefined ? prev.opacity : sceneLayer?.opacity ?? 1;
      if (op.action === 'show') {
        overrides[op.layerId] = { ...prev, enabled: true };
      } else if (op.action === 'hide') {
        overrides[op.layerId] = { ...prev, enabled: false };
      } else if (op.action === 'toggle') {
        overrides[op.layerId] = { ...prev, enabled: !currentEnabled };
      } else if (op.action === 'set_opacity') {
        overrides[op.layerId] = {
          ...prev,
          opacity: typeof op.opacity === 'number' ? Math.max(0, Math.min(1, op.opacity)) : currentOpacity,
        };
      }
    });
    base.layerOverrides = overrides;
  }

  base.persistence = directive.persistence || 'scene';
  base.expiresAt =
    typeof directive.durationMs === 'number' && directive.durationMs > 0
      ? nowMs + directive.durationMs
      : undefined;

  return base;
}

/**
 * Computes effective FX (weather, lighting, custom layers) for rendering a scene.
 */
export function resolveEffectiveSceneFx(
  scene: VNScene | undefined,
  activeFx: VNActiveFxState | undefined,
  nowMs: number = Date.now()
): {
  weatherEffect: VNWeatherEffect;
  lighting: VNLightingPreset;
  lightingColor?: string;
  lightingOpacity?: number;
  layers: VNStageLayer[];
} {
  const validFx =
    activeFx && (!activeFx.expiresAt || activeFx.expiresAt > nowMs)
      ? activeFx
      : undefined;
  const weatherEffect: VNWeatherEffect =
    validFx?.weatherEffect !== undefined
      ? validFx.weatherEffect
      : scene?.weatherEffect || 'none';
  const lighting: VNLightingPreset =
    validFx?.lighting !== undefined ? validFx.lighting : scene?.lighting || 'none';
  const lightingColor =
    validFx?.lightingColor !== undefined
      ? validFx.lightingColor
      : scene?.lightingColor;
  const lightingOpacity =
    validFx?.lightingOpacity !== undefined
      ? validFx.lightingOpacity
      : scene?.lightingOpacity;
  const layers = (scene?.customLayers || []).map((layer) => {
    const ov = validFx?.layerOverrides?.[layer.id];
    if (!ov) return layer;
    return {
      ...layer,
      enabled: ov.enabled !== undefined ? ov.enabled : layer.enabled,
      opacity: ov.opacity !== undefined ? ov.opacity : layer.opacity,
    };
  });

  return { weatherEffect, lighting, lightingColor, lightingOpacity, layers };
}

/**
 * Resolves PAC scene narrative state (intro vs pending vs completed vs ambient end message)
 * without forcing generic placeholder text when hideGenericPrompts or custom copy is configured.
 */
export function resolvePacSceneStatus(
  scene: VNScene | undefined,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[] = [],
  visitedSceneIds: string[] = [],
  projectItems?: VNInventoryItem[]
): {
  isRevisit: boolean;
  pendingHotspotCount: number;
  allConsumableResolved: boolean;
  activeMessage?: string;
  messageKind: 'intro' | 'pending' | 'confrontation' | 'completed' | 'none';
} {
  if (!scene || scene.mode !== 'point_and_click') {
    return {
      isRevisit: false,
      pendingHotspotCount: 0,
      allConsumableResolved: false,
      messageKind: 'none',
    };
  }
  const isRevisit = visitedSceneIds.includes(scene.id);
  const hotspots = scene.hotspots || [];
  const consumableHotspots = hotspots.filter((h) => h.consumedOnce);
  const pendingHotspots = hotspots.filter((h) => {
    const st = evaluateHotspotState(h, variables, inventory, triggeredHotspots, projectItems);
    return !st.consumed && !st.isLocked;
  });
  const pendingConsumable = consumableHotspots.filter(
    (h) => !triggeredHotspots.includes(h.id)
  );
  const allConsumableResolved =
    consumableHotspots.length > 0 && pendingConsumable.length === 0;
  const pac = scene.pacStates;

  if (allConsumableResolved && pac?.completedMessage) {
    return {
      isRevisit,
      pendingHotspotCount: pendingHotspots.length,
      allConsumableResolved: true,
      activeMessage: pac.completedMessage,
      messageKind: 'completed',
    };
  }

  const hasActiveConfrontation = (scene.dialogues || []).some(
    (d) =>
      d.role === 'confrontation' &&
      shouldDisplayDialogue(d, variables, inventory, triggeredHotspots)
  );
  if (hasActiveConfrontation && pac?.confrontationText) {
    return {
      isRevisit,
      pendingHotspotCount: pendingHotspots.length,
      allConsumableResolved,
      activeMessage: pac.confrontationText,
      messageKind: 'confrontation',
    };
  }

  if (!isRevisit && pac?.introMessage) {
    return {
      isRevisit,
      pendingHotspotCount: pendingHotspots.length,
      allConsumableResolved,
      activeMessage: pac.introMessage,
      messageKind: 'intro',
    };
  }

  if (pendingHotspots.length > 0 && pac?.pendingHint) {
    return {
      isRevisit,
      pendingHotspotCount: pendingHotspots.length,
      allConsumableResolved,
      activeMessage: pac.pendingHint,
      messageKind: 'pending',
    };
  }

  if (pac?.hideGenericPrompts) {
    return {
      isRevisit,
      pendingHotspotCount: pendingHotspots.length,
      allConsumableResolved,
      messageKind: 'none',
    };
  }

  return {
    isRevisit,
    pendingHotspotCount: pendingHotspots.length,
    allConsumableResolved,
    activeMessage: 'Modo Point & Click: Clique nos pontos interativos do cenário.',
    messageKind: 'pending',
  };
}

const VALID_EXPRESSIONS = new Set([
  'neutral',
  'happy',
  'serious',
  'shocked',
  'sad',
  'blush',
]);

/**
 * Serializes a list of VNDialogues into clean, Ren'Py-like Quick Script text.
 * Format: Speaker (expression) [sfx: chime | cam: shake | bg: library]: Dialogue text
 */
export function serializeToQuickScript(dialogues: VNDialogue[]): string {
  return dialogues
    .map((d) => {
      const exprPart =
        d.expression && d.expression !== 'neutral' ? ` (${d.expression})` : '';
      const metaParts: string[] = [];
      if (d.sfx && d.sfx !== 'none') metaParts.push(`sfx: ${d.sfx}`);
      if (d.cameraEffect && d.cameraEffect !== 'none')
        metaParts.push(`cam: ${d.cameraEffect}`);
      if (d.characterAction && d.characterAction !== 'none')
        metaParts.push(`acao: ${d.characterAction}`);
      if (d.backgroundOverride) metaParts.push(`bg: ${d.backgroundOverride}`);
      if (d.bgmOverride) metaParts.push(`bgm: ${d.bgmOverride}`);
      const metaStr = metaParts.length > 0 ? ` [${metaParts.join(' | ')}]` : '';
      const cleanText = (d.text || '').replace(/\n/g, ' ');
      return `${d.speaker || 'Narrador'}${exprPart}${metaStr}: ${cleanText}`;
    })
    .join('\n\n');
}

/**
 * Parses Ren'Py-like Quick Script text back into VNDialogue[], preserving existing IDs and metadata where matched.
 */
export function parseQuickScript(
  scriptText: string,
  existingDialogues: VNDialogue[],
  project?: VNProject
): VNDialogue[] {
  const lines = scriptText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  if (lines.length === 0) return existingDialogues;

  return lines.map((rawLine, idx) => {
    const prev = existingDialogues[idx];
    // Match: Speaker (expr)? [meta]?: text  OR plain narration line
    const match = rawLine.match(
      /^([^:[\]()]+?)(?:\s*\(([^)]+)\))?(?:\s*\[([^\]]+)\])?\s*:\s*(.+)$/
    );

    let speaker = 'Narrador';
    let expression: VNDialogue['expression'] = 'neutral';
    let text = rawLine;
    let sfx: VNDialogue['sfx'] = prev?.sfx || 'none';
    let cameraEffect: VNDialogue['cameraEffect'] = prev?.cameraEffect || 'none';
    let characterAction: VNDialogue['characterAction'] = prev?.characterAction;
    let backgroundOverride: string | undefined = prev?.backgroundOverride;
    let bgmOverride: string | undefined = prev?.bgmOverride;

    if (match) {
      speaker = match[1].trim() || 'Narrador';
      const rawExpr = match[2]?.trim().toLowerCase();
      if (rawExpr && VALID_EXPRESSIONS.has(rawExpr)) {
        expression = rawExpr as VNDialogue['expression'];
      }
      const rawMeta = match[3];
      if (rawMeta) {
        sfx = 'none';
        cameraEffect = 'none';
        characterAction = undefined;
        backgroundOverride = undefined;
        bgmOverride = undefined;
        rawMeta.split('|').forEach((token) => {
          const [kRaw, ...vParts] = token.split(':');
          if (!kRaw || vParts.length === 0) return;
          const k = kRaw.trim().toLowerCase();
          const v = vParts.join(':').trim();
          if (k === 'sfx') sfx = v as VNDialogue['sfx'];
          else if (k === 'cam' || k === 'camera')
            cameraEffect = v as VNDialogue['cameraEffect'];
          else if (k === 'acao' || k === 'action')
            characterAction = v as VNDialogue['characterAction'];
          else if (k === 'bg') backgroundOverride = v;
          else if (k === 'bgm') bgmOverride = v;
        });
      }
      text = match[4].trim();
    } else {
      // Remove surrounding quotes if user wrote pure narration in quotes
      text = rawLine.replace(/^["']|["']$/g, '');
    }

    // Try matching characterId / image from existing line or preset characters or other scenes
    let characterId = prev?.speaker === speaker ? prev?.characterId : undefined;
    let characterImage = prev?.speaker === speaker ? prev?.characterImage : undefined;

    if (!characterId) {
      const spLower = speaker.toLowerCase();
      const preset = PRESET_CHARACTERS.find(
        (p) =>
          p.name.toLowerCase().includes(spLower) ||
          spLower.includes(p.id.toLowerCase()) ||
          (spLower.includes('arthur') && p.id === 'detective')
      );
      if (preset) {
        characterId = preset.id;
        characterImage = preset.avatar;
      } else if (project) {
        // Check if speaker already has a characterId in another scene
        for (const s of project.scenes) {
          const foundChar = s.charactersOnStage?.find(
            (c) => c.name.toLowerCase() === spLower
          );
          if (foundChar) {
            characterId = foundChar.characterId;
            characterImage = foundChar.characterImage;
            break;
          }
        }
      }
    }

    return {
      ...(prev || {}),
      id: prev?.id || `dial_qs_${Date.now()}_${idx}`,
      speaker,
      text,
      expression,
      position: prev?.position || 'center',
      characterId,
      characterImage,
      sfx,
      cameraEffect,
      characterAction,
      backgroundOverride,
      bgmOverride,
    };
  });
}
