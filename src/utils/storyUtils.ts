/**
 * VN Studio - Narrative Runtime Utilities
 * Variable interpolation ({var}), multi-condition evaluation, and bidirectional Ren'Py-like Quick Script parser.
 */

import {
  VNChoice,
  VNDialogue,
  VNEnding,
  VNHotspot,
  VNInventoryItem,
  VNItemRecipe,
  VNProject,
  VNScene,
  VNVariable,
  VNVariableCondition,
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
 * Evaluates both legacy `condition` and multi-rule `conditions` + `requiredItemId` on a VNChoice.
 */
export function evaluateChoiceLock(
  choice: VNChoice,
  variables: Record<string, number>,
  inventory: string[],
  projectItems?: VNInventoryItem[]
): {
  isLocked: boolean;
  reason?: string;
} {
  // Check item requirement
  if (choice.requiredItemId && !inventory.includes(choice.requiredItemId)) {
    const itemName =
      projectItems?.find((i) => i.id === choice.requiredItemId)?.name ||
      choice.requiredItemId;
    return {
      isLocked: true,
      reason: choice.requiredItemFailedMessage || `Requer item: ${itemName}`,
    };
  }

  // Gather all variable conditions (legacy single + multi-conditions array)
  const allConditions: VNVariableCondition[] = [];
  if (choice.condition && choice.condition.variableKey) {
    allConditions.push(choice.condition);
  }
  if (Array.isArray(choice.conditions)) {
    choice.conditions.forEach((c) => {
      if (c && c.variableKey) allConditions.push(c);
    });
  }

  if (allConditions.length === 0) {
    return { isLocked: false };
  }

  const logic = choice.conditionLogic || 'all';
  const passed =
    logic === 'any'
      ? allConditions.some((c) => evaluateVariableCondition(c, variables))
      : allConditions.every((c) => evaluateVariableCondition(c, variables));

  if (!passed) {
    const summary = allConditions
      .map((c) => `${c.variableKey} ${c.operator} ${c.value}`)
      .join(logic === 'any' ? ' OU ' : ' E ');
    return {
      isLocked: true,
      reason: choice.conditionFailedMessage || `Requer: ${summary}`,
    };
  }

  return { isLocked: false };
}

/**
 * Evaluates all choices in a scene, applying default hiding for locked choices
 * unless choice.showWhenLocked === true is explicitly opted in.
 */
export function evaluateSceneChoices(
  choices: VNChoice[] | undefined,
  variables: Record<string, number>,
  inventory: string[],
  projectItems?: VNInventoryItem[]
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
    const lock = evaluateChoiceLock(choice, variables, inventory, projectItems);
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
  projectItems?: VNInventoryItem[]
): boolean {
  return evaluateSceneChoices(choices, variables, inventory, projectItems).allLocked;
}

/**
 * Checks whether a conditional VNDialogue should be displayed or skipped.
 */
export function shouldDisplayDialogue(
  dialogue: VNDialogue,
  variables: Record<string, number>,
  inventory: string[]
): boolean {
  if (dialogue.requiredItemId && !inventory.includes(dialogue.requiredItemId)) {
    return false;
  }
  if (dialogue.condition && !evaluateVariableCondition(dialogue.condition, variables)) {
    return false;
  }
  return true;
}

/**
 * Finds the next displayable dialogue index at or after `startIdx`.
 * Returns -1 when no displayable line remains.
 */
export function findNextDisplayableDialogueIndex(
  scene: VNScene | undefined,
  startIdx: number,
  variables: Record<string, number>,
  inventory: string[]
): number {
  if (!scene || !scene.dialogues || scene.dialogues.length === 0) return -1;
  for (let i = Math.max(0, startIdx); i < scene.dialogues.length; i++) {
    if (shouldDisplayDialogue(scene.dialogues[i], variables, inventory)) {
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
 * Applies using a usable inventory item deterministically.
 */
export function applyUseItem(
  item: VNInventoryItem,
  variables: Record<string, number>,
  inventory: string[],
  projectVariables?: VNVariable[]
): {
  variables: Record<string, number>;
  inventory: string[];
  changes: string[];
  visibleChanges: string[];
  message: string;
} {
  const eff = applyVariableEffects(
    variables,
    item.variableEffectsOnUse,
    projectVariables
  );
  const nextInv = item.consumeOnUse
    ? inventory.filter((id) => id !== item.id)
    : [...inventory];

  return {
    variables: eff.variables,
    inventory: nextInv,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    message: item.useMessage || `Você utilizou ${item.name}!`,
  };
}

/**
 * Applies item fusion (crafting) deterministically.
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
      message: `Não é possível combinar "${itemA?.name || itemAId}" com "${itemB?.name || itemBId}".`,
    };
  }

  const resultItem = (catalog || []).find((i) => i.id === recipe.resultItemId);
  let next = [...inventory];
  if (recipe.consumeIngredients !== false) {
    next = next.filter((id) => id !== itemAId && id !== itemBId);
  }
  if (!next.includes(recipe.resultItemId)) {
    next.push(recipe.resultItemId);
  }

  return {
    fused: true,
    recipe,
    inventory: next,
    message:
      recipe.message ||
      `✦ Fusão Realizada: ${itemA?.name || itemAId} + ${itemB?.name || itemBId} ➔ ${resultItem?.name || recipe.resultItemId}!`,
  };
}

/**
 * Applies all choice side effects (variables, itemRewards, itemRemovals) synchronously.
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
} {
  const eff = applyVariableEffects(variables, choice.variableEffects, projectVariables);
  let nextInv = [...inventory];
  const addedItems: string[] = [];

  if (choice.itemRewards && choice.itemRewards.length > 0) {
    choice.itemRewards.forEach((id) => {
      if (id && !nextInv.includes(id)) {
        nextInv.push(id);
        addedItems.push(id);
      }
    });
  }

  if (choice.itemRemovals && choice.itemRemovals.length > 0) {
    nextInv = nextInv.filter((id) => !choice.itemRemovals!.includes(id));
  }

  return {
    variables: eff.variables,
    inventory: nextInv,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    addedItems,
  };
}

/**
 * Evaluates and applies a Point-and-Click hotspot interaction synchronously.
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
} {
  if (hotspot.requiredItemId && !inventory.includes(hotspot.requiredItemId)) {
    const reqItem = (projectItems || []).find((i) => i.id === hotspot.requiredItemId);
    return {
      blocked: true,
      reason:
        hotspot.requiredItemFailedMessage ||
        `Trancado! Requer: ${reqItem?.name || 'Item Especial'}`,
      variables: { ...variables },
      inventory: [...inventory],
      triggeredHotspots: [...triggeredHotspots],
      changes: [],
      visibleChanges: [],
    };
  }

  let collectedItemId: string | undefined;
  const nextInv = [...inventory];
  if (hotspot.itemRewardId && !nextInv.includes(hotspot.itemRewardId)) {
    nextInv.push(hotspot.itemRewardId);
    collectedItemId = hotspot.itemRewardId;
  }

  const eff = applyVariableEffects(variables, hotspot.variableEffects, projectVariables);
  const nextTriggered = [...triggeredHotspots];
  if (hotspot.consumedOnce && !nextTriggered.includes(hotspot.id)) {
    nextTriggered.push(hotspot.id);
  }

  return {
    blocked: false,
    variables: eff.variables,
    inventory: nextInv,
    triggeredHotspots: nextTriggered,
    changes: eff.changes,
    visibleChanges: eff.visibleChanges,
    collectedItemId,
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
