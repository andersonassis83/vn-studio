/**
 * VN Studio - Canvas Connection Lines (Edges & Dragging Wire)
 * Renders cubic bezier curves, branch labels, disconnect triggers, and active connection drawing.
 */

import React, { useState } from 'react';
import { VNScene } from '../../../types/vn';
import { CanvasPoint, NODE_WIDTH } from '../../../utils/canvasAutoLayout';
import { X, Lock } from 'lucide-react';

export interface DraggingWireState {
  sourceSceneId: string;
  sourceType: 'choice' | 'next';
  choiceIndex?: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface CanvasConnectionLinesProps {
  scenes: VNScene[];
  nodePositions: Record<string, CanvasPoint>;
  selectedSceneId: string | null;
  hoveredInputSceneId: string | null;
  draggingWire: DraggingWireState | null;
  onDisconnectEdge: (sourceSceneId: string, choiceIndex?: number) => void;
}

export const CanvasConnectionLines: React.FC<CanvasConnectionLinesProps> = ({
  scenes,
  nodePositions,
  selectedSceneId,
  hoveredInputSceneId,
  draggingWire,
  onDisconnectEdge,
}) => {
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);

  // Compute all existing edges
  const edges = React.useMemo(() => {
    const list: Array<{
      key: string;
      sourceSceneId: string;
      targetSceneId: string;
      choiceIndex?: number;
      type: 'choice' | 'next';
      label: string;
      variableHint?: string;
      hasCondition?: boolean;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }> = [];

    scenes.forEach((scene) => {
      const sourcePos = nodePositions[scene.id];
      if (!sourcePos) return;

      // 1. Choices edges
      if (scene.choices && scene.choices.length > 0) {
        scene.choices.forEach((choice, idx) => {
          if (!choice.targetSceneId) return;
          const targetPos = nodePositions[choice.targetSceneId];
          if (!targetPos) return;

          // Compute socket vertical offset for choice
          // Header ~ 55px, preview ~ 55px. Choices start around ~120px with ~36px each
          const socketY = sourcePos.y + 115 + idx * 34;
          const targetSocketY = targetPos.y + 60; // Left input socket

          list.push({
            key: `${scene.id}_choice_${idx}_to_${choice.targetSceneId}`,
            sourceSceneId: scene.id,
            targetSceneId: choice.targetSceneId,
            choiceIndex: idx,
            type: 'choice',
            label: choice.text,
            variableHint: choice.previewEffectText,
            hasCondition: Boolean(choice.condition),
            x1: sourcePos.x + NODE_WIDTH,
            y1: socketY,
            x2: targetPos.x,
            y2: targetSocketY,
          });
        });
      }
      // 2. Direct nextSceneId edge
      else if (scene.nextSceneId) {
        const targetPos = nodePositions[scene.nextSceneId];
        if (targetPos) {
          list.push({
            key: `${scene.id}_next_to_${scene.nextSceneId}`,
            sourceSceneId: scene.id,
            targetSceneId: scene.nextSceneId,
            type: 'next',
            label: 'Fluxo Direto',
            x1: sourcePos.x + NODE_WIDTH,
            y1: sourcePos.y + 85,
            x2: targetPos.x,
            y2: targetPos.y + 60,
          });
        }
      }
    });

    return list;
  }, [scenes, nodePositions]);

  // Helper for cubic bezier path
  const makeBezierPath = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = Math.max(60, Math.abs(x2 - x1) * 0.45);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  };

  // Helper for midpoint of cubic bezier
  const getBezierMidpoint = (x1: number, y1: number, x2: number, y2: number) => {
    // Evaluation at t = 0.5
    const dx = Math.max(60, Math.abs(x2 - x1) * 0.45);
    const p0x = x1,
      p0y = y1;
    const p1x = x1 + dx,
      p1y = y1;
    const p2x = x2 - dx,
      p2y = y2;
    const p3x = x2,
      p3y = y2;

    const t = 0.5;
    const mt = 1 - t;

    const x =
      mt * mt * mt * p0x +
      3 * mt * mt * t * p1x +
      3 * mt * t * t * p2x +
      t * t * t * p3x;
    const y =
      mt * mt * mt * p0y +
      3 * mt * mt * t * p1y +
      3 * mt * t * t * p2y +
      t * t * t * p3y;

    return { x, y };
  };

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-0">
      <defs>
        {/* Normal Arrow Marker */}
        <marker
          id="canvas-arrow-default"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
        </marker>

        {/* Selected / Active Arrow Marker */}
        <marker
          id="canvas-arrow-active"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#f59e0b" />
        </marker>

        {/* Hovered Target Arrow Marker */}
        <marker
          id="canvas-arrow-hover"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#38bdf8" />
        </marker>
      </defs>

      {/* Render All Established Edges */}
      {edges.map((edge) => {
        const isHovered = hoveredEdgeKey === edge.key;
        const isRelated =
          selectedSceneId === edge.sourceSceneId || selectedSceneId === edge.targetSceneId;
        const pathData = makeBezierPath(edge.x1, edge.y1, edge.x2, edge.y2);
        const mid = getBezierMidpoint(edge.x1, edge.y1, edge.x2, edge.y2);

        const strokeColor = isHovered
          ? '#38bdf8'
          : isRelated
          ? '#f59e0b'
          : edge.hasCondition
          ? '#c084fc'
          : edge.type === 'next'
          ? '#60a5fa'
          : '#475569';

        const strokeWidth = isHovered ? 3.5 : isRelated ? 2.5 : 2;
        const markerUrl = isHovered
          ? 'url(#canvas-arrow-hover)'
          : isRelated
          ? 'url(#canvas-arrow-active)'
          : 'url(#canvas-arrow-default)';

        return (
          <g key={edge.key} className="pointer-events-auto">
            {/* Wider transparent hit-area for easy hover & click */}
            <path
              d={pathData}
              fill="none"
              stroke="transparent"
              strokeWidth={22}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEdgeKey(edge.key)}
              onMouseLeave={() => setHoveredEdgeKey(null)}
            />

            {/* Glowing / Outline Path for selected edge */}
            {isRelated && (
              <path
                d={pathData}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={strokeWidth + 4}
                strokeOpacity={0.2}
              />
            )}

            {/* Main Visual Path */}
            <path
              d={pathData}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeDasharray={edge.type === 'next' ? '6,4' : undefined}
              markerEnd={markerUrl}
              className="transition-colors duration-150"
            />

            {/* Edge Label Badge with Disconnect button on hover */}
            <foreignObject
              x={mid.x - 90}
              y={mid.y - 18}
              width={180}
              height={36}
              className="overflow-visible pointer-events-auto"
              onMouseEnter={() => setHoveredEdgeKey(edge.key)}
              onMouseLeave={() => setHoveredEdgeKey(null)}
            >
              <div className="flex items-center justify-center">
                <div
                  className={`px-2.5 py-1 rounded-full text-[10px] font-medium flex items-center gap-1.5 shadow-lg border transition-all select-none backdrop-blur-md ${
                    isHovered
                      ? 'bg-sky-950/95 border-sky-400 text-sky-200 scale-105'
                      : isRelated
                      ? 'bg-amber-950/90 border-amber-500/80 text-amber-200 shadow-amber-500/10'
                      : 'bg-slate-900/90 border-slate-700/80 text-slate-300'
                  }`}
                  title={`${edge.label} ${edge.variableHint ? `(${edge.variableHint})` : ''}`}
                >
                  {edge.hasCondition && <Lock className="w-2.5 h-2.5 text-purple-400 shrink-0" />}
                  <span className="truncate max-w-[100px]">{edge.label}</span>

                  {edge.variableHint && (
                    <span className="text-[9px] text-amber-400 font-mono shrink-0">
                      {edge.variableHint}
                    </span>
                  )}

                  {/* Disconnect trigger */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDisconnectEdge(edge.sourceSceneId, edge.choiceIndex);
                    }}
                    className="p-0.5 ml-0.5 rounded-full hover:bg-rose-500 hover:text-white text-slate-400 transition-colors"
                    title="Desconectar ligação"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            </foreignObject>
          </g>
        );
      })}

      {/* Live Interactive Wire while dragging */}
      {draggingWire && (
        <g className="pointer-events-none">
          {/* Target snap guide if hovering over a valid input node */}
          {hoveredInputSceneId && nodePositions[hoveredInputSceneId] && (
            <circle
              cx={nodePositions[hoveredInputSceneId].x}
              cy={nodePositions[hoveredInputSceneId].y + 60}
              r={12}
              fill="rgba(16, 185, 129, 0.25)"
              stroke="#10b981"
              strokeWidth={2}
              className="animate-ping"
            />
          )}

          {/* Dynamic Bezier Wire */}
          <path
            d={makeBezierPath(
              draggingWire.startX,
              draggingWire.startY,
              hoveredInputSceneId && nodePositions[hoveredInputSceneId]
                ? nodePositions[hoveredInputSceneId].x
                : draggingWire.currentX,
              hoveredInputSceneId && nodePositions[hoveredInputSceneId]
                ? nodePositions[hoveredInputSceneId].y + 60
                : draggingWire.currentY
            )}
            fill="none"
            stroke="#fbbf24"
            strokeWidth={3}
            strokeDasharray="6,4"
            markerEnd="url(#canvas-arrow-active)"
            className="animate-[dash_1s_linear_infinite]"
          />

          {/* Source socket glow */}
          <circle
            cx={draggingWire.startX}
            cy={draggingWire.startY}
            r={5}
            fill="#fbbf24"
            stroke="#0f172a"
            strokeWidth={2}
          />
        </g>
      )}
    </svg>
  );
};
