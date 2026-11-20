/**
 * VN Studio - Narrative Runtime Utilities
 * Variable interpolation ({var}), multi-condition evaluation, and bidirectional Ren'Py-like Quick Script parser.
 */

import {
  VNChoice,
  VNDialogue,
  VNProject,
  VNVariable,
  VNVariableCondition,
} from '../types/vn';
import { PRESET_CHARACTERS } from './fallbackRegistry';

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
  inventory: string[]
): {
  isLocked: boolean;
  reason?: string;
} {
  // Check item requirement
  if (choice.requiredItemId && !inventory.includes(choice.requiredItemId)) {
    return {
      isLocked: true,
      reason: choice.requiredItemFailedMessage || `Requer item: ${choice.requiredItemId}`,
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
