/**
 * VN Studio - Deterministic Strict Project Validator
 * Audits manual and imported projects WITHOUT silently repairing narrative logic errors.
 * Classifies findings into `error`, `warning`, and `info` with direct editor locate targets.
 */

import {
  ComparisonOperator,
  CURRENT_SCHEMA_VERSION,
  EditorLocateTarget,
  ENGINE_VERSION,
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
import { VNAssetLibrary } from '../types/assets';
import { migrateVNProject } from './schemaMigration';
import { scanProjectAssetUsages } from './assetManager';
import { generateProjectJsonSchema } from './storySdk';

export type ValidatorSeverity = 'error' | 'warning' | 'info';

export type ValidatorCategory =
  | 'schema'
  | 'reference'
  | 'flow'
  | 'logic'
  | 'ending'
  | 'asset';

export interface ValidatorIssue {
  id: string;
  severity: ValidatorSeverity;
  code: string;
  category: ValidatorCategory;
  message: string;
  suggestion?: string;
  elementId?: string;
  target?: EditorLocateTarget;
}

export interface StrictValidationReport {
  valid: boolean; // true only when summary.errors === 0
  engineVersion: string;
  schemaVersion: number;
  detectedSchemaVersion: number;
  migrationsNeeded: string[];
  generatedAt: string;
  summary: {
    errors: number;
    warnings: number;
    info: number;
    totalIssues: number;
  };
  metrics: {
    totalScenes: number;
    reachableScenes: number;
    totalDialogues: number;
    totalChoices: number;
    totalHotspots: number;
    totalVariables: number;
    totalItems: number;
    totalEndings: number;
    trapLoops: number;
    exitableCycles: number;
  };
  issues: ValidatorIssue[];
}

export interface JsonSchemaIssue {
  path: string;
  keyword: string;
  message: string;
}

function resolveSchemaNode(
  schema: Record<string, unknown>,
  rootSchema: Record<string, unknown>
): Record<string, unknown> {
  if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/$defs/')) {
    const defName = schema.$ref.slice('#/$defs/'.length);
    const defs = rootSchema.$defs as Record<string, Record<string, unknown>> | undefined;
    if (defs && defs[defName]) {
      return defs[defName];
    }
  }
  return schema;
}

/**
 * Deterministic JSON Schema Draft 2020-12 validator (offline, zero-dependency).
 * Validates $ref, type, required, properties, additionalProperties, enum, pattern, minLength, minItems, items, minimum, maximum.
 */
export function validateAgainstJsonSchema2020_12(
  data: unknown,
  rootSchema: Record<string, unknown> = generateProjectJsonSchema(),
  maxIssues = 60
): JsonSchemaIssue[] {
  const issues: JsonSchemaIssue[] = [];

  const pushSchemaErr = (path: string, keyword: string, message: string) => {
    if (issues.length < maxIssues) {
      issues.push({ path, keyword, message });
    }
  };

  const checkNode = (val: unknown, rawSchema: Record<string, unknown>, path: string) => {
    if (issues.length >= maxIssues) return;
    const schema = resolveSchemaNode(rawSchema, rootSchema);

    if (typeof schema.type === 'string') {
      const t = schema.type;
      if (t === 'object') {
        if (!val || typeof val !== 'object' || Array.isArray(val)) {
          pushSchemaErr(path, 'type', `${path}: esperado objeto, recebido ${Array.isArray(val) ? 'array' : typeof val}.`);
          return;
        }
      } else if (t === 'array') {
        if (!Array.isArray(val)) {
          pushSchemaErr(path, 'type', `${path}: esperado array, recebido ${val === null ? 'null' : typeof val}.`);
          return;
        }
      } else if (t === 'string') {
        if (typeof val !== 'string') {
          pushSchemaErr(path, 'type', `${path}: esperado string, recebido ${typeof val}.`);
          return;
        }
      } else if (t === 'number') {
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          pushSchemaErr(path, 'type', `${path}: esperado number finito.`);
          return;
        }
      } else if (t === 'integer') {
        if (typeof val !== 'number' || !Number.isInteger(val)) {
          pushSchemaErr(path, 'type', `${path}: esperado integer.`);
          return;
        }
      } else if (t === 'boolean') {
        if (typeof val !== 'boolean') {
          pushSchemaErr(path, 'type', `${path}: esperado boolean.`);
          return;
        }
      }
    }

    if (Array.isArray(schema.enum)) {
      if (!schema.enum.includes(val)) {
        pushSchemaErr(
          path,
          'enum',
          `${path}: valor "${String(val)}" fora do enum permitido (${schema.enum.join(', ')}).`
        );
      }
    }

    if (typeof val === 'string') {
      if (typeof schema.minLength === 'number' && val.length < schema.minLength) {
        pushSchemaErr(path, 'minLength', `${path}: texto deve ter no mínimo ${schema.minLength} caractere(s).`);
      }
      if (typeof schema.pattern === 'string') {
        try {
          const re = new RegExp(schema.pattern);
          if (!re.test(val)) {
            pushSchemaErr(path, 'pattern', `${path}: valor "${val}" não corresponde ao padrão "${schema.pattern}".`);
          }
        } catch {
          // ignore malformed regex in custom schemas
        }
      }
    }

    if (typeof val === 'number') {
      if (typeof schema.minimum === 'number' && val < schema.minimum) {
        pushSchemaErr(path, 'minimum', `${path}: valor ${val} é menor que o mínimo ${schema.minimum}.`);
      }
      if (typeof schema.maximum === 'number' && val > schema.maximum) {
        pushSchemaErr(path, 'maximum', `${path}: valor ${val} excede o máximo ${schema.maximum}.`);
      }
    }

    if (Array.isArray(val)) {
      if (typeof schema.minItems === 'number' && val.length < schema.minItems) {
        pushSchemaErr(path, 'minItems', `${path}: array deve possuir ao menos ${schema.minItems} item(ns).`);
      }
      if (schema.items && typeof schema.items === 'object' && !Array.isArray(schema.items)) {
        const itemSchema = schema.items as Record<string, unknown>;
        val.forEach((entry, idx) => {
          checkNode(entry, itemSchema, `${path}[${idx}]`);
        });
      }
    }

    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      const props = (schema.properties as Record<string, Record<string, unknown>> | undefined) || {};

      if (Array.isArray(schema.required)) {
        for (const reqKey of schema.required) {
          if (typeof reqKey === 'string' && obj[reqKey] === undefined) {
            pushSchemaErr(
              `${path}.${reqKey}`,
              'required',
              `${path}: propriedade obrigatória "${reqKey}" ausente.`
            );
          }
        }
      }

      for (const [k, propVal] of Object.entries(obj)) {
        if (propVal === undefined) continue;
        if (k in props) {
          checkNode(propVal, props[k], `${path}.${k}`);
        } else if (schema.additionalProperties === false) {
          pushSchemaErr(
            `${path}.${k}`,
            'additionalProperties',
            `${path}: propriedade desconhecida "${k}" não permitida pelo schema.`
          );
        } else if (
          schema.additionalProperties &&
          typeof schema.additionalProperties === 'object' &&
          !Array.isArray(schema.additionalProperties)
        ) {
          checkNode(
            propVal,
            schema.additionalProperties as Record<string, unknown>,
            `${path}.${k}`
          );
        }
      }
    }
  };

  checkNode(data, rootSchema, '$');
  return issues;
}

const VALID_OPERATORS = new Set<ComparisonOperator>(['>=', '<=', '==', '!=', '>', '<']);
const VALID_SCENE_MODES = new Set(['novel', 'point_and_click']);
const VALID_DIALOGUE_MODES = new Set(['adv', 'nvl']);
const VALID_TRANSITIONS = new Set(['none', 'fade', 'dissolve', 'slide-left', 'slide-right', 'zoom']);
const VALID_WEATHER = new Set(['none', 'rain', 'snow', 'fog', 'embers', 'vignette']);
const VALID_ENDING_TYPES = new Set(['good', 'bad', 'true', 'neutral', 'secret']);
const VALID_LIGHTING = new Set(['none', 'warm', 'cold', 'dark', 'sunset', 'emerald', 'crimson', 'noir']);
const VALID_HOTSPOT_ACTIONS = new Set([
  'collect_item',
  'change_scene',
  'inspect_dialogue',
  'modify_variables',
  'custom_trigger',
]);

/**
 * Checks whether an interval of numbers satisfies two conditions simultaneously (for contradictory AND detection).
 */
function areConditionsContradictory(conds: VNVariableCondition[]): string | null {
  const byVar = new Map<string, VNVariableCondition[]>();
  conds.forEach((c) => {
    if (!c?.variableKey) return;
    const list = byVar.get(c.variableKey) || [];
    list.push(c);
    byVar.set(c.variableKey, list);
  });

  for (const [varKey, list] of byVar.entries()) {
    let lowerBound = -Infinity;
    let lowerInclusive = true;
    let upperBound = Infinity;
    let upperInclusive = true;
    const exactValues = new Set<number>();
    const forbiddenValues = new Set<number>();

    for (const c of list) {
      if (typeof c.value !== 'number' || Number.isNaN(c.value)) continue;
      if (c.operator === '>=') {
        if (c.value > lowerBound) {
          lowerBound = c.value;
          lowerInclusive = true;
        }
      } else if (c.operator === '>') {
        if (c.value > lowerBound || (c.value === lowerBound && lowerInclusive)) {
          lowerBound = c.value;
          lowerInclusive = false;
        }
      } else if (c.operator === '<=') {
        if (c.value < upperBound) {
          upperBound = c.value;
          upperInclusive = true;
        }
      } else if (c.operator === '<') {
        if (c.value < upperBound || (c.value === upperBound && upperInclusive)) {
          upperBound = c.value;
          upperInclusive = false;
        }
      } else if (c.operator === '==') {
        exactValues.add(c.value);
      } else if (c.operator === '!=') {
        forbiddenValues.add(c.value);
      }
    }

    if (lowerBound > upperBound || (lowerBound === upperBound && (!lowerInclusive || !upperInclusive))) {
      return `Condições contraditórias para "${varKey}" (${lowerBound} vs ${upperBound}).`;
    }
    if (exactValues.size > 1) {
      return `Condições exigem múltiplos valores distintos simultaneamente para "${varKey}".`;
    }
    if (exactValues.size === 1) {
      const exact = Array.from(exactValues)[0];
      if (
        exact < lowerBound ||
        (exact === lowerBound && !lowerInclusive) ||
        exact > upperBound ||
        (exact === upperBound && !upperInclusive) ||
        forbiddenValues.has(exact)
      ) {
        return `Condição exata "${varKey} == ${exact}" é impossível em conjunto com as demais regras.`;
      }
    }
  }
  return null;
}

/**
 * Strongly Connected Components (Tarjan) to separate unintentional trap loops from hub cycles.
 */
function findSceneCycles(
  sceneIds: string[],
  adj: Map<string, string[]>,
  endingCapableScenes: Set<string>
): { trapLoops: string[][]; exitableCycles: string[][] } {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      let w = '';
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      sccs.push(scc);
    }
  };

  for (const id of sceneIds) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  // Determine which scenes can eventually reach an ending scene
  const canReachEnding = new Set<string>(endingCapableScenes);
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of sceneIds) {
      if (canReachEnding.has(id)) continue;
      const neighbors = adj.get(id) || [];
      if (neighbors.some((n) => canReachEnding.has(n))) {
        canReachEnding.add(id);
        changed = true;
      }
    }
  }

  const trapLoops: string[][] = [];
  const exitableCycles: string[][] = [];

  for (const scc of sccs) {
    const isSelfLoop =
      scc.length === 1 && (adj.get(scc[0]) || []).includes(scc[0]);
    if (scc.length > 1 || isSelfLoop) {
      // Check if ANY node in this cycle can escape to an ending-capable state outside or inside
      const sccSet = new Set(scc);
      const hasEndingInside = scc.some((id) => endingCapableScenes.has(id));
      const hasEscapeToEnding = scc.some((id) =>
        (adj.get(id) || []).some((n) => !sccSet.has(n) && canReachEnding.has(n))
      );

      if (!hasEndingInside && !hasEscapeToEnding) {
        trapLoops.push(scc);
      } else {
        exitableCycles.push(scc);
      }
    }
  }

  return { trapLoops, exitableCycles };
}

/**
 * Strictly validates a VNProject (or raw JSON parsed value) WITHOUT silently fixing narrative errors.
 */
export function validateProjectStrict(
  rawInput: unknown,
  options?: { assetLibrary?: VNAssetLibrary }
): StrictValidationReport {
  const issues: ValidatorIssue[] = [];
  let issueCounter = 0;

  const pushIssue = (
    severity: ValidatorSeverity,
    code: string,
    category: ValidatorCategory,
    message: string,
    extra?: {
      suggestion?: string;
      elementId?: string;
      target?: EditorLocateTarget;
    }
  ) => {
    issueCounter++;
    issues.push({
      id: `val_${issueCounter}_${code}`,
      severity,
      code,
      category,
      message,
      suggestion: extra?.suggestion,
      elementId: extra?.elementId,
      target: extra?.target,
    });
  };

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    pushIssue(
      'error',
      'ROOT_NOT_OBJECT',
      'schema',
      'A raiz do projeto JSON deve ser um objeto válido.',
      { suggestion: 'Exporte um modelo base pelo Story SDK (project.template.json).' }
    );
    return {
      valid: false,
      engineVersion: ENGINE_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      detectedSchemaVersion: 0,
      migrationsNeeded: [],
      generatedAt: new Date().toISOString(),
      summary: { errors: 1, warnings: 0, info: 0, totalIssues: 1 },
      metrics: {
        totalScenes: 0,
        reachableScenes: 0,
        totalDialogues: 0,
        totalChoices: 0,
        totalHotspots: 0,
        totalVariables: 0,
        totalItems: 0,
        totalEndings: 0,
        trapLoops: 0,
        exitableCycles: 0,
      },
      issues,
    };
  }

  const rawObj = rawInput as Record<string, unknown>;

  // 0. JSON Schema Draft 2020-12 structural verification (nested records, enums, additionalProperties)
  const schemaViolations = validateAgainstJsonSchema2020_12(rawObj);
  schemaViolations.forEach((sv) => {
    pushIssue('error', 'JSON_SCHEMA_VIOLATION', 'schema', sv.message, {
      elementId: sv.path,
      suggestion: `Corrija a estrutura em ${sv.path} conforme o project.schema.json (Draft 2020-12).`,
      target: { tab: 'JSON_AI' },
    });
  });

  if (rawObj.schemaVersion !== undefined) {
    if (typeof rawObj.schemaVersion !== 'number' || !Number.isInteger(rawObj.schemaVersion) || rawObj.schemaVersion < 1) {
      pushIssue('error', 'INVALID_SCHEMA_VERSION', 'schema', `schemaVersion inválido: "${String(rawObj.schemaVersion)}".`, {
        target: { tab: 'JSON_AI' },
      });
    } else if (rawObj.schemaVersion > CURRENT_SCHEMA_VERSION) {
      pushIssue(
        'warning',
        'FUTURE_SCHEMA_VERSION',
        'schema',
        `Projeto declara schemaVersion v${rawObj.schemaVersion}, superior à versão suportada (v${CURRENT_SCHEMA_VERSION}).`,
        { target: { tab: 'JSON_AI' } }
      );
    }
  }

  const migrationCheck = migrateVNProject(rawObj);
  if (migrationCheck.fromVersion < CURRENT_SCHEMA_VERSION) {
    pushIssue(
      'info',
      'LEGACY_SCHEMA_VERSION',
      'schema',
      `Projeto utiliza schema v${migrationCheck.fromVersion} (atual da engine: v${CURRENT_SCHEMA_VERSION}).`,
      {
        suggestion:
          'Salve o projeto ou execute a migração ao importar para atualizar para schemaVersion = 2.',
        target: { tab: 'JSON_AI' },
      }
    );
  }

  // 1. Required root fields & primitive types
  if (typeof rawObj.id !== 'string' || !rawObj.id.trim()) {
    pushIssue('error', 'MISSING_PROJECT_ID', 'schema', 'Campo obrigatório "id" do projeto ausente ou vazio.');
  }
  if (typeof rawObj.title !== 'string' || !rawObj.title.trim()) {
    pushIssue('error', 'MISSING_PROJECT_TITLE', 'schema', 'Campo obrigatório "title" do projeto ausente ou vazio.', {
      target: { tab: 'TITLE_SCREEN' },
    });
  }
  if (typeof rawObj.initialSceneId !== 'string' || !rawObj.initialSceneId.trim()) {
    pushIssue('error', 'MISSING_INITIAL_SCENE_ID', 'schema', 'Campo obrigatório "initialSceneId" ausente ou vazio.', {
      target: { tab: 'CANVAS' },
    });
  }
  if (!Array.isArray(rawObj.scenes)) {
    pushIssue('error', 'INVALID_SCENES_ARRAY', 'schema', 'Campo obrigatório "scenes" deve ser um array.');
  }
  if (!Array.isArray(rawObj.endings)) {
    pushIssue('error', 'INVALID_ENDINGS_ARRAY', 'schema', 'Campo obrigatório "endings" deve ser um array.');
  }
  if (!Array.isArray(rawObj.variables)) {
    pushIssue('warning', 'INVALID_VARIABLES_ARRAY', 'schema', 'Campo "variables" ausente ou não é um array.', {
      target: { tab: 'VARIABLES' },
    });
  }
  if (!rawObj.titleScreen || typeof rawObj.titleScreen !== 'object') {
    pushIssue('warning', 'MISSING_TITLE_SCREEN', 'schema', 'Objeto "titleScreen" ausente.', {
      target: { tab: 'TITLE_SCREEN' },
    });
  }

  const scenes: VNScene[] = Array.isArray(rawObj.scenes) ? (rawObj.scenes as VNScene[]) : [];
  const variables: VNVariable[] = Array.isArray(rawObj.variables) ? (rawObj.variables as VNVariable[]) : [];
  const items: VNInventoryItem[] = Array.isArray(rawObj.items) ? (rawObj.items as VNInventoryItem[]) : [];
  const recipes: VNItemRecipe[] = Array.isArray(rawObj.itemRecipes) ? (rawObj.itemRecipes as VNItemRecipe[]) : [];
  const endings: VNEnding[] = Array.isArray(rawObj.endings) ? (rawObj.endings as VNEnding[]) : [];

  // 2. Duplicate IDs & Schema details
  const sceneMap = new Map<string, VNScene>();
  const duplicateSceneIds = new Set<string>();
  scenes.forEach((sc, idx) => {
    if (!sc || typeof sc !== 'object') {
      pushIssue('error', 'INVALID_SCENE_ITEM', 'schema', `Elemento scenes[${idx}] não é um objeto válido.`);
      return;
    }
    if (typeof sc.id !== 'string' || !sc.id.trim()) {
      pushIssue('error', 'MISSING_SCENE_ID', 'schema', `Cena na posição ${idx + 1} está sem "id" válido.`);
      return;
    }
    if (sceneMap.has(sc.id)) {
      duplicateSceneIds.add(sc.id);
      pushIssue(
        'error',
        'DUPLICATE_SCENE_ID',
        'schema',
        `ID de cena duplicado: "${sc.id}". Cada cena precisa de um ID único.`,
        {
          elementId: sc.id,
          suggestion: 'Renomeie o ID duplicado no Roteiro ou JSON.',
          target: { tab: 'SCRIPT', sceneId: sc.id },
        }
      );
    } else {
      sceneMap.set(sc.id, sc);
    }
    if (sc.mode && !VALID_SCENE_MODES.has(sc.mode)) {
      pushIssue('error', 'INVALID_SCENE_MODE', 'schema', `Cena "${sc.id}" possui mode inválido ("${sc.mode}").`, {
        elementId: sc.id,
        target: { tab: 'SCRIPT', sceneId: sc.id },
      });
    }
    if (sc.dialogueMode && !VALID_DIALOGUE_MODES.has(sc.dialogueMode)) {
      pushIssue(
        'error',
        'INVALID_DIALOGUE_MODE',
        'schema',
        `Cena "${sc.id}" possui dialogueMode inválido ("${sc.dialogueMode}").`,
        { elementId: sc.id, target: { tab: 'SCRIPT', sceneId: sc.id } }
      );
    }
    if (sc.transition && !VALID_TRANSITIONS.has(sc.transition)) {
      pushIssue(
        'warning',
        'INVALID_TRANSITION',
        'schema',
        `Cena "${sc.id}" usa transição desconhecida ("${sc.transition}").`,
        { elementId: sc.id, target: { tab: 'SCRIPT', sceneId: sc.id } }
      );
    }
    if (sc.weatherEffect && !VALID_WEATHER.has(sc.weatherEffect)) {
      pushIssue(
        'warning',
        'INVALID_WEATHER',
        'schema',
        `Cena "${sc.id}" usa efeito climático desconhecido ("${sc.weatherEffect}").`,
        { elementId: sc.id, target: { tab: 'SCRIPT', sceneId: sc.id } }
      );
    }
  });

  // Variables validation
  const varByKey = new Map<string, VNVariable>();
  const varIds = new Set<string>();
  variables.forEach((v, idx) => {
    if (!v || typeof v !== 'object') return;
    if (!v.id || typeof v.id !== 'string') {
      pushIssue('error', 'MISSING_VARIABLE_ID', 'schema', `Variável #${idx + 1} sem "id".`, {
        target: { tab: 'VARIABLES', variableKey: v.key },
      });
    } else if (varIds.has(v.id)) {
      pushIssue('error', 'DUPLICATE_VARIABLE_ID', 'schema', `ID de variável duplicado: "${v.id}".`, {
        elementId: v.id,
        target: { tab: 'VARIABLES', variableKey: v.key },
      });
    } else {
      varIds.add(v.id);
    }

    if (!v.key || typeof v.key !== 'string') {
      pushIssue('error', 'MISSING_VARIABLE_KEY', 'schema', `Variável "${v.name || idx + 1}" está sem "key".`, {
        target: { tab: 'VARIABLES' },
      });
    } else if (varByKey.has(v.key)) {
      pushIssue('error', 'DUPLICATE_VARIABLE_KEY', 'schema', `Chave de variável duplicada: "${v.key}".`, {
        elementId: v.key,
        target: { tab: 'VARIABLES', variableKey: v.key },
      });
    } else {
      varByKey.set(v.key, v);
    }

    if (typeof v.initialValue !== 'number' || Number.isNaN(v.initialValue)) {
      pushIssue(
        'error',
        'INVALID_VARIABLE_INITIAL_VALUE',
        'schema',
        `Variável "${v.key || v.name}" possui initialValue não numérico.`,
        { elementId: v.key, target: { tab: 'VARIABLES', variableKey: v.key } }
      );
    }
    if (typeof v.min === 'number' && typeof v.max === 'number' && v.min > v.max) {
      pushIssue(
        'error',
        'INVALID_VARIABLE_BOUNDS',
        'logic',
        `Variável "${v.key}" possui mínimo (${v.min}) maior que máximo (${v.max}).`,
        { elementId: v.key, target: { tab: 'VARIABLES', variableKey: v.key } }
      );
    } else if (
      typeof v.initialValue === 'number' &&
      ((typeof v.min === 'number' && v.initialValue < v.min) ||
        (typeof v.max === 'number' && v.initialValue > v.max))
    ) {
      pushIssue(
        'warning',
        'VARIABLE_INITIAL_OUT_OF_RANGE',
        'logic',
        `Variável "${v.key}" inicia em ${v.initialValue}, fora do intervalo [${v.min ?? '-∞'} .. ${v.max ?? '+∞'}].`,
        { elementId: v.key, target: { tab: 'VARIABLES', variableKey: v.key } }
      );
    }
  });

  // Items validation
  const itemMap = new Map<string, VNInventoryItem>();
  items.forEach((it, idx) => {
    if (!it || typeof it !== 'object' || Array.isArray(it)) {
      pushIssue('error', 'INVALID_ITEM_OBJECT', 'schema', `Item na posição ${idx + 1} não é um objeto válido.`, {
        target: { tab: 'ITEMS' },
      });
      return;
    }
    if (!it.id || typeof it.id !== 'string') {
      pushIssue('error', 'MISSING_ITEM_ID', 'schema', `Item #${idx + 1} sem ID válido.`, {
        target: { tab: 'ITEMS' },
      });
      return;
    }
    if (itemMap.has(it.id)) {
      pushIssue('error', 'DUPLICATE_ITEM_ID', 'schema', `ID de item duplicado: "${it.id}".`, {
        elementId: it.id,
        target: { tab: 'ITEMS', itemId: it.id },
      });
    } else {
      itemMap.set(it.id, it);
    }
    if (it.variableEffectsOnUse && typeof it.variableEffectsOnUse === 'object' && !Array.isArray(it.variableEffectsOnUse)) {
      Object.keys(it.variableEffectsOnUse).forEach((k) => {
        if (!varByKey.has(k)) {
          pushIssue(
            'warning',
            'UNDECLARED_VARIABLE_IN_ITEM',
            'reference',
            `Item "${it.name || it.id}" altera variável não declarada "${k}".`,
            { elementId: it.id, target: { tab: 'ITEMS', itemId: it.id } }
          );
        }
      });
    }
  });

  // Recipes validation
  const recipeIds = new Set<string>();
  const obtainableItems = new Set<string>();
  recipes.forEach((rec, idx) => {
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
      pushIssue('error', 'INVALID_RECIPE_OBJECT', 'schema', `Receita na posição ${idx + 1} não é um objeto válido.`, {
        target: { tab: 'ITEMS' },
      });
      return;
    }
    if (!rec.id || typeof rec.id !== 'string') {
      pushIssue('error', 'MISSING_RECIPE_ID', 'schema', `Receita de fusão #${idx + 1} sem ID.`, {
        target: { tab: 'ITEMS' },
      });
    } else if (recipeIds.has(rec.id)) {
      pushIssue('error', 'DUPLICATE_RECIPE_ID', 'schema', `ID de receita duplicado: "${rec.id}".`, {
        elementId: rec.id,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    } else {
      recipeIds.add(rec.id);
    }

    if (typeof rec.itemAId !== 'string' || !itemMap.has(rec.itemAId)) {
      pushIssue('error', 'INVALID_RECIPE_ITEM_A', 'reference', `Receita "${rec.id || idx + 1}" referencia itemAId inexistente "${String(rec.itemAId)}".`, {
        elementId: rec.id,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    }
    if (typeof rec.itemBId !== 'string' || !itemMap.has(rec.itemBId)) {
      pushIssue('error', 'INVALID_RECIPE_ITEM_B', 'reference', `Receita "${rec.id || idx + 1}" referencia itemBId inexistente "${String(rec.itemBId)}".`, {
        elementId: rec.id,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    }
    if (typeof rec.resultItemId !== 'string' || !itemMap.has(rec.resultItemId)) {
      pushIssue('error', 'INVALID_RECIPE_RESULT', 'reference', `Receita "${rec.id || idx + 1}" referencia resultItemId inexistente "${String(rec.resultItemId)}".`, {
        elementId: rec.id,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    } else {
      obtainableItems.add(rec.resultItemId);
    }
    if (rec.itemAId && rec.itemAId === rec.itemBId) {
      pushIssue(
        'warning',
        'RECIPE_IDENTICAL_INGREDIENTS',
        'logic',
        `Receita "${rec.id}" usa o mesmo item ("${rec.itemAId}") para A e B; o inventário armazena itens únicos por ID.`,
        { elementId: rec.id, target: { tab: 'ITEMS', recipeId: rec.id } }
      );
    }
  });

  // Warn if footer HUD is disabled while project has usable items or crafting recipes
  const rawSettings =
    rawObj.settings && typeof rawObj.settings === 'object' && !Array.isArray(rawObj.settings)
      ? (rawObj.settings as Record<string, unknown>)
      : undefined;
  if (rawSettings?.showInventoryFooter === false && (items.some((i) => i && i.usable) || recipes.length > 0)) {
    pushIssue(
      'warning',
      'INVENTORY_FOOTER_HIDDEN_WITH_ACTIONS',
      'logic',
      'settings.showInventoryFooter está false, ocultando o rodapé/mochila onde o jogador usa e funde itens.',
      {
        suggestion: 'Ative showInventoryFooter em Aparência & Tela Inicial ou evite depender de uso/fusão de itens.',
        target: { tab: 'ITEMS' },
      }
    );
  }

  // Endings validation
  const endingMap = new Map<string, VNEnding>();
  endings.forEach((end, idx) => {
    if (!end || typeof end !== 'object' || Array.isArray(end)) {
      pushIssue('error', 'INVALID_ENDING_OBJECT', 'schema', `Final na posição ${idx + 1} não é um objeto válido.`, {
        target: { tab: 'ENDINGS' },
      });
      return;
    }
    if (!end.id || typeof end.id !== 'string') {
      pushIssue('error', 'MISSING_ENDING_ID', 'schema', `Final #${idx + 1} sem ID.`, {
        target: { tab: 'ENDINGS' },
      });
      return;
    }
    if (endingMap.has(end.id)) {
      pushIssue('error', 'DUPLICATE_ENDING_ID', 'schema', `ID de final duplicado: "${end.id}".`, {
        elementId: end.id,
        target: { tab: 'ENDINGS', endingId: end.id },
      });
    } else {
      endingMap.set(end.id, end);
    }
    if (end.type && !VALID_ENDING_TYPES.has(end.type)) {
      pushIssue('warning', 'INVALID_ENDING_TYPE', 'schema', `Final "${end.title}" usa tipo desconhecido "${end.type}".`, {
        elementId: end.id,
        target: { tab: 'ENDINGS', endingId: end.id },
      });
    }
    if (Array.isArray(end.requiredConditions)) {
      const validConds: VNVariableCondition[] = [];
      end.requiredConditions.forEach((cond) => {
        if (!cond || typeof cond !== 'object' || Array.isArray(cond)) {
          pushIssue('error', 'INVALID_ENDING_CONDITION', 'schema', `Final "${end.title || end.id}" possui condição malformada.`, {
            elementId: end.id,
            target: { tab: 'ENDINGS', endingId: end.id },
          });
          return;
        }
        validConds.push(cond);
        if (cond.variableKey && !varByKey.has(cond.variableKey)) {
          pushIssue(
            'error',
            'INVALID_ENDING_CONDITION_VAR',
            'reference',
            `Final "${end.title || end.id}" exige variável não declarada "${cond.variableKey}".`,
            { elementId: end.id, target: { tab: 'ENDINGS', endingId: end.id } }
          );
        }
        if (cond.operator && !VALID_OPERATORS.has(cond.operator)) {
          pushIssue(
            'error',
            'INVALID_CONDITION_OPERATOR',
            'schema',
            `Final "${end.title || end.id}" usa operador inválido "${cond.operator}".`,
            { elementId: end.id, target: { tab: 'ENDINGS', endingId: end.id } }
          );
        }
      });
      const contradiction = areConditionsContradictory(validConds);
      if (contradiction) {
        pushIssue('error', 'IMPOSSIBLE_ENDING_CONDITIONS', 'logic', `Final "${end.title || end.id}": ${contradiction}`, {
          elementId: end.id,
          target: { tab: 'ENDINGS', endingId: end.id },
        });
      }
    }
  });

  // Track item acquisition, consumption, and requirements across scenes
  const requiredItemRefs: Array<{
    itemId: string;
    sceneId: string;
    sceneTitle: string;
    context: string;
    target: EditorLocateTarget;
  }> = [];
  const itemGrantCount = new Map<string, number>();
  const bumpGrant = (itemId: string) => {
    obtainableItems.add(itemId);
    itemGrantCount.set(itemId, (itemGrantCount.get(itemId) || 0) + 1);
  };
  const consumedItemRefs: Array<{
    itemId: string;
    context: string;
    target: EditorLocateTarget;
  }> = [];

  // Pre-collect all hotspot IDs across project for requiredHotspotIds reference checks
  const allProjectHotspotIds = new Set<string>();
  scenes.forEach((sc) => {
    if (sc && Array.isArray(sc.hotspots)) {
      sc.hotspots.forEach((hs) => {
        if (hs && typeof hs.id === 'string' && hs.id) allProjectHotspotIds.add(hs.id);
      });
    }
  });

  // Track recipe ingredient consumptions
  recipes.forEach((rec) => {
    if (!rec || typeof rec !== 'object') return;
    const consumeA = typeof rec.consumeItemA === 'boolean' ? rec.consumeItemA : rec.consumeIngredients !== false;
    const consumeB = typeof rec.consumeItemB === 'boolean' ? rec.consumeItemB : rec.consumeIngredients !== false;
    if (rec.itemAId && consumeA) {
      consumedItemRefs.push({
        itemId: rec.itemAId,
        context: `Receita "${rec.id}" (ingrediente A)`,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    }
    if (rec.itemBId && consumeB) {
      consumedItemRefs.push({
        itemId: rec.itemBId,
        context: `Receita "${rec.id}" (ingrediente B)`,
        target: { tab: 'ITEMS', recipeId: rec.id },
      });
    }
    if (rec.resultItemId && itemMap.has(rec.resultItemId)) {
      bumpGrant(rec.resultItemId);
    }
  });

  // Track self-consuming usable items
  items.forEach((it) => {
    if (!it || typeof it !== 'object' || !it.id) return;
    if (it.usable && (it.consumeOnUse === true || it.lifecycle === 'disposable')) {
      consumedItemRefs.push({
        itemId: it.id,
        context: `Uso do item descartável "${it.name || it.id}"`,
        target: { tab: 'ITEMS', itemId: it.id },
      });
    }
  });

  let totalDialogues = 0;
  let totalChoices = 0;
  let totalHotspots = 0;

  // Initial scene check
  const initialSceneId = typeof rawObj.initialSceneId === 'string' ? rawObj.initialSceneId : '';
  if (initialSceneId && !sceneMap.has(initialSceneId)) {
    pushIssue(
      'error',
      'INVALID_INITIAL_SCENE_REF',
      'reference',
      `A cena inicial configurada ("${initialSceneId}") não existe em scenes[].`,
      {
        elementId: initialSceneId,
        suggestion: 'Defina uma cena existente como ponto de partida no Canvas.',
        target: { tab: 'CANVAS' },
      }
    );
  }

  // Adjacency graph for BFS & Cycle Analysis
  const adj = new Map<string, string[]>();
  const endingCapableScenes = new Set<string>();

  const validateConditionObj = (
    cond: VNVariableCondition,
    contextLabel: string,
    target: EditorLocateTarget
  ) => {
    if (!cond || typeof cond !== 'object') return;
    if (!cond.variableKey || !varByKey.has(cond.variableKey)) {
      pushIssue(
        'error',
        'INVALID_CONDITION_VARIABLE',
        'reference',
        `${contextLabel} referencia variável inexistente "${cond.variableKey || '(vazia)'}".`,
        { target }
      );
    }
    if (!VALID_OPERATORS.has(cond.operator)) {
      pushIssue(
        'error',
        'INVALID_CONDITION_OPERATOR',
        'schema',
        `${contextLabel} usa operador inválido "${cond.operator}".`,
        { target }
      );
    }
  };

  const validateFxDirective = (
    fx: VNDialogue['fxEffects'],
    scene: VNScene,
    contextLabel: string,
    target: EditorLocateTarget
  ) => {
    if (!fx || typeof fx !== 'object') return;
    if (fx.lighting && !VALID_LIGHTING.has(fx.lighting)) {
      pushIssue('warning', 'INVALID_FX_LIGHTING', 'schema', `${contextLabel} usa iluminação desconhecida "${fx.lighting}".`, { target });
    }
    if (fx.weatherEffect && !VALID_WEATHER.has(fx.weatherEffect)) {
      pushIssue('warning', 'INVALID_FX_WEATHER', 'schema', `${contextLabel} usa clima desconhecido "${fx.weatherEffect}".`, { target });
    }
    if (Array.isArray(fx.layerOps)) {
      const layerIds = new Set((scene.customLayers || []).map((l) => l.id));
      fx.layerOps.forEach((op) => {
        if (op && op.layerId && !layerIds.has(op.layerId)) {
          pushIssue(
            'warning',
            'INVALID_FX_LAYER_REF',
            'reference',
            `${contextLabel} referencia camada inexistente "${op.layerId}" em fxEffects.layerOps.`,
            { target }
          );
        }
      });
    }
  };

  // Per-scene deep inspection
  scenes.forEach((scene) => {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene) || !scene.id || typeof scene.id !== 'string') return;
    const neighbors = new Set<string>();
    const dialogues: VNDialogue[] = Array.isArray(scene.dialogues) ? scene.dialogues : [];
    const choices: VNChoice[] = Array.isArray(scene.choices) ? scene.choices : [];
    const hotspots: VNHotspot[] = Array.isArray(scene.hotspots) ? scene.hotspots : [];

    totalDialogues += dialogues.length;
    totalChoices += choices.length;
    totalHotspots += hotspots.length;

    if (dialogues.length === 0 && hotspots.length === 0) {
      pushIssue(
        'warning',
        'EMPTY_SCENE_CONTENT',
        'flow',
        `Cena "${scene.title}" (${scene.id}) não possui diálogos nem hotspots PAC.`,
        { elementId: scene.id, target: { tab: 'SCRIPT', sceneId: scene.id } }
      );
    }

    // Check duplicate stage character IDs
    const stageIds = new Set<string>();
    if (Array.isArray(scene.charactersOnStage)) {
      scene.charactersOnStage.forEach((ch) => {
        if (!ch || typeof ch !== 'object' || typeof ch.id !== 'string') return;
        if (stageIds.has(ch.id)) {
          pushIssue(
            'warning',
            'DUPLICATE_STAGE_CHAR_ID',
            'schema',
            `Cena "${scene.title}" possui ID duplicado em charactersOnStage: "${ch.id}".`,
            { elementId: ch.id, target: { tab: 'SCRIPT', sceneId: scene.id } }
          );
        } else {
          stageIds.add(ch.id);
        }
      });
    }

    // Dialogues
    const dialogueIds = new Set<string>();
    dialogues.forEach((d, dIdx) => {
      if (!d || typeof d !== 'object' || Array.isArray(d)) {
        pushIssue('error', 'INVALID_DIALOGUE_OBJECT', 'schema', `Fala #${dIdx + 1} da cena "${scene.title || scene.id}" não é um objeto válido.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
        return;
      }
      const target: EditorLocateTarget = { tab: 'SCRIPT', sceneId: scene.id, dialogueId: d.id };
      if (!d.id || typeof d.id !== 'string') {
        pushIssue('error', 'MISSING_DIALOGUE_ID', 'schema', `Fala #${dIdx + 1} da cena "${scene.title}" está sem ID.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
      } else if (dialogueIds.has(d.id)) {
        pushIssue(
          'error',
          'DUPLICATE_DIALOGUE_ID',
          'schema',
          `ID de diálogo duplicado na cena "${scene.title}": "${d.id}".`,
          { elementId: d.id, target }
        );
      } else {
        dialogueIds.add(d.id);
      }

      if (typeof d.itemRewardId === 'string' && d.itemRewardId) {
        if (!itemMap.has(d.itemRewardId)) {
          pushIssue(
            'error',
            'INVALID_ITEM_REF',
            'reference',
            `Fala #${dIdx + 1} em "${scene.title}" concede item inexistente "${d.itemRewardId}".`,
            { elementId: d.id, target }
          );
        } else {
          bumpGrant(d.itemRewardId);
        }
      }

      if (typeof d.requiredItemId === 'string' && d.requiredItemId) {
        if (!itemMap.has(d.requiredItemId)) {
          pushIssue(
            'error',
            'INVALID_ITEM_REF',
            'reference',
            `Fala #${dIdx + 1} em "${scene.title}" exige item inexistente "${d.requiredItemId}".`,
            { elementId: d.id, target }
          );
        } else {
          requiredItemRefs.push({
            itemId: d.requiredItemId,
            sceneId: scene.id,
            sceneTitle: scene.title,
            context: `Fala #${dIdx + 1}`,
            target,
          });
        }
      }
      if (Array.isArray(d.requiredItemIds)) {
        d.requiredItemIds.forEach((itId) => {
          if (!itId) return;
          if (!itemMap.has(itId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Fala #${dIdx + 1} em "${scene.title}" exige item inexistente "${itId}".`, { elementId: d.id, target });
          } else {
            requiredItemRefs.push({ itemId: itId, sceneId: scene.id, sceneTitle: scene.title, context: `Fala #${dIdx + 1}`, target });
          }
        });
      }
      if (Array.isArray(d.requiredHotspotIds)) {
        d.requiredHotspotIds.forEach((hsId) => {
          if (hsId && !allProjectHotspotIds.has(hsId)) {
            pushIssue('warning', 'INVALID_HOTSPOT_REF', 'reference', `Fala #${dIdx + 1} em "${scene.title}" exige hotspot inexistente "${hsId}".`, { elementId: d.id, target });
          }
        });
      }
      if (Array.isArray(d.itemRemovals)) {
        d.itemRemovals.forEach((itId) => {
          if (!itId) return;
          if (!itemMap.has(itId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Fala #${dIdx + 1} em "${scene.title}" remove item inexistente "${itId}".`, { elementId: d.id, target });
          } else {
            consumedItemRefs.push({ itemId: itId, context: `Fala #${dIdx + 1} em "${scene.title}"`, target });
          }
        });
      }

      if (d.condition) {
        validateConditionObj(d.condition, `Fala #${dIdx + 1} em "${scene.title}"`, target);
      }
      if (Array.isArray(d.conditions)) {
        d.conditions.forEach((cond) => validateConditionObj(cond, `Fala #${dIdx + 1} em "${scene.title}"`, target));
      }
      validateFxDirective(d.fxEffects, scene, `Fala #${dIdx + 1} em "${scene.title}"`, target);
      if (d.variableEffects && typeof d.variableEffects === 'object' && !Array.isArray(d.variableEffects)) {
        Object.keys(d.variableEffects).forEach((k) => {
          if (!varByKey.has(k)) {
            pushIssue(
              'warning',
              'UNDECLARED_VARIABLE_EFFECT',
              'reference',
              `Fala #${dIdx + 1} em "${scene.title}" altera variável não declarada "${k}".`,
              { elementId: d.id, target }
            );
          }
        });
      }
    });

    // Choices
    const choiceIds = new Set<string>();
    choices.forEach((c, cIdx) => {
      if (!c || typeof c !== 'object' || Array.isArray(c)) {
        pushIssue('error', 'INVALID_CHOICE_OBJECT', 'schema', `Escolha #${cIdx + 1} em "${scene.title || scene.id}" não é um objeto válido.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
        return;
      }
      const target: EditorLocateTarget = { tab: 'SCRIPT', sceneId: scene.id, choiceId: c.id };
      if (!c.id || typeof c.id !== 'string') {
        pushIssue('error', 'MISSING_CHOICE_ID', 'schema', `Escolha #${cIdx + 1} em "${scene.title}" está sem ID.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
      } else if (choiceIds.has(c.id)) {
        pushIssue('error', 'DUPLICATE_CHOICE_ID', 'schema', `ID de escolha duplicado em "${scene.title}": "${c.id}".`, {
          elementId: c.id,
          target,
        });
      } else {
        choiceIds.add(c.id);
      }

      if (typeof c.targetSceneId !== 'string' || !c.targetSceneId || !sceneMap.has(c.targetSceneId)) {
        pushIssue(
          'error',
          'BROKEN_CHOICE_TARGET',
          'reference',
          `Escolha "${c.text || `#${cIdx + 1}`}" em "${scene.title}" aponta para cena inexistente "${c.targetSceneId || '(vazio)'}".`,
          { elementId: c.id, target }
        );
      } else {
        neighbors.add(c.targetSceneId);
      }

      const allConds: VNVariableCondition[] = [];
      if (c.condition && typeof c.condition === 'object' && !Array.isArray(c.condition)) allConds.push(c.condition);
      if (Array.isArray(c.conditions)) {
        c.conditions.forEach((cond) => {
          if (cond && typeof cond === 'object' && !Array.isArray(cond)) allConds.push(cond);
        });
      }
      allConds.forEach((cond) =>
        validateConditionObj(cond, `Escolha "${c.text || c.id}" em "${scene.title}"`, target)
      );

      if ((c.conditionLogic || 'all') === 'all' && allConds.length > 1) {
        const contradiction = areConditionsContradictory(allConds);
        if (contradiction) {
          pushIssue('error', 'CONTRADICTORY_CHOICE_CONDITIONS', 'logic', `Escolha "${c.text}": ${contradiction}`, {
            elementId: c.id,
            target,
          });
        }
      }

      if (c.variableEffects && typeof c.variableEffects === 'object' && !Array.isArray(c.variableEffects)) {
        Object.keys(c.variableEffects).forEach((k) => {
          if (!varByKey.has(k)) {
            pushIssue(
              'warning',
              'UNDECLARED_VARIABLE_EFFECT',
              'reference',
              `Escolha "${c.text}" altera variável não declarada "${k}".`,
              { elementId: c.id, target }
            );
          }
        });
      }

      if (typeof c.requiredItemId === 'string' && c.requiredItemId) {
        if (!itemMap.has(c.requiredItemId)) {
          pushIssue(
            'error',
            'INVALID_ITEM_REF',
            'reference',
            `Escolha "${c.text}" exige item inexistente "${c.requiredItemId}".`,
            { elementId: c.id, target }
          );
        } else {
          requiredItemRefs.push({
            itemId: c.requiredItemId,
            sceneId: scene.id,
            sceneTitle: scene.title,
            context: `Escolha "${c.text}"`,
            target,
          });
          if (c.consumeRequiredItem) {
            consumedItemRefs.push({ itemId: c.requiredItemId, context: `Escolha "${c.text}" (consumo do item exigido)`, target });
          }
        }
      }

      if (Array.isArray(c.requiredItemIds)) {
        c.requiredItemIds.forEach((itId) => {
          if (!itId) return;
          if (!itemMap.has(itId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Escolha "${c.text}" exige item inexistente "${itId}".`, { elementId: c.id, target });
          } else {
            requiredItemRefs.push({ itemId: itId, sceneId: scene.id, sceneTitle: scene.title, context: `Escolha "${c.text}"`, target });
            if (c.consumeRequiredItem) {
              consumedItemRefs.push({ itemId: itId, context: `Escolha "${c.text}" (consumo do item exigido)`, target });
            }
          }
        });
      }

      if (Array.isArray(c.requiredHotspotIds)) {
        c.requiredHotspotIds.forEach((hsId) => {
          if (hsId && !allProjectHotspotIds.has(hsId)) {
            pushIssue('warning', 'INVALID_HOTSPOT_REF', 'reference', `Escolha "${c.text}" exige hotspot inexistente "${hsId}".`, { elementId: c.id, target });
          }
        });
      }

      if (Array.isArray(c.itemRewards)) {
        c.itemRewards.forEach((itId) => {
          if (typeof itId !== 'string') return;
          if (!itemMap.has(itId)) {
            pushIssue(
              'error',
              'INVALID_ITEM_REF',
              'reference',
              `Escolha "${c.text}" concede item inexistente "${itId}".`,
              { elementId: c.id, target }
            );
          } else {
            bumpGrant(itId);
          }
        });
      }

      if (Array.isArray(c.itemRemovals)) {
        c.itemRemovals.forEach((itId) => {
          if (typeof itId !== 'string') return;
          if (!itemMap.has(itId)) {
            pushIssue(
              'error',
              'INVALID_ITEM_REF',
              'reference',
              `Escolha "${c.text}" remove item inexistente "${itId}".`,
              { elementId: c.id, target }
            );
          } else {
            consumedItemRefs.push({ itemId: itId, context: `Escolha "${c.text}"`, target });
          }
        });
      }

      validateFxDirective(c.fxEffects, scene, `Escolha "${c.text}" em "${scene.title}"`, target);

      if (
        c.showWhenLocked !== true &&
        (c.requiredItemFailedMessage?.trim() || c.conditionFailedMessage?.trim()) &&
        (Boolean(c.requiredItemId) || allConds.length > 0)
      ) {
        pushIssue(
          'info',
          'LOCK_MESSAGE_ON_HIDDEN_CHOICE',
          'logic',
          `Escolha "${c.text}" define mensagem de bloqueio, mas showWhenLocked não está ativado (por padrão escolhas bloqueadas ficam ocultas).`,
          {
            elementId: c.id,
            suggestion: 'Ative showWhenLocked: true nesta escolha caso queira exibi-la desabilitada com o aviso ao jogador.',
            target,
          }
        );
      }
    });

    // Hotspots (PAC)
    const hotspotIds = new Set<string>();
    hotspots.forEach((h, hIdx) => {
      if (!h || typeof h !== 'object' || Array.isArray(h)) {
        pushIssue('error', 'INVALID_HOTSPOT_OBJECT', 'schema', `Hotspot #${hIdx + 1} em "${scene.title || scene.id}" não é um objeto válido.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
        return;
      }
      const target: EditorLocateTarget = { tab: 'SCRIPT', sceneId: scene.id, hotspotId: h.id };
      if (!h.id || typeof h.id !== 'string') {
        pushIssue('error', 'MISSING_HOTSPOT_ID', 'schema', `Hotspot #${hIdx + 1} em "${scene.title}" sem ID.`, {
          target: { tab: 'SCRIPT', sceneId: scene.id },
        });
      } else if (hotspotIds.has(h.id)) {
        pushIssue('error', 'DUPLICATE_HOTSPOT_ID', 'schema', `ID de hotspot duplicado em "${scene.title}": "${h.id}".`, {
          elementId: h.id,
          target,
        });
      } else {
        hotspotIds.add(h.id);
      }

      if (!VALID_HOTSPOT_ACTIONS.has(h.actionType)) {
        pushIssue(
          'error',
          'INVALID_HOTSPOT_ACTION',
          'schema',
          `Hotspot "${h.title}" possui actionType inválido "${h.actionType}".`,
          { elementId: h.id, target }
        );
      }

      if (typeof h.x !== 'number' || h.x < 0 || h.x > 100 || typeof h.y !== 'number' || h.y < 0 || h.y > 100) {
        pushIssue(
          'warning',
          'HOTSPOT_OUT_OF_BOUNDS',
          'schema',
          `Hotspot "${h.title}" em "${scene.title}" possui coordenadas (${h.x}, ${h.y}) fora de [0..100].`,
          { elementId: h.id, target }
        );
      }

      if (h.actionType === 'collect_item' && !h.itemRewardId) {
        pushIssue(
          'error',
          'HOTSPOT_MISSING_REWARD',
          'logic',
          `Hotspot "${h.title}" está configurado como "collect_item", mas não define itemRewardId.`,
          { elementId: h.id, target }
        );
      }

      const hasConditionalTargets = Array.isArray(h.conditionalTargets) && h.conditionalTargets.some((t) => Boolean(t && t.targetSceneId));
      if (h.actionType === 'change_scene' && !h.targetSceneId && !hasConditionalTargets) {
        pushIssue(
          'error',
          'HOTSPOT_MISSING_TARGET',
          'logic',
          `Hotspot "${h.title}" está configurado como "change_scene", mas não define targetSceneId nem conditionalTargets.`,
          { elementId: h.id, target }
        );
      }

      if (typeof h.targetSceneId === 'string' && h.targetSceneId) {
        if (!sceneMap.has(h.targetSceneId)) {
          pushIssue(
            'error',
            'BROKEN_HOTSPOT_TARGET',
            'reference',
            `Hotspot "${h.title}" em "${scene.title}" aponta para cena inexistente "${h.targetSceneId}".`,
            { elementId: h.id, target }
          );
        } else {
          neighbors.add(h.targetSceneId);
        }
      }

      if (Array.isArray(h.conditionalTargets)) {
        h.conditionalTargets.forEach((ct, ctIdx) => {
          if (!ct || typeof ct !== 'object') return;
          if (!ct.targetSceneId || !sceneMap.has(ct.targetSceneId)) {
            pushIssue(
              'error',
              'BROKEN_CONDITIONAL_TARGET',
              'reference',
              `Hotspot "${h.title}" possui destino condicional #${ctIdx + 1} apontando para cena inexistente "${ct.targetSceneId || '(vazio)'}".`,
              { elementId: h.id, target }
            );
          } else {
            neighbors.add(ct.targetSceneId);
          }
          if (ct.condition) validateConditionObj(ct.condition, `Destino condicional #${ctIdx + 1} de "${h.title}"`, target);
          if (Array.isArray(ct.conditions)) {
            ct.conditions.forEach((cond) => validateConditionObj(cond, `Destino condicional #${ctIdx + 1} de "${h.title}"`, target));
          }
          if (ct.requiredItemId && !itemMap.has(ct.requiredItemId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Destino condicional #${ctIdx + 1} de "${h.title}" exige item inexistente "${ct.requiredItemId}".`, { elementId: h.id, target });
          }
          if (Array.isArray(ct.requiredItemIds)) {
            ct.requiredItemIds.forEach((itId) => {
              if (itId && !itemMap.has(itId)) {
                pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Destino condicional #${ctIdx + 1} de "${h.title}" exige item inexistente "${itId}".`, { elementId: h.id, target });
              }
            });
          }
          if (Array.isArray(ct.requiredHotspotIds)) {
            ct.requiredHotspotIds.forEach((hsId) => {
              if (hsId && !allProjectHotspotIds.has(hsId)) {
                pushIssue('warning', 'INVALID_HOTSPOT_REF', 'reference', `Destino condicional #${ctIdx + 1} de "${h.title}" exige hotspot inexistente "${hsId}".`, { elementId: h.id, target });
              }
            });
          }
        });
      }

      if (h.condition) validateConditionObj(h.condition, `Hotspot "${h.title}" em "${scene.title}"`, target);
      if (Array.isArray(h.conditions)) {
        h.conditions.forEach((cond) => validateConditionObj(cond, `Hotspot "${h.title}" em "${scene.title}"`, target));
      }
      validateFxDirective(h.fxEffects, scene, `Hotspot "${h.title}" em "${scene.title}"`, target);

      if (typeof h.itemRewardId === 'string' && h.itemRewardId) {
        if (!itemMap.has(h.itemRewardId)) {
          pushIssue(
            'error',
            'INVALID_ITEM_REF',
            'reference',
            `Hotspot "${h.title}" concede item inexistente "${h.itemRewardId}".`,
            { elementId: h.id, target }
          );
        } else {
          bumpGrant(h.itemRewardId);
        }
      }

      if (typeof h.requiredItemId === 'string' && h.requiredItemId) {
        if (!itemMap.has(h.requiredItemId)) {
          pushIssue(
            'error',
            'INVALID_ITEM_REF',
            'reference',
            `Hotspot "${h.title}" exige item inexistente "${h.requiredItemId}".`,
            { elementId: h.id, target }
          );
        } else {
          requiredItemRefs.push({
            itemId: h.requiredItemId,
            sceneId: scene.id,
            sceneTitle: scene.title,
            context: `Hotspot "${h.title}"`,
            target,
          });
          if (h.consumeRequiredItem) {
            consumedItemRefs.push({ itemId: h.requiredItemId, context: `Hotspot "${h.title}" (consumo do item exigido)`, target });
          }
        }
      }

      if (Array.isArray(h.requiredItemIds)) {
        h.requiredItemIds.forEach((itId) => {
          if (!itId) return;
          if (!itemMap.has(itId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Hotspot "${h.title}" exige item inexistente "${itId}".`, { elementId: h.id, target });
          } else {
            requiredItemRefs.push({ itemId: itId, sceneId: scene.id, sceneTitle: scene.title, context: `Hotspot "${h.title}"`, target });
            if (h.consumeRequiredItem) {
              consumedItemRefs.push({ itemId: itId, context: `Hotspot "${h.title}" (consumo do item exigido)`, target });
            }
          }
        });
      }

      if (Array.isArray(h.requiredHotspotIds)) {
        h.requiredHotspotIds.forEach((hsId) => {
          if (hsId && !allProjectHotspotIds.has(hsId)) {
            pushIssue('warning', 'INVALID_HOTSPOT_REF', 'reference', `Hotspot "${h.title}" exige hotspot inexistente "${hsId}".`, { elementId: h.id, target });
          }
        });
      }

      if (Array.isArray(h.itemRemovals)) {
        h.itemRemovals.forEach((itId) => {
          if (!itId) return;
          if (!itemMap.has(itId)) {
            pushIssue('error', 'INVALID_ITEM_REF', 'reference', `Hotspot "${h.title}" remove item inexistente "${itId}".`, { elementId: h.id, target });
          } else {
            consumedItemRefs.push({ itemId: itId, context: `Hotspot "${h.title}"`, target });
          }
        });
      }

      if (h.variableEffects && typeof h.variableEffects === 'object' && !Array.isArray(h.variableEffects)) {
        Object.keys(h.variableEffects).forEach((k) => {
          if (!varByKey.has(k)) {
            pushIssue(
              'warning',
              'UNDECLARED_VARIABLE_EFFECT',
              'reference',
              `Hotspot "${h.title}" altera variável não declarada "${k}".`,
              { elementId: h.id, target }
            );
          }
        });
      }
    });

    // Direct nextSceneId
    if (scene.nextSceneId) {
      if (!sceneMap.has(scene.nextSceneId)) {
        pushIssue(
          'error',
          'BROKEN_NEXT_SCENE_REF',
          'reference',
          `Cena "${scene.title}" define nextSceneId inexistente "${scene.nextSceneId}".`,
          { elementId: scene.id, target: { tab: 'SCRIPT', sceneId: scene.id } }
        );
      } else {
        neighbors.add(scene.nextSceneId);
      }
    }

    // Ending binding
    if (scene.isEnding) {
      endingCapableScenes.add(scene.id);
      if (scene.endingId && !endingMap.has(scene.endingId)) {
        pushIssue(
          'error',
          'BROKEN_ENDING_REF',
          'ending',
          `Cena final "${scene.title}" referencia endingId inexistente "${scene.endingId}".`,
          { elementId: scene.id, target: { tab: 'SCRIPT', sceneId: scene.id } }
        );
      }
      if (choices.length > 0 || scene.nextSceneId) {
        pushIssue(
          'warning',
          'ENDING_WITH_OUTGOING_EDGES',
          'flow',
          `Cena "${scene.title}" está marcada como Final (isEnding), logo suas escolhas/nextSceneId não serão alcançados no runtime.`,
          { elementId: scene.id, target: { tab: 'CANVAS', sceneId: scene.id } }
        );
      }
    } else {
      // Check for dead end
      const hasOutgoingPac = hotspots.some(
        (h) =>
          Boolean(h.targetSceneId) ||
          Boolean(Array.isArray(h.conditionalTargets) && h.conditionalTargets.some((t) => Boolean(t && t.targetSceneId)))
      );
      const hasAnyExit = choices.length > 0 || Boolean(scene.nextSceneId) || hasOutgoingPac;
      if (!hasAnyExit) {
        pushIssue(
          'error',
          'DEAD_END_SCENE',
          'flow',
          `Caminho sem saída: cena "${scene.title}" (${scene.id}) não possui escolhas, nextSceneId, saída PAC nem isEnding=true.`,
          {
            elementId: scene.id,
            suggestion: 'Conecte uma escolha/próxima cena ou marque a cena como Final.',
            target: { tab: 'CANVAS', sceneId: scene.id },
          }
        );
      }
    }

    adj.set(scene.id, Array.from(neighbors));
  });

  // 3. Soft-lock check for unobtainable required items
  requiredItemRefs.forEach((req) => {
    if (!obtainableItems.has(req.itemId)) {
      const itemName = itemMap.get(req.itemId)?.name || req.itemId;
      pushIssue(
        'error',
        'UNOBTAINABLE_REQUIRED_ITEM',
        'logic',
        `${req.context} na cena "${req.sceneTitle}" exige o item "${itemName}" (${req.itemId}), mas nenhum diálogo, escolha, hotspot ou receita o concede.`,
        {
          elementId: req.itemId,
          suggestion: 'Adicione o item como recompensa em alguma cena anterior ou ajuste a trava.',
          target: req.target,
        }
      );
    }
  });

  // 3b. Premature item consumption risk (single-source item consumed while required elsewhere)
  consumedItemRefs.forEach((cons) => {
    const otherReqs = requiredItemRefs.filter((r) => r.itemId === cons.itemId);
    const grants = itemGrantCount.get(cons.itemId) || 0;
    if (otherReqs.length > 0 && grants <= 1) {
      const itemName = itemMap.get(cons.itemId)?.name || cons.itemId;
      pushIssue(
        'warning',
        'PREMATURE_ITEM_CONSUMPTION_RISK',
        'logic',
        `Risco de consumo prematuro: "${itemName}" (${cons.itemId}) é consumido em ${cons.context}, possui apenas ${grants} fonte(s) de obtenção e também é exigido em outro ponto (${otherReqs[0].context}).`,
        {
          elementId: cons.itemId,
          suggestion: 'Marque o item como permanente, desative o consumo nessa ação ou ofereça uma segunda fonte de obtenção.',
          target: cons.target,
        }
      );
    }
  });

  // 4. BFS Reachability & Unreachable Scenes
  const reachable = new Set<string>();
  if (initialSceneId && sceneMap.has(initialSceneId)) {
    const queue = [initialSceneId];
    reachable.add(initialSceneId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of adj.get(cur) || []) {
        if (!reachable.has(next)) {
          reachable.add(next);
          queue.push(next);
        }
      }
    }
  }

  scenes.forEach((sc) => {
    if (sc?.id && !reachable.has(sc.id)) {
      pushIssue(
        'warning',
        'UNREACHABLE_SCENE',
        'flow',
        `Cena inacessível: "${sc.title}" (${sc.id}) não possui nenhum caminho a partir da cena inicial.`,
        {
          elementId: sc.id,
          suggestion: 'Conecte esta cena no Fluxograma Visual ou remova se não for mais usada.',
          target: { tab: 'CANVAS', sceneId: sc.id },
        }
      );
    }
  });

  // 5. Loop & Cycle Detection
  const { trapLoops, exitableCycles } = findSceneCycles(
    Array.from(sceneMap.keys()),
    adj,
    endingCapableScenes
  );

  trapLoops.forEach((scc, idx) => {
    const firstId = scc[0];
    const titles = scc.map((id) => sceneMap.get(id)?.title || id).join(' ↔ ');
    pushIssue(
      'error',
      'LOOP_TRAP',
      'flow',
      `Loop sem saída detectado (#${idx + 1}): ${titles}. O jogador fica preso sem caminho para qualquer final.`,
      {
        elementId: firstId,
        suggestion: 'Adicione uma escolha ou saída que leve fora do ciclo em direção a um desfecho.',
        target: { tab: 'CANVAS', sceneId: firstId },
      }
    );
  });

  exitableCycles.forEach((scc) => {
    const firstId = scc[0];
    const titles = scc.map((id) => sceneMap.get(id)?.title || id).join(' ↔ ');
    pushIssue(
      'info',
      'CYCLE_WITH_EXIT',
      'flow',
      `Ciclo navegável (com saída disponível): ${titles}. Verifique se o retorno foi intencional.`,
      { elementId: firstId, target: { tab: 'CANVAS', sceneId: firstId } }
    );
  });

  // 6. Unreachable Endings
  const reachableExplicitEndingIds = new Set<string>();
  let hasReachableDynamicEndingScene = false;
  reachable.forEach((scId) => {
    const sc = sceneMap.get(scId);
    if (!sc?.isEnding) return;
    if (sc.endingId) reachableExplicitEndingIds.add(sc.endingId);
    else hasReachableDynamicEndingScene = true;
  });

  endings.forEach((end) => {
    if (!end?.id) return;
    const isLinkedExplicitly = reachableExplicitEndingIds.has(end.id);
    const canBePickedDynamically =
      hasReachableDynamicEndingScene &&
      Boolean(end.requiredConditions && end.requiredConditions.length > 0);

    if (!isLinkedExplicitly && !canBePickedDynamically) {
      pushIssue(
        'warning',
        'UNREACHABLE_ENDING',
        'ending',
        `Final inalcançável: "${end.title}" (${end.id}) não está conectado a nenhuma cena final alcançável.`,
        {
          elementId: end.id,
          suggestion: 'Vincule endingId em uma cena final alcançável ou use cena isEnding dinâmica com requiredConditions.',
          target: { tab: 'ENDINGS', endingId: end.id },
        }
      );
    }
  });

  // 7. Missing / Broken Assets
  if (scenes.length > 0) {
    const assetUsages = scanProjectAssetUsages(rawObj as unknown as VNProject, options?.assetLibrary);
    assetUsages.forEach((asset) => {
      if (asset.status === 'missing') {
        const firstUsage = asset.usages[0];
        pushIssue(
          'warning',
          'MISSING_OR_PENDING_ASSET',
          'asset',
          `Recurso pendente/ausente (${asset.category}): "${asset.refValue || asset.label}" usado em ${asset.usages.length} local(is).`,
          {
            elementId: asset.refValue || asset.label,
            suggestion: 'Vincule uma mídia real ou aplique um mockup automático no Banco de Mídias.',
            target: firstUsage?.target || { tab: 'ASSETS' },
          }
        );
      } else if (asset.status === 'mockup') {
        pushIssue(
          'info',
          'MOCKUP_ASSET_IN_USE',
          'asset',
          `Recurso em modo mockup (${asset.category}): "${asset.label}" aguarda arte final.`,
          {
            elementId: asset.label,
            target: { tab: 'ASSETS' },
          }
        );
      }
    });
  }

  const errorsCount = issues.filter((i) => i.severity === 'error').length;
  const warningsCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    valid: errorsCount === 0,
    engineVersion: ENGINE_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    detectedSchemaVersion: migrationCheck.fromVersion,
    migrationsNeeded: migrationCheck.migrationsApplied,
    generatedAt: new Date().toISOString(),
    summary: {
      errors: errorsCount,
      warnings: warningsCount,
      info: infoCount,
      totalIssues: issues.length,
    },
    metrics: {
      totalScenes: scenes.length,
      reachableScenes: reachable.size,
      totalDialogues,
      totalChoices,
      totalHotspots,
      totalVariables: variables.length,
      totalItems: items.length,
      totalEndings: endings.length,
      trapLoops: trapLoops.length,
      exitableCycles: exitableCycles.length,
    },
    issues,
  };
}
