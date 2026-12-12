/**
 * VN Studio - Live Stage Preview & Interactive Character Staging (TyranoBuilder / VNM style)
 * Displays the active scene at the selected dialogue index with background overrides,
 * weather effects, alpha layers, dynamic expressions, ADV/NVL box preview, and drag positioning.
 */

import React, { useMemo, useState } from 'react';
import { VNProject, VNScene, VNPlaytestStartTarget } from '../../types/vn';
import { PRESET_BACKGROUNDS, ASSET_MANSION, normalizeAssetPath } from '../../utils/fallbackRegistry';
import { getAssetLibrary } from '../../utils/assetLibraryStorage';
import {
  interpolateVariables,
  resolveFxState,
  resolveEffectiveSceneFx,
  getLightingOverlayStyle,
} from '../../utils/storyUtils';
import { StageCharacters } from '../player/StageCharacters';
import { StageLayerRenderer } from '../player/StageLayerRenderer';
import { WeatherLayer } from '../player/WeatherLayer';
import {
  Play,
  ChevronLeft,
  ChevronRight,
  Move,
  RotateCcw,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';

interface LiveStagePreviewProps {
  project: VNProject;
  scene: VNScene;
  dialogueIndex: number;
  onChangeDialogueIndex: (idx: number) => void;
  onUpdateScene: (updater: (prev: VNScene) => VNScene) => void;
  onPlayFromHere?: (target: VNPlaytestStartTarget) => void;
}

export const LiveStagePreview: React.FC<LiveStagePreviewProps> = ({
  project,
  scene,
  dialogueIndex,
  onChangeDialogueIndex,
  onUpdateScene,
  onPlayFromHere,
}) => {
  const [dragMode, setDragMode] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const safeIndex = Math.max(
    0,
    Math.min(dialogueIndex, Math.max(0, scene.dialogues.length - 1))
  );
  const currentDialogue = scene.dialogues[safeIndex];

  // Resolve effective background including any backgroundOverride up to current dialogue
  const resolvedBackground = useMemo(() => {
    let activeBgToken = scene.background;
    for (let i = 0; i <= safeIndex; i++) {
      const d = scene.dialogues[i];
      if (d?.backgroundOverride) {
        activeBgToken = d.backgroundOverride;
      }
    }
    const lib = getAssetLibrary();
    const assetMatch = lib.backgrounds.find(
      (b) => b.id === activeBgToken || b.url === activeBgToken
    );
    if (assetMatch) return assetMatch.url;
    const presetMatch = PRESET_BACKGROUNDS.find(
      (b) => b.id === activeBgToken || b.url === activeBgToken
    );
    if (presetMatch) return presetMatch.url;
    return normalizeAssetPath(activeBgToken) || ASSET_MANSION;
  }, [scene.background, scene.dialogues, safeIndex]);

  const effectiveFx = useMemo(() => {
    let fx = undefined;
    for (let i = 0; i <= safeIndex; i++) {
      const d = scene.dialogues[i];
      if (d?.fxEffects) {
        if (d.fxEffects.persistence === 'dialogue' && i < safeIndex) continue;
        fx = resolveFxState(scene, fx, d.fxEffects);
      }
    }
    return resolveEffectiveSceneFx(scene, fx);
  }, [scene, safeIndex]);

  const lightingOverlay = useMemo(
    () =>
      getLightingOverlayStyle(
        effectiveFx.lighting,
        effectiveFx.lightingColor,
        effectiveFx.lightingOpacity
      ),
    [effectiveFx.lighting, effectiveFx.lightingColor, effectiveFx.lightingOpacity]
  );

  // Initial variable map for live {var} preview
  const initialVars = useMemo(() => {
    const map: Record<string, number> = {};
    project.variables.forEach((v) => {
      map[v.key] = v.initialValue;
    });
    return map;
  }, [project.variables]);

  const interpolatedText = useMemo(() => {
    if (!currentDialogue) return '';
    return interpolateVariables(
      currentDialogue.text || '(Fala vazia...)',
      initialVars,
      project.variables
    );
  }, [currentDialogue, initialVars, project.variables]);

  const handleDragCharacter = (charId: string, customX: number, customY: number) => {
    onUpdateScene((prev) => ({
      ...prev,
      charactersOnStage: (prev.charactersOnStage || []).map((c) =>
        c.id === charId ? { ...c, customX, customY } : c
      ),
    }));
  };

  const handleResetCustomPositions = () => {
    onUpdateScene((prev) => ({
      ...prev,
      charactersOnStage: (prev.charactersOnStage || []).map((c) => ({
        ...c,
        customX: undefined,
        customY: undefined,
      })),
    }));
  };

  const hasCustomPositions = (scene.charactersOnStage || []).some(
    (c) => typeof c.customX === 'number'
  );

  const uiStyle = project.titleScreen.uiStyle || 'glass';
  const boxClass =
    uiStyle === 'classic'
      ? 'bg-slate-950/95 border-2 border-amber-500/70 rounded-lg'
      : uiStyle === 'cyber'
      ? 'bg-slate-950/90 border border-cyan-400/60 rounded-none shadow-[0_0_15px_rgba(34,211,238,0.2)]'
      : uiStyle === 'minimal'
      ? 'bg-black/75 border-t border-white/15 rounded-none'
      : 'bg-slate-950/85 backdrop-blur-md border border-slate-700/70 rounded-xl';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
      {/* Preview Toolbar */}
      <div className="px-4 py-2.5 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold text-white">Palco Ao Vivo</span>
          <span className="text-[11px] text-slate-400 font-mono">
            · Cena {scene.title} ({safeIndex + 1}/{Math.max(1, scene.dialogues.length)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Dialogue Stepper */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={() => onChangeDialogueIndex(safeIndex - 1)}
              className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 hover:bg-slate-800"
              title="Fala anterior no preview"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono text-amber-300">
              Fala #{safeIndex + 1}
            </span>
            <button
              type="button"
              disabled={safeIndex >= scene.dialogues.length - 1}
              onClick={() => onChangeDialogueIndex(safeIndex + 1)}
              className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 hover:bg-slate-800"
              title="Próxima fala no preview"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Drag characters toggle (only when charactersOnStage exist) */}
          {(scene.charactersOnStage || []).length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setDragMode((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors ${
                  dragMode
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                }`}
                title="Arraste os personagens livremente pelo palco"
              >
                <Move className="w-3 h-3" />
                <span>{dragMode ? 'Arrastando (Solte)' : 'Mover Personagens'}</span>
              </button>
              {hasCustomPositions && (
                <button
                  type="button"
                  onClick={handleResetCustomPositions}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white"
                  title="Restaurar posições predefinidas"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </>
          )}

          {onPlayFromHere && (
            <button
              type="button"
              onClick={() =>
                onPlayFromHere({
                  sceneId: scene.id,
                  dialogueIndex: safeIndex,
                  skipIntro: true,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold flex items-center gap-1 shadow-sm"
              title="Abrir o Player diretamente nesta cena e fala com HUD Debug"
            >
              <Play className="w-3 h-3 fill-slate-950" />
              <span>Testar daqui</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            title={collapsed ? 'Expandir preview' : 'Recolher preview'}
          >
            {collapsed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="relative w-full aspect-video max-h-[340px] bg-black overflow-hidden select-none">
          {/* Background */}
          {scene.backgroundType === 'video' ? (
            <video
              src={resolvedBackground}
              autoPlay
              loop
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <img
              src={resolvedBackground}
              alt={scene.title}
              className="absolute inset-0 w-full h-full object-cover transition-all duration-300"
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/25 pointer-events-none" />

          {/* Weather, Dynamic Lighting & Alpha Layers */}
          <WeatherLayer effect={effectiveFx.weatherEffect} className="z-10" />
          <StageLayerRenderer layers={effectiveFx.layers} />
          {lightingOverlay && (
            <div
              className="absolute inset-0 pointer-events-none z-[14] transition-all duration-300"
              style={{
                background: lightingOverlay.background,
                opacity: lightingOverlay.opacity,
                mixBlendMode: lightingOverlay.mixBlendMode as React.CSSProperties['mixBlendMode'],
              }}
            />
          )}

          {/* Characters */}
          <StageCharacters
            charactersOnStage={scene.charactersOnStage}
            currentDialogue={currentDialogue}
            cameraEffect={currentDialogue?.cameraEffect}
            compactPreview
            interactiveStaging={dragMode}
            onDragCharacterPosition={handleDragCharacter}
          />

          {/* Scene Badges (Top Left) */}
          <div className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700/80 text-[10px] font-mono text-slate-300">
              {scene.dialogueMode === 'nvl' ? 'NVL' : 'ADV'} ·{' '}
              {scene.transition || 'fade'}
            </span>
            {dragMode && (
              <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-bold">
                Clique e arraste um personagem no palco
              </span>
            )}
          </div>

          {/* Dialogue Overlay Preview (ADV vs NVL) */}
          {currentDialogue && !dragMode && (
            scene.dialogueMode === 'nvl' ? (
              <div className="absolute inset-4 z-30 bg-slate-950/80 backdrop-blur-md border border-slate-700/70 rounded-xl p-4 overflow-y-auto space-y-2 pointer-events-none">
                {scene.dialogues.slice(Math.max(0, safeIndex - 2), safeIndex + 1).map((d, idx, arr) => {
                  const isLast = idx === arr.length - 1;
                  return (
                    <div
                      key={d.id}
                      className={`text-xs leading-relaxed ${
                        isLast ? 'text-white font-medium' : 'text-slate-400'
                      }`}
                    >
                      {d.speaker && d.speaker !== 'Narrador' && (
                        <span className="text-amber-400 font-bold mr-1.5">
                          {d.speaker}:
                        </span>
                      )}
                      <span>
                        {interpolateVariables(d.text, initialVars, project.variables)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="absolute bottom-2.5 inset-x-3 z-30 pointer-events-none">
                <div className={`px-3.5 py-2.5 ${boxClass}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                      {currentDialogue.speaker || 'Narrador'}
                    </span>
                    {currentDialogue.expression && currentDialogue.expression !== 'neutral' && (
                      <span className="text-[9px] font-mono text-slate-400">
                        [{currentDialogue.expression}]
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-100 line-clamp-2 leading-relaxed">
                    {interpolatedText}
                  </p>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
