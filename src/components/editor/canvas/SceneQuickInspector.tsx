/**
 * VN Studio - Scene Quick Inspector Drawer
 * Fast-access panel to configure scene properties, choices, weather, and jump into script editor.
 */

import React from 'react';
import {
  VNScene,
  VNProject,
  VNWeatherEffect,
  VNChoice,
  VNSceneTransition,
  VNDialogueMode,
} from '../../../types/vn';
import { PRESET_BACKGROUNDS, BGM_THEMES } from '../../../utils/fallbackRegistry';
import { getAssetLibrary } from '../../../utils/assetLibraryStorage';
import { AssetPickerModal } from '../../assets/AssetPickerModal';
import {
  X,
  Sparkles,
  ArrowRight,
  Plus,
  Trash2,
  CloudRain,
  Music,
  Image as ImageIcon,
  Award,
  ExternalLink,
  Lock,
  Layers,
  Play,
} from 'lucide-react';

interface SceneQuickInspectorProps {
  scene: VNScene;
  project: VNProject;
  onUpdateScene: (updated: VNScene) => void;
  onClose: () => void;
  onOpenFullScript: (sceneId: string) => void;
  onPlayFromScene?: (sceneId: string) => void;
}

export const SceneQuickInspector: React.FC<SceneQuickInspectorProps> = ({
  scene,
  project,
  onUpdateScene,
  onClose,
  onOpenFullScript,
  onPlayFromScene,
}) => {
  const [pickerType, setPickerType] = React.useState<'background' | 'audio' | null>(null);
  const assetLib = getAssetLibrary();

  const handleTitleChange = (title: string) => {
    onUpdateScene({ ...scene, title });
  };

  const handleBackgroundChange = (background: string) => {
    onUpdateScene({ ...scene, background });
  };

  const handleBgmChange = (bgmTheme: string) => {
    onUpdateScene({ ...scene, bgmTheme });
  };

  const handleWeatherChange = (weatherEffect: VNWeatherEffect) => {
    onUpdateScene({ ...scene, weatherEffect });
  };

  const handleEndingToggle = (isEnding: boolean) => {
    onUpdateScene({
      ...scene,
      isEnding,
      endingId: isEnding ? scene.endingId || project.endings[0]?.id : undefined,
    });
  };

  const handleEndingIdChange = (endingId: string) => {
    onUpdateScene({ ...scene, endingId });
  };

  const handleUpdateChoice = (index: number, updatedChoice: Partial<VNChoice>) => {
    const newChoices = [...scene.choices];
    newChoices[index] = { ...newChoices[index], ...updatedChoice };
    onUpdateScene({ ...scene, choices: newChoices });
  };

  const handleAddChoice = () => {
    const newChoice: VNChoice = {
      id: `choice_${scene.id}_${Date.now()}`,
      text: 'Nova Escolha Narrativa',
      targetSceneId: project.scenes.find((s) => s.id !== scene.id)?.id || scene.id,
      variableEffects: {},
    };
    onUpdateScene({ ...scene, choices: [...scene.choices, newChoice] });
  };

  const handleDeleteChoice = (index: number) => {
    const newChoices = scene.choices.filter((_, i) => i !== index);
    onUpdateScene({ ...scene, choices: newChoices });
  };

  return (
    <div className="w-80 sm:w-96 bg-slate-950/95 backdrop-blur-xl border-l border-slate-800 flex flex-col h-full shadow-2xl z-30 select-none animate-in slide-in-from-right duration-200">
      {/* Drawer Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] uppercase font-bold tracking-wider text-amber-400">
            Inspetor de Cena
          </div>
          <h2 className="text-sm font-bold text-white truncate">{scene.title}</h2>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Fechar inspetor"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs text-slate-200">
        {/* Title & ID */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-slate-400">Título da Cena</label>
          <input
            type="text"
            value={scene.title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
          />
          <div className="text-[10px] text-slate-500 font-mono">ID: {scene.id}</div>
        </div>

        {/* Full Script & Playtest Jump Buttons */}
        <div className="grid grid-cols-1 gap-2">
          <button
            onClick={() => onOpenFullScript(scene.id)}
            className="w-full py-2.5 px-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-amber-400/20"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Editar Roteiro & Falas ({scene.dialogues.length})</span>
          </button>

          {onPlayFromScene && (
            <button
              onClick={() => onPlayFromScene(scene.id)}
              className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-amber-300 font-semibold rounded-xl border border-amber-400/30 transition-all flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Testar a partir desta cena</span>
            </button>
          )}
        </div>

        {/* Background Preset & Bank */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
              <span>Cenário de Fundo</span>
            </label>
            <button
              type="button"
              onClick={() => setPickerType('background')}
              className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
            >
              <Layers className="w-3 h-3" />
              <span>Banco de Cenários</span>
            </button>
          </div>
          <select
            value={scene.background}
            onChange={(e) => handleBackgroundChange(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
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

        {/* BGM Theme & Bank */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-emerald-400" />
              <span>Música de Fundo (BGM)</span>
            </label>
            <button
              type="button"
              onClick={() => setPickerType('audio')}
              className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
            >
              <Layers className="w-3 h-3" />
              <span>Banco de Músicas</span>
            </button>
          </div>
          <select
            value={scene.bgmTheme || 'theme_mystery'}
            onChange={(e) => handleBgmChange(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
          >
            <optgroup label="Trilhas do Banco de Áudios">
              {assetLib.audio.map((theme) => (
                <option key={theme.id} value={theme.url}>
                  {theme.name} ({theme.mood || theme.category})
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Weather Effect */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-blue-400" />
            Efeito Climático em Camada (Alpha)
          </label>
          <select
            value={scene.weatherEffect || 'none'}
            onChange={(e) => handleWeatherChange(e.target.value as VNWeatherEffect)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-400"
          >
            <option value="none">Nenhum (Tempo Limpo)</option>
            <option value="rain">🌧️ Chuva com Respingos</option>
            <option value="snow">❄️ Neve Fina em Queda</option>
            <option value="fog">🌫️ Névoa Volumétrica</option>
            <option value="embers">🔥 Brasas Incandescentes</option>
            <option value="vignette">🎬 Vinheta Cinematográfica</option>
          </select>
        </div>

        {/* Transition & Dialogue Mode */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400">Transição</label>
            <select
              value={scene.transition || 'fade'}
              onChange={(e) =>
                onUpdateScene({ ...scene, transition: e.target.value as VNSceneTransition })
              }
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-xs"
            >
              <option value="fade">Fade</option>
              <option value="dissolve">Dissolve</option>
              <option value="slide-left">Slide Esq.</option>
              <option value="slide-right">Slide Dir.</option>
              <option value="zoom">Zoom</option>
              <option value="none">Seco</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400">Modo Texto</label>
            <select
              value={scene.dialogueMode || 'adv'}
              onChange={(e) =>
                onUpdateScene({ ...scene, dialogueMode: e.target.value as VNDialogueMode })
              }
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-xs"
            >
              <option value="adv">ADV Clássico</option>
              <option value="nvl">NVL Tela Cheia</option>
            </select>
          </div>
        </div>

        {/* Ending Configuration */}
        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              Esta cena é um Desfecho / Final?
            </label>
            <input
              type="checkbox"
              checked={Boolean(scene.isEnding)}
              onChange={(e) => handleEndingToggle(e.target.checked)}
              className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
            />
          </div>

          {scene.isEnding && (
            <div className="space-y-1 pl-1">
              <label className="text-[10px] text-slate-400">Vincular ao Registro de Final:</label>
              <select
                value={scene.endingId || project.endings[0]?.id}
                onChange={(e) => handleEndingIdChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-amber-400"
              >
                {project.endings.map((ending) => (
                  <option key={ending.id} value={ending.id}>
                    {ending.title} ({ending.type})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Choices & Branches Section */}
        <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
              Opções de Bifurcação ({scene.choices.length})
            </label>
            <button
              onClick={handleAddChoice}
              className="px-2 py-1 text-[10px] font-semibold text-amber-400 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 rounded-lg flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Opção</span>
            </button>
          </div>

          <div className="space-y-2">
            {scene.choices.map((choice, cIdx) => (
              <div
                key={choice.id || cIdx}
                className="p-2.5 bg-slate-900 rounded-xl border border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={choice.text}
                    onChange={(e) => handleUpdateChoice(cIdx, { text: e.target.value })}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-amber-400"
                    placeholder="Texto da escolha..."
                  />
                  <button
                    onClick={() => handleDeleteChoice(cIdx)}
                    className="p-1 text-slate-500 hover:text-rose-400 rounded transition-colors"
                    title="Excluir opção"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="shrink-0">Destino:</span>
                  <select
                    value={choice.targetSceneId}
                    onChange={(e) => handleUpdateChoice(cIdx, { targetSceneId: e.target.value })}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white text-[11px] focus:outline-none focus:border-amber-400 truncate"
                  >
                    {project.scenes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} (#{s.id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Asset Picker Modal */}
      {pickerType && (
        <AssetPickerModal
          type={pickerType}
          title={pickerType === 'background' ? 'Banco de Cenários' : 'Banco de Músicas (BGM)'}
          currentValue={pickerType === 'background' ? scene.background : scene.bgmTheme}
          onSelect={(selected) => {
            if (pickerType === 'background') {
              handleBackgroundChange(selected.id || selected.url);
            } else {
              handleBgmChange(selected.url || selected.id);
            }
            setPickerType(null);
          }}
          onClose={() => setPickerType(null)}
        />
      )}
    </div>
  );
};
