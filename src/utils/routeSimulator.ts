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
  applyChoiceEffects,
  applyCombineItems,
  applyHotspotEffects,
  applyUseItem,
  applyVariableEffects,
  buildInitialVariables,
  evaluateChoiceLock,
  findNextDisplayableDialogueIndex,
  resolveEndingForScene,
} from './storyUtils';

export interface RouteTraceStep {
  sceneId: string;
  sceneTitle: string;
  actionType: 'start' | 'choice' | 'next_scene' | 'pac_hotspot' | 'craft' | 'use_item' | 'ending';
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
  phase: 'enter' | 'explore';
  sceneId: string;
  variables: Record<string, number>;
  inventory: string[];
  triggeredHotspots: string[];
  completedDialogueIds: string[];
  visitedSceneIds: string[];
  depth: number;
  pathSceneIds: string[];
  trace: RouteTraceStep[];
}

function canonicalStateKey(
  phase: 'enter' | 'explore',
  sceneId: string,
  variables: Record<string, number>,
  inventory: string[],
  triggeredHotspots: string[],
  completedDialogueIds: string[] = [],
  visitedSceneIds: string[] = []
): string {
  const varEntries = Object.keys(variables)
    .sort()
    .map((k) => `${k}=${variables[k]}`)
    .join(',');
  const invSorted = [...inventory].sort().join(',');
  const hsSorted = [...triggeredHotspots].sort().join(',');
  const dlgSorted = [...completedDialogueIds].sort().join(',');
  const visSorted = [...visitedSceneIds].sort().join(',');
  return `${phase}|${sceneId}|V:${varEntries}|I:${invSorted}|H:${hsSorted}|D:${dlgSorted}|S:${visSorted}`;
}

function recordsEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => a[k] === b[k]);
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, idx) => v === b[idx]);
}

/**
 * Executes a scene's sequential displayable dialogues once upon entering the scene,
 * using the exact findNextDisplayableDialogueIndex order as VNPlayer.tsx.
 */
function executeSceneEntryDialogues(
  project: VNProject,
  scene: VNScene,
  vars: Record<string, number>,
  inv: string[],
  triggeredHotspots: string[],
  completedDialogueIds: string[],
  visitedSceneIds: string[]
): { variables: Record<string, number>; inventory: string[]; completedDialogueIds: string[] } {
  let nextVars = { ...vars };
  let nextInv = [...inv];
  const nextCompleted = [...completedDialogueIds];

  let idx = findNextDisplayableDialogueIndex(
    scene,
    0,
    nextVars,
    nextInv,
    triggeredHotspots,
    nextCompleted,
    visitedSceneIds
  );
  while (idx >= 0) {
    const d = scene.dialogues[idx];
    if (d.id && (d.once || d.role === 'intro') && !nextCompleted.includes(d.id)) {
      nextCompleted.push(d.id);
    }
    if (d.variableEffects) {
      nextVars = applyVariableEffects(nextVars, d.variableEffects, project.variables).variables;
    }
    if (Array.isArray(d.itemRemovals) && d.itemRemovals.length > 0) {
      nextInv = nextInv.filter((id) => !d.itemRemovals!.includes(id));
    }
    if (d.itemRewardId && !nextInv.includes(d.itemRewardId)) {
      nextInv.push(d.itemRewardId);
    }
    idx = findNextDisplayableDialogueIndex(
      scene,
      idx + 1,
      nextVars,
      nextInv,
      triggeredHotspots,
      nextCompleted,
      visitedSceneIds
    );
  }

  return { variables: nextVars, inventory: nextInv, completedDialogueIds: nextCompleted };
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

  const initVars = buildInitialVariables(project);
  const itemCatalog = project.items || [];
  const recipes = project.itemRecipes || [];
  const inventoryFooterActive = project.settings?.showInventoryFooter !== false;

  const visitedKeys = new Set<string>();
  const reachableScenes = new Set<string>();
  const reachedEndings = new Map<string, ReachableEndingTrace>();
  const softLocks: RouteSoftLock[] = [];
  const softLockSeenScenes = new Set<string>();
  const loopEdgesSeen = new Set<string>();
  const loopsObserved: Array<{ fromSceneId: string; toSceneId: string; via: string }> = [];

  // Track which choices/hotspots were seen in reachable scenes and whether they ever unlocked
  const encounteredChoices = new Map<
    string,
    { scene: VNScene; choice: VNChoice; everUnlocked: boolean; lastReason: string }
  >();
  const encounteredHotspots = new Map<
    string,
    { scene: VNScene; hotspot: VNHotspot; everUnlocked: boolean; lastReason: string }
  >();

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
      phase: 'enter',
      sceneId: firstScene.id,
      variables: initVars,
      inventory: [],
      triggeredHotspots: [],
      completedDialogueIds: [],
      visitedSceneIds: [],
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

    // Entry dialogues run ONLY on phase === 'enter'; in-scene 'explore' steps never replay entry effects.
    const postEntry =
      current.phase === 'enter'
        ? executeSceneEntryDialogues(
            project,
            scene,
            current.variables,
            current.inventory,
            current.triggeredHotspots,
            current.completedDialogueIds,
            current.visitedSceneIds
          )
        : {
            variables: { ...current.variables },
            inventory: [...current.inventory],
            completedDialogueIds: [...current.completedDialogueIds],
          };

    const stateVars = postEntry.variables;
    const stateInv = postEntry.inventory;
    const stateCompletedDialogues = postEntry.completedDialogueIds;

    const stateKey = canonicalStateKey(
      current.phase,
      scene.id,
      stateVars,
      stateInv,
      current.triggeredHotspots,
      stateCompletedDialogues,
      current.visitedSceneIds
    );
    if (visitedKeys.has(stateKey)) continue;
    visitedKeys.add(stateKey);
    exploredStates++;
    reachableScenes.add(scene.id);
    if (current.depth > maxDepthReached) maxDepthReached = current.depth;

    // Check ending BEFORE depth limit so endings reached at depth === maxDepth resolve cleanly
    if (scene.isEnding) {
      const resolvedEnding = resolveEndingForScene(project, scene.endingId, stateVars);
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

    if (current.depth >= maxDepth) {
      inconclusive = true;
      inconclusiveReason = `Profundidade máxima (${maxDepth} transições) atingida em "${scene.title}".`;
      continue;
    }

    let outgoingTransitionsFromState = 0;

    // 1. Optional inventory actions (available only when inventory footer HUD is enabled)
    if (inventoryFooterActive) {
      // 1a. Usable items
      for (const itemId of stateInv) {
        const itemDef = itemCatalog.find((it) => it.id === itemId);
        if (!itemDef || !itemDef.usable) continue;

        const useRes = applyUseItem(itemDef, stateVars, stateInv, project.variables);
        const stateChanged =
          !recordsEqual(useRes.variables, stateVars) ||
          !arraysEqual(useRes.inventory, stateInv);
        if (!stateChanged) continue;

        const nextKey = canonicalStateKey(
          'explore',
          scene.id,
          useRes.variables,
          useRes.inventory,
          current.triggeredHotspots,
          stateCompletedDialogues,
          current.visitedSceneIds
        );
        if (!visitedKeys.has(nextKey)) {
          outgoingTransitionsFromState++;
          queue.push({
            phase: 'explore',
            sceneId: scene.id,
            variables: useRes.variables,
            inventory: useRes.inventory,
            triggeredHotspots: [...current.triggeredHotspots],
            completedDialogueIds: [...stateCompletedDialogues],
            visitedSceneIds: [...current.visitedSceneIds],
            depth: current.depth + 1,
            pathSceneIds: current.pathSceneIds,
            trace: [
              ...current.trace,
              {
                sceneId: scene.id,
                sceneTitle: scene.title,
                actionType: 'use_item',
                actionLabel: `Usar item: "${itemDef.name}"`,
              },
            ],
          });
        }
      }

      // 1b. Optional Crafting recipes (never auto-fused)
      for (const recipe of recipes) {
        if (!stateInv.includes(recipe.itemAId) || !stateInv.includes(recipe.itemBId)) continue;
        const combRes = applyCombineItems(
          recipes,
          itemCatalog,
          recipe.itemAId,
          recipe.itemBId,
          stateInv
        );
        if (!combRes.fused) continue;

        const invChanged =
          !arraysEqual(combRes.inventory, stateInv) ||
          !stateInv.includes(recipe.resultItemId);
        if (!invChanged) continue;

        const nextKey = canonicalStateKey(
          'explore',
          scene.id,
          stateVars,
          combRes.inventory,
          current.triggeredHotspots,
          stateCompletedDialogues,
          current.visitedSceneIds
        );
        if (!visitedKeys.has(nextKey)) {
          outgoingTransitionsFromState++;
          const resName =
            itemCatalog.find((it) => it.id === recipe.resultItemId)?.name ||
            recipe.resultItemId;
          queue.push({
            phase: 'explore',
            sceneId: scene.id,
            variables: { ...stateVars },
            inventory: combRes.inventory,
            triggeredHotspots: [...current.triggeredHotspots],
            completedDialogueIds: [...stateCompletedDialogues],
            visitedSceneIds: [...current.visitedSceneIds],
            depth: current.depth + 1,
            pathSceneIds: current.pathSceneIds,
            trace: [
              ...current.trace,
              {
                sceneId: scene.id,
                sceneTitle: scene.title,
                actionType: 'craft',
                actionLabel: `Fusão: ${recipe.itemAId} + ${recipe.itemBId} → ${resName}`,
              },
            ],
          });
        }
      }
    }

    // 2. Evaluate PAC hotspots if scene is point_and_click
    if (scene.mode === 'point_and_click' && Array.isArray(scene.hotspots)) {
      for (const hs of scene.hotspots) {
        if (hs.consumedOnce && current.triggeredHotspots.includes(hs.id)) continue;

        const hsKey = `${scene.id}::${hs.id}`;
        const hsOutcome = applyHotspotEffects(
          hs,
          stateVars,
          stateInv,
          current.triggeredHotspots,
          project.variables,
          itemCatalog
        );
        const prevRecord = encounteredHotspots.get(hsKey);

        if (hsOutcome.blocked) {
          if (!prevRecord) {
            encounteredHotspots.set(hsKey, {
              scene,
              hotspot: hs,
              everUnlocked: false,
              lastReason: hsOutcome.reason || `Requer item: ${hs.requiredItemId}`,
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

        // Resolve dynamic conditional target first, falling back to hs.targetSceneId
        const resolvedDest = hsOutcome.resolvedTargetSceneId;
        if (resolvedDest && !sceneMap.has(resolvedDest)) {
          continue;
        }

        const leavesCurrentScene = Boolean(resolvedDest && resolvedDest !== scene.id);
        const targetId = leavesCurrentScene ? resolvedDest! : scene.id;
        const nextPhase: 'enter' | 'explore' = leavesCurrentScene ? 'enter' : 'explore';
        const nextVisited = leavesCurrentScene && !current.visitedSceneIds.includes(scene.id)
          ? [...current.visitedSceneIds, scene.id]
          : current.visitedSceneIds;

        // Non-leaving hotspots that neither consume once nor mutate vars/inventory change no state
        const changesLocalState =
          !recordsEqual(hsOutcome.variables, stateVars) ||
          !arraysEqual(hsOutcome.inventory, stateInv) ||
          !arraysEqual(hsOutcome.triggeredHotspots, current.triggeredHotspots);

        if (!leavesCurrentScene && !changesLocalState) {
          continue;
        }

        if (leavesCurrentScene && current.pathSceneIds.includes(targetId)) {
          const edgeKey = `${scene.id}->${targetId}::hs:${hs.id}`;
          if (!loopEdgesSeen.has(edgeKey)) {
            loopEdgesSeen.add(edgeKey);
            loopsObserved.push({
              fromSceneId: scene.id,
              toSceneId: targetId,
              via: `Hotspot "${hs.title}"`,
            });
          }
        }

        const nextKey = canonicalStateKey(
          nextPhase,
          targetId,
          hsOutcome.variables,
          hsOutcome.inventory,
          hsOutcome.triggeredHotspots,
          stateCompletedDialogues,
          nextVisited
        );
        if (!visitedKeys.has(nextKey)) {
          outgoingTransitionsFromState++;
          queue.push({
            phase: nextPhase,
            sceneId: targetId,
            variables: hsOutcome.variables,
            inventory: hsOutcome.inventory,
            triggeredHotspots: hsOutcome.triggeredHotspots,
            completedDialogueIds: [...stateCompletedDialogues],
            visitedSceneIds: [...nextVisited],
            depth: current.depth + 1,
            pathSceneIds: leavesCurrentScene
              ? [...current.pathSceneIds, targetId]
              : current.pathSceneIds,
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
        } else if (leavesCurrentScene) {
          // Exiting to an already-explored valid scene is NOT a soft-lock
          outgoingTransitionsFromState++;
        }
      }
    }

    // 3. Evaluate scene choices
    const choices = scene.choices || [];
    for (const ch of choices) {
      const chKey = `${scene.id}::${ch.id}`;
      const lock = evaluateChoiceLock(ch, stateVars, stateInv, itemCatalog, current.triggeredHotspots);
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

      const chOutcome = applyChoiceEffects(ch, stateVars, stateInv, project.variables);
      const nextVisited = ch.targetSceneId !== scene.id && !current.visitedSceneIds.includes(scene.id)
        ? [...current.visitedSceneIds, scene.id]
        : current.visitedSceneIds;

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
        phase: 'enter',
        sceneId: ch.targetSceneId,
        variables: chOutcome.variables,
        inventory: chOutcome.inventory,
        triggeredHotspots: [...current.triggeredHotspots],
        completedDialogueIds: [...stateCompletedDialogues],
        visitedSceneIds: [...nextVisited],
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

    // 4. Direct nextSceneId when choices is empty (only in non-PAC scenes)
    if (
      scene.mode !== 'point_and_click' &&
      choices.length === 0 &&
      scene.nextSceneId &&
      sceneMap.has(scene.nextSceneId)
    ) {
      const nextVisited = scene.nextSceneId !== scene.id && !current.visitedSceneIds.includes(scene.id)
        ? [...current.visitedSceneIds, scene.id]
        : current.visitedSceneIds;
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
        phase: 'enter',
        sceneId: scene.nextSceneId,
        variables: { ...stateVars },
        inventory: [...stateInv],
        triggeredHotspots: [...current.triggeredHotspots],
        completedDialogueIds: [...stateCompletedDialogues],
        visitedSceneIds: [...nextVisited],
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

    // 5. Soft-lock detection in live simulation
    if (outgoingTransitionsFromState === 0 && !softLockSeenScenes.has(scene.id)) {
      softLockSeenScenes.add(scene.id);
      softLocks.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        reason:
          scene.mode === 'point_and_click'
            ? 'Cena Point & Click sem saída desbloqueada neste estado da simulação.'
            : choices.length > 0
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
