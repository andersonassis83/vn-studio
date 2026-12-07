/**
 * VN Studio - Headless Progression Route Simulator
 * Executes pure state-space progression over a VNProject WITHOUT audiovisual rendering,
 * using exact runtime semantics (shouldDisplayDialogue, evaluateChoiceLock, PAC hotspots,
 * crafting recipes, variable effects, and triggerEnding rules).
 * Enforces strict exploration bounds and flags inconclusive analyses cleanly.
 */

import {
  CURRENT_SCHEMA_VERSION,
  ENGINE_VERSION,
  VNChoice,
  VNEnding,
  VNHotspot,
  VNProject,
  VNScene,
} from '../types/vn';
import {
  evaluateChoiceLock,
  evaluateVariableCondition,
  shouldDisplayDialogue,
} from './storyUtils';

export interface RouteTraceStep {
  sceneId: string;
  sceneTitle: string;
  actionType: 'start' | 'choice' | 'next_scene' | 'pac_hotspot' | 'craft' | 'ending';
  actionLabel: string;
}

export interface RouteSimulatorOptions {
  maxStates?: number; // Default 2500
  maxDepth?: number; // Default 40
}

export interface UnreachableEndingDetail {
  endingId: string;
  endingTitle: string;
  reason: string;
}

export interface ReachableEndingTrace {
  endingId: string;
  endingTitle: string;
  endingType: VNEnding['type'];
  sampleSteps: RouteTraceStep[];
  finalVariables: Record<string, number>;
  finalInventory: string[];
}

export interface RouteSoftLock {
  sceneId: string;
  sceneTitle: string;
  reason: string;
  traceToSoftLock: RouteTraceStep[];
}

export interface LockedTriggerReport {
  sceneId: string;
  sceneTitle: string;
  elementType: 'choice' | 'hotspot';
  elementId: string;
  elementLabel: string;
  reason: string;
}

export interface RouteSimulationReport {
  engineVersion: string;
  schemaVersion: number;
  projectId: string;
  projectTitle: string;
  generatedAt: string;
  inconclusive: boolean;
  inconclusiveReason?: string;
  limits: {
    maxStates: number;
    maxDepth: number;
  };
  metrics: {
    exploredStates: number;
    maxDepthReached: number;
    totalScenes: number;
    reachableScenesCount: number;
    unreachableScenesCount: number;
    totalEndings: number;
    reachableEndingsCount: number;
    softLocksCount: number;
    loopsObservedCount: number;
  };
  reachableSceneIds: string[];
  unreachableScenes: Array<{ id: string; title: string }>;
  reachableEndings: ReachableEndingTrace[];
  unreachableEndings: UnreachableEndingDetail[];
  neverUnlockedTriggers: LockedTriggerReport[];
  softLocks: RouteSoftLock[];
  loopsObserved: Array<{
    fromSceneId: string;
    toSceneId: string;
    via: string;
  }>;
}

interface SimState {
  sceneId: string;
  variables: Record<string, number>;
  inventory: string[];
  triggeredHotspots: string[];
  depth: number;
  pathSceneIds: string[];
  trace: RouteTraceStep[];
}

function canonicalStateKey(
  sceneId: string,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[]
): string {
  const varEntries = Object.keys(variables)
    .sort()
    .map((k) => `${k}=${variables[k]}`)
    .join(',');
  const invSorted = [...inventory].sort().join(',');
  const hsSorted = [...triggeredHotspots].sort().join(',');
  return `${sceneId}|V:${varEntries}|I:${invSorted}|H:${hsSorted}`;
}

/**
 * Applies any craftable recipes automatically as available player inventory transitions
 * so conditional locks requiring fused items are accurately evaluated.
 */
function expandCraftableInventory(
  project: VNProject,
  inventory: string[]
): { inventory: string[]; craftedNames: string[] } {
  let nextInv = [...inventory];
  const craftedNames: string[] = [];
  const recipes = project.itemRecipes || [];
  let changed = true;
  let guard = 0;

  while (changed && guard < 20) {
    changed = false;
    guard++;
    for (const r of recipes) {
      if (
        nextInv.includes(r.itemAId) &&
        nextInv.includes(r.itemBId) &&
        !nextInv.includes(r.resultItemId)
      ) {
        if (r.consumeIngredients !== false) {
          nextInv = nextInv.filter((id) => id !== r.itemAId && id !== r.itemBId);
        }
        nextInv.push(r.resultItemId);
        craftedNames.push(r.resultItemId);
        changed = true;
      }
    }
  }
  return { inventory: nextInv, craftedNames };
}

/**
 * Executes a scene's sequential displayable dialogues identically to VNPlayer.tsx.
 */
function executeSceneDialogues(
  scene: VNScene,
  vars: Record<string, number>,
  inv: string[]
): { variables: Record<string, number>; inventory: string[] } {
  let nextVars = { ...vars };
  let nextInv = [...inv];

  for (const d of scene.dialogues || []) {
    if (!shouldDisplayDialogue(d, nextVars, nextInv)) continue;
    if (d.variableEffects) {
      Object.entries(d.variableEffects).forEach(([k, delta]) => {
        nextVars[k] = (nextVars[k] ?? 0) + delta;
      });
    }
    if (d.itemRewardId && !nextInv.includes(d.itemRewardId)) {
      const existsInCatalog = (scene && true) && d.itemRewardId;
      if (existsInCatalog) {
        nextInv.push(d.itemRewardId);
      }
    }
  }
  return { variables: nextVars, inventory: nextInv };
}

/**
 * Resolves ending using exact VNPlayer `triggerEnding` priority rules.
 */
function resolveEndingForScene(
  project: VNProject,
  scene: VNScene,
  variables: Record<string, number>
): VNEnding | undefined {
  if (scene.endingId) {
    const direct = (project.endings || []).find((e) => e.id === scene.endingId);
    if (direct) return direct;
  }
  const byCondition = (project.endings || []).find((e) => {
    if (!e.requiredConditions || e.requiredConditions.length === 0) return false;
    return e.requiredConditions.every((cond) => evaluateVariableCondition(cond, variables));
  });
  return byCondition || project.endings?.[0];
}

/**
 * Runs a bounded headless progression simulation over a VNProject.
 */
export function simulateProjectRoutes(
  project: VNProject,
  options?: RouteSimulatorOptions
): RouteSimulationReport {
  const maxStates = Math.max(1, options?.maxStates ?? 2500);
  const maxDepth = Math.max(1, options?.maxDepth ?? 40);

  const sceneMap = new Map<string, VNScene>();
  (project.scenes || []).forEach((s) => sceneMap.set(s.id, s));

  const initVars: Record<string, number> = {};
  (project.variables || []).forEach((v) => {
    initVars[v.key] = v.initialValue;
  });

  const visitedKeys = new Set<string>();
  const reachableScenes = new Set<string>();
  const reachedEndings = new Map<string, ReachableEndingTrace>();
  const softLocks: RouteSoftLock[] = [];
  const softLockSeenScenes = new Set<string>();
  const loopEdgesSeen = new Set<string>();
  const loopsObserved: Array<{ fromSceneId: string; toSceneId: string; via: string }> = [];

  // Track which choices/hotspots were seen in reachable scenes and whether they ever unlocked
  const encounteredChoices = new Map<string, { scene: VNScene; choice: VNChoice; everUnlocked: boolean; lastReason: string }>();
  const encounteredHotspots = new Map<string, { scene: VNScene; hotspot: VNHotspot; everUnlocked: boolean; lastReason: string }>();

  let inconclusive = false;
  let inconclusiveReason: string | undefined;
  let maxDepthReached = 0;
  let exploredStates = 0;

  const firstScene = sceneMap.get(project.initialSceneId) || project.scenes?.[0];
  if (!firstScene) {
    return {
      engineVersion: ENGINE_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      projectId: project.id,
      projectTitle: project.title,
      generatedAt: new Date().toISOString(),
      inconclusive: true,
      inconclusiveReason: 'Projeto não possui cena inicial nem cenas definidas.',
      limits: { maxStates, maxDepth },
      metrics: {
        exploredStates: 0,
        maxDepthReached: 0,
        totalScenes: 0,
        reachableScenesCount: 0,
        unreachableScenesCount: 0,
        totalEndings: (project.endings || []).length,
        reachableEndingsCount: 0,
        softLocksCount: 0,
        loopsObservedCount: 0,
      },
      reachableSceneIds: [],
      unreachableScenes: [],
      reachableEndings: [],
      unreachableEndings: (project.endings || []).map((e) => ({
        endingId: e.id,
        endingTitle: e.title,
        reason: 'Nenhuma cena válida para iniciar a simulação.',
      })),
      neverUnlockedTriggers: [],
      softLocks: [],
      loopsObserved: [],
    };
  }

  const queue: SimState[] = [
    {
      sceneId: firstScene.id,
      variables: initVars,
      inventory: [],
      triggeredHotspots: [],
      depth: 0,
      pathSceneIds: [firstScene.id],
      trace: [
        {
          sceneId: firstScene.id,
          sceneTitle: firstScene.title,
          actionType: 'start',
          actionLabel: `Início em "${firstScene.title}"`,
        },
      ],
    },
  ];

  while (queue.length > 0) {
    if (exploredStates >= maxStates) {
      inconclusive = true;
      inconclusiveReason = `Limite de ${maxStates} estados explorados atingido antes de esgotar todas as ramificações possíveis.`;
      break;
    }

    const current = queue.shift()!;
    const scene = sceneMap.get(current.sceneId);
    if (!scene) continue;

    // Note: dialogues execute on entering a scene (if scene hasn't just looped within PAC sub-step)
    const afterDial = executeSceneDialogues(scene, current.variables, current.inventory);
    const crafted = expandCraftableInventory(project, afterDial.inventory);
    const stateVars = afterDial.variables;
    const stateInv = crafted.inventory;

    const stateKey = canonicalStateKey(
      scene.id,
      stateVars,
      stateInv,
      current.triggeredHotspots
    );
    if (visitedKeys.has(stateKey)) continue;
    visitedKeys.add(stateKey);
    exploredStates++;
    reachableScenes.add(scene.id);
    if (current.depth > maxDepthReached) maxDepthReached = current.depth;

    if (current.depth >= maxDepth) {
      inconclusive = true;
      inconclusiveReason = `Profundidade máxima (${maxDepth} transições) atingida em "${scene.title}".`;
      continue;
    }

    // Check ending scene
    if (scene.isEnding) {
      const resolvedEnding = resolveEndingForScene(project, scene, stateVars);
      if (resolvedEnding && !reachedEndings.has(resolvedEnding.id)) {
        reachedEndings.set(resolvedEnding.id, {
          endingId: resolvedEnding.id,
          endingTitle: resolvedEnding.title,
          endingType: resolvedEnding.type,
          sampleSteps: [
            ...current.trace,
            {
              sceneId: scene.id,
              sceneTitle: scene.title,
              actionType: 'ending',
              actionLabel: `Final alcançado: ${resolvedEnding.title}`,
            },
          ],
          finalVariables: { ...stateVars },
          finalInventory: [...stateInv],
        });
      }
      continue;
    }

    let outgoingTransitionsFromState = 0;

    // Evaluate PAC hotspots if scene is point_and_click
    if (scene.mode === 'point_and_click' && Array.isArray(scene.hotspots)) {
      for (const hs of scene.hotspots) {
        if (hs.consumedOnce && current.triggeredHotspots.includes(hs.id)) continue;

        const hsKey = `${scene.id}::${hs.id}`;
        const isLocked = Boolean(hs.requiredItemId && !stateInv.includes(hs.requiredItemId));
        const prevRecord = encounteredHotspots.get(hsKey);

        if (isLocked) {
          if (!prevRecord) {
            encounteredHotspots.set(hsKey, {
              scene,
              hotspot: hs,
              everUnlocked: false,
              lastReason: hs.requiredItemFailedMessage || `Requer item: ${hs.requiredItemId}`,
            });
          }
          continue;
        }

        encounteredHotspots.set(hsKey, {
          scene,
          hotspot: hs,
          everUnlocked: true,
          lastReason: '',
        });

        const nextVars = { ...stateVars };
        if (hs.variableEffects) {
          Object.entries(hs.variableEffects).forEach(([k, delta]) => {
            nextVars[k] = (nextVars[k] ?? 0) + delta;
          });
        }
        let nextInv = [...stateInv];
        if (hs.itemRewardId && !nextInv.includes(hs.itemRewardId)) {
          nextInv.push(hs.itemRewardId);
        }
        nextInv = expandCraftableInventory(project, nextInv).inventory;

        const nextHotspots = hs.consumedOnce
          ? [...current.triggeredHotspots, hs.id]
          : [...current.triggeredHotspots];

        const targetId = hs.targetSceneId || scene.id;
        if (hs.targetSceneId && current.pathSceneIds.includes(hs.targetSceneId)) {
          const edgeKey = `${scene.id}->${hs.targetSceneId}::hs:${hs.id}`;
          if (!loopEdgesSeen.has(edgeKey)) {
            loopEdgesSeen.add(edgeKey);
            loopsObserved.push({
              fromSceneId: scene.id,
              toSceneId: hs.targetSceneId,
              via: `Hotspot "${hs.title}"`,
            });
          }
        }

        outgoingTransitionsFromState++;
        queue.push({
          sceneId: targetId,
          variables: nextVars,
          inventory: nextInv,
          triggeredHotspots: nextHotspots,
          depth: current.depth + 1,
          pathSceneIds: hs.targetSceneId ? [...current.pathSceneIds, targetId] : current.pathSceneIds,
          trace: [
            ...current.trace,
            {
              sceneId: scene.id,
              sceneTitle: scene.title,
              actionType: 'pac_hotspot',
              actionLabel: `Hotspot PAC: "${hs.title}"`,
            },
          ],
        });
      }
    }

    // Evaluate scene choices
    const choices = scene.choices || [];
    for (const ch of choices) {
      const chKey = `${scene.id}::${ch.id}`;
      const lock = evaluateChoiceLock(ch, stateVars, stateInv);
      const prevRecord = encounteredChoices.get(chKey);

      if (lock.isLocked) {
        if (!prevRecord) {
          encounteredChoices.set(chKey, {
            scene,
            choice: ch,
            everUnlocked: false,
            lastReason: lock.reason || 'Condição não atingida',
          });
        }
        continue;
      }

      encounteredChoices.set(chKey, {
        scene,
        choice: ch,
        everUnlocked: true,
        lastReason: '',
      });

      if (!sceneMap.has(ch.targetSceneId)) continue;

      const nextVars = { ...stateVars };
      if (ch.variableEffects) {
        Object.entries(ch.variableEffects).forEach(([k, delta]) => {
          nextVars[k] = (nextVars[k] ?? 0) + delta;
        });
      }

      let nextInv = [...stateInv];
      (ch.itemRewards || []).forEach((id) => {
        if (!nextInv.includes(id)) nextInv.push(id);
      });
      if (ch.itemRemovals && ch.itemRemovals.length > 0) {
        nextInv = nextInv.filter((id) => !ch.itemRemovals!.includes(id));
      }
      nextInv = expandCraftableInventory(project, nextInv).inventory;

      if (current.pathSceneIds.includes(ch.targetSceneId)) {
        const edgeKey = `${scene.id}->${ch.targetSceneId}::ch:${ch.id}`;
        if (!loopEdgesSeen.has(edgeKey)) {
          loopEdgesSeen.add(edgeKey);
          loopsObserved.push({
            fromSceneId: scene.id,
            toSceneId: ch.targetSceneId,
            via: `Escolha "${ch.text}"`,
          });
        }
      }

      outgoingTransitionsFromState++;
      queue.push({
        sceneId: ch.targetSceneId,
        variables: nextVars,
        inventory: nextInv,
        triggeredHotspots: [...current.triggeredHotspots],
        depth: current.depth + 1,
        pathSceneIds: [...current.pathSceneIds, ch.targetSceneId],
        trace: [
          ...current.trace,
          {
            sceneId: scene.id,
            sceneTitle: scene.title,
            actionType: 'choice',
            actionLabel: `Escolha: "${ch.text}"`,
          },
        ],
      });
    }

    // Direct nextSceneId when choices is empty
    if (scene.mode !== 'point_and_click' && choices.length === 0 && scene.nextSceneId && sceneMap.has(scene.nextSceneId)) {
      if (current.pathSceneIds.includes(scene.nextSceneId)) {
        const edgeKey = `${scene.id}->${scene.nextSceneId}::next`;
        if (!loopEdgesSeen.has(edgeKey)) {
          loopEdgesSeen.add(edgeKey);
          loopsObserved.push({
            fromSceneId: scene.id,
            toSceneId: scene.nextSceneId,
            via: 'nextSceneId direto',
          });
        }
      }
      outgoingTransitionsFromState++;
      queue.push({
        sceneId: scene.nextSceneId,
        variables: { ...stateVars },
        inventory: [...stateInv],
        triggeredHotspots: [...current.triggeredHotspots],
        depth: current.depth + 1,
        pathSceneIds: [...current.pathSceneIds, scene.nextSceneId],
        trace: [
          ...current.trace,
          {
            sceneId: scene.id,
            sceneTitle: scene.title,
            actionType: 'next_scene',
            actionLabel: `Avanço automático para "${sceneMap.get(scene.nextSceneId)?.title || scene.nextSceneId}"`,
          },
        ],
      });
    }

    // Soft-lock detection in live simulation
    if (outgoingTransitionsFromState === 0 && !softLockSeenScenes.has(scene.id)) {
      softLockSeenScenes.add(scene.id);
      softLocks.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        reason:
          choices.length > 0
            ? 'Nenhuma escolha estava desbloqueada neste estado da simulação.'
            : 'Cena não é Final e não possui nenhuma saída válida disponível.',
        traceToSoftLock: current.trace,
      });
    }
  }

  const unreachableScenes = (project.scenes || [])
    .filter((s) => !reachableScenes.has(s.id))
    .map((s) => ({ id: s.id, title: s.title }));

  const unreachableEndings: UnreachableEndingDetail[] = (project.endings || [])
    .filter((e) => !reachedEndings.has(e.id))
    .map((e) => {
      const linkedScene = (project.scenes || []).find((s) => s.isEnding && s.endingId === e.id);
      const hasDynamicEndingScene = (project.scenes || []).some(
        (s) => s.isEnding && !s.endingId && reachableScenes.has(s.id)
      );
      let reason = 'Nenhuma rota simulada alcançou este desfecho.';
      if (linkedScene && !reachableScenes.has(linkedScene.id)) {
        reason = `A cena vinculada ("${linkedScene.title}") não é alcançável a partir do início.`;
      } else if (!linkedScene && !hasDynamicEndingScene) {
        reason = 'Não há cena isEnding vinculada nem cena final dinâmica alcançável.';
      } else if (e.requiredConditions && e.requiredConditions.length > 0) {
        reason = `Condições exigidas (${e.requiredConditions
          .map((c) => `${c.variableKey} ${c.operator} ${c.value}`)
          .join(' E ')}) não foram satisfeitas em nenhuma rota simulada.`;
      }
      return {
        endingId: e.id,
        endingTitle: e.title,
        reason,
      };
    });

  const neverUnlockedTriggers: LockedTriggerReport[] = [];
  encounteredChoices.forEach((rec) => {
    if (!rec.everUnlocked) {
      neverUnlockedTriggers.push({
        sceneId: rec.scene.id,
        sceneTitle: rec.scene.title,
        elementType: 'choice',
        elementId: rec.choice.id,
        elementLabel: rec.choice.text,
        reason: rec.lastReason,
      });
    }
  });
  encounteredHotspots.forEach((rec) => {
    if (!rec.everUnlocked) {
      neverUnlockedTriggers.push({
        sceneId: rec.scene.id,
        sceneTitle: rec.scene.title,
        elementType: 'hotspot',
        elementId: rec.hotspot.id,
        elementLabel: rec.hotspot.title,
        reason: rec.lastReason,
      });
    }
  });

  return {
    engineVersion: ENGINE_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projectId: project.id,
    projectTitle: project.title,
    generatedAt: new Date().toISOString(),
    inconclusive,
    inconclusiveReason,
    limits: { maxStates, maxDepth },
    metrics: {
      exploredStates,
      maxDepthReached,
      totalScenes: (project.scenes || []).length,
      reachableScenesCount: reachableScenes.size,
      unreachableScenesCount: unreachableScenes.length,
      totalEndings: (project.endings || []).length,
      reachableEndingsCount: reachedEndings.size,
      softLocksCount: softLocks.length,
      loopsObservedCount: loopsObserved.length,
    },
    reachableSceneIds: Array.from(reachableScenes),
    unreachableScenes,
    reachableEndings: Array.from(reachedEndings.values()),
    unreachableEndings,
    neverUnlockedTriggers,
    softLocks,
    loopsObserved,
  };
}
