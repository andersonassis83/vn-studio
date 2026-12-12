import React, { useState, useRef } from 'react';
import {
  VNProject,
  VNScene,
  VNHotspot,
  VNHotspotAction,
  ComparisonOperator,
  VNVariableCondition,
  VNConditionalTarget,
  VNWeatherEffect,
  VNLightingPreset,
} from '../../types/vn';
import {
  Sparkles,
  Plus,
  Trash2,
  MousePointer,
  Layers,
  Volume2,
  Lock,
  ChevronRight,
  Eye,
  Key,
  Compass,
  ArrowRight,
  Sliders,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';
import { PRESET_BACKGROUNDS, ASSET_MANSION } from '../../utils/fallbackRegistry';

interface HotspotPinEditorProps {
  scene: VNScene;
  project: VNProject;
  onUpdateScene: (fields: Partial<VNScene>) => void;
}

export const HotspotPinEditor: React.FC<HotspotPinEditorProps> = ({
  scene,
  project,
  onUpdateScene,
}) => {
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(
    scene.hotspots && scene.hotspots.length > 0 ? scene.hotspots[0].id : null
  );
  const [isPlacingNew, setIsPlacingNew] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const hotspots = scene.hotspots || [];

  const selectedHotspot = hotspots.find((h) => h.id === selectedHotspotId) || null;

  // Resolve scene background
  const getBackgroundUrl = (bgKeyOrUrl?: string): string => {
    if (!bgKeyOrUrl) return ASSET_MANSION;
    const preset = PRESET_BACKGROUNDS.find((p) => p.id === bgKeyOrUrl);
    if (preset) return preset.url;
    return bgKeyOrUrl;
  };

  const sceneBgUrl = getBackgroundUrl(scene.background);

  // Add a new hotspot
  const handleAddHotspot = (xPercent = 50, yPercent = 50) => {
    const newId = `hotspot_${Date.now().toString().slice(-4)}`;
    const newHotspot: VNHotspot = {
      id: newId,
      title: `Ponto Interativo ${hotspots.length + 1}`,
      x: Math.round(xPercent),
      y: Math.round(yPercent),
      radius: 36,
      actionType: 'inspect_dialogue',
      speaker: 'Narrador',
      customDialogueText: 'Você examina os detalhes deste ponto com atenção.',
      sfx: 'click',
      consumedOnce: false,
    };

    const updated = [...hotspots, newHotspot];
    onUpdateScene({ hotspots: updated });
    setSelectedHotspotId(newId);
    setIsPlacingNew(false);
    audioEngine.playSfx('choice');
  };

  // Update selected hotspot
  const handleUpdateSelectedHotspot = (fields: Partial<VNHotspot>) => {
    if (!selectedHotspotId) return;
    const updated = hotspots.map((h) => (h.id === selectedHotspotId ? { ...h, ...fields } : h));
    onUpdateScene({ hotspots: updated });
  };

  // Delete selected hotspot
  const handleDeleteHotspot = (idToDelete: string) => {
    const updated = hotspots.filter((h) => h.id !== idToDelete);
    onUpdateScene({ hotspots: updated });
    if (selectedHotspotId === idToDelete) {
      setSelectedHotspotId(updated[0]?.id || null);
    }
    audioEngine.playSfx('click');
  };

  // Handle click on the stage
  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const xPercent = Math.max(2, Math.min(98, (clickX / rect.width) * 100));
    const yPercent = Math.max(2, Math.min(98, (clickY / rect.height) * 100));

    if (isPlacingNew) {
      handleAddHotspot(xPercent, yPercent);
    } else if (selectedHotspotId) {
      // Move selected hotspot to click position
      handleUpdateSelectedHotspot({
        x: Math.round(xPercent),
        y: Math.round(yPercent),
      });
      audioEngine.playSfx('click');
    }
  };

  // Variable effect management
  const handleSetVariableEffect = (varKey: string, delta: number) => {
    if (!selectedHotspot) return;
    const currentEffects = { ...(selectedHotspot.variableEffects || {}) };
    if (delta === 0) {
      delete currentEffects[varKey];
    } else {
      currentEffects[varKey] = delta;
    }
    handleUpdateSelectedHotspot({ variableEffects: currentEffects });
  };

  return (
    <div className="space-y-6">
      {/* Top Banner explaining Point & Click */}
      <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/40">
            <MousePointer className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-amber-300">
              Modo Point & Click (PAC) Ativo nesta Cena
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              O jogador explorará o palco com o cursor em formato de mãozinha. Posicione pontos clicáveis para coletar itens, abrir passagens secretas, disparar diálogos e alterar atributos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlacingNew(true)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-1.5 ${
              isPlacingNew
                ? 'bg-emerald-400 text-slate-950 ring-2 ring-emerald-300 animate-pulse'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isPlacingNew ? 'Clique no Palco...' : 'Marcar Ponto no Palco'}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Interactive Stage Preview (Left) + Hotspot Configuration Panel (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Stage Pinpoint Canvas (7 Cols) */}
        <div className="lg:col-span-7 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span>Palco Interativo (Clique para posicionar ou mover o ponto)</span>
            </span>
            <span className="text-[11px] font-mono text-amber-400/90">
              {hotspots.length} ponto(s) cadastrado(s)
            </span>
          </div>

          <div
            ref={stageRef}
            onClick={handleStageClick}
            className={`relative w-full aspect-[16/9] rounded-2xl overflow-hidden border-2 transition-all select-none shadow-2xl bg-slate-950 cursor-pointer ${
              isPlacingNew
                ? 'border-emerald-400 ring-2 ring-emerald-400/30'
                : 'border-slate-700/80 hover:border-amber-400/50'
            }`}
          >
            {/* Background Image */}
            <img
              src={sceneBgUrl}
              alt="Cenário"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover filter brightness-90 pointer-events-none"
              onError={(e) => {
                (e.target as HTMLImageElement).src = ASSET_MANSION;
              }}
            />

            {/* Subtle scrim */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/30 pointer-events-none" />

            {/* Custom alpha layers preview if any */}
            {scene.customLayers?.filter((l) => l.enabled).map((layer) => (
              <img
                key={layer.id}
                src={layer.url}
                alt={layer.name}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{ opacity: layer.opacity, mixBlendMode: layer.blendMode || 'normal' }}
              />
            ))}

            {/* Render Hotspots on Stage */}
            {hotspots.map((h, idx) => {
              const isSelected = h.id === selectedHotspotId;
              const radiusPx = h.radius || 36;

              return (
                <div
                  key={h.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedHotspotId(h.id);
                    setIsPlacingNew(false);
                    audioEngine.playSfx('click');
                  }}
                  style={{
                    left: `${h.x}%`,
                    top: `${h.y}%`,
                    width: `${radiusPx * 2}px`,
                    height: `${radiusPx * 2}px`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full cursor-pointer group flex items-center justify-center transition-transform z-20 ${
                    isSelected ? 'scale-110 z-30' : 'hover:scale-105'
                  }`}
                  title={`${h.title} (${h.x}%, ${h.y}%)`}
                >
                  {/* Glowing circle (Hover effect on player, highlighted if selected in editor) */}
                  <div
                    className={`absolute inset-0 rounded-full transition-all duration-300 flex items-center justify-center ${
                      isSelected
                        ? 'border-2 border-amber-300 bg-amber-400/30 shadow-[0_0_30px_rgba(251,191,36,1)] scale-100 opacity-100'
                        : 'border border-amber-400/60 bg-amber-400/15 shadow-[0_0_15px_rgba(251,191,36,0.6)] group-hover:border-2 group-hover:border-amber-300 group-hover:bg-amber-400/25 group-hover:shadow-[0_0_25px_rgba(251,191,36,0.9)]'
                    }`}
                  >
                    {/* Inner pulse beacon */}
                    <div
                      className={`rounded-full transition-all ${
                        isSelected
                          ? 'w-3 h-3 bg-amber-300 animate-ping shadow-lg'
                          : 'w-2 h-2 bg-amber-400/90'
                      }`}
                    />
                  </div>

                  {/* Hotspot Title & Index Badge */}
                  <div
                    className={`absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow-xl flex items-center gap-1 transition-opacity ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 opacity-100 ring-1 ring-amber-300'
                        : 'bg-slate-950/90 text-amber-300 border border-slate-700 opacity-80 group-hover:opacity-100'
                    }`}
                  >
                    <span>#{idx + 1}</span>
                    <span className="truncate max-w-[100px]">{h.title}</span>
                  </div>
                </div>
              );
            })}

            {/* Instruction tooltip overlay */}
            <div className="absolute bottom-3 left-3 right-3 bg-slate-950/80 backdrop-blur-sm border border-slate-800 rounded-xl px-3 py-1.5 text-[11px] text-slate-300 flex items-center justify-between pointer-events-none">
              <span>
                {isPlacingNew
                  ? '🎯 Clique em qualquer lugar da imagem para criar o novo ponto.'
                  : selectedHotspot
                  ? `Ponto ativo: "${selectedHotspot.title}" · Clique no palco para reposicioná-lo (${selectedHotspot.x}%, ${selectedHotspot.y}%).`
                  : 'Selecione um ponto na lista ao lado ou marque um novo.'}
              </span>
              <span className="text-amber-400 font-mono text-[10px] hidden sm:inline">
                Cursor: Hand
              </span>
            </div>
          </div>
        </div>

        {/* Right: Hotspots List & Selected Hotspot Inspector (5 Cols) */}
        <div className="lg:col-span-5 space-y-4 bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
          {/* Header & Quick Hotspot Selector */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-amber-400" />
              <span>Configuração do Ponto</span>
            </h4>

            <button
              type="button"
              onClick={() => handleAddHotspot(50, 50)}
              className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Ponto</span>
            </button>
          </div>

          {/* Hotspots mini horizontal tabs */}
          {hotspots.length === 0 ? (
            <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800 text-center text-xs text-slate-400">
              Nenhum ponto interativo criado nesta cena. Clique em "Marcar Ponto no Palco" para começar.
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {hotspots.map((h, idx) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setSelectedHotspotId(h.id);
                    setIsPlacingNew(false);
                    audioEngine.playSfx('click');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1 border ${
                    h.id === selectedHotspotId
                      ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                      : 'bg-slate-900 text-slate-300 border-slate-700/60 hover:text-white'
                  }`}
                >
                  <span>#{idx + 1}</span>
                  <span className="truncate max-w-[80px]">{h.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Selected Hotspot Form */}
          {selectedHotspot && (
            <div className="space-y-4 pt-1 animate-fadeIn">
              {/* Title & Delete */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Nome / Título do Ponto
                  </label>
                  <input
                    type="text"
                    value={selectedHotspot.title}
                    onChange={(e) => handleUpdateSelectedHotspot({ title: e.target.value })}
                    placeholder="Ex: Barril Suspeito, Passagem Secreta..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteHotspot(selectedHotspot.id)}
                  className="p-2 text-slate-400 hover:text-rose-400 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 mt-5 transition-colors"
                  title="Excluir este ponto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Action Type */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Ação / Função ao Clicar
                </label>
                <select
                  value={selectedHotspot.actionType}
                  onChange={(e) =>
                    handleUpdateSelectedHotspot({
                      actionType: e.target.value as VNHotspotAction,
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="inspect_dialogue">🔍 Inspecionar / Texto de Diálogo</option>
                  <option value="collect_item">🎁 Coletar Item para o Inventário</option>
                  <option value="change_scene">🚪 Ir para Outra Cena / Passagem Secreta</option>
                  <option value="modify_variables">📊 Alterar Variáveis / Atributos</option>
                  <option value="custom_trigger">✦ Gatilho Completo (Item + Variáveis + Cena)</option>
                </select>
              </div>

              {/* Target Scene (for change_scene or custom_trigger) */}
              {(selectedHotspot.actionType === 'change_scene' ||
                selectedHotspot.actionType === 'custom_trigger') && (
                <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1.5">
                  <label className="block text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Cena de Destino (Passagem Secreta / Transição)</span>
                  </label>
                  <select
                    value={selectedHotspot.targetSceneId || ''}
                    onChange={(e) => handleUpdateSelectedHotspot({ targetSceneId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="">Selecione a cena de destino...</option>
                    {project.scenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Item Reward (for collect_item or custom_trigger) */}
              {(selectedHotspot.actionType === 'collect_item' ||
                selectedHotspot.actionType === 'custom_trigger') && (
                <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-1.5">
                  <label className="block text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Item Encontrado / Recompensa</span>
                  </label>
                  <select
                    value={selectedHotspot.itemRewardId || ''}
                    onChange={(e) => handleUpdateSelectedHotspot({ itemRewardId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="">Selecione o item a conceder...</option>
                    {(project.items || []).map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.category})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Lock requirement: Required Item */}
              <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-rose-400" />
                    <span>Requer Item para Desbloquear? (Opcional)</span>
                  </label>
                </div>

                <select
                  value={selectedHotspot.requiredItemId || ''}
                  onChange={(e) =>
                    handleUpdateSelectedHotspot({
                      requiredItemId: e.target.value || undefined,
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Nenhum (Livre acesso)</option>
                  {(project.items || []).map((it) => (
                    <option key={it.id} value={it.id}>
                      🔒 Requer: {it.name}
                    </option>
                  ))}
                </select>

                {selectedHotspot.requiredItemId && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedHotspot.consumeRequiredItem)}
                        onChange={(e) =>
                          handleUpdateSelectedHotspot({ consumeRequiredItem: e.target.checked })
                        }
                        className="rounded border-slate-700 accent-amber-400"
                      />
                      <span>Consumir item exigido após uso</span>
                    </label>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Mensagem de Fechadura / Bloqueio
                      </label>
                      <input
                        type="text"
                        value={selectedHotspot.requiredItemFailedMessage || ''}
                        onChange={(e) =>
                          handleUpdateSelectedHotspot({
                            requiredItemFailedMessage: e.target.value,
                          })
                        }
                        placeholder="Ex: Trancado. Você precisa da Chave de Bronze!"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-rose-300 placeholder-slate-600"
                      />
                    </div>
                  </div>
                )}

                {/* Compound Conditions (ALL/ANY, variables, extra items, events) */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-sky-300">
                      Condições Compostas ({(selectedHotspot.conditions || (selectedHotspot.condition ? [selectedHotspot.condition] : [])).length})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedHotspot.conditionLogic || 'all'}
                        onChange={(e) =>
                          handleUpdateSelectedHotspot({
                            conditionLogic: e.target.value as 'all' | 'any',
                          })
                        }
                        className="bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[10px] text-slate-200"
                      >
                        <option value="all">Todas (ALL)</option>
                        <option value="any">Qualquer uma (ANY)</option>
                      </select>
                      {project.variables.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const list: VNVariableCondition[] =
                              selectedHotspot.conditions ||
                              (selectedHotspot.condition ? [selectedHotspot.condition] : []);
                            handleUpdateSelectedHotspot({
                              condition: undefined,
                              conditions: [
                                ...list,
                                { variableKey: project.variables[0].key, operator: '>=', value: 1 },
                              ],
                            });
                          }}
                          className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded text-[10px] font-semibold"
                        >
                          + Regra
                        </button>
                      )}
                    </div>
                  </div>

                  {(selectedHotspot.conditions || (selectedHotspot.condition ? [selectedHotspot.condition] : [])).map(
                    (cond, idx) => {
                      const list =
                        selectedHotspot.conditions || (selectedHotspot.condition ? [selectedHotspot.condition] : []);
                      return (
                        <div key={idx} className="flex flex-wrap items-center gap-1.5 text-xs">
                          <select
                            value={cond.variableKey}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], variableKey: e.target.value };
                              handleUpdateSelectedHotspot({ condition: undefined, conditions: next });
                            }}
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                          >
                            {project.variables.map((v) => (
                              <option key={v.id} value={v.key}>{v.name}</option>
                            ))}
                          </select>
                          <select
                            value={cond.operator}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], operator: e.target.value as ComparisonOperator };
                              handleUpdateSelectedHotspot({ condition: undefined, conditions: next });
                            }}
                            className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-amber-300 font-mono"
                          >
                            <option value=">=">&gt;=</option>
                            <option value="<=">&lt;=</option>
                            <option value="==">==</option>
                            <option value="!=">!=</option>
                            <option value=">">&gt;</option>
                            <option value="<">&lt;</option>
                          </select>
                          <input
                            type="number"
                            value={cond.value}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], value: parseInt(e.target.value) || 0 };
                              handleUpdateSelectedHotspot({ condition: undefined, conditions: next });
                            }}
                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-center text-amber-400 font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = list.filter((_, i) => i !== idx);
                              handleUpdateSelectedHotspot({
                                condition: undefined,
                                conditions: next.length > 0 ? next : undefined,
                              });
                            }}
                            className="p-1 text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    }
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Eventos/Hotspots exigidos (IDs por vírgula)
                      </label>
                      <input
                        type="text"
                        value={(selectedHotspot.requiredHotspotIds || []).join(', ')}
                        onChange={(e) => {
                          const ids = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          handleUpdateSelectedHotspot({
                            requiredHotspotIds: ids.length > 0 ? ids : undefined,
                          });
                        }}
                        placeholder="ex: hotspot_alavanca"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Consumir itens adicionais (IDs por vírgula)
                      </label>
                      <input
                        type="text"
                        value={(selectedHotspot.itemRemovals || []).join(', ')}
                        onChange={(e) => {
                          const ids = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          handleUpdateSelectedHotspot({
                            itemRemovals: ids.length > 0 ? ids : undefined,
                          });
                        }}
                        placeholder="ex: item_selo_cera"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedHotspot.showWhenLocked)}
                      onChange={(e) =>
                        handleUpdateSelectedHotspot({ showWhenLocked: e.target.checked })
                      }
                      className="rounded border-slate-700 accent-amber-400"
                    />
                    <span>Exibir desabilitado se bloqueado (padrão: ocultar)</span>
                  </label>
                  {selectedHotspot.showWhenLocked && (
                    <input
                      type="text"
                      value={selectedHotspot.conditionFailedMessage || ''}
                      onChange={(e) =>
                        handleUpdateSelectedHotspot({
                          conditionFailedMessage: e.target.value || undefined,
                        })
                      }
                      placeholder="Mensagem personalizada quando condição composta falhar"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-rose-200"
                    />
                  )}
                </div>

                {/* Prioritized Conditional Targets (Dynamic Revisitation) */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-emerald-300">
                      Destinos Condicionais / Revisitação ({(selectedHotspot.conditionalTargets || []).length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const existing = selectedHotspot.conditionalTargets || [];
                        const nextTarget: VNConditionalTarget = {
                          id: `ct_${Date.now()}`,
                          label: `Estado ${existing.length + 1}`,
                          targetSceneId: project.scenes[0]?.id || '',
                        };
                        handleUpdateSelectedHotspot({
                          conditionalTargets: [...existing, nextTarget],
                        });
                      }}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 rounded text-[10px] font-semibold"
                    >
                      + Destino
                    </button>
                  </div>
                  {(selectedHotspot.conditionalTargets || []).map((ct, idx) => {
                    const list = selectedHotspot.conditionalTargets || [];
                    return (
                      <div key={ct.id || idx} className="p-2 bg-slate-950 border border-slate-800 rounded-lg space-y-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
                          <input
                            type="text"
                            value={ct.label || ''}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], label: e.target.value };
                              handleUpdateSelectedHotspot({ conditionalTargets: next });
                            }}
                            placeholder="Rótulo"
                            className="w-24 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white"
                          />
                          <select
                            value={ct.targetSceneId}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], targetSceneId: e.target.value };
                              handleUpdateSelectedHotspot({ conditionalTargets: next });
                            }}
                            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-emerald-300"
                          >
                            {project.scenes.map((sc) => (
                              <option key={sc.id} value={sc.id}>{sc.title} ({sc.id})</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const next = [...list];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              handleUpdateSelectedHotspot({ conditionalTargets: next });
                            }}
                            className="px-1 text-slate-400 hover:text-white disabled:opacity-30"
                            title="Prioridade acima"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = list.filter((_, i) => i !== idx);
                              handleUpdateSelectedHotspot({
                                conditionalTargets: next.length > 0 ? next : undefined,
                              });
                            }}
                            className="p-0.5 text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={ct.requiredItemId || ''}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...next[idx], requiredItemId: e.target.value || undefined };
                              handleUpdateSelectedHotspot({ conditionalTargets: next });
                            }}
                            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-amber-200"
                          >
                            <option value="">Sem item exigido</option>
                            {(project.items || []).map((it) => (
                              <option key={it.id} value={it.id}>Item: {it.name}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={(ct.requiredHotspotIds || []).join(', ')}
                            onChange={(e) => {
                              const ids = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                              const next = [...list];
                              next[idx] = { ...next[idx], requiredHotspotIds: ids.length > 0 ? ids : undefined };
                              handleUpdateSelectedHotspot({ conditionalTargets: next });
                            }}
                            placeholder="Hotspots: hs_a, hs_b"
                            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-white font-mono"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hotspot FX Directive */}
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <span className="text-[11px] font-semibold text-purple-300 block">
                    FX Dinâmico ao Acionar (Opcional)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <select
                      value={selectedHotspot.fxEffects?.weatherEffect || ''}
                      onChange={(e) =>
                        handleUpdateSelectedHotspot({
                          fxEffects: e.target.value
                            ? { ...(selectedHotspot.fxEffects || {}), weatherEffect: e.target.value as VNWeatherEffect }
                            : selectedHotspot.fxEffects
                            ? { ...selectedHotspot.fxEffects, weatherEffect: undefined }
                            : undefined,
                        })
                      }
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                    >
                      <option value="">Clima: manter</option>
                      <option value="none">Nenhum</option>
                      <option value="rain">Chuva</option>
                      <option value="snow">Neve</option>
                      <option value="fog">Névoa</option>
                      <option value="embers">Brasas</option>
                      <option value="vignette">Vinheta</option>
                    </select>
                    <select
                      value={selectedHotspot.fxEffects?.lighting || ''}
                      onChange={(e) =>
                        handleUpdateSelectedHotspot({
                          fxEffects: e.target.value
                            ? { ...(selectedHotspot.fxEffects || {}), lighting: e.target.value as VNLightingPreset }
                            : selectedHotspot.fxEffects
                            ? { ...selectedHotspot.fxEffects, lighting: undefined }
                            : undefined,
                        })
                      }
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                    >
                      <option value="">Luz: manter</option>
                      <option value="none">Neutra</option>
                      <option value="warm">Quente</option>
                      <option value="cold">Fria</option>
                      <option value="dark">Escura</option>
                      <option value="sunset">Crepúsculo</option>
                      <option value="emerald">Esmeralda</option>
                      <option value="crimson">Carmesim</option>
                      <option value="noir">Noir</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Observation / Dialogue Speech */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Falante / Observador
                    </label>
                    <input
                      type="text"
                      value={selectedHotspot.speaker || ''}
                      onChange={(e) => handleUpdateSelectedHotspot({ speaker: e.target.value })}
                      placeholder="Ex: Arthur, Narrador"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Efeito Sonoro (SFX)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedHotspot.sfx || 'click'}
                        onChange={(e) => handleUpdateSelectedHotspot({ sfx: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="click">Click</option>
                        <option value="chime">Sino Mágico (Chime)</option>
                        <option value="sparkle">Brilho (Sparkle)</option>
                        <option value="gate_creak">Portão Rangendo (Gate Creak)</option>
                        <option value="door_creak">Porta Rangendo (Door Creak)</option>
                        <option value="thunder">Trovão (Thunder)</option>
                        <option value="warning">Alerta / Bloqueio (Warning)</option>
                        <option value="typewriter">Máquina de Escrever</option>
                        <option value="page_turn">Folhear Página</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => audioEngine.playSfx((selectedHotspot.sfx as any) || 'click')}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 border border-slate-700"
                        title="Testar SFX"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Texto de Observação / Revelação
                  </label>
                  <textarea
                    rows={2}
                    value={selectedHotspot.customDialogueText || ''}
                    onChange={(e) =>
                      handleUpdateSelectedHotspot({ customDialogueText: e.target.value })
                    }
                    placeholder="Descreva o que o jogador vê ou descobre ao inspecionar este ponto..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-400 resize-none"
                  />
                </div>
              </div>

              {/* Variable Influences (+/-) */}
              <div className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Impacto nas Variáveis do Jogo (+ / -)</span>
                  </label>
                  <span className="text-[10px] text-slate-400">Configurável pelo Admin</span>
                </div>

                {project.variables.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Nenhuma variável cadastrada no projeto.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {project.variables.map((v) => {
                      const currentDelta = selectedHotspot.variableEffects?.[v.key] ?? 0;
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-xs"
                        >
                          <span className="text-slate-300 truncate max-w-[120px]">{v.name}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSetVariableEffect(v.key, currentDelta - 1)}
                              className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-bold"
                            >
                              -
                            </button>
                            <span
                              className={`w-8 text-center font-mono font-bold ${
                                currentDelta > 0
                                  ? 'text-emerald-400'
                                  : currentDelta < 0
                                  ? 'text-rose-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {currentDelta > 0 ? `+${currentDelta}` : currentDelta}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSetVariableEffect(v.key, currentDelta + 1)}
                              className="w-5 h-5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Consumed Once Checkbox & Radius fine-tuning */}
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-800">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedHotspot.consumedOnce)}
                    onChange={(e) =>
                      handleUpdateSelectedHotspot({ consumedOnce: e.target.checked })
                    }
                    className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Coleta Única (Some após clicar)</span>
                </label>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span>Raio do Ponto</span>
                    <span className="font-mono text-amber-400">{selectedHotspot.radius || 36}px</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="70"
                    step="2"
                    value={selectedHotspot.radius || 36}
                    onChange={(e) =>
                      handleUpdateSelectedHotspot({ radius: Number(e.target.value) })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
