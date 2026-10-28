/**
 * VN Studio - Smart Canvas Auto-Layout Engine
 * Computes elegant hierarchical DAG / column coordinates for scene nodes on the visual canvas.
 */

import { VNScene } from '../types/vn';

export interface CanvasPoint {
  x: number;
  y: number;
}

export const NODE_WIDTH = 320;
export const NODE_HEIGHT = 220;
export const HORIZONTAL_SPACING = 140;
export const VERTICAL_SPACING = 80;

/**
 * Computes clean (x, y) coordinates for all scenes in the story graph.
 * If forceAll is false, only assigns coordinates to scenes missing canvasPosition.
 */
export function computeCanvasAutoLayout(
  scenes: VNScene[],
  initialSceneId: string,
  forceAll: boolean = false
): Record<string, CanvasPoint> {
  const positions: Record<string, CanvasPoint> = {};

  if (!scenes || scenes.length === 0) return positions;

  // If not forcing all and scenes already have positions, preserve existing ones
  if (!forceAll) {
    let allHavePositions = true;
    scenes.forEach((s) => {
      if (s.canvasPosition && typeof s.canvasPosition.x === 'number' && typeof s.canvasPosition.y === 'number') {
        positions[s.id] = { ...s.canvasPosition };
      } else {
        allHavePositions = false;
      }
    });

    if (allHavePositions) {
      return positions;
    }
  }

  // Build adjacency list & in-degree map
  const adj: Record<string, string[]> = {};
  const inDegree: Record<string, number> = {};

  scenes.forEach((s) => {
    adj[s.id] = [];
    inDegree[s.id] = 0;
  });

  scenes.forEach((s) => {
    const targets = new Set<string>();
    s.choices.forEach((c) => {
      if (c.targetSceneId && adj[c.targetSceneId]) {
        targets.add(c.targetSceneId);
      }
    });
    if (s.nextSceneId && adj[s.nextSceneId]) {
      targets.add(s.nextSceneId);
    }

    targets.forEach((targetId) => {
      adj[s.id].push(targetId);
      inDegree[targetId] = (inDegree[targetId] || 0) + 1;
    });
  });

  // Determine starting nodes
  const rootId = scenes.find((s) => s.id === initialSceneId)?.id || scenes[0].id;
  const levels: Record<string, number> = {};
  const visited = new Set<string>();

  // BFS to assign levels
  levels[rootId] = 0;
  visited.add(rootId);
  const queue: string[] = [rootId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentLevel = levels[currentId];
    const neighbors = adj[currentId] || [];

    for (const nId of neighbors) {
      if (!visited.has(nId)) {
        visited.add(nId);
        levels[nId] = currentLevel + 1;
        queue.push(nId);
      } else {
        // If already visited, push to deeper level if needed
        if (levels[nId] <= currentLevel) {
          levels[nId] = Math.max(levels[nId], currentLevel + 1);
        }
      }
    }
  }

  // Any unvisited nodes (disconnected components)
  scenes.forEach((s) => {
    if (!visited.has(s.id)) {
      // Find maximum level so far
      const maxLvl = Math.max(0, ...Object.values(levels));
      levels[s.id] = maxLvl + 1;
      visited.add(s.id);
    }
  });

  // Group scenes by level
  const columns: Record<number, string[]> = {};
  scenes.forEach((s) => {
    const lvl = levels[s.id] ?? 0;
    if (!columns[lvl]) columns[lvl] = [];
    columns[lvl].push(s.id);
  });

  // Find max rows in any column to center smaller columns vertically
  const maxRowsInCol = Math.max(1, ...Object.values(columns).map((arr) => arr.length));

  // Compute final (x, y) coordinates
  const sortedColKeys = Object.keys(columns)
    .map(Number)
    .sort((a, b) => a - b);

  sortedColKeys.forEach((lvl) => {
    const sceneIdsInCol = columns[lvl];
    const colHeight = sceneIdsInCol.length * (NODE_HEIGHT + VERTICAL_SPACING);
    const totalMaxHeight = maxRowsInCol * (NODE_HEIGHT + VERTICAL_SPACING);
    const startY = 120 + Math.max(0, (totalMaxHeight - colHeight) / 3);

    sceneIdsInCol.forEach((id, rowIdx) => {
      // If we are not forcing and this scene already had a valid position, keep it
      if (!forceAll && positions[id]) {
        return;
      }

      positions[id] = {
        x: 100 + lvl * (NODE_WIDTH + HORIZONTAL_SPACING),
        y: startY + rowIdx * (NODE_HEIGHT + VERTICAL_SPACING),
      };
    });
  });

  return positions;
}
