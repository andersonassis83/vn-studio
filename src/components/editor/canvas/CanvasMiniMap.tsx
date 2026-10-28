/**
 * VN Studio - Interactive Canvas MiniMap
 * Displays an eagle-eye view of all story nodes and current viewport rectangle.
 */

import React from 'react';
import { VNScene } from '../../../types/vn';
import { CanvasPoint, NODE_WIDTH, NODE_HEIGHT } from '../../../utils/canvasAutoLayout';

interface CanvasMiniMapProps {
  scenes: VNScene[];
  nodePositions: Record<string, CanvasPoint>;
  initialSceneId: string;
  selectedSceneId: string | null;
  pan: CanvasPoint;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
  onCenterAt: (x: number, y: number) => void;
}

export const CanvasMiniMap: React.FC<CanvasMiniMapProps> = ({
  scenes,
  nodePositions,
  initialSceneId,
  selectedSceneId,
  pan,
  zoom,
  viewportWidth,
  viewportHeight,
  onCenterAt,
}) => {
  // Compute bounding box of all nodes
  const bounds = React.useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const allPositions = Object.values(nodePositions);
    if (allPositions.length === 0) {
      return { minX: 0, minY: 0, maxX: 1200, maxY: 800, width: 1200, height: 800 };
    }

    allPositions.forEach((pos) => {
      minX = Math.min(minX, pos.x);
      minY = Math.min(minY, pos.y);
      maxX = Math.max(maxX, pos.x + NODE_WIDTH);
      maxY = Math.max(maxY, pos.y + NODE_HEIGHT);
    });

    // Add margin
    const margin = 200;
    minX -= margin;
    minY -= margin;
    maxX += margin;
    maxY += margin;

    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(800, maxX - minX),
      height: Math.max(600, maxY - minY),
    };
  }, [nodePositions]);

  const mapWidth = 190;
  const mapHeight = 130;
  const scale = Math.min(mapWidth / bounds.width, mapHeight / bounds.height);

  // Viewport rectangle in canvas coordinates
  const viewX = -pan.x / zoom;
  const viewY = -pan.y / zoom;
  const viewW = viewportWidth / zoom;
  const viewH = viewportHeight / zoom;

  // Transform to minimap pixel coordinates
  const toMapX = (canvasX: number) => (canvasX - bounds.minX) * scale;
  const toMapY = (canvasY: number) => (canvasY - bounds.minY) * scale;

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const targetCanvasX = bounds.minX + clickX / scale;
    const targetCanvasY = bounds.minY + clickY / scale;

    onCenterAt(targetCanvasX, targetCanvasY);
  };

  return (
    <div
      onClick={handleMinimapClick}
      className="relative rounded-xl overflow-hidden bg-slate-950/85 backdrop-blur-md border border-slate-800 shadow-2xl cursor-crosshair select-none group transition-all hover:border-amber-500/50"
      style={{ width: mapWidth, height: mapHeight }}
      title="Mini-mapa do roteiro (clique para navegar)"
    >
      {/* Background grid dots */}
      <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:10px_10px]" />

      {/* Nodes on MiniMap */}
      {scenes.map((scene) => {
        const pos = nodePositions[scene.id];
        if (!pos) return null;

        const mx = toMapX(pos.x);
        const my = toMapY(pos.y);
        const mw = Math.max(6, NODE_WIDTH * scale);
        const mh = Math.max(4, NODE_HEIGHT * scale);
        const isInitial = scene.id === initialSceneId;
        const isSelected = scene.id === selectedSceneId;
        const isEnding = Boolean(scene.isEnding);

        return (
          <div
            key={scene.id}
            className={`absolute rounded-[2px] transition-colors pointer-events-none ${
              isSelected
                ? 'bg-amber-400 ring-2 ring-amber-400 z-10'
                : isInitial
                ? 'bg-amber-500/90'
                : isEnding
                ? 'bg-emerald-500/80'
                : 'bg-slate-600/80'
            }`}
            style={{
              left: `${mx}px`,
              top: `${my}px`,
              width: `${mw}px`,
              height: `${mh}px`,
            }}
          />
        );
      })}

      {/* Viewport Box */}
      <div
        className="absolute border border-amber-400/80 bg-amber-400/10 pointer-events-none rounded-[3px] shadow-[0_0_8px_rgba(251,191,36,0.3)] transition-all"
        style={{
          left: `${Math.max(0, Math.min(mapWidth - 10, toMapX(viewX)))}px`,
          top: `${Math.max(0, Math.min(mapHeight - 10, toMapY(viewY)))}px`,
          width: `${Math.min(mapWidth, Math.max(12, viewW * scale))}px`,
          height: `${Math.min(mapHeight, Math.max(8, viewH * scale))}px`,
        }}
      />

      <div className="absolute bottom-1 right-1.5 text-[9px] font-mono text-slate-400 bg-slate-900/80 px-1 rounded pointer-events-none">
        {Math.round(zoom * 100)}%
      </div>
    </div>
  );
};
