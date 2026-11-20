/**
 * VN Studio - Canvas Node Card Component
 * Rich visual node card with drag handles, sockets, preview thumbnail, and quick actions.
 */

import React from 'react';
import { VNScene } from '../../../types/vn';
import { CanvasPoint, NODE_WIDTH } from '../../../utils/canvasAutoLayout';
import { PRESET_BACKGROUNDS } from '../../../utils/fallbackRegistry';
import {
  Star,
  Award,
  CloudRain,
  MessageSquare,
  Users,
  Copy,
  Trash2,
  Edit3,
  Plus,
  ArrowRight,
  GripHorizontal,
  Lock,
  Play,
  AlertTriangle,
} from 'lucide-react';

interface CanvasNodeCardProps {
  scene: VNScene;
  position: CanvasPoint;
  isSelected: boolean;
  isInitial: boolean;
  isWireTarget: boolean;
  isOrphan?: boolean;
  isDeadEnd?: boolean;
  hasBrokenLink?: boolean;
  onSelect: (sceneId: string) => void;
  onStartDragNode: (sceneId: string, e: React.MouseEvent) => void;
  onStartConnecting: (
    sceneId: string,
    type: 'choice' | 'next',
    choiceIndex: number | undefined,
    socketX: number,
    socketY: number,
    e: React.MouseEvent
  ) => void;
  onSetInitialScene: (sceneId: string) => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onAddChoice: (sceneId: string) => void;
  onHoverInputPort: (sceneId: string | null) => void;
  onPlayFromScene?: (sceneId: string) => void;
}

export const CanvasNodeCard: React.FC<CanvasNodeCardProps> = ({
  scene,
  position,
  isSelected,
  isInitial,
  isWireTarget,
  isOrphan,
  isDeadEnd,
  hasBrokenLink,
  onSelect,
  onStartDragNode,
  onStartConnecting,
  onSetInitialScene,
  onDuplicateScene,
  onDeleteScene,
  onAddChoice,
  onHoverInputPort,
  onPlayFromScene,
}) => {
  // Resolve background thumbnail
  const bgPreset = PRESET_BACKGROUNDS.find((b) => b.id === scene.background);
  const bgUrl = bgPreset ? bgPreset.url : scene.background;

  const firstDialogue = scene.dialogues[0];

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onSelect(scene.id);
      }}
      className={`absolute select-none rounded-2xl border transition-shadow duration-150 flex flex-col bg-slate-900/95 backdrop-blur-md ${
        isSelected
          ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-2xl shadow-amber-500/20 z-20'
          : isWireTarget
          ? 'border-emerald-400 ring-2 ring-emerald-400/60 shadow-xl shadow-emerald-500/20 z-20'
          : 'border-slate-800 hover:border-slate-700 shadow-xl z-10'
      }`}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${NODE_WIDTH}px`,
      }}
    >
      {/* --- LEFT INPUT SOCKET (Incoming connection target) --- */}
      <div
        className="absolute -left-3 top-[52px] z-30 group"
        onMouseEnter={() => onHoverInputPort(scene.id)}
        onMouseLeave={() => onHoverInputPort(null)}
        title="Ponto de Entrada (Arraste uma ligação até aqui)"
      >
        <div
          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer transition-all ${
            isWireTarget
              ? 'bg-emerald-500 border-emerald-300 scale-125 shadow-lg shadow-emerald-500/50'
              : 'bg-slate-900 border-slate-600 hover:border-amber-400 hover:scale-110'
          }`}
        >
          <div
            className={`w-2 h-2 rounded-full ${
              isWireTarget ? 'bg-white' : 'bg-slate-400 group-hover:bg-amber-400'
            }`}
          />
        </div>
      </div>

      {/* --- NODE HEADER (Draggable handle) --- */}
      <div
        onMouseDown={(e) => onStartDragNode(scene.id, e)}
        className="px-3.5 py-2.5 rounded-t-2xl bg-slate-800/80 border-b border-slate-800 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing hover:bg-slate-800 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <div className="truncate">
            <h3 className="text-xs font-bold text-white truncate">{scene.title}</h3>
            <span className="text-[10px] text-slate-400 font-mono">#{scene.id}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Initial Scene Badge */}
          {isInitial && (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center gap-1"
              title="Cena Inicial do Jogo"
            >
              <Star className="w-2.5 h-2.5 fill-amber-300" />
              Início
            </span>
          )}

          {/* Ending Badge */}
          {scene.isEnding && (
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 flex items-center gap-1"
              title="Cena de Final"
            >
              <Award className="w-2.5 h-2.5" />
              Final
            </span>
          )}

          {/* Weather Badge */}
          {scene.weatherEffect && scene.weatherEffect !== 'none' && (
            <span
              className="p-1 rounded text-[10px] bg-sky-950 text-sky-400 border border-sky-800/80"
              title={`Efeito Climático: ${scene.weatherEffect}`}
            >
              <CloudRain className="w-3 h-3" />
            </span>
          )}

          {/* QA Health Indicator */}
          {(hasBrokenLink || isOrphan || isDeadEnd) && (
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border flex items-center gap-0.5 ${
                hasBrokenLink
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              }`}
              title={
                hasBrokenLink
                  ? 'Link quebrado para cena inexistente'
                  : isOrphan
                  ? 'Cena órfã (inalcançável a partir do início)'
                  : 'Beco sem saída (sem continuação nem marcado como Final)'
              }
            >
              <AlertTriangle className="w-2.5 h-2.5" />
              <span>{hasBrokenLink ? 'Link' : isOrphan ? 'Órfã' : 'Sem saída'}</span>
            </span>
          )}
        </div>
      </div>

      {/* --- NODE BODY / THUMBNAIL PREVIEW --- */}
      <div className="p-3 space-y-2">
        <div className="relative h-20 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-end">
          {bgUrl && (
            <img
              src={bgUrl}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-60"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

          {/* Meta counters over thumbnail */}
          <div className="relative z-10 w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] text-slate-300">
            <span className="flex items-center gap-1 bg-slate-900/80 px-1.5 py-0.5 rounded border border-slate-800/80">
              <MessageSquare className="w-3 h-3 text-amber-400" />
              {scene.dialogues.length} falas
            </span>

            {scene.charactersOnStage && scene.charactersOnStage.length > 0 && (
              <span className="flex items-center gap-1 bg-slate-900/80 px-1.5 py-0.5 rounded border border-slate-800/80">
                <Users className="w-3 h-3 text-sky-400" />
                {scene.charactersOnStage.length} atores
              </span>
            )}
          </div>
        </div>

        {/* Dialogue snippet */}
        {firstDialogue && (
          <p className="text-[11px] text-slate-300 line-clamp-1 italic px-0.5">
            <span className="font-semibold text-amber-400/90 not-italic">
              {firstDialogue.speaker}:
            </span>{' '}
            "{firstDialogue.text}"
          </p>
        )}

        {/* --- CHOICES & OUTGOING SOCKETS --- */}
        <div className="pt-1 space-y-1.5">
          {scene.choices && scene.choices.length > 0 ? (
            scene.choices.map((choice, idx) => {
              const socketY = position.y + 115 + idx * 34;
              return (
                <div
                  key={choice.id || idx}
                  className="relative group/choice flex items-center justify-between text-[11px] bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 rounded-lg px-2.5 py-1.5 transition-colors"
                >
                  <div className="flex items-center gap-1.5 truncate max-w-[240px]">
                    {choice.condition && (
                      <Lock className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                    )}
                    <span className="text-slate-200 truncate">{choice.text}</span>
                  </div>

                  {choice.previewEffectText && (
                    <span className="text-[9px] font-mono text-amber-400 shrink-0 ml-1">
                      {choice.previewEffectText}
                    </span>
                  )}

                  {/* Output Socket Handle */}
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      onStartConnecting(
                        scene.id,
                        'choice',
                        idx,
                        position.x + NODE_WIDTH,
                        socketY,
                        e
                      );
                    }}
                    className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-slate-600 bg-slate-900 hover:border-amber-400 hover:bg-amber-400/20 flex items-center justify-center cursor-crosshair transition-all hover:scale-125 z-30"
                    title="Conectar esta opção a outra cena (clique e arraste)"
                  >
                    <div className="w-2 h-2 rounded-full bg-amber-400" />
                  </div>
                </div>
              );
            })
          ) : scene.nextSceneId ? (
            <div className="relative flex items-center justify-between text-[11px] bg-slate-950/80 border border-blue-900/50 rounded-lg px-2.5 py-1.5">
              <span className="text-blue-300 flex items-center gap-1">
                <ArrowRight className="w-3 h-3 text-blue-400" />
                Fluxo contínuo para próxima cena
              </span>
              {/* Next Output Socket Handle */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onStartConnecting(
                    scene.id,
                    'next',
                    undefined,
                    position.x + NODE_WIDTH,
                    position.y + 85,
                    e
                  );
                }}
                className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 border-blue-500 bg-slate-900 hover:border-blue-400 hover:bg-blue-400/20 flex items-center justify-center cursor-crosshair transition-all hover:scale-125 z-30"
                title="Ligar fluxo contínuo a outra cena"
              >
                <div className="w-2 h-2 rounded-full bg-blue-400" />
              </div>
            </div>
          ) : (
            <div className="text-[10px] text-slate-500 italic py-1 flex items-center justify-between">
              <span>{scene.isEnding ? 'Desfecho final' : 'Nenhuma bifurcação definida'}</span>
              {!scene.isEnding && (
                <div
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onStartConnecting(
                      scene.id,
                      'next',
                      undefined,
                      position.x + NODE_WIDTH,
                      position.y + 115,
                      e
                    );
                  }}
                  className="w-5 h-5 rounded-full border border-dashed border-slate-500 hover:border-amber-400 flex items-center justify-center cursor-crosshair text-[10px] text-slate-400 hover:text-amber-400"
                  title="Arrastar para conectar a uma cena"
                >
                  +
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* --- NODE FOOTER QUICK ACTIONS --- */}
      <div className="px-3 py-2 rounded-b-2xl bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-between gap-1 text-slate-400">
        <div className="flex items-center gap-1">
          {!isInitial && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSetInitialScene(scene.id);
              }}
              className="p-1 hover:text-amber-400 hover:bg-slate-800 rounded transition-colors"
              title="Definir como Cena Inicial do Jogo"
            >
              <Star className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onAddChoice(scene.id);
            }}
            className="p-1 hover:text-white hover:bg-slate-800 rounded transition-colors"
            title="Adicionar Opção de Escolha"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicateScene(scene.id);
            }}
            className="p-1 hover:text-white hover:bg-slate-800 rounded transition-colors"
            title="Duplicar Cena"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onDeleteScene(scene.id);
            }}
            className="p-1 hover:text-rose-400 hover:bg-slate-800 rounded transition-colors"
            title="Excluir Cena"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {onPlayFromScene && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onPlayFromScene(scene.id);
              }}
              className="px-2 py-1 text-[10px] font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded flex items-center gap-1 transition-colors"
              title="Testar jogo a partir desta cena"
            >
              <Play className="w-2.5 h-2.5 fill-slate-950" />
              <span>Testar</span>
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelect(scene.id);
            }}
            className="px-2 py-1 text-[10px] font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded flex items-center gap-1 transition-colors"
          >
            <Edit3 className="w-3 h-3 text-amber-400" />
            <span>Editar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
