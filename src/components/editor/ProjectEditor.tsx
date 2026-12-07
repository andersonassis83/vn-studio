/**
 * VN Studio - Master Project Editor Container
 */

import React, { useState } from 'react';
import {
  EditorLocateTarget,
  EditorTabKey,
  VNProject,
  VNPlaytestStartTarget,
} from '../../types/vn';
import { NodeCanvas } from './canvas/NodeCanvas';
import { TitleScreenEditor } from './TitleScreenEditor';
import { ScriptEditor } from './ScriptEditor';
import { VariablesEditor } from './VariablesEditor';
import { ItemsEditor } from './ItemsEditor';
import { EndingsEditor } from './EndingsEditor';
import { JsonDiagnosticsEditor } from './JsonDiagnosticsEditor';
import { AssetLibraryManager } from '../assets/AssetLibraryManager';
import { saveOrUpdateProject, exportProjectToJson } from '../../utils/storage';
import { audioEngine } from '../../utils/audioEngine';
import {
  Sparkles,
  GitFork,
  BarChart3,
  Award,
  Bot,
  Play,
  Save,
  Download,
  ArrowLeft,
  Check,
  Network,
  Layers,
  Package,
} from 'lucide-react';
import { ExportDistributionModal } from '../export/ExportDistributionModal';

interface ProjectEditorProps {
  initialProject: VNProject;
  onExit: () => void;
  onPlay: (project: VNProject, startTarget?: VNPlaytestStartTarget) => void;
}

export const ProjectEditor: React.FC<ProjectEditorProps> = ({
  initialProject,
  onExit,
  onPlay,
}) => {
  const [project, setProject] = useState<VNProject>(initialProject);
  const [activeTab, setActiveTab] = useState<EditorTabKey>('CANVAS');
  const [jumpToSceneId, setJumpToSceneId] = useState<string | undefined>(undefined);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const handleOpenScriptEditor = (sceneId: string) => {
    setJumpToSceneId(sceneId);
    setActiveTab('SCRIPT');
    audioEngine.playSfx('choice');
  };

  const handleLocateElement = (target: EditorLocateTarget) => {
    if (target.sceneId) {
      setJumpToSceneId(target.sceneId);
    }
    setActiveTab(target.tab);
    audioEngine.playSfx('choice');
  };

  const handleProjectChange = (updated: VNProject) => {
    setProject(updated);
    saveOrUpdateProject(updated);
  };

  const handleManualSave = () => {
    saveOrUpdateProject(project);
    audioEngine.playSfx('choice');
    setSaveSuccessNotice(true);
    setTimeout(() => setSaveSuccessNotice(false), 2500);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 px-6 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onExit}
            className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-colors"
            title="Voltar ao Painel de Projetos"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif-novel text-xs tracking-wider text-amber-400 font-bold">
                VN STUDIO
              </span>
              <span className="text-slate-600">/</span>
              <h1 className="text-sm font-semibold text-white truncate max-w-xs sm:max-w-md">
                {project.title}
              </h1>
            </div>
            <div className="text-[11px] text-slate-400 hidden sm:block">
              {project.scenes.length} cenas · {project.variables.length} variáveis · {project.endings.length} finais
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleManualSave}
            className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-xl transition-colors flex items-center gap-1.5"
          >
            {saveSuccessNotice ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Salvo!</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salvar</span>
              </>
            )}
          </button>

          <button
            onClick={() => exportProjectToJson(project)}
            className="p-2 text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors"
            title="Exportar arquivo .json"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setShowExportModal(true);
              audioEngine.playSfx('choice');
            }}
            className="px-3 py-2 text-xs font-semibold text-amber-400 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 rounded-xl transition-all flex items-center gap-1.5"
            title="Exportar para PC, Itch.io, YouTube Games e Steam"
          >
            <Package className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exportar / Distribuir</span>
          </button>

          <button
            onClick={() => onPlay(project)}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md hover:shadow-amber-400/20 flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" />
            <span>Testar Jogo</span>
          </button>
        </div>
      </header>

      {/* Editor Navigation Bar */}
      <div className="border-b border-slate-800/80 bg-slate-900/40 px-6 overflow-x-auto">
        <div className="max-w-7xl mx-auto flex items-center gap-1 py-2">
          <button
            onClick={() => {
              setActiveTab('CANVAS');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'CANVAS'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Modo Canvas (Fluxograma)</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('SCRIPT');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'SCRIPT'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>Roteiro & Falas</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('ASSETS');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'ASSETS'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Banco de Mídias</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('TITLE_SCREEN');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'TITLE_SCREEN'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tela Inicial & Geral</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('ITEMS');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'ITEMS'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Itens & Inventário ({(project.items || []).length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('VARIABLES');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'VARIABLES'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Atributos & Métricas ({project.variables.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('ENDINGS');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'ENDINGS'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Múltiplos Finais ({project.endings.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('JSON_AI');
              audioEngine.playSfx('click');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'JSON_AI'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>SDK, QA & JSON</span>
          </button>
        </div>
      </div>

      {/* Editor Content Body */}
      <main
        className={`flex-1 w-full mx-auto ${
          activeTab === 'CANVAS'
            ? 'p-3 md:p-5 max-w-[1800px]'
            : 'p-6 md:p-8 max-w-7xl'
        }`}
      >
        {activeTab === 'CANVAS' && (
          <NodeCanvas
            project={project}
            onChange={handleProjectChange}
            onOpenScriptEditor={handleOpenScriptEditor}
            onPlayFromScene={(sceneId) =>
              onPlay(project, { sceneId, dialogueIndex: 0, skipIntro: true })
            }
          />
        )}
        {activeTab === 'SCRIPT' && (
          <ScriptEditor
            project={project}
            onChange={handleProjectChange}
            initialSelectedSceneId={jumpToSceneId}
            onOpenCanvas={() => setActiveTab('CANVAS')}
            onPlayFromHere={(target) => onPlay(project, target)}
          />
        )}
        {activeTab === 'ASSETS' && (
          <AssetLibraryManager
            project={project}
            onProjectChange={handleProjectChange}
            onLocateElement={handleLocateElement}
          />
        )}
        {activeTab === 'ITEMS' && (
          <ItemsEditor project={project} onChange={handleProjectChange} />
        )}
        {activeTab === 'TITLE_SCREEN' && (
          <TitleScreenEditor project={project} onChange={handleProjectChange} />
        )}
        {activeTab === 'VARIABLES' && (
          <VariablesEditor project={project} onChange={handleProjectChange} />
        )}
        {activeTab === 'ENDINGS' && (
          <EndingsEditor project={project} onChange={handleProjectChange} />
        )}
        {activeTab === 'JSON_AI' && (
          <JsonDiagnosticsEditor
            project={project}
            onChange={handleProjectChange}
            onLocateElement={handleLocateElement}
          />
        )}
      </main>

      {/* Multi-Platform Export & Distribution Modal */}
      {showExportModal && (
        <ExportDistributionModal
          project={project}
          onClose={() => setShowExportModal(false)}
          onTestGame={() => {
            setShowExportModal(false);
            onPlay(project);
          }}
        />
      )}
    </div>
  );
};
