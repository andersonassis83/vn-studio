/**
 * VN Studio - Script & Scene Flow Editor (Roteiro & Bifurcações)
 */

import React, { useState } from 'react';
import { VNProject, VNScene, VNDialogue, VNChoice } from '../../types/vn';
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
} from 'lucide-react';

interface ScriptEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

export const ScriptEditor: React.FC<ScriptEditorProps> = ({ project, onChange }) => {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    project.initialSceneId || project.scenes[0]?.id || ''
  );
  const [sceneSearch, setSceneSearch] = useState<string>('');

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
                    <span className="text-xs font-semibold text-slate-200 truncate">{scene.title}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">
                    ID: {scene.id} · {scene.dialogues.length} falas · {scene.choices.length} opções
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
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Cenário / Imagem de Fundo
                  </label>
                  <select
                    value={currentScene.background}
                    onChange={(e) => updateCurrentScene((p) => ({ ...p, background: e.target.value }))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    {PRESET_BACKGROUNDS.map((bg) => (
                      <option key={bg.id} value={bg.id}>
                        {bg.name} ({bg.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Trilha Sonora (BGM)
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={currentScene.bgmTheme || 'theme_mystery'}
                      onChange={(e) => updateCurrentScene((p) => ({ ...p, bgmTheme: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      {BGM_THEMES.map((theme) => (
                        <option key={theme.id} value={theme.id}>
                          {theme.name}
                        </option>
                      ))}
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

            {/* Dialogues Sequence Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                  <span>Diálogos e Falas ({currentScene.dialogues.length})</span>
                </h4>
                <button
                  onClick={handleAddDialogue}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Fala</span>
                </button>
              </div>

              <div className="space-y-4">
                {currentScene.dialogues.map((dialogue, dIdx) => (
                  <div
                    key={dialogue.id || dIdx}
                    className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-3 relative group"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-slate-800 text-slate-400 text-[10px] font-mono flex items-center justify-center">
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

                      {/* Controls: Reorder & Delete */}
                      <div className="flex items-center gap-1">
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

                    {/* Character Sprite & SFX Selectors */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Avatar / Sprite</label>
                        <select
                          value={dialogue.characterId || ''}
                          onChange={(e) => handleUpdateDialogue(dIdx, { characterId: e.target.value || undefined })}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                        >
                          <option value="">Sem Avatar (Narrador)</option>
                          {PRESET_CHARACTERS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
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
                        <label className="block text-[10px] text-slate-400 mb-0.5">Posição</label>
                        <select
                          value={dialogue.position || 'center'}
                          onChange={(e) =>
                            handleUpdateDialogue(dIdx, {
                              position: e.target.value as VNDialogue['position'],
                            })
                          }
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                        >
                          <option value="center">Centro</option>
                          <option value="left">Esquerda</option>
                          <option value="right">Direita</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400 mb-0.5">Efeito Sonoro (SFX)</label>
                        <select
                          value={dialogue.sfx || 'none'}
                          onChange={(e) => {
                            const val = e.target.value as VNDialogue['sfx'];
                            handleUpdateDialogue(dIdx, { sfx: val });
                            if (val && val !== 'none') audioEngine.playSfx(val);
                          }}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-white"
                        >
                          <option value="none">Sem Efeito</option>
                          <option value="gate_creak">Ranger de Portão de Ferro (0.7s)</option>
                          <option value="door_creak">Porta de Carvalho Rangendo (0.7s)</option>
                          <option value="thunder">Trovão Distante</option>
                          <option value="footsteps">Passos no Cascalho</option>
                          <option value="dramatic">Boom Dramático</option>
                          <option value="choice">Chime de Escolha</option>
                          <option value="chime">Conquista / Brilho</option>
                          <option value="page_turn">Virar Página</option>
                          <option value="warning">Alerta / Tensão</option>
                          <option value="click">Click Sutil</option>
                        </select>
                      </div>
                    </div>

                    {/* Dialogue Text Box */}
                    <textarea
                      rows={2}
                      value={dialogue.text}
                      onChange={(e) => handleUpdateDialogue(dIdx, { text: e.target.value })}
                      placeholder="Digite o texto falado ou descrição dos acontecimentos..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                ))}
              </div>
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
    </div>
  );
};
