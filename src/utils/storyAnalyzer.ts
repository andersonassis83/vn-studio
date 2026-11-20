/**
 * VN Studio - Deterministic Story Graph & QA Reachability Analyzer
 * Detects orphan scenes, dead-ends, broken links, item soft-locks, variable bounds, and unreachable endings.
 */

import { VNProject, VNScene, VNVariableCondition } from '../types/vn';

export interface StoryBrokenLink {
  sourceSceneId: string;
  sourceSceneTitle: string;
  linkType: 'choice' | 'nextSceneId' | 'hotspot';
  label: string;
  missingTargetId: string;
}

export interface StoryItemSoftLock {
  itemId: string;
  usedInSceneId: string;
  usedInSceneTitle: string;
  context: string;
}

export interface VariableReachBounds {
  key: string;
  name: string;
  initialValue: number;
  minPossible: number;
  maxPossible: number;
}

export interface EndingReachability {
  endingId: string;
  endingTitle: string;
  hasSceneLinked: boolean;
  linkedSceneReachable: boolean;
  conditionsMathematicallyReachable: boolean;
  unmetDetails: string[];
}

export interface StoryQAReport {
  totalScenes: number;
  reachableSceneIds: Set<string>;
  orphanScenes: VNScene[];
  deadEndScenes: VNScene[];
  brokenLinks: StoryBrokenLink[];
  itemSoftLocks: StoryItemSoftLock[];
  variableBounds: VariableReachBounds[];
  endingReachability: EndingReachability[];
  healthScore: number; // 0 - 100
  totalIssues: number;
}

function getSceneOutgoingLinks(scene: VNScene): Array<{ targetId: string; label: string; type: 'choice' | 'nextSceneId' | 'hotspot' }> {
  const links: Array<{ targetId: string; label: string; type: 'choice' | 'nextSceneId' | 'hotspot' }> = [];
  scene.choices.forEach((c) => {
    if (c.targetSceneId) {
      links.push({ targetId: c.targetSceneId, label: c.text, type: 'choice' });
    }
  });
  if (scene.nextSceneId) {
    links.push({ targetId: scene.nextSceneId, label: 'Próxima cena direta', type: 'nextSceneId' });
  }
  (scene.hotspots || []).forEach((h) => {
    if (h.actionType === 'change_scene' && h.targetSceneId) {
      links.push({ targetId: h.targetSceneId, label: h.title, type: 'hotspot' });
    }
  });
  return links;
}

function checkConditionWithinBounds(
  cond: VNVariableCondition,
  boundsMap: Record<string, VariableReachBounds>
): boolean {
  const b = boundsMap[cond.variableKey];
  if (!b) return false;
  switch (cond.operator) {
    case '>=':
      return b.maxPossible >= cond.value;
    case '>':
      return b.maxPossible > cond.value;
    case '<=':
      return b.minPossible <= cond.value;
    case '<':
      return b.minPossible < cond.value;
    case '==':
      return cond.value >= b.minPossible && cond.value <= b.maxPossible;
    case '!=':
      return b.minPossible !== cond.value || b.maxPossible !== cond.value;
    default:
      return true;
  }
}

export function analyzeStoryGraph(project: VNProject): StoryQAReport {
  const sceneMap = new Map<string, VNScene>();
  project.scenes.forEach((s) => sceneMap.set(s.id, s));

  // 1. BFS Reachability from initialSceneId
  const reachableSceneIds = new Set<string>();
  const queue: string[] = [];
  if (project.initialSceneId && sceneMap.has(project.initialSceneId)) {
    reachableSceneIds.add(project.initialSceneId);
    queue.push(project.initialSceneId);
  }

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const scene = sceneMap.get(currId);
    if (!scene) continue;
    const links = getSceneOutgoingLinks(scene);
    for (const link of links) {
      if (sceneMap.has(link.targetId) && !reachableSceneIds.has(link.targetId)) {
        reachableSceneIds.add(link.targetId);
        queue.push(link.targetId);
      }
    }
  }

  // 2. Orphan scenes, Dead ends, Broken links
  const orphanScenes: VNScene[] = [];
  const deadEndScenes: VNScene[] = [];
  const brokenLinks: StoryBrokenLink[] = [];

  project.scenes.forEach((scene) => {
    if (!reachableSceneIds.has(scene.id)) {
      orphanScenes.push(scene);
    }

    const links = getSceneOutgoingLinks(scene);
    links.forEach((link) => {
      if (!sceneMap.has(link.targetId)) {
        brokenLinks.push({
          sourceSceneId: scene.id,
          sourceSceneTitle: scene.title,
          linkType: link.type,
          label: link.label,
          missingTargetId: link.targetId,
        });
      }
    });

    const validOutgoing = links.filter((l) => sceneMap.has(l.targetId));
    if (!scene.isEnding && validOutgoing.length === 0) {
      deadEndScenes.push(scene);
    }
  });

  // 3. Item acquisition vs Item requirements (Soft-lock detection)
  const obtainableItemIds = new Set<string>();
  project.scenes.forEach((s) => {
    s.dialogues.forEach((d) => {
      if (d.itemRewardId) obtainableItemIds.add(d.itemRewardId);
    });
    s.choices.forEach((c) => {
      (c.itemRewards || []).forEach((id) => obtainableItemIds.add(id));
    });
    (s.hotspots || []).forEach((h) => {
      if (h.itemRewardId) obtainableItemIds.add(h.itemRewardId);
    });
  });
  (project.itemRecipes || []).forEach((r) => {
    if (r.resultItemId) obtainableItemIds.add(r.resultItemId);
  });

  const itemSoftLocks: StoryItemSoftLock[] = [];
  project.scenes.forEach((s) => {
    s.choices.forEach((c) => {
      if (c.requiredItemId && !obtainableItemIds.has(c.requiredItemId)) {
        itemSoftLocks.push({
          itemId: c.requiredItemId,
          usedInSceneId: s.id,
          usedInSceneTitle: s.title,
          context: `Escolha "${c.text}"`,
        });
      }
    });
    (s.hotspots || []).forEach((h) => {
      if (h.requiredItemId && !obtainableItemIds.has(h.requiredItemId)) {
        itemSoftLocks.push({
          itemId: h.requiredItemId,
          usedInSceneId: s.id,
          usedInSceneTitle: s.title,
          context: `Hotspot "${h.title}"`,
        });
      }
    });
    s.dialogues.forEach((d, idx) => {
      if (d.requiredItemId && !obtainableItemIds.has(d.requiredItemId)) {
        itemSoftLocks.push({
          itemId: d.requiredItemId,
          usedInSceneId: s.id,
          usedInSceneTitle: s.title,
          context: `Fala #${idx + 1} (${d.speaker})`,
        });
      }
    });
  });

  // 4. Variable Min/Max Reach Bounds Analysis
  const boundsMap: Record<string, VariableReachBounds> = {};
  project.variables.forEach((v) => {
    boundsMap[v.key] = {
      key: v.key,
      name: v.name,
      initialValue: v.initialValue,
      minPossible: v.initialValue,
      maxPossible: v.initialValue,
    };
  });

  const applyEffectToBounds = (effects?: Record<string, number>) => {
    if (!effects) return;
    Object.entries(effects).forEach(([k, delta]) => {
      if (!boundsMap[k]) {
        boundsMap[k] = {
          key: k,
          name: k,
          initialValue: 0,
          minPossible: 0,
          maxPossible: 0,
        };
      }
      if (delta > 0) boundsMap[k].maxPossible += delta;
      if (delta < 0) boundsMap[k].minPossible += delta;
    });
  };

  project.scenes.forEach((s) => {
    if (!reachableSceneIds.has(s.id)) return;
    s.dialogues.forEach((d) => applyEffectToBounds(d.variableEffects));
    s.choices.forEach((c) => applyEffectToBounds(c.variableEffects));
    (s.hotspots || []).forEach((h) => applyEffectToBounds(h.variableEffects));
  });

  // Also include usable item effects
  (project.items || []).forEach((it) => {
    if (it.usable && it.variableEffectsOnUse) {
      applyEffectToBounds(it.variableEffectsOnUse);
    }
  });

  // Clamp against declared variable min/max
  project.variables.forEach((v) => {
    const b = boundsMap[v.key];
    if (!b) return;
    if (typeof v.min === 'number') b.minPossible = Math.max(v.min, b.minPossible);
    if (typeof v.max === 'number') b.maxPossible = Math.min(v.max, b.maxPossible);
  });

  const variableBounds = Object.values(boundsMap);

  // 5. Ending Reachability Check
  const endingReachability: EndingReachability[] = project.endings.map((ending) => {
    const linkedScenes = project.scenes.filter(
      (s) => s.isEnding && s.endingId === ending.id
    );
    const hasSceneLinked = linkedScenes.length > 0;
    const linkedSceneReachable = linkedScenes.some((s) =>
      reachableSceneIds.has(s.id)
    );

    const unmetDetails: string[] = [];
    if (!hasSceneLinked) {
      unmetDetails.push('Nenhuma cena marcada com este Final.');
    } else if (!linkedSceneReachable) {
      unmetDetails.push('Cena do final está isolada do início (órfã).');
    }

    let conditionsMathematicallyReachable = true;
    (ending.requiredConditions || []).forEach((cond) => {
      if (!checkConditionWithinBounds(cond, boundsMap)) {
        conditionsMathematicallyReachable = false;
        const b = boundsMap[cond.variableKey];
        if (!b) {
          unmetDetails.push(`Variável "${cond.variableKey}" não existe.`);
        } else {
          unmetDetails.push(
            `Condição ${cond.variableKey} ${cond.operator} ${cond.value} fora do alcance (${b.minPossible} a ${b.maxPossible}).`
          );
        }
      }
    });

    return {
      endingId: ending.id,
      endingTitle: ending.title,
      hasSceneLinked,
      linkedSceneReachable,
      conditionsMathematicallyReachable,
      unmetDetails,
    };
  });

  const totalIssues =
    orphanScenes.length +
    deadEndScenes.length +
    brokenLinks.length +
    itemSoftLocks.length +
    endingReachability.filter((e) => e.unmetDetails.length > 0).length;

  const penalty =
    brokenLinks.length * 15 +
    itemSoftLocks.length * 15 +
    deadEndScenes.length * 10 +
    orphanScenes.length * 8 +
    endingReachability.filter((e) => e.unmetDetails.length > 0).length * 8;

  const healthScore = Math.max(0, Math.min(100, 100 - penalty));

  return {
    totalScenes: project.scenes.length,
    reachableSceneIds,
    orphanScenes,
    deadEndScenes,
    brokenLinks,
    itemSoftLocks,
    variableBounds,
    endingReachability,
    healthScore,
    totalIssues,
  };
}
