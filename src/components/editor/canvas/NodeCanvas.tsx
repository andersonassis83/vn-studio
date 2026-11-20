/**
 * VN Studio - Node Canvas Visual Story Flow Editor
 * Fully featured node graph: pan & zoom, drag & drop, interactive connections,
 * undo/redo history, auto-layout, mini-map, and quick inspector.
 */

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { VNScene, VNProject, VNChoice } from '../../../types/vn';
import {
  computeCanvasAutoLayout,
  CanvasPoint,
  NODE_WIDTH,
  NODE_HEIGHT,
} from '../../../utils/canvasAutoLayout';
import { CanvasMiniMap } from './CanvasMiniMap';
import { CanvasConnectionLines, DraggingWireState } from './CanvasConnectionLines';
import { CanvasNodeCard } from './CanvasNodeCard';
import { SceneQuickInspector } from './SceneQuickInspector';
import { audioEngine } from '../../../utils/audioEngine';
import { analyzeStoryGraph } from '../../../utils/storyAnalyzer';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Plus,
  Sparkles,
  Grid,
  Search,
  Layers,
  ArrowRight,
  HelpCircle,
  ShieldCheck,
  AlertTriangle,
  X,
} from 'lucide-react';

interface NodeCanvasProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
  onOpenScriptEditor: (sceneId: string) => void;
  onPlayFromScene?: (sceneId: string) => void;
}

export const NodeCanvas: React.FC<NodeCanvasProps> = ({
  project,
  onChange,
  onOpenScriptEditor,
  onPlayFromScene,
}) => {
  // --- Viewport Pan & Zoom State ---
  const [pan, setPan] = useState<CanvasPoint>({ x: 80, y: 80 });
  const [zoom, setZoom] = useState<number>(0.85);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);

  // --- Node Positions Map (Synced to scene.canvasPosition) ---
  const [nodePositions, setNodePositions] = useState<Record<string, CanvasPoint>>(() => {
    return computeCanvasAutoLayout(project.scenes, project.initialSceneId, false);
  });

  // Keep nodePositions in sync if scenes change or are imported
  useEffect(() => {
    setNodePositions((prev) => {
      let needsUpdate = false;
      const updated = { ...prev };
      project.scenes.forEach((s) => {
        if (!updated[s.id]) {
          needsUpdate = true;
          if (s.canvasPosition) {
            updated[s.id] = { ...s.canvasPosition };
          }
        }
      });
      if (needsUpdate) {
        return computeCanvasAutoLayout(project.scenes, project.initialSceneId, false);
      }
      return prev;
    });
  }, [project.scenes, project.initialSceneId]);

  // --- Undo / Redo History Stack ---
  const [historyPast, setHistoryPast] = useState<VNProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<VNProject[]>([]);

  const pushHistory = useCallback(
    (current: VNProject) => {
      setHistoryPast((prev) => [...prev.slice(-30), JSON.parse(JSON.stringify(current))]);
      setHistoryFuture([]);
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    const newPast = historyPast.slice(0, -1);

    setHistoryFuture((prev) => [JSON.parse(JSON.stringify(project)), ...prev]);
    setHistoryPast(newPast);

    onChange(previous);
    audioEngine.playSfx('choice');
  }, [historyPast, project, onChange]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const newFuture = historyFuture.slice(1);

    setHistoryPast((prev) => [...prev, JSON.parse(JSON.stringify(project))]);
    setHistoryFuture(newFuture);

    onChange(next);
    audioEngine.playSfx('choice');
  }, [historyFuture, project, onChange]);

  // --- Canvas Interaction State ---
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState<CanvasPoint>({ x: 0, y: 0 });

  // Selected Scene
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    project.initialSceneId || project.scenes[0]?.id || null
  );

  // Dragging Node state
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [nodeDragOffset, setNodeDragOffset] = useState<CanvasPoint>({ x: 0, y: 0 });

  // Dragging Connection Wire state
  const [draggingWire, setDraggingWire] = useState<DraggingWireState | null>(null);
  const [hoveredInputSceneId, setHoveredInputSceneId] = useState<string | null>(null);

  // Search Filter & QA Panel
  const [sceneFilter, setSceneFilter] = useState('');
  const [showQADrawer, setShowQADrawer] = useState(false);
  const qaReport = useMemo(() => analyzeStoryGraph(project), [project]);

  // Viewport dimensions
  const [dimensions, setDimensions] = useState({ width: 1200, height: 800 });
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // --- Convert Client Screen Coords to Canvas World Coords ---
  const screenToWorld = useCallback(
    (clientX: number, clientY: number): CanvasPoint => {
      if (!containerRef.current) return { x: 0, y: 0 };
      const rect = containerRef.current.getBoundingClientRect();
      const screenX = clientX - rect.left;
      const screenY = clientY - rect.top;
      return {
        x: (screenX - pan.x) / zoom,
        y: (screenY - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  // --- Zoom In, Out, Reset, Fit View ---
  const handleZoomIn = () => {
    setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((z) => Math.max(0.3, Number((z - 0.15).toFixed(2))));
  };

  const handleZoomReset = () => {
    setZoom(1);
    setPan({ x: 80, y: 80 });
  };

  const handleFitView = useCallback(() => {
    const allPos = Object.values(nodePositions);
    if (allPos.length === 0 || !containerRef.current) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    allPos.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + NODE_WIDTH);
      maxY = Math.max(maxY, p.y + NODE_HEIGHT);
    });

    const graphWidth = maxX - minX + 160;
    const graphHeight = maxY - minY + 160;
    const viewW = containerRef.current.clientWidth;
    const viewH = containerRef.current.clientHeight;

    const newZoom = Math.min(1.2, Math.max(0.35, Math.min(viewW / graphWidth, viewH / graphHeight)));
    const newPanX = (viewW - graphWidth * newZoom) / 2 - minX * newZoom + 80 * newZoom;
    const newPanY = (viewH - graphHeight * newZoom) / 2 - minY * newZoom + 80 * newZoom;

    setZoom(Number(newZoom.toFixed(2)));
    setPan({ x: Math.round(newPanX), y: Math.round(newPanY) });
  }, [nodePositions]);

  // Center on specific coordinates
  const handleCenterAt = (worldX: number, worldY: number) => {
    if (!containerRef.current) return;
    const viewW = containerRef.current.clientWidth;
    const viewH = containerRef.current.clientHeight;

    setPan({
      x: Math.round(viewW / 2 - worldX * zoom),
      y: Math.round(viewH / 2 - worldY * zoom),
    });
  };

  // Center on a specific scene by ID (ensuring legible zoom)
  const handleLocateScene = (sceneId: string) => {
    const pos = nodePositions[sceneId];
    if (pos && containerRef.current) {
      const targetZoom = Math.max(zoom, 0.85);
      const viewW = containerRef.current.clientWidth;
      const viewH = containerRef.current.clientHeight;
      setZoom(targetZoom);
      setPan({
        x: Math.round(viewW / 2 - (pos.x + NODE_WIDTH / 2) * targetZoom),
        y: Math.round(viewH / 2 - (pos.y + NODE_HEIGHT / 2) * targetZoom),
      });
      setSelectedSceneId(sceneId);
      audioEngine.playSfx('choice');
    }
  };

  // --- Wheel Zoom (Centered on Cursor) ---
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(2.2, Math.max(0.3, zoom * zoomFactor));

    // Keep world position under mouse fixed
    const worldX = (mouseX - pan.x) / zoom;
    const worldY = (mouseY - pan.y) / zoom;

    setZoom(Number(newZoom.toFixed(2)));
    setPan({
      x: mouseX - worldX * newZoom,
      y: mouseY - worldY * newZoom,
    });
  };

  // --- Mouse Down on Canvas Background (Start Panning) ---
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    // Only pan if left click on canvas or middle click
    if (e.button === 0 || e.button === 1) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  // --- Start Dragging a Node ---
  const handleStartDragNode = (sceneId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedSceneId(sceneId);

    const pos = nodePositions[sceneId] || { x: 0, y: 0 };
    const world = screenToWorld(e.clientX, e.clientY);

    setDraggingNodeId(sceneId);
    setNodeDragOffset({
      x: world.x - pos.x,
      y: world.y - pos.y,
    });
  };

  // --- Start Dragging Connection Wire ---
  const handleStartConnecting = (
    sceneId: string,
    type: 'choice' | 'next',
    choiceIndex: number | undefined,
    socketX: number,
    socketY: number,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const world = screenToWorld(e.clientX, e.clientY);

    setDraggingWire({
      sourceSceneId: sceneId,
      sourceType: type,
      choiceIndex,
      startX: socketX,
      startY: socketY,
      currentX: world.x,
      currentY: world.y,
    });

    audioEngine.playSfx('click');
  };

  // --- Global Mouse Move ---
  const handleMouseMove = (e: React.MouseEvent) => {
    // 1. Panning canvas
    if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
      return;
    }

    // 2. Dragging node
    if (draggingNodeId) {
      const world = screenToWorld(e.clientX, e.clientY);
      let newX = world.x - nodeDragOffset.x;
      let newY = world.y - nodeDragOffset.y;

      if (snapToGrid) {
        newX = Math.round(newX / 20) * 20;
        newY = Math.round(newY / 20) * 20;
      }

      setNodePositions((prev) => ({
        ...prev,
        [draggingNodeId]: { x: newX, y: newY },
      }));
      return;
    }

    // 3. Dragging connection wire
    if (draggingWire) {
      const world = screenToWorld(e.clientX, e.clientY);
      setDraggingWire((prev) => (prev ? { ...prev, currentX: world.x, currentY: world.y } : null));
    }
  };

  // --- Global Mouse Up ---
  const handleMouseUp = (e: React.MouseEvent) => {
    // End Panning
    if (isPanning) {
      setIsPanning(false);
    }

    // End Dragging Node -> Persist to project scene
    if (draggingNodeId) {
      const finalPos = nodePositions[draggingNodeId];
      if (finalPos) {
        pushHistory(project);
        const updatedScenes = project.scenes.map((s) =>
          s.id === draggingNodeId ? { ...s, canvasPosition: { ...finalPos } } : s
        );
        onChange({ ...project, scenes: updatedScenes });
      }
      setDraggingNodeId(null);
    }

    // End Dragging Connection Wire
    if (draggingWire) {
      const targetId = hoveredInputSceneId;
      if (targetId && targetId !== draggingWire.sourceSceneId) {
        // Successful connection!
        pushHistory(project);
        const updatedScenes = project.scenes.map((s) => {
          if (s.id !== draggingWire.sourceSceneId) return s;

          if (draggingWire.sourceType === 'choice' && typeof draggingWire.choiceIndex === 'number') {
            const choices = [...s.choices];
            if (choices[draggingWire.choiceIndex]) {
              choices[draggingWire.choiceIndex] = {
                ...choices[draggingWire.choiceIndex],
                targetSceneId: targetId,
              };
            }
            return { ...s, choices };
          } else {
            // Direct next flow or new choice
            return { ...s, nextSceneId: targetId };
          }
        });

        onChange({ ...project, scenes: updatedScenes });
        audioEngine.playSfx('choice');
      }

      setDraggingWire(null);
      setHoveredInputSceneId(null);
    }
  };

  // --- Auto-Layout Trigger ---
  const handleAutoLayout = () => {
    pushHistory(project);
    const newPositions = computeCanvasAutoLayout(project.scenes, project.initialSceneId, true);
    setNodePositions(newPositions);

    // Persist all new positions to scenes
    const updatedScenes = project.scenes.map((s) => ({
      ...s,
      canvasPosition: newPositions[s.id] || s.canvasPosition,
    }));
    onChange({ ...project, scenes: updatedScenes });

    audioEngine.playSfx('chime');
    setTimeout(handleFitView, 100);
  };

  // --- Disconnect Edge ---
  const handleDisconnectEdge = (sourceSceneId: string, choiceIndex?: number) => {
    pushHistory(project);
    const updatedScenes = project.scenes.map((s) => {
      if (s.id !== sourceSceneId) return s;
      if (typeof choiceIndex === 'number') {
        const choices = [...s.choices];
        if (choices[choiceIndex]) {
          choices[choiceIndex] = { ...choices[choiceIndex], targetSceneId: '' };
        }
        return { ...s, choices };
      } else {
        return { ...s, nextSceneId: undefined };
      }
    });

    onChange({ ...project, scenes: updatedScenes });
    audioEngine.playSfx('page_turn');
  };

  // --- Add New Scene ---
  const handleAddNewScene = (customPos?: CanvasPoint) => {
    pushHistory(project);
    const newId = `cena_${Date.now()}`;
    const centerWorld = customPos || screenToWorld(dimensions.width / 2, dimensions.height / 2);

    const newScene: VNScene = {
      id: newId,
      title: `Nova Cena ${project.scenes.length + 1}`,
      background: 'mansion',
      bgmTheme: 'theme_mystery',
      dialogues: [
        {
          id: `dial_${newId}_1`,
          speaker: 'Narrador',
          text: 'O cenário ganha forma sob os comandos do criador.',
          expression: 'neutral',
          position: 'center',
          sfx: 'click',
        },
      ],
      choices: [],
      canvasPosition: {
        x: Math.round(centerWorld.x - NODE_WIDTH / 2),
        y: Math.round(centerWorld.y - NODE_HEIGHT / 2),
      },
    };

    setNodePositions((prev) => ({
      ...prev,
      [newId]: { ...newScene.canvasPosition! },
    }));

    onChange({
      ...project,
      scenes: [...project.scenes, newScene],
    });

    setSelectedSceneId(newId);
    audioEngine.playSfx('choice');
  };

  // --- Duplicate Scene ---
  const handleDuplicateScene = (sceneId: string) => {
    const original = project.scenes.find((s) => s.id === sceneId);
    if (!original) return;

    pushHistory(project);
    const newId = `${original.id}_copia_${Date.now()}`;
    const origPos = nodePositions[sceneId] || { x: 100, y: 100 };

    const duplicatedScene: VNScene = {
      ...JSON.parse(JSON.stringify(original)),
      id: newId,
      title: `${original.title} (Cópia)`,
      canvasPosition: {
        x: origPos.x + 40,
        y: origPos.y + 40,
      },
    };

    setNodePositions((prev) => ({
      ...prev,
      [newId]: { ...duplicatedScene.canvasPosition! },
    }));

    onChange({
      ...project,
      scenes: [...project.scenes, duplicatedScene],
    });

    setSelectedSceneId(newId);
    audioEngine.playSfx('choice');
  };

  // --- Delete Scene ---
  const handleDeleteScene = (sceneId: string) => {
    if (project.scenes.length <= 1) {
      alert('Não é possível excluir a única cena do projeto.');
      return;
    }

    if (!confirm(`Deseja realmente excluir a cena "${sceneId}"?`)) return;

    pushHistory(project);
    const updatedScenes = project.scenes
      .filter((s) => s.id !== sceneId)
      .map((s) => ({
        ...s,
        choices: s.choices.map((c) =>
          c.targetSceneId === sceneId ? { ...c, targetSceneId: '' } : c
        ),
        nextSceneId: s.nextSceneId === sceneId ? undefined : s.nextSceneId,
      }));

    let nextInitial = project.initialSceneId;
    if (project.initialSceneId === sceneId) {
      nextInitial = updatedScenes[0].id;
    }

    onChange({
      ...project,
      initialSceneId: nextInitial,
      scenes: updatedScenes,
    });

    if (selectedSceneId === sceneId) {
      setSelectedSceneId(updatedScenes[0].id);
    }

    audioEngine.playSfx('page_turn');
  };

  // --- Set Initial Scene ---
  const handleSetInitialScene = (sceneId: string) => {
    pushHistory(project);
    onChange({
      ...project,
      initialSceneId: sceneId,
    });
    audioEngine.playSfx('chime');
  };

  // --- Add Choice to Scene ---
  const handleAddChoice = (sceneId: string) => {
    pushHistory(project);
    const updatedScenes = project.scenes.map((s) => {
      if (s.id !== sceneId) return s;
      const targetScene = project.scenes.find((other) => other.id !== sceneId)?.id || sceneId;
      const newChoice: VNChoice = {
        id: `choice_${sceneId}_${Date.now()}`,
        text: `Opção ${s.choices.length + 1}`,
        targetSceneId: targetScene,
        variableEffects: {},
      };
      return { ...s, choices: [...s.choices, newChoice] };
    });

    onChange({ ...project, scenes: updatedScenes });
    audioEngine.playSfx('click');
  };

  // --- Update Single Scene from Inspector ---
  const handleUpdateScene = (updated: VNScene) => {
    pushHistory(project);
    const updatedScenes = project.scenes.map((s) => (s.id === updated.id ? updated : s));
    onChange({ ...project, scenes: updatedScenes });
  };

  // --- Keyboard Shortcuts (Undo, Redo, Fit View) ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in input or textarea
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      // Undo: Ctrl+Z or Cmd+Z
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }

      // Redo: Ctrl+Y or Ctrl+Shift+Z
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }

      // Fit View: Alt+0
      if (e.altKey && e.key === '0') {
        e.preventDefault();
        handleFitView();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, handleFitView]);

  // Selected Scene Object for Inspector
  const selectedScene = project.scenes.find((s) => s.id === selectedSceneId);

  // Filtered scenes list for search
  const filteredScenes = sceneFilter.trim()
    ? project.scenes.filter(
        (s) =>
          s.title.toLowerCase().includes(sceneFilter.toLowerCase()) ||
          s.id.toLowerCase().includes(sceneFilter.toLowerCase())
      )
    : [];

  return (
    <div
      ref={containerRef}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      onDoubleClick={(e) => {
        // Double click empty canvas creates scene
        if (e.target === containerRef.current || (e.target as HTMLElement).tagName === 'svg') {
          handleAddNewScene(screenToWorld(e.clientX, e.clientY));
        }
      }}
      className={`relative w-full h-[calc(100vh-140px)] min-h-[580px] bg-slate-950 overflow-hidden select-none rounded-2xl border border-slate-800 shadow-2xl ${
        isPanning ? 'cursor-grabbing' : 'cursor-default'
      }`}
    >
      {/* --- GRID BACKGROUND LAYER --- */}
      <div
        className="absolute inset-0 pointer-events-none opacity-20 transition-opacity"
        style={{
          backgroundImage:
            'radial-gradient(circle, #94a3b8 1.2px, transparent 1.2px), radial-gradient(circle, #38bdf8 1.5px, transparent 1.5px)',
          backgroundSize: `${40 * zoom}px ${40 * zoom}px, ${200 * zoom}px ${200 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      />

      {/* --- FLOATING CANVAS TOOLBAR --- */}
      <div className="absolute top-4 left-4 z-30 flex flex-wrap items-center gap-2 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl border border-slate-800 shadow-2xl">
        {/* Undo / Redo */}
        <div className="flex items-center gap-1 border-r border-slate-800 pr-2">
          <button
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            className="p-2 text-slate-300 hover:text-white disabled:text-slate-600 hover:bg-slate-800 rounded-xl transition-colors"
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            className="p-2 text-slate-300 hover:text-white disabled:text-slate-600 hover:bg-slate-800 rounded-xl transition-colors"
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 border-r border-slate-800 pr-2">
          <button
            onClick={handleZoomOut}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
            title="Zoom Out (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            onClick={handleZoomReset}
            className="px-2 py-1 text-xs font-mono font-semibold text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            title="Restaurar Zoom (100%)"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            onClick={handleZoomIn}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
            title="Zoom In (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            onClick={handleFitView}
            className="p-2 text-slate-300 hover:text-amber-400 hover:bg-slate-800 rounded-xl transition-colors"
            title="Ajustar à Tela (Alt+0)"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Actions */}
        <button
          onClick={() => handleAddNewScene()}
          className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5"
          title="Criar nova cena no centro do canvas"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Cena</span>
        </button>

        <button
          onClick={handleAutoLayout}
          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5"
          title="Reorganizar automaticamente as cenas em fluxo hierárquico"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Auto-Organizar</span>
        </button>

        {/* Snap to Grid Toggle */}
        <button
          onClick={() => setSnapToGrid(!snapToGrid)}
          className={`p-2 rounded-xl border transition-colors ${
            snapToGrid
              ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
              : 'text-slate-400 border-transparent hover:bg-slate-800 hover:text-white'
          }`}
          title={snapToGrid ? 'Grade Magnética: Ativada (20px)' : 'Grade Magnética: Desativada'}
        >
          <Grid className="w-4 h-4" />
        </button>

        {/* QA Health Badge Button */}
        <button
          onClick={() => setShowQADrawer((v) => !v)}
          className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            qaReport.totalIssues === 0
              ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300 hover:bg-emerald-900/60'
              : 'bg-amber-950/60 border-amber-600/50 text-amber-300 hover:bg-amber-900/60'
          }`}
          title="Abrir auditoria do fluxo narrativo (QA)"
        >
          {qaReport.totalIssues === 0 ? (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span>
            {qaReport.totalIssues === 0
              ? 'Fluxo 100%'
              : `${qaReport.totalIssues} ${qaReport.totalIssues === 1 ? 'alerta' : 'alertas'}`}
          </span>
        </button>

        {/* Search Input */}
        <div className="relative ml-1 hidden sm:block">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={sceneFilter}
            onChange={(e) => setSceneFilter(e.target.value)}
            placeholder="Localizar cena..."
            className="bg-slate-950/80 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 w-36 focus:w-52 transition-all"
          />

          {/* Search Results Dropdown */}
          {sceneFilter && filteredScenes.length > 0 && (
            <div className="absolute left-0 top-full mt-1.5 w-64 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl p-1.5 z-40 max-h-48 overflow-y-auto">
              {filteredScenes.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    handleLocateScene(s.id);
                    setSceneFilter('');
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-800 text-slate-200 flex items-center justify-between transition-colors"
                >
                  <span className="truncate">{s.title}</span>
                  <span className="text-[10px] text-amber-400 font-mono">#{s.id}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* --- QA DIAGNOSTICS FLOATING DRAWER --- */}
      {showQADrawer && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-20 left-4 z-30 w-80 max-h-[65vh] overflow-y-auto bg-slate-900/95 backdrop-blur-xl border border-slate-700 rounded-2xl shadow-2xl p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Saúde do Fluxo ({qaReport.healthScore}%)</span>
            </span>
            <button
              onClick={() => setShowQADrawer(false)}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {qaReport.totalIssues === 0 ? (
            <p className="text-emerald-300 text-[11px] leading-relaxed">
              Todas as cenas são alcançáveis, todos os links existem e não há becos sem saída ou itens bloqueados.
            </p>
          ) : (
            <div className="space-y-2.5 text-[11px]">
              {qaReport.brokenLinks.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-rose-400">Links Quebrados ({qaReport.brokenLinks.length})</div>
                  {qaReport.brokenLinks.map((b, i) => (
                    <button
                      key={i}
                      onClick={() => handleLocateScene(b.sourceSceneId)}
                      className="w-full text-left p-2 rounded-lg bg-rose-950/30 border border-rose-800/40 hover:border-rose-500 text-slate-200"
                    >
                      <span className="font-semibold">{b.sourceSceneTitle}</span>: "{b.label}" aponta para{' '}
                      <span className="font-mono text-rose-300">#{b.missingTargetId}</span>
                    </button>
                  ))}
                </div>
              )}

              {qaReport.orphanScenes.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-amber-400">Cenas Órfãs / Isoladas ({qaReport.orphanScenes.length})</div>
                  {qaReport.orphanScenes.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => handleLocateScene(s.id)}
                      className="w-full text-left p-2 rounded-lg bg-amber-950/25 border border-amber-800/40 hover:border-amber-500 text-slate-200 flex items-center justify-between"
                    >
                      <span className="truncate">{s.title}</span>
                      <span className="font-mono text-[10px] text-amber-300">#{s.id}</span>
                    </button>
                  ))}
                </div>
              )}

              {qaReport.deadEndScenes.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-amber-300">Cenas sem Saída ({qaReport.deadEndScenes.length})</div>
                  {qaReport.deadEndScenes.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => handleLocateScene(s.id)}
                      className="w-full text-left p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-amber-400 text-slate-200 flex items-center justify-between"
                    >
                      <span className="truncate">{s.title}</span>
                      <span className="text-[10px] text-slate-400">Sem opções/final</span>
                    </button>
                  ))}
                </div>
              )}

              {qaReport.itemSoftLocks.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-orange-400">Possíveis Soft-Locks de Item ({qaReport.itemSoftLocks.length})</div>
                  {qaReport.itemSoftLocks.map((l, i) => (
                    <button
                      key={i}
                      onClick={() => handleLocateScene(l.usedInSceneId)}
                      className="w-full text-left p-2 rounded-lg bg-orange-950/25 border border-orange-800/40 text-slate-200"
                    >
                      Item <span className="font-mono text-orange-300">{l.itemId}</span> exigido em {l.usedInSceneTitle} ({l.context}), mas nunca concedido no roteiro.
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- HELP / HINT BADGE --- */}
      <div className="absolute top-4 right-4 z-20 hidden md:flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-400">
        <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
        <span>Arraste os nós pelo topo · Arraste as bolinhas à direita para ligar cenas</span>
      </div>

      {/* --- TRANSFORM WORLD LAYER (Pan & Zoom) --- */}
      <div
        className="absolute inset-0 origin-top-left pointer-events-none"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* SVG Connection Lines & Dragging Wire */}
        <CanvasConnectionLines
          scenes={project.scenes}
          nodePositions={nodePositions}
          selectedSceneId={selectedSceneId}
          hoveredInputSceneId={hoveredInputSceneId}
          draggingWire={draggingWire}
          onDisconnectEdge={handleDisconnectEdge}
        />

        {/* Nodes Layer */}
        <div className="absolute inset-0 pointer-events-auto">
          {project.scenes.map((scene) => {
            const pos = nodePositions[scene.id] || { x: 100, y: 100 };
            const isOrphan = qaReport.orphanScenes.some((o) => o.id === scene.id);
            const isDeadEnd = qaReport.deadEndScenes.some((d) => d.id === scene.id);
            const hasBrokenLink = qaReport.brokenLinks.some((b) => b.sourceSceneId === scene.id);
            return (
              <CanvasNodeCard
                key={scene.id}
                scene={scene}
                position={pos}
                isSelected={selectedSceneId === scene.id}
                isInitial={project.initialSceneId === scene.id}
                isWireTarget={hoveredInputSceneId === scene.id}
                isOrphan={isOrphan}
                isDeadEnd={isDeadEnd}
                hasBrokenLink={hasBrokenLink}
                onSelect={setSelectedSceneId}
                onStartDragNode={handleStartDragNode}
                onStartConnecting={handleStartConnecting}
                onSetInitialScene={handleSetInitialScene}
                onDuplicateScene={handleDuplicateScene}
                onDeleteScene={handleDeleteScene}
                onAddChoice={handleAddChoice}
                onHoverInputPort={setHoveredInputSceneId}
                onPlayFromScene={onPlayFromScene}
              />
            );
          })}
        </div>
      </div>

      {/* --- MINI-MAP (Bottom Right) --- */}
      <div className="absolute bottom-4 right-4 z-20">
        <CanvasMiniMap
          scenes={project.scenes}
          nodePositions={nodePositions}
          initialSceneId={project.initialSceneId}
          selectedSceneId={selectedSceneId}
          pan={pan}
          zoom={zoom}
          viewportWidth={dimensions.width}
          viewportHeight={dimensions.height}
          onCenterAt={handleCenterAt}
        />
      </div>

      {/* --- SCENE QUICK INSPECTOR DRAWER (Right Side) --- */}
      {selectedScene && (
        <div className="absolute top-0 right-0 bottom-0 z-30">
          <SceneQuickInspector
            scene={selectedScene}
            project={project}
            onUpdateScene={handleUpdateScene}
            onClose={() => setSelectedSceneId(null)}
            onOpenFullScript={(sceneId) => onOpenScriptEditor(sceneId)}
            onPlayFromScene={onPlayFromScene}
          />
        </div>
      )}
    </div>
  );
};
