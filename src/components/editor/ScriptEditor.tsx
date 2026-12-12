/**
 * VN Studio - Script & Scene Flow Editor (Roteiro & Bifurcações)
 */

import React, { useState } from 'react';
import {
  PRESET_BACKGROUNDS,
  PRESET_CHARACTERS,
  BGM_THEMES,
  ASSET_MANSION,
} from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';
import {
  Plus,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  GitFork,
  MessageSquare,
  Sparkles,
  Volume2,
  Award,
  Search,
  ArrowRight,
  ShieldCheck,
  Users,
  CloudRain,
  Layers,
  Film,
  Network,
  Image as ImageIcon,
  Music,
  MousePointer,
} from 'lucide-react';
import {
  VNProject,
  VNScene,
  VNDialogue,
  VNChoice,
  VNCharacterOnStage,
  VNStageLayer,
  VNWeatherEffect,
  StagePosition,
  VNSceneTransition,
  VNDialogueMode,
  VNPlaytestStartTarget,
  VNVariableCondition,
  ComparisonOperator,
  VNLightingPreset,
  VNDialogueRole,
} from '../../types/vn';
import { getAssetLibrary } from '../../utils/assetLibraryStorage';
import { AssetPickerModal, AssetPickerType } from '../assets/AssetPickerModal';
import { HotspotPinEditor } from './HotspotPinEditor';
import { LiveStagePreview } from './LiveStagePreview';
import { serializeToQuickScript, parseQuickScript } from '../../utils/storyUtils';
import { Play, Code2, LayoutList, SlidersHorizontal, ImagePlus } from 'lucide-react';

interface ScriptEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
  initialSelectedSceneId?: string;
  onOpenCanvas?: () => void;
  onPlayFromHere?: (target: VNPlaytestStartTarget) => void;
}

export const ScriptEditor: React.FC<ScriptEditorProps> = ({
  project,
  onChange,
  initialSelectedSceneId,
  onOpenCanvas,
  onPlayFromHere,
}) => {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    initialSelectedSceneId || project.initialSceneId || project.scenes[0]?.id || ''
  );
  const [activeDialogueIndex, setActiveDialogueIndex] = useState<number>(0);
  const [scriptViewMode, setScriptViewMode] = useState<'blocks' | 'quick_script'>('blocks');
  const [quickScriptDraft, setQuickScriptDraft] = useState<string>('');
  const [expandedAdvancedDialogues, setExpandedAdvancedDialogues] = useState<Record<string, boolean>>({});
  const [sceneSearch, setSceneSearch] = useState<string>('');
  const [pickerConfig, setPickerConfig] = useState<{
    type: AssetPickerType;
    title: string;
    currentValue?: string;
    onSelect: (selected: any) => void;
  } | null>(null);

  const assetLib = getAssetLibrary();

  React.useEffect(() => {
    if (initialSelectedSceneId) {
      setSelectedSceneId(initialSelectedSceneId);
      setActiveDialogueIndex(0);
    }
  }, [initialSelectedSceneId]);

  React.useEffect(() => {
    setActiveDialogueIndex(0);
    setScriptViewMode('blocks');
  }, [selectedSceneId]);

  const currentSceneIndex = project.scenes.findIndex((s) => s.id === selectedSceneId);
  const currentScene = project.scenes[currentSceneIndex] || project.scenes[0];

  // Helper to update current scene
  const updateCurrentScene = (updater: (prev: VNScene) => VNScene) => {
    if (!currentScene) return;
    const updatedScene = updater(currentScene);
    const newScenes = [...project.scenes];
    newScenes[currentSceneIndex] = updatedScene;
    onChange({ ...project, scenes: newScenes });
  };

  // Add new scene
  const handleAddScene = () => {
    const newId = `cena_${Date.now().toString().slice(-4)}`;
    const newScene: VNScene = {
      id: newId,
      title: `Nova Cena ${project.scenes.length + 1}`,
      background: 'mansion',
      bgmTheme: 'theme_mystery',
      dialogues: [
        {
          id: `dial_${Date.now()}`,
          speaker: 'Narrador',
          text: 'Um novo capítulo da jornada se inicia aqui...',
          position: 'center',
          expression: 'neutral',
          sfx: 'page_turn',
        },
      ],
      choices: [],
    };
    onChange({
      ...project,
      scenes: [...project.scenes, newScene],
    });
    setSelectedSceneId(newId);
    audioEngine.playSfx('choice');
  };

  // Duplicate current scene
  const handleDuplicateScene = () => {
    if (!currentScene) return;
    const cloneId = `${currentScene.id}_copia_${Date.now().toString().slice(-3)}`;
    const clone: VNScene = {
      ...JSON.parse(JSON.stringify(currentScene)),
      id: cloneId,
      title: `${currentScene.title} (Cópia)`,
    };
    onChange({
      ...project,
      scenes: [...project.scenes, clone],
    });
    setSelectedSceneId(cloneId);
    audioEngine.playSfx('click');
  };

  // Delete scene
  const handleDeleteScene = (sceneIdToDelete: string) => {
    if (project.scenes.length <= 1) {
      alert('O jogo precisa conter pelo menos uma cena.');
      return;
    }
    const remaining = project.scenes.filter((s) => s.id !== sceneIdToDelete);
    let nextSelected = selectedSceneId;
    if (selectedSceneId === sceneIdToDelete) {
      nextSelected = remaining[0].id;
    }
    onChange({
      ...project,
      scenes: remaining,
      initialSceneId: project.initialSceneId === sceneIdToDelete ? remaining[0].id : project.initialSceneId,
    });
    setSelectedSceneId(nextSelected);
    audioEngine.playSfx('click');
  };

  // Dialogue management
  const handleAddDialogue = () => {
    updateCurrentScene((prev) => ({
      ...prev,
      dialogues: [
        ...prev.dialogues,
        {
          id: `d_${Date.now()}`,
          speaker: prev.dialogues[prev.dialogues.length - 1]?.speaker || 'Narrador',
          text: '',
          position: 'center',
          expression: 'neutral',
          sfx: 'none',
        },
      ],
    }));
    audioEngine.playSfx('click');
  };

  const handleUpdateDialogue = (index: number, fields: Partial<VNDialogue>) => {
    updateCurrentScene((prev) => {
      const copy = [...prev.dialogues];
      copy[index] = { ...copy[index], ...fields };
      return { ...prev, dialogues: copy };
    });
  };

  const handleMoveDialogue = (index: number, direction: 'up' | 'down') => {
    updateCurrentScene((prev) => {
      const copy = [...prev.dialogues];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= copy.length) return prev;
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return { ...prev, dialogues: copy };
    });
  };

  const handleDeleteDialogue = (index: number) => {
    if (currentScene.dialogues.length <= 1) {
      alert('A cena deve manter pelo menos uma fala ou monólogo.');
      return;
    }
    updateCurrentScene((prev) => ({
      ...prev,
      dialogues: prev.dialogues.filter((_, i) => i !== index),
    }));
  };

  // Choice management
  const handleAddChoice = () => {
    const nextPossibleScene = project.scenes.find((s) => s.id !== currentScene.id)?.id || currentScene.id;
    updateCurrentScene((prev) => ({
      ...prev,
      choices: [
        ...prev.choices,
        {
          id: `c_${Date.now()}`,
          text: `Nova Opção ${prev.choices.length + 1}`,
          targetSceneId: nextPossibleScene,
          variableEffects: {},
        },
      ],
    }));
    audioEngine.playSfx('choice');
  };

  const handleUpdateChoice = (index: number, fields: Partial<VNChoice>) => {
    updateCurrentScene((prev) => {
      const copy = [...prev.choices];
      copy[index] = { ...copy[index], ...fields };
      return { ...prev, choices: copy };
    });
  };

  const handleDeleteChoice = (index: number) => {
    updateCurrentScene((prev) => ({
      ...prev,
      choices: prev.choices.filter((_, i) => i !== index),
    }));
  };

  // Stage Multi-Character Management
  const handleAddCharacterToStage = () => {
    const defaultPreset = PRESET_CHARACTERS[0];
    const newChar: VNCharacterOnStage = {
      id: `char_stage_${Date.now()}`,
      characterId: defaultPreset.id,
      name: defaultPreset.name,
      characterImage: defaultPreset.avatar,
      position: (currentScene.charactersOnStage?.length ?? 0) === 0 ? 'center' : (currentScene.charactersOnStage?.length ?? 0) === 1 ? 'left' : 'right',
      expression: 'neutral',
      isFlipped: false,
    };
    updateCurrentScene((prev) => ({
      ...prev,
      charactersOnStage: [...(prev.charactersOnStage || []), newChar],
    }));
    audioEngine.playSfx('click');
  };

  const handleUpdateStageCharacter = (index: number, fields: Partial<VNCharacterOnStage>) => {
    updateCurrentScene((prev) => {
      const copy = [...(prev.charactersOnStage || [])];
      copy[index] = { ...copy[index], ...fields };
      return { ...prev, charactersOnStage: copy };
    });
  };

  const handleDeleteStageCharacter = (index: number) => {
    updateCurrentScene((prev) => ({
      ...prev,
      charactersOnStage: (prev.charactersOnStage || []).filter((_, i) => i !== index),
    }));
    audioEngine.playSfx('click');
  };

  // Custom Layer Management (PNG, GIF, Video)
  const handleAddCustomLayer = () => {
    const newLayer: VNStageLayer = {
      id: `layer_${Date.now()}`,
      name: `Camada ${(currentScene.customLayers?.length || 0) + 1}`,
      type: 'image',
      url: '',
      opacity: 0.85,
      blendMode: 'normal',
      zIndex: 15,
      enabled: true,
      loop: true,
    };
    updateCurrentScene((prev) => ({
      ...prev,
      customLayers: [...(prev.customLayers || []), newLayer],
    }));
    audioEngine.playSfx('click');
  };

  const handleUpdateCustomLayer = (index: number, fields: Partial<VNStageLayer>) => {
    updateCurrentScene((prev) => {
      const copy = [...(prev.customLayers || [])];
      copy[index] = { ...copy[index], ...fields };
      return { ...prev, customLayers: copy };
    });
  };

  const handleDeleteCustomLayer = (index: number) => {
    updateCurrentScene((prev) => ({
      ...prev,
      customLayers: (prev.customLayers || []).filter((_, i) => i !== index),
    }));
    audioEngine.playSfx('click');
  };

  // Filtered scenes list
  const filteredScenes = project.scenes.filter((s) =>
    s.title.toLowerCase().includes(sceneSearch.toLowerCase()) ||
    s.id.toLowerCase().includes(sceneSearch.toLowerCase())
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Sidebar: Scene List (4 Cols) */}
      <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <GitFork className="w-4 h-4 text-amber-400" />
            <span>Cenas do Jogo ({project.scenes.length})</span>
          </h3>
          <button
            onClick={handleAddScene}
            className="p-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg transition-colors flex items-center gap-1 text-xs"
            title="Criar nova cena"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Cena</span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            value={sceneSearch}
            onChange={(e) => setSceneSearch(e.target.value)}
            placeholder="Buscar cenas por título ou ID..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        {/* Open Canvas Mode button */}
        {onOpenCanvas && (
          <button
            onClick={onOpenCanvas}
            className="w-full py-2 px-3 bg-slate-950 hover:bg-slate-800 text-amber-400 font-semibold rounded-xl border border-amber-400/30 hover:border-amber-400/60 transition-colors flex items-center justify-center gap-2 text-xs shadow-sm"
          >
            <Network className="w-3.5 h-3.5" />
            <span>Abrir Modo Node Canvas</span>
          </button>
        )}

        {/* Scene items */}
        <div className="space-y-2 max-h-[calc(100vh-320px)] overflow-y-auto pr-1">
          {filteredScenes.map((scene) => {
            const isSelected = scene.id === currentScene?.id;
            const isInitial = scene.id === project.initialSceneId;

            return (
              <div
                key={scene.id}
                onClick={() => setSelectedSceneId(scene.id)}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'border-amber-400 bg-amber-950/25 ring-1 ring-amber-400/30'
                    : 'border-slate-800/80 bg-slate-950/50 hover:border-slate-700'
                }`}
              >
                <div className="truncate flex-1">
                  <div className="flex items-center gap-1.5">
                    {isInitial && (
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-mono">
                        Início
                      </span>
                    )}
                    {scene.isEnding && (
                      <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.2 rounded">
                        Final
                      </span>
                    )}
                    {scene.mode === 'point_and_click' && (
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded font-mono flex items-center gap-0.5">
                        <MousePointer className="w-2.5 h-2.5" />
                        PAC
                      </span>
                    )}
                    <span className="text-xs font-semibold text-slate-200 truncate">{scene.title}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                    ID: {scene.id} · {scene.mode === 'point_and_click' ? `${(scene.hotspots || []).length} pontos PAC` : `${scene.dialogues.length} falas`} · {scene.choices.length} opções
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isSelected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicateScene();
                      }}
                      className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
                      title="Duplicar cena"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {project.scenes.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteScene(scene.id);
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800"
                      title="Excluir cena"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Area: Selected Scene Editor (8 Cols) */}
      <div className="lg:col-span-8 space-y-6">
        {currentScene ? (
          <>
            {/* Live Interactive Stage Preview (TyranoBuilder / VNM style) */}
            <LiveStagePreview
              project={project}
              scene={currentScene}
              dialogueIndex={activeDialogueIndex}
              onChangeDialogueIndex={(idx) => setActiveDialogueIndex(idx)}
              onUpdateScene={updateCurrentScene}
              onPlayFromHere={onPlayFromHere}
            />

            {/* Scene Header & Background Settings */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-amber-400 uppercase tracking-wider">
                    Editando Cena:
                  </span>
                  <span className="text-xs font-mono text-slate-400">{currentScene.id}</span>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(currentScene.isEnding)}
                      onChange={(e) => updateCurrentScene((p) => ({ ...p, isEnding: e.target.checked }))}
                      className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                    />
                    <Award className="w-3.5 h-3.5 text-purple-400" />
                    <span>Marcar como Desfecho / Final</span>
                  </label>
                </div>
              </div>

              {/* Scene Gameplay Mode Selector: Visual Novel vs Point and Click */}
              <div className="p-3.5 bg-slate-950/80 rounded-xl border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <MousePointer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Modo de Jogabilidade da Cena</span>
                  </label>
                  <span className="text-[11px] font-mono text-amber-400/90">
                    {currentScene.mode === 'point_and_click' ? 'Point & Click (PAC)' : 'Visual Novel (Diálogos)'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => updateCurrentScene((p) => ({ ...p, mode: 'novel' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all ${
                      (currentScene.mode || 'novel') === 'novel'
                        ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <div className="text-left">
                      <div>Visual Novel</div>
                      <div className={`text-[10px] font-normal ${currentScene.mode === 'point_and_click' ? 'text-slate-500' : 'text-slate-900'}`}>Diálogos & escolhas</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCurrentScene((p) => ({ ...p, mode: 'point_and_click' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all ${
                      currentScene.mode === 'point_and_click'
                        ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-md ring-1 ring-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                    }`}
                  >
                    <MousePointer className="w-4 h-4" />
                    <div className="text-left">
                      <div>Point & Click (PAC)</div>
                      <div className={`text-[10px] font-normal ${currentScene.mode === 'point_and_click' ? 'text-slate-900' : 'text-slate-500'}`}>Palco interativo & pontos</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Título da Cena
                  </label>
                  <input
                    type="text"
                    value={currentScene.title}
                    onChange={(e) => updateCurrentScene((p) => ({ ...p, title: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Identificador Único (ID)
                  </label>
                  <input
                    type="text"
                    value={currentScene.id}
                    onChange={(e) => {
                      const newId = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_');
                      updateCurrentScene((p) => ({ ...p, id: newId }));
                      setSelectedSceneId(newId);
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Background & Audio for Scene */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                      <span>Cenário de Fundo</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setPickerConfig({
                          type: 'background',
                          title: 'Banco de Cenários',
                          currentValue: currentScene.background,
                          onSelect: (sel) => updateCurrentScene((p) => ({ ...p, background: sel.id || sel.url })),
                        })
                      }
                      className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Banco de Cenários</span>
                    </button>
                  </div>
                  <select
                    value={currentScene.background}
                    onChange={(e) => updateCurrentScene((p) => ({ ...p, background: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <optgroup label="Cenários do Banco de Mídias">
                      {assetLib.backgrounds.map((bg) => (
                        <option key={bg.id} value={bg.id}>
                          {bg.name} ({bg.category})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <Music className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Trilha Sonora (BGM)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setPickerConfig({
                          type: 'audio',
                          title: 'Banco de Trilhas Sonoras',
                          currentValue: currentScene.bgmTheme,
                          onSelect: (sel) => updateCurrentScene((p) => ({ ...p, bgmTheme: sel.url || sel.id })),
                        })
                      }
                      className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Banco de Músicas</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={currentScene.bgmTheme || 'theme_mystery'}
                      onChange={(e) => updateCurrentScene((p) => ({ ...p, bgmTheme: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <optgroup label="Trilhas do Banco de Áudios">
                        {assetLib.audio.map((theme) => (
                          <option key={theme.id} value={theme.url}>
                            {theme.name} ({theme.mood || theme.category})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      type="button"
                      onClick={() => audioEngine.playBgm(currentScene.bgmTheme || 'theme_mystery')}
                      className="p-2 text-slate-400 hover:text-amber-400 rounded-xl bg-slate-950 border border-slate-700"
                      title="Testar áudio"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Weather & Atmosphere Layer Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/60">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                    <CloudRain className="w-3.5 h-3.5 text-sky-400" />
                    <span>Efeito Atmosférico / Clima (Canal Alpha)</span>
                  </label>
                  <select
                    value={currentScene.weatherEffect || 'none'}
                    onChange={(e) =>
                      updateCurrentScene((p) => ({
                        ...p,
                        weatherEffect: e.target.value as VNWeatherEffect,
                      }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="none">Nenhum (Clima Estável)</option>
                    <option value="rain">Chuva Animada com Partículas (60 FPS)</option>
                    <option value="snow">Neve Suave em Flocos Flutuantes</option>
                    <option value="fog">Névoa / Fumaça Volumétrica</option>
                    <option value="embers">Fagulhas / Brasas Ascendentes</option>
                    <option value="vignette">Vinheta Escura de Cinema</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tipo do Cenário Base</span>
                  </label>
                  <select
                    value={currentScene.backgroundType || 'image'}
                    onChange={(e) =>
                      updateCurrentScene((p) => ({
                        ...p,
                        backgroundType: e.target.value as 'image' | 'video' | 'gif',
                      }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="image">Imagem Estática (JPG/PNG)</option>
                    <option value="video">Vídeo em Loop (MP4/WebM com áudio mudo)</option>
                    <option value="gif">GIF Animado em Loop</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Iluminação Base da Cena
                  </label>
                  <select
                    value={currentScene.lighting || 'none'}
                    onChange={(e) =>
                      updateCurrentScene((p) => ({
                        ...p,
                        lighting: e.target.value as VNLightingPreset,
                      }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="none">Neutra (Original)</option>
                    <option value="warm">Quente (Âmbar)</option>
                    <option value="cold">Fria (Azulada)</option>
                    <option value="dark">Sombria / Escura</option>
                    <option value="sunset">Crepúsculo / Pôr do Sol</option>
                    <option value="emerald">Esmeralda / Mística</option>
                    <option value="crimson">Carmesim / Alerta</option>
                    <option value="noir">Noir (Baixa Saturação)</option>
                  </select>
                </div>
              </div>

              {/* Scene Transition, Dialogue Mode (ADV/NVL), & CG Unlock */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800/60">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Transição de Entrada
                  </label>
                  <select
                    value={currentScene.transition || 'fade'}
                    onChange={(e) =>
                      updateCurrentScene((p) => ({
                        ...p,
                        transition: e.target.value as VNSceneTransition,
                      }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="fade">Fade Suave (Padrão)</option>
                    <option value="dissolve">Dissolve Cinematográfico</option>
                    <option value="slide-left">Deslizar da Esquerda</option>
                    <option value="slide-right">Deslizar da Direita</option>
                    <option value="zoom">Zoom Dramático</option>
                    <option value="none">Corte Seco (Instantâneo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Formato de Texto
                  </label>
                  <select
                    value={currentScene.dialogueMode || 'adv'}
                    onChange={(e) =>
                      updateCurrentScene((p) => ({
                        ...p,
                        dialogueMode: e.target.value as VNDialogueMode,
                      }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="adv">ADV (Caixa Inferior Clássica)</option>
                    <option value="nvl">NVL (Narrativa em Tela Cheia)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-center">
                  <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(currentScene.isCollectibleCG)}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({ ...p, isCollectibleCG: e.target.checked }))
                      }
                      className="rounded border-slate-700 text-amber-500"
                    />
                    <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Desbloquear Arte na Galeria CG</span>
                  </label>
                  {currentScene.isCollectibleCG && (
                    <input
                      type="text"
                      value={currentScene.cgTitle || ''}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({ ...p, cgTitle: e.target.value }))
                      }
                      placeholder="Título da CG (ex: O Baile)"
                      className="mt-1.5 w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-amber-300"
                    />
                  )}
                </div>
              </div>

              {/* Multi-Character Staging (Interação de mais de um personagem na cena) */}
              <div className="pt-3 border-t border-slate-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                      <span>Personagens no Palco (Interação Simultânea)</span>
                    </h5>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Adicione múltiplos personagens ao palco. O falante ativo receberá destaque automático enquanto os demais são suavizados.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPickerConfig({
                          type: 'character',
                          title: 'Adicionar Personagem do Banco ao Palco',
                          onSelect: (sel) => {
                            const newChar: VNCharacterOnStage = {
                              id: `char_stage_${Date.now()}`,
                              characterId: sel.id,
                              name: sel.name,
                              characterImage: sel.url,
                              position: (currentScene.charactersOnStage?.length ?? 0) === 0 ? 'center' : (currentScene.charactersOnStage?.length ?? 0) === 1 ? 'left' : 'right',
                              expression: 'neutral',
                              isFlipped: false,
                            };
                            updateCurrentScene((prev) => ({
                              ...prev,
                              charactersOnStage: [...(prev.charactersOnStage || []), newChar],
                            }));
                            audioEngine.playSfx('choice');
                          },
                        })
                      }
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold text-xs rounded-lg transition-colors border border-amber-400/30 flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Banco de Personagens</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddCharacterToStage}
                      className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar Rápido</span>
                    </button>
                  </div>
                </div>

                {(!currentScene.charactersOnStage || currentScene.charactersOnStage.length === 0) ? (
                  <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-800 text-center text-xs text-slate-500">
                    Nenhum personagem fixado no palco. O personagem da fala ativa será exibido individualmente por padrão.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {currentScene.charactersOnStage.map((char, cIdx) => (
                      <div
                        key={char.id || cIdx}
                        className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-900 border border-slate-700 shrink-0">
                            <img
                              src={char.characterImage || PRESET_CHARACTERS[0].avatar}
                              alt={char.name}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div>
                            <select
                              value={char.characterId}
                              onChange={(e) => {
                                const found = assetLib.characters.find((p) => p.id === e.target.value);
                                handleUpdateStageCharacter(cIdx, {
                                  characterId: e.target.value,
                                  name: found?.name || e.target.value,
                                  characterImage: found?.avatar || char.characterImage,
                                });
                              }}
                              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white font-medium"
                            >
                              <optgroup label="Personagens do Banco">
                                {assetLib.characters.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({p.role})
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400 block">Posição</label>
                            <select
                              value={char.position}
                              onChange={(e) =>
                                handleUpdateStageCharacter(cIdx, {
                                  position: e.target.value as StagePosition,
                                })
                              }
                              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-amber-300"
                            >
                              <option value="far-left">Extrema Esquerda</option>
                              <option value="left">Esquerda</option>
                              <option value="center">Centro</option>
                              <option value="right">Direita</option>
                              <option value="far-right">Extrema Direita</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-400 block">Expressão</label>
                            <select
                              value={char.expression || 'neutral'}
                              onChange={(e) =>
                                handleUpdateStageCharacter(cIdx, {
                                  expression: e.target.value as VNCharacterOnStage['expression'],
                                })
                              }
                              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-white"
                            >
                              <option value="neutral">Neutro</option>
                              <option value="happy">Feliz</option>
                              <option value="serious">Sério</option>
                              <option value="shocked">Surpreso</option>
                              <option value="sad">Triste</option>
                            </select>
                          </div>

                          <label className="flex items-center gap-1 text-[11px] text-slate-300 pt-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(char.isFlipped)}
                              onChange={(e) =>
                                handleUpdateStageCharacter(cIdx, { isFlipped: e.target.checked })
                              }
                              className="rounded border-slate-700 text-amber-500"
                            />
                            <span>Espelhar (Inverter)</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleDeleteStageCharacter(cIdx)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors ml-auto pt-3"
                            title="Remover do palco"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Alpha Layers (PNG, GIF, Video MP4/WebM) */}
              <div className="pt-3 border-t border-slate-800/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Camadas com Canal Alpha (PNG, GIF, Vídeo WebM)</span>
                    </h5>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Sobreponha animações transparentes, vinhetas, partículas ou adereços de primeiro plano.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPickerConfig({
                          type: 'effect',
                          title: 'Adicionar Camada do Banco de Efeitos',
                          onSelect: (sel) => {
                            const newLayer: VNStageLayer = {
                              id: `layer_${Date.now()}`,
                              name: sel.name,
                              type: sel.extra?.type || 'image',
                              url: sel.url,
                              opacity: sel.extra?.opacity ?? 0.85,
                              blendMode: sel.extra?.blendMode || 'normal',
                              zIndex: 15,
                              enabled: true,
                              loop: true,
                            };
                            updateCurrentScene((prev) => ({
                              ...prev,
                              customLayers: [...(prev.customLayers || []), newLayer],
                            }));
                            audioEngine.playSfx('choice');
                          },
                        })
                      }
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold text-xs rounded-lg transition-colors border border-amber-400/30 flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3" />
                      <span>Banco de Efeitos</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddCustomLayer}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg transition-colors border border-slate-700 flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar Nova</span>
                    </button>
                  </div>
                </div>

                {(!currentScene.customLayers || currentScene.customLayers.length === 0) ? (
                  <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-800 text-center text-xs text-slate-500">
                    Nenhuma camada alpha customizada ativa nesta cena.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {currentScene.customLayers.map((layer, lIdx) => (
                      <div
                        key={layer.id || lIdx}
                        className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <input
                            type="text"
                            value={layer.name}
                            onChange={(e) => handleUpdateCustomLayer(lIdx, { name: e.target.value })}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-xs text-amber-300 font-medium"
                          />

                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={layer.enabled}
                                onChange={(e) =>
                                  handleUpdateCustomLayer(lIdx, { enabled: e.target.checked })
                                }
                                className="rounded border-slate-700 text-amber-500"
                              />
                              <span className="text-[11px]">Ativa</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => handleDeleteCustomLayer(lIdx)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">Tipo de Mídia</label>
                            <select
                              value={layer.type}
                              onChange={(e) =>
                                handleUpdateCustomLayer(lIdx, {
                                  type: e.target.value as VNStageLayer['type'],
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                            >
                              <option value="image">PNG Transparente</option>
                              <option value="gif">GIF Animado</option>
                              <option value="video">Vídeo Loop (WebM/MP4)</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">Modo de Mesclagem</label>
                            <select
                              value={layer.blendMode || 'normal'}
                              onChange={(e) =>
                                handleUpdateCustomLayer(lIdx, {
                                  blendMode: e.target.value as VNStageLayer['blendMode'],
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                            >
                              <option value="normal">Normal</option>
                              <option value="screen">Screen (Luz / Brilho)</option>
                              <option value="overlay">Overlay</option>
                              <option value="multiply">Multiply (Sombra)</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">
                              Opacidade ({Math.round(layer.opacity * 100)}%)
                            </label>
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.05"
                              value={layer.opacity}
                              onChange={(e) =>
                                handleUpdateCustomLayer(lIdx, { opacity: Number(e.target.value) })
                              }
                              className="w-full accent-amber-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">
                            URL do Arquivo (PNG, GIF ou Vídeo WebM com Alpha)
                          </label>
                          <input
                            type="text"
                            value={layer.url}
                            onChange={(e) => handleUpdateCustomLayer(lIdx, { url: e.target.value })}
                            placeholder="https://... ou data:..."
                            className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-white font-mono"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* If isEnding is true, link to Ending */}
              {currentScene.isEnding && (
                <div className="p-3 bg-purple-950/30 border border-purple-800/40 rounded-xl">
                  <label className="block text-xs font-medium text-purple-300 mb-1">
                    Vincular a um Final da Galeria
                  </label>
                  <select
                    value={currentScene.endingId || ''}
                    onChange={(e) => updateCurrentScene((p) => ({ ...p, endingId: e.target.value }))}
                    className="w-full bg-slate-950 border border-purple-700/60 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="">Selecione o Final correspondente...</option>
                    {project.endings.map((end) => (
                      <option key={end.id} value={end.id}>
                        {end.title} ({end.type})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Point and Click Hotspot Pinpoint Editor (PAC Mode) */}
            {currentScene.mode === 'point_and_click' && (
              <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 shadow-sm space-y-5">
                <HotspotPinEditor
                  scene={currentScene}
                  project={project}
                  onUpdateScene={(fields) => updateCurrentScene((p) => ({ ...p, ...fields }))}
                />

                {/* Configurable PAC Scene States */}
                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-xs font-bold text-amber-300">
                      Estados Narrativos da Cena PAC (Revisitação & Encerramento)
                    </h5>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(currentScene.pacStates?.repeatIntroOnRevisit)}
                          onChange={(e) =>
                            updateCurrentScene((p) => ({
                              ...p,
                              pacStates: {
                                ...(p.pacStates || {}),
                                repeatIntroOnRevisit: e.target.checked,
                              },
                            }))
                          }
                          className="accent-amber-400 rounded"
                        />
                        <span>Repetir falas intro ao revisitar</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(currentScene.pacStates?.hideGenericPrompts)}
                          onChange={(e) =>
                            updateCurrentScene((p) => ({
                              ...p,
                              pacStates: {
                                ...(p.pacStates || {}),
                                hideGenericPrompts: e.target.checked,
                              },
                            }))
                          }
                          className="accent-amber-400 rounded"
                        />
                        <span>Ocultar frase genérica padrão</span>
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <input
                      type="text"
                      value={currentScene.pacStates?.introMessage || ''}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({
                          ...p,
                          pacStates: { ...(p.pacStates || {}), introMessage: e.target.value || undefined },
                        }))
                      }
                      placeholder="Mensagem introdutória (1ª visita)"
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                    />
                    <input
                      type="text"
                      value={currentScene.pacStates?.pendingHint || ''}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({
                          ...p,
                          pacStates: { ...(p.pacStates || {}), pendingHint: e.target.value || undefined },
                        }))
                      }
                      placeholder="Dica enquanto houver interações pendentes"
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                    />
                    <input
                      type="text"
                      value={currentScene.pacStates?.confrontationText || ''}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({
                          ...p,
                          pacStates: { ...(p.pacStates || {}), confrontationText: e.target.value || undefined },
                        }))
                      }
                      placeholder="Aviso de confrontação ativa (opcional)"
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-[11px]"
                    />
                    <input
                      type="text"
                      value={currentScene.pacStates?.completedMessage || ''}
                      onChange={(e) =>
                        updateCurrentScene((p) => ({
                          ...p,
                          pacStates: { ...(p.pacStates || {}), completedMessage: e.target.value || undefined },
                        }))
                      }
                      placeholder="Mensagem ambiental de encerramento (tudo concluído)"
                      className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-emerald-200 text-[11px]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Dialogues Sequence Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  <span>Diálogos e Falas ({currentScene.dialogues.length})</span>
                </h4>

                <div className="flex items-center gap-2">
                  {/* Visual Blocks vs Ren'Py-like Quick Script Toggle */}
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setScriptViewMode('blocks')}
                      className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-semibold transition-colors ${
                        scriptViewMode === 'blocks'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <LayoutList className="w-3 h-3" />
                      <span>Blocos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickScriptDraft(serializeToQuickScript(currentScene.dialogues));
                        setScriptViewMode('quick_script');
                      }}
                      className={`px-2.5 py-1 rounded-md flex items-center gap-1 font-semibold transition-colors ${
                        scriptViewMode === 'quick_script'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      <span>Roteiro Rápido</span>
                    </button>
                  </div>

                  {scriptViewMode === 'blocks' && (
                    <button
                      onClick={handleAddDialogue}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar Fala</span>
                    </button>
                  )}
                </div>
              </div>

              {scriptViewMode === 'quick_script' ? (
                <div className="space-y-3">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-[11px] text-slate-400 space-y-1">
                    <div className="font-semibold text-amber-300">
                      Sintaxe Rápida Estilo Ren'Py (1 linha por fala, suporte a {'{variável}'}):
                    </div>
                    <div className="font-mono text-[10px] text-slate-300">
                      Detetive Arthur (serious) [sfx: dramatic | cam: shake | bg: library]: Olhe as marcas na parede, sua coragem atual é {'{coragem}'}.
                    </div>
                  </div>
                  <textarea
                    rows={14}
                    value={quickScriptDraft}
                    onChange={(e) => setQuickScriptDraft(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-4 text-xs font-mono text-slate-100 leading-relaxed focus:outline-none focus:border-amber-400"
                    placeholder="Narrador: O silêncio tomou conta do salão..."
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setScriptViewMode('blocks')}
                      className="px-3 py-1.5 text-xs text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseQuickScript(
                          quickScriptDraft,
                          currentScene.dialogues,
                          project
                        );
                        updateCurrentScene((p) => ({ ...p, dialogues: parsed }));
                        setScriptViewMode('blocks');
                        audioEngine.playSfx('choice');
                      }}
                      className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg shadow-sm"
                    >
                      Sincronizar Roteiro nas Falas
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {currentScene.dialogues.map((dialogue, dIdx) => {
                    const isFocused = activeDialogueIndex === dIdx;
                    const showAdvanced = Boolean(expandedAdvancedDialogues[dialogue.id]);
                    return (
                      <div
                        key={dialogue.id || dIdx}
                        onClick={() => setActiveDialogueIndex(dIdx)}
                        className={`p-4 bg-slate-950/70 border rounded-xl space-y-3 relative group transition-colors ${
                          isFocused
                            ? 'border-amber-400/70 ring-1 ring-amber-400/20'
                            : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-md text-[10px] font-mono flex items-center justify-center ${
                                isFocused
                                  ? 'bg-amber-400 text-slate-950 font-bold'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {dIdx + 1}
                            </span>
                            <input
                              type="text"
                              value={dialogue.speaker}
                              onChange={(e) => handleUpdateDialogue(dIdx, { speaker: e.target.value })}
                              placeholder="Nome do Personagem (ex: Arthur, Narrador)"
                              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-amber-300 font-semibold focus:outline-none focus:border-amber-400 w-48"
                            />
                          </div>

                          {/* Controls: Play from line, Advanced, Reorder & Delete */}
                          <div className="flex items-center gap-1">
                            {onPlayFromHere && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPlayFromHere({
                                    sceneId: currentScene.id,
                                    dialogueIndex: dIdx,
                                    skipIntro: true,
                                  });
                                }}
                                className="px-2 py-1 text-[10px] font-semibold text-amber-300 hover:text-slate-950 hover:bg-amber-400 rounded border border-amber-400/30 flex items-center gap-1 transition-colors"
                                title="Testar jogo exatamente a partir desta fala"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Testar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedAdvancedDialogues((prev) => ({
                                  ...prev,
                                  [dialogue.id]: !prev[dialogue.id],
                                }));
                              }}
                              className={`p-1 rounded hover:bg-slate-800 ${
                                showAdvanced ||
                                dialogue.backgroundOverride ||
                                dialogue.bgmOverride ||
                                dialogue.condition ||
                                dialogue.requiredItemId ||
                                (dialogue.characterAction && dialogue.characterAction !== 'none')
                                  ? 'text-amber-400'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                              title="Direção avançada: troca de cenário/BGM, ação de sprite e condição"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={dIdx === 0}
                              onClick={() => handleMoveDialogue(dIdx, 'up')}
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={dIdx === currentScene.dialogues.length - 1}
                              onClick={() => handleMoveDialogue(dIdx, 'down')}
                              className="p-1 text-slate-400 hover:text-white disabled:opacity-30 rounded hover:bg-slate-800"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteDialogue(dIdx)}
                              className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800"
                              title="Remover fala"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Character Sprite, SFX & Camera Effects */}
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <label className="text-[10px] text-slate-400">Avatar / Sprite</label>
                              <button
                                type="button"
                                onClick={() =>
                                  setPickerConfig({
                                    type: 'character',
                                    title: 'Banco de Personagens',
                                    currentValue: dialogue.characterId,
                                    onSelect: (sel) =>
                                      handleUpdateDialogue(dIdx, {
                                        characterId: sel.id,
                                        characterImage: sel.url,
                                        speaker: sel.name,
                                      }),
                                  })
                                }
                                className="text-[9px] text-amber-400 hover:text-amber-300 font-semibold"
                                title="Escolher do Banco de Personagens"
                              >
                                Banco
                              </button>
                            </div>
                            <select
                              value={dialogue.characterId || ''}
                              onChange={(e) => {
                                const found = assetLib.characters.find((c) => c.id === e.target.value);
                                handleUpdateDialogue(dIdx, {
                                  characterId: e.target.value || undefined,
                                  characterImage: found?.avatar,
                                  speaker: found?.name || dialogue.speaker,
                                });
                              }}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              <option value="">Sem Avatar (Narrador)</option>
                              <optgroup label="Personagens do Banco">
                                {assetLib.characters.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">Expressão</label>
                            <select
                              value={dialogue.expression || 'neutral'}
                              onChange={(e) =>
                                handleUpdateDialogue(dIdx, {
                                  expression: e.target.value as VNDialogue['expression'],
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              <option value="neutral">Neutro</option>
                              <option value="happy">Feliz / Sorrindo</option>
                              <option value="serious">Sério / Tenso</option>
                              <option value="shocked">Chocado / Surpreso</option>
                              <option value="sad">Triste</option>
                              <option value="blush">Envergonhado</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">Efeito de Câmera</label>
                            <select
                              value={dialogue.cameraEffect || 'none'}
                              onChange={(e) =>
                                handleUpdateDialogue(dIdx, {
                                  cameraEffect: e.target.value as VNDialogue['cameraEffect'],
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-amber-300"
                            >
                              <option value="none">Estável</option>
                              <option value="shake">Tremor (Shake)</option>
                              <option value="zoom">Zoom Dramático</option>
                              <option value="flash">Clarão / Flash</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">Destaque no Palco</label>
                            <select
                              value={dialogue.activeCharacterId || ''}
                              onChange={(e) =>
                                handleUpdateDialogue(dIdx, {
                                  activeCharacterId: e.target.value || undefined,
                                })
                              }
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              <option value="">Auto (Falante)</option>
                              {(currentScene.charactersOnStage || []).map((c) => (
                                <option key={c.id} value={c.characterId || c.id}>
                                  {c.name} ({c.position})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <label className="text-[10px] text-slate-400">SFX</label>
                              <button
                                type="button"
                                onClick={() =>
                                  setPickerConfig({
                                    type: 'sfx',
                                    title: 'Banco de Efeitos Sonoros',
                                    currentValue: dialogue.sfx,
                                    onSelect: (sel) => {
                                      handleUpdateDialogue(dIdx, { sfx: sel.id || sel.url });
                                      audioEngine.playSfx(sel.url || sel.id);
                                    },
                                  })
                                }
                                className="text-[9px] text-emerald-400 hover:text-emerald-300 font-semibold"
                              >
                                Banco
                              </button>
                            </div>
                            <select
                              value={dialogue.sfx || 'none'}
                              onChange={(e) => {
                                const val = e.target.value as any;
                                handleUpdateDialogue(dIdx, { sfx: val });
                                if (val && val !== 'none') audioEngine.playSfx(val);
                              }}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              <option value="none">Sem Efeito</option>
                              <optgroup label="Sons do Banco de SFX">
                                {assetLib.sfx.map((s) => (
                                  <option key={s.id} value={s.url || s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">Item Concedido</label>
                            <select
                              value={dialogue.itemRewardId || ''}
                              onChange={(e) => handleUpdateDialogue(dIdx, { itemRewardId: e.target.value || undefined })}
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              <option value="">Nenhum</option>
                              {(project.items || []).map((it) => (
                                <option key={it.id} value={it.id}>
                                  🎁 {it.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Advanced Direction & Condition Drawer */}
                        {showAdvanced && (
                          <div className="p-3 bg-slate-900/90 border border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Ação do Sprite
                              </label>
                              <select
                                value={dialogue.characterAction || 'none'}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    characterAction: e.target.value as VNDialogue['characterAction'],
                                  })
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="none">Nenhuma</option>
                                <option value="enter-left">Entrar pela Esquerda</option>
                                <option value="enter-right">Entrar pela Direita</option>
                                <option value="fade-in">Surgir (Fade-in)</option>
                                <option value="bounce">Pulo / Ênfase</option>
                                <option value="shake">Tremer Personagem</option>
                                <option value="exit">Sair do Palco</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Trocar Cenário Nesta Fala
                              </label>
                              <select
                                value={dialogue.backgroundOverride || ''}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    backgroundOverride: e.target.value || undefined,
                                  })
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="">Manter cenário da cena</option>
                                {assetLib.backgrounds.map((bg) => (
                                  <option key={bg.id} value={bg.id}>
                                    {bg.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Trocar Música Nesta Fala
                              </label>
                              <select
                                value={dialogue.bgmOverride || ''}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    bgmOverride: e.target.value || undefined,
                                  })
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="">Manter música da cena</option>
                                {assetLib.audio.map((aud) => (
                                  <option key={aud.id} value={aud.url}>
                                    {aud.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Exigir Variável (Fala Condicional)
                              </label>
                              <div className="flex items-center gap-1">
                                <select
                                  value={dialogue.condition?.variableKey || ''}
                                  onChange={(e) => {
                                    const key = e.target.value;
                                    handleUpdateDialogue(dIdx, {
                                      condition: key
                                        ? {
                                            variableKey: key,
                                            operator: dialogue.condition?.operator || '>=',
                                            value: dialogue.condition?.value ?? 1,
                                          }
                                        : undefined,
                                    });
                                  }}
                                  className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-white"
                                >
                                  <option value="">Sempre visível</option>
                                  {project.variables.map((v) => (
                                    <option key={v.id} value={v.key}>
                                      {v.name}
                                    </option>
                                  ))}
                                </select>
                                {dialogue.condition && (
                                  <>
                                    <select
                                      value={dialogue.condition.operator}
                                      onChange={(e) =>
                                        handleUpdateDialogue(dIdx, {
                                          condition: {
                                            ...dialogue.condition!,
                                            operator: e.target.value as ComparisonOperator,
                                          },
                                        })
                                      }
                                      className="bg-slate-950 border border-slate-700 rounded px-1 py-1 text-amber-300 font-mono"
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
                                      value={dialogue.condition.value}
                                      onChange={(e) =>
                                        handleUpdateDialogue(dIdx, {
                                          condition: {
                                            ...dialogue.condition!,
                                            value: parseInt(e.target.value) || 0,
                                          },
                                        })
                                      }
                                      className="w-12 bg-slate-950 border border-slate-700 rounded px-1 py-1 text-center text-white font-mono"
                                    />
                                  </>
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Exigir Item para Exibir Fala
                              </label>
                              <select
                                value={dialogue.requiredItemId || ''}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    requiredItemId: e.target.value || undefined,
                                  })
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="">Sem item exigido</option>
                                {(project.items || []).map((it) => (
                                  <option key={it.id} value={it.id}>
                                    {it.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Efeito de Atributo ao Ler
                              </label>
                              <div className="flex flex-wrap gap-1">
                                {project.variables.slice(0, 2).map((v) => (
                                  <label
                                    key={v.id}
                                    className="inline-flex items-center gap-1 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5"
                                  >
                                    <span className="text-[10px] text-slate-400">{v.key}:</span>
                                    <input
                                      type="number"
                                      value={dialogue.variableEffects?.[v.key] ?? 0}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value) || 0;
                                        const next = { ...(dialogue.variableEffects || {}) };
                                        if (val === 0) delete next[v.key];
                                        else next[v.key] = val;
                                        handleUpdateDialogue(dIdx, { variableEffects: next });
                                      }}
                                      className="w-10 bg-transparent text-amber-300 font-mono text-center focus:outline-none"
                                    />
                                  </label>
                                ))}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Papel da Fala (PAC / Revisitação)
                              </label>
                              <select
                                value={dialogue.role || 'standard'}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    role: e.target.value === 'standard' ? undefined : (e.target.value as VNDialogueRole),
                                  })
                                }
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white"
                              >
                                <option value="standard">Padrão</option>
                                <option value="intro">Introdutória (não repete no retorno)</option>
                                <option value="pending">Interação pendente</option>
                                <option value="confrontation">Confrontação</option>
                                <option value="conditional">Evento condicional</option>
                                <option value="ambient_end">Encerramento ambiental</option>
                              </select>
                            </div>

                            <div className="flex flex-col justify-end">
                              <label className="flex items-center gap-1.5 text-[11px] text-amber-200 cursor-pointer bg-slate-950 border border-slate-700 rounded-lg px-2 py-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(dialogue.once)}
                                  onChange={(e) =>
                                    handleUpdateDialogue(dIdx, { once: e.target.checked || undefined })
                                  }
                                  className="accent-amber-400 rounded"
                                />
                                <span>Executar apenas uma vez</span>
                              </label>
                            </div>

                            <div>
                              <label className="block text-[10px] text-slate-400 mb-0.5">
                                Hotspots exigidos / Itens consumidos (IDs)
                              </label>
                              <div className="grid grid-cols-2 gap-1">
                                <input
                                  type="text"
                                  value={(dialogue.requiredHotspotIds || []).join(', ')}
                                  onChange={(e) => {
                                    const ids = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                                    handleUpdateDialogue(dIdx, { requiredHotspotIds: ids.length > 0 ? ids : undefined });
                                  }}
                                  placeholder="hs_id"
                                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-white font-mono"
                                  title="IDs de hotspots exigidos (separados por vírgula)"
                                />
                                <input
                                  type="text"
                                  value={(dialogue.itemRemovals || []).join(', ')}
                                  onChange={(e) => {
                                    const ids = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                                    handleUpdateDialogue(dIdx, { itemRemovals: ids.length > 0 ? ids : undefined });
                                  }}
                                  placeholder="remover item"
                                  className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-rose-200 font-mono"
                                  title="IDs de itens removidos ao ler esta fala"
                                />
                              </div>
                            </div>

                            {/* Dynamic FX Directive on Dialogue */}
                            <div className="sm:col-span-3 pt-2 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-5 gap-2">
                              <select
                                value={dialogue.fxEffects?.weatherEffect || ''}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    fxEffects: e.target.value
                                      ? { ...(dialogue.fxEffects || {}), weatherEffect: e.target.value as VNWeatherEffect }
                                      : dialogue.fxEffects
                                      ? { ...dialogue.fxEffects, weatherEffect: undefined }
                                      : undefined,
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-white"
                              >
                                <option value="">Clima FX</option>
                                <option value="none">Limpar</option>
                                <option value="rain">Chuva</option>
                                <option value="snow">Neve</option>
                                <option value="fog">Névoa</option>
                                <option value="embers">Brasas</option>
                                <option value="vignette">Vinheta</option>
                              </select>
                              <select
                                value={dialogue.fxEffects?.lighting || ''}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    fxEffects: e.target.value
                                      ? { ...(dialogue.fxEffects || {}), lighting: e.target.value as VNLightingPreset }
                                      : dialogue.fxEffects
                                      ? { ...dialogue.fxEffects, lighting: undefined }
                                      : undefined,
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-white"
                              >
                                <option value="">Luz FX</option>
                                <option value="none">Neutra</option>
                                <option value="warm">Quente</option>
                                <option value="cold">Fria</option>
                                <option value="dark">Escura</option>
                                <option value="sunset">Crepúsculo</option>
                                <option value="emerald">Esmeralda</option>
                                <option value="crimson">Carmesim</option>
                                <option value="noir">Noir</option>
                              </select>
                              <select
                                value={dialogue.fxEffects?.persistence || 'scene'}
                                onChange={(e) =>
                                  handleUpdateDialogue(dIdx, {
                                    fxEffects: {
                                      ...(dialogue.fxEffects || {}),
                                      persistence: e.target.value as 'scene' | 'global' | 'dialogue',
                                    },
                                  })
                                }
                                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-sky-200"
                              >
                                <option value="scene">Persistir: cena</option>
                                <option value="dialogue">Persistir: fala</option>
                                <option value="global">Persistir: global</option>
                              </select>
                              <input
                                type="number"
                                min={0}
                                step={250}
                                value={dialogue.fxEffects?.durationMs ?? ''}
                                onChange={(e) => {
                                  const ms = parseInt(e.target.value);
                                  handleUpdateDialogue(dIdx, {
                                    fxEffects: {
                                      ...(dialogue.fxEffects || {}),
                                      durationMs: Number.isFinite(ms) && ms > 0 ? ms : undefined,
                                    },
                                  });
                                }}
                                placeholder="Duração (ms)"
                                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-amber-200 font-mono"
                              />
                              <label className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(dialogue.fxEffects?.resetFx)}
                                  onChange={(e) =>
                                    handleUpdateDialogue(dIdx, {
                                      fxEffects: e.target.checked ? { resetFx: true } : undefined,
                                    })
                                  }
                                  className="accent-rose-400 rounded"
                                />
                                <span>Reset FX</span>
                              </label>
                            </div>
                          </div>
                        )}

                        {/* Dialogue Text Box */}
                        <textarea
                          rows={2}
                          value={dialogue.text}
                          onChange={(e) => handleUpdateDialogue(dIdx, { text: e.target.value })}
                          placeholder="Digite o texto falado (dica: use {chave_variavel} para mostrar valores ao vivo)..."
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Branching Choices (Bifurcações de Desfecho) */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                    <GitFork className="w-4 h-4 text-amber-400" />
                    <span>Bifurcações & Opções de Resposta ({currentScene.choices.length})</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Defina as decisões do jogador, os destinos de cada caminho e os efeitos sobre os atributos.
                  </p>
                </div>

                <button
                  onClick={handleAddChoice}
                  className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Opção</span>
                </button>
              </div>

              {currentScene.choices.length === 0 ? (
                <div className="p-4 bg-slate-950/40 rounded-xl border border-slate-800/80 text-center">
                  <p className="text-xs text-slate-400">
                    Esta cena não possui escolhas ramificadas.
                  </p>
                  <div className="mt-2 text-xs text-slate-300 flex items-center justify-center gap-2">
                    <span>Fluxo direto para:</span>
                    <select
                      value={currentScene.nextSceneId || ''}
                      onChange={(e) => updateCurrentScene((p) => ({ ...p, nextSceneId: e.target.value }))}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-300"
                    >
                      <option value="">Nenhuma (Fim ou espera)</option>
                      {project.scenes
                        .filter((s) => s.id !== currentScene.id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.id})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {currentScene.choices.map((choice, cIdx) => (
                    <div
                      key={choice.id || cIdx}
                      className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-400">
                          Opção {cIdx + 1}
                        </span>
                        <button
                          onClick={() => handleDeleteChoice(cIdx)}
                          className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-800"
                          title="Remover opção"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-8">
                          <label className="block text-[10px] text-slate-400 mb-0.5">Texto do Botão</label>
                          <input
                            type="text"
                            value={choice.text}
                            onChange={(e) => handleUpdateChoice(cIdx, { text: e.target.value })}
                            placeholder="Ex: Investigar o cofre secreto..."
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[10px] text-slate-400 mb-0.5">Cena Destino</label>
                          <select
                            value={choice.targetSceneId}
                            onChange={(e) => handleUpdateChoice(cIdx, { targetSceneId: e.target.value })}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-amber-300 focus:outline-none focus:border-amber-400"
                          >
                            {project.scenes.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title} ({s.id})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Variable Effects Config */}
                      <div className="pt-2 border-t border-slate-800/80">
                        <div className="text-[11px] font-semibold text-slate-300 mb-2">
                          Efeitos nos Atributos do Jogo:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {project.variables.map((v) => {
                            const currentEffect = choice.variableEffects?.[v.key] ?? 0;
                            return (
                              <div
                                key={v.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 rounded-lg border border-slate-800 text-xs"
                              >
                                <span className="text-slate-300">{v.name}:</span>
                                <input
                                  type="number"
                                  value={currentEffect}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0;
                                    const newEffects = { ...(choice.variableEffects || {}) };
                                    if (val === 0) {
                                      delete newEffects[v.key];
                                    } else {
                                      newEffects[v.key] = val;
                                    }
                                    handleUpdateChoice(cIdx, { variableEffects: newEffects });
                                  }}
                                  className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-center text-amber-400 font-mono"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Inventory Item Interactions */}
                      {(project.items || []).length > 0 && (
                        <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Exigir Item para Escolher (Requisito)
                            </label>
                            <select
                              value={choice.requiredItemId || ''}
                              onChange={(e) => handleUpdateChoice(cIdx, { requiredItemId: e.target.value || undefined })}
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-300"
                            >
                              <option value="">Sem Requisito de Item</option>
                              {project.items!.map((it) => (
                                <option key={it.id} value={it.id}>
                                  🔒 {it.name} ({it.category})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Recompensar Item ao Escolher
                            </label>
                            <select
                              value={choice.itemRewards?.[0] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                handleUpdateChoice(cIdx, { itemRewards: val ? [val] : undefined });
                              }}
                              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-emerald-300"
                            >
                              <option value="">Nenhum Item</option>
                              {project.items!.map((it) => (
                                <option key={it.id} value={it.id}>
                                  🎁 {it.name} ({it.category})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {choice.requiredItemId && (
                              <label className="flex items-center gap-2 text-[11px] text-amber-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(choice.consumeRequiredItem)}
                                  onChange={(e) =>
                                    handleUpdateChoice(cIdx, {
                                      consumeRequiredItem: e.target.checked || undefined,
                                    })
                                  }
                                  className="accent-amber-400 rounded"
                                />
                                <span>Consumir item exigido ao escolher</span>
                              </label>
                            )}
                            <input
                              type="text"
                              value={(choice.itemRemovals || []).join(', ')}
                              onChange={(e) => {
                                const ids = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                                handleUpdateChoice(cIdx, { itemRemovals: ids.length > 0 ? ids : undefined });
                              }}
                              placeholder="Remover itens (IDs por vírgula)"
                              className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-rose-200 font-mono"
                            />
                          </div>
                        </div>
                      )}

                      {/* Choice FX Directive */}
                      <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <select
                          value={choice.fxEffects?.weatherEffect || ''}
                          onChange={(e) =>
                            handleUpdateChoice(cIdx, {
                              fxEffects: e.target.value
                                ? { ...(choice.fxEffects || {}), weatherEffect: e.target.value as VNWeatherEffect }
                                : choice.fxEffects
                                ? { ...choice.fxEffects, weatherEffect: undefined }
                                : undefined,
                            })
                          }
                          className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"
                        >
                          <option value="">Clima FX: manter</option>
                          <option value="none">Nenhum</option>
                          <option value="rain">Chuva</option>
                          <option value="snow">Neve</option>
                          <option value="fog">Névoa</option>
                          <option value="embers">Brasas</option>
                          <option value="vignette">Vinheta</option>
                        </select>
                        <select
                          value={choice.fxEffects?.lighting || ''}
                          onChange={(e) =>
                            handleUpdateChoice(cIdx, {
                              fxEffects: e.target.value
                                ? { ...(choice.fxEffects || {}), lighting: e.target.value as VNLightingPreset }
                                : choice.fxEffects
                                ? { ...choice.fxEffects, lighting: undefined }
                                : undefined,
                            })
                          }
                          className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"
                        >
                          <option value="">Luz FX: manter</option>
                          <option value="none">Neutra</option>
                          <option value="warm">Quente</option>
                          <option value="cold">Fria</option>
                          <option value="dark">Escura</option>
                          <option value="sunset">Crepúsculo</option>
                          <option value="emerald">Esmeralda</option>
                          <option value="crimson">Carmesim</option>
                          <option value="noir">Noir</option>
                        </select>
                        <select
                          value={choice.fxEffects?.persistence || 'global'}
                          onChange={(e) =>
                            handleUpdateChoice(cIdx, {
                              fxEffects: {
                                ...(choice.fxEffects || {}),
                                persistence: e.target.value as 'scene' | 'global' | 'dialogue',
                              },
                            })
                          }
                          className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sky-200"
                        >
                          <option value="global">Persistir: global</option>
                          <option value="scene">Persistir: cena</option>
                        </select>
                        <label className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(choice.fxEffects?.resetFx)}
                            onChange={(e) =>
                              handleUpdateChoice(cIdx, {
                                fxEffects: e.target.checked ? { resetFx: true } : undefined,
                              })
                            }
                            className="accent-rose-400 rounded"
                          />
                          <span>Reset FX</span>
                        </label>
                      </div>

                      {/* Multi-Condition Variable Rules */}
                      {project.variables.length > 0 && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                              <span>Condições de Desbloqueio ({(choice.conditions || (choice.condition ? [choice.condition] : [])).length})</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <select
                                value={choice.conditionLogic || 'all'}
                                onChange={(e) =>
                                  handleUpdateChoice(cIdx, {
                                    conditionLogic: e.target.value as 'all' | 'any',
                                  })
                                }
                                className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[10px] text-slate-300"
                              >
                                <option value="all">Todas (E)</option>
                                <option value="any">Qualquer uma (OU)</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const existing: VNVariableCondition[] =
                                    choice.conditions ||
                                    (choice.condition ? [choice.condition] : []);
                                  const firstVar = project.variables[0];
                                  handleUpdateChoice(cIdx, {
                                    condition: undefined,
                                    conditions: [
                                      ...existing,
                                      {
                                        variableKey: firstVar.key,
                                        operator: '>=',
                                        value: 1,
                                      },
                                    ],
                                  });
                                }}
                                className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded text-[10px] font-semibold"
                              >
                                + Regra
                              </button>
                            </div>
                          </div>

                          {(choice.conditions || (choice.condition ? [choice.condition] : [])).map(
                            (cond, rIdx) => {
                              const currentList =
                                choice.conditions || (choice.condition ? [choice.condition] : []);
                              return (
                                <div key={rIdx} className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <select
                                    value={cond.variableKey}
                                    onChange={(e) => {
                                      const next = [...currentList];
                                      next[rIdx] = { ...next[rIdx], variableKey: e.target.value };
                                      handleUpdateChoice(cIdx, { condition: undefined, conditions: next });
                                    }}
                                    className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white"
                                  >
                                    {project.variables.map((v) => (
                                      <option key={v.id} value={v.key}>
                                        {v.name}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={cond.operator}
                                    onChange={(e) => {
                                      const next = [...currentList];
                                      next[rIdx] = {
                                        ...next[rIdx],
                                        operator: e.target.value as ComparisonOperator,
                                      };
                                      handleUpdateChoice(cIdx, { condition: undefined, conditions: next });
                                    }}
                                    className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-amber-300 font-mono"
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
                                      const next = [...currentList];
                                      next[rIdx] = {
                                        ...next[rIdx],
                                        value: parseInt(e.target.value) || 0,
                                      };
                                      handleUpdateChoice(cIdx, { condition: undefined, conditions: next });
                                    }}
                                    className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-center text-amber-400 font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = currentList.filter((_, idx) => idx !== rIdx);
                                      handleUpdateChoice(cIdx, {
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
                        </div>
                      )}

                      {/* Locked Choice Visibility & Custom Lock Message */}
                      {(Boolean(choice.requiredItemId) ||
                        Boolean(choice.condition) ||
                        (choice.conditions && choice.conditions.length > 0)) && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-2">
                          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(choice.showWhenLocked)}
                              onChange={(e) =>
                                handleUpdateChoice(cIdx, {
                                  showWhenLocked: e.target.checked,
                                })
                              }
                              className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
                            />
                            <span>
                              Exibir desabilitada com aviso se bloqueada{' '}
                              <span className="text-slate-500">(padrão: ocultar escolha indisponível)</span>
                            </span>
                          </label>

                          {choice.showWhenLocked && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-5">
                              {choice.requiredItemId && (
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">
                                    Mensagem de item ausente
                                  </label>
                                  <input
                                    type="text"
                                    value={choice.requiredItemFailedMessage || ''}
                                    onChange={(e) =>
                                      handleUpdateChoice(cIdx, {
                                        requiredItemFailedMessage: e.target.value || undefined,
                                      })
                                    }
                                    placeholder="Ex: Requer Chave de Bronze"
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-rose-200 focus:outline-none focus:border-amber-400"
                                  />
                                </div>
                              )}
                              {(choice.condition || (choice.conditions && choice.conditions.length > 0)) && (
                                <div>
                                  <label className="block text-[10px] text-slate-400 mb-0.5">
                                    Mensagem de condição não atendida
                                  </label>
                                  <input
                                    type="text"
                                    value={choice.conditionFailedMessage || ''}
                                    onChange={(e) =>
                                      handleUpdateChoice(cIdx, {
                                        conditionFailedMessage: e.target.value || undefined,
                                      })
                                    }
                                    placeholder="Ex: Requer Dedução >= 3"
                                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-rose-200 focus:outline-none focus:border-amber-400"
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-12 text-center text-slate-500 bg-slate-900 rounded-2xl border border-slate-800">
            Nenhuma cena selecionada.
          </div>
        )}
      </div>

      {pickerConfig && (
        <AssetPickerModal
          type={pickerConfig.type}
          title={pickerConfig.title}
          currentValue={pickerConfig.currentValue}
          onSelect={pickerConfig.onSelect}
          onClose={() => setPickerConfig(null)}
        />
      )}
    </div>
  );
};
