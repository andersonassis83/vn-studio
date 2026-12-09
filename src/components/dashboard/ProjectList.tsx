/**
 * VN Studio - Projects Dashboard & Hub
 * Create, edit, duplicate, delete, import and export visual novel games.
 */

import React, { useState } from 'react';
import { VNProject } from '../../types/vn';
import {
  getStoredProjects,
  deleteProject,
  duplicateProject,
  exportProjectToJson,
  importProjectFromJson,
  analyzeProjectImportJson,
  ProjectImportAnalysis,
  saveOrUpdateProject,
  restoreSampleProjects,
} from '../../utils/storage';
import {
  createMinimalFallbackProject,
  ASSET_MANSION,
  ASSET_CAFE,
  DEFAULT_STUDIO_INTRO_VIDEO,
} from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';
import { AssetLibraryManager } from '../assets/AssetLibraryManager';
import {
  Plus,
  Play,
  Edit3,
  Copy,
  Trash2,
  Download,
  Upload,
  Sparkles,
  GitFork,
  BarChart3,
  Award,
  Layers,
  X,
  FileCode,
  ShieldCheck,
  Package,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { ExportDistributionModal } from '../export/ExportDistributionModal';

interface ProjectListProps {
  onOpenProject: (project: VNProject) => void;
  onPlayProject: (project: VNProject) => void;
}

export const ProjectList: React.FC<ProjectListProps> = ({
  onOpenProject,
  onPlayProject,
}) => {
  const [projects, setProjects] = useState<VNProject[]>(() => getStoredProjects());
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [selectedTemplate, setSelectedTemplate] = useState<'misterio' | 'romance' | 'em_branco'>('misterio');
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [replaceTargetProjectId, setReplaceTargetProjectId] = useState<string>('');
  const [importAnalysis, setImportAnalysis] = useState<ProjectImportAnalysis | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<VNProject | null>(null);
  const [exportProject, setExportProject] = useState<VNProject | null>(null);

  const [currentTab, setCurrentTab] = useState<'PROJECTS' | 'ASSETS'>('PROJECTS');

  // Reload projects from storage
  const refreshProjects = () => {
    setProjects(getStoredProjects());
  };

  // Handle Project Creation
  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    let newProj: VNProject;

    if (selectedTemplate === 'romance') {
      newProj = {
        ...createMinimalFallbackProject(newTitle.trim()),
        id: `vn_proj_${Date.now()}`,
        thumbnail: ASSET_CAFE,
        titleScreen: {
          title: newTitle.trim(),
          subtitle: 'Uma história inesquecível sobre escolhas e conexões.',
          background: ASSET_CAFE,
          bgmTheme: 'theme_cafe',
          startButtonText: 'Iniciar Romance',
          continueButtonText: 'Continuar História',
          showEndingsGallery: true,
          showSettings: true,
          themeColor: '#f43f5e',
          studioIntro: {
            enabled: true,
            videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
            allowSkip: true,
            fallbackDuration: 3800,
          },
        },
        variables: [
          {
            id: `var_${Date.now()}`,
            key: 'afinidade',
            name: 'Afinidade',
            initialValue: 0,
            min: 0,
            max: 10,
            description: 'Conexão emocional com o parceiro',
            visibleToPlayer: true,
            category: 'affinity',
            color: '#f43f5e',
          },
        ],
      };
    } else {
      newProj = {
        ...createMinimalFallbackProject(newTitle.trim()),
        id: `vn_proj_${Date.now()}`,
        thumbnail: ASSET_MANSION,
        titleScreen: {
          title: newTitle.trim(),
          subtitle: 'Segredos que apenas a coragem e a perspicácia podem revelar.',
          background: ASSET_MANSION,
          bgmTheme: 'theme_mystery',
          startButtonText: 'Iniciar Mistério',
          continueButtonText: 'Continuar Investigação',
          showEndingsGallery: true,
          showSettings: true,
          themeColor: '#f59e0b',
          studioIntro: {
            enabled: true,
            videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
            allowSkip: true,
            fallbackDuration: 3800,
          },
        },
      };
    }

    const saveRes = saveOrUpdateProject(newProj);
    if (!saveRes.ok) {
      setStorageError(saveRes.error || 'Erro ao salvar novo projeto.');
      audioEngine.playSfx('warning');
      return;
    }
    refreshProjects();
    setShowCreateModal(false);
    setNewTitle('');
    setStorageError(null);
    audioEngine.playSfx('choice');
    onOpenProject(newProj);
  };

  // Handle Duplication
  const handleDuplicate = (projectId: string) => {
    audioEngine.playSfx('click');
    const cloned = duplicateProject(projectId);
    if (cloned) {
      setStorageError(null);
      refreshProjects();
    } else {
      setStorageError('Não foi possível duplicar o projeto. Verifique o espaço disponível no navegador.');
      audioEngine.playSfx('warning');
    }
  };

  // Request Deletion Confirmation Modal
  const handleRequestDelete = (proj: VNProject) => {
    audioEngine.playSfx('click');
    setDeleteCandidate(proj);
  };

  // Confirm Deletion inside Modal
  const handleConfirmDelete = () => {
    if (!deleteCandidate) return;
    audioEngine.playSfx('click');
    const ok = deleteProject(deleteCandidate.id);
    if (!ok) {
      setStorageError('Falha ao atualizar a lista de projetos após exclusão.');
    } else {
      setStorageError(null);
    }
    setDeleteCandidate(null);
    refreshProjects();
  };

  // Open Import/Replace Modal (optionally pre-targeted to an existing project)
  const openImportModalForTarget = (targetId = '') => {
    setReplaceTargetProjectId(targetId);
    setImportJsonText('');
    setImportAnalysis(null);
    setImportFeedback(null);
    setShowImportModal(true);
    audioEngine.playSfx('click');
  };

  // Analyze incoming JSON before mutating storage
  const handleAnalyzeImport = (textOverride?: string, targetOverride?: string) => {
    const content = textOverride ?? importJsonText;
    if (!content.trim()) return;
    const effectiveTargetId = targetOverride !== undefined ? targetOverride : replaceTargetProjectId;
    const analysis = analyzeProjectImportJson(
      content,
      effectiveTargetId ? { targetProjectId: effectiveTargetId } : undefined
    );
    setImportAnalysis(analysis);
    setImportFeedback(null);
    if (analysis.parseOk && (!analysis.strictReport || analysis.strictReport.summary.errors === 0)) {
      audioEngine.playSfx('choice');
    } else {
      audioEngine.playSfx('warning');
    }
  };

  // Confirm JSON Import or Replacement
  const handleConfirmImport = (collisionStrategy: 'overwrite' | 'copy' = 'overwrite') => {
    if (!importJsonText.trim()) return;

    const result = importProjectFromJson(importJsonText, {
      collisionStrategy,
      applySafeRepairs: true,
      repairBrokenChoiceTargets: false,
      targetProjectId: replaceTargetProjectId || undefined,
    });

    if (result.saved && result.fixedProject) {
      refreshProjects();
      audioEngine.playSfx('chime');
      setImportFeedback({
        type: 'success',
        text: result.replacedExistingProject
          ? `JSON atualizado! Projeto "${result.fixedProject.title}" substituído mantendo seu registro.`
          : result.importedAsCopy
          ? `Importado como cópia: "${result.fixedProject.title}".`
          : `Sucesso! "${result.fixedProject.title}" importado.`,
      });
      setTimeout(() => {
        setShowImportModal(false);
        setImportJsonText('');
        setReplaceTargetProjectId('');
        setImportAnalysis(null);
        setImportFeedback(null);
        onOpenProject(result.fixedProject);
      }, 900);
    } else {
      audioEngine.playSfx('warning');
      setImportFeedback({
        type: 'error',
        text:
          result.storageResult?.error ||
          result.errors.join(' ') ||
          'Erro ao validar ou gravar o JSON no armazenamento local.',
      });
    }
  };

  // Handle File Input upload (analyzes first, never overwrites blindly)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '');
      setImportJsonText(content);
      handleAnalyzeImport(content);
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* 3-Zone Navigation Header */}
      <header className="flex items-center justify-between gap-8 px-8 py-5 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
        {/* Zone 1: Single text element wordmark */}
        <span className="font-serif-novel text-lg font-bold tracking-wider text-amber-400 whitespace-nowrap shrink-0 drop-shadow">
          VN STUDIO
        </span>

        {/* Zone 2: Navigation switcher between Projects and Asset Banks */}
        <nav className="flex items-center gap-2 text-xs font-medium">
          <button
            onClick={() => {
              setCurrentTab('PROJECTS');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl transition-colors ${
              currentTab === 'PROJECTS'
                ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            Meus Jogos
          </button>

          <button
            onClick={() => {
              setCurrentTab('ASSETS');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl transition-colors flex items-center gap-1.5 ${
              currentTab === 'ASSETS'
                ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Banco de Mídias</span>
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => openImportModalForTarget('')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar JSON</span>
          </button>

          <button
            onClick={() => {
              setShowCreateModal(true);
              audioEngine.playSfx('click');
            }}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md hover:shadow-amber-400/20 whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Jogo</span>
          </button>
        </div>
      </header>

      {/* RENDER ASSET LIBRARY BANK VIEW */}
      {currentTab === 'ASSETS' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-8 py-8">
          <AssetLibraryManager />
        </main>
      ) : (
        <>
          {/* Top Bar with ONLY the created games count card */}
          <div className="border-b border-slate-800/60 bg-slate-900/30 px-8 py-5">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
              {/* Card com o número de jogos criados */}
              <div className="p-4 bg-slate-900/90 border border-slate-800 rounded-2xl flex items-center gap-4 shadow-sm min-w-[210px]">
                <div className="w-12 h-12 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center shrink-0">
                  <Sparkles className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <div className="text-3xl font-bold font-mono text-amber-400 leading-none">
                    {projects.length}
                  </div>
                  <div className="text-xs text-slate-300 font-medium mt-1">Jogos Criados</div>
                </div>
              </div>

              {/* Quick shortcut to open Banco de Mídias */}
              <button
                onClick={() => {
                  setCurrentTab('ASSETS');
                  audioEngine.playSfx('click');
                }}
                className="px-4 py-3 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-2xl transition-all shadow-sm flex items-center gap-2 group"
              >
                <Layers className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                <span>Gerenciar Bancos de Personagens, Cenários & SFX</span>
              </button>
            </div>
          </div>

          {/* Main Projects Section */}
          <main id="projetos" className="flex-1 max-w-6xl w-full mx-auto px-8 py-8 space-y-8">
            {storageError && (
              <div className="p-4 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{storageError}</span>
                </div>
                <button
                  onClick={() => setStorageError(null)}
                  className="text-rose-300 hover:text-white p-1"
                  aria-label="Fechar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white font-serif-novel">Meus Projetos de Jogos</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Clique em &quot;Testar Jogo&quot; para vivenciar a experiência do jogador ou &quot;Editar&quot; para abrir o estúdio.
                </p>
              </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300 bg-amber-950/40 hover:bg-amber-900/40 border border-amber-800/40 rounded-xl transition-colors flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar Projeto</span>
            </button>
          </div>
        </div>

        {/* Project Cards Grid or Empty State */}
        {projects.length === 0 ? (
          <div className="p-10 bg-slate-900/70 border border-slate-800 rounded-2xl text-center space-y-4">
            <p className="text-sm text-slate-300 font-medium">
              Nenhum projeto salvo no momento.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
              >
                Criar Novo Jogo
              </button>
              <button
                onClick={() => openImportModalForTarget('')}
                className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
              >
                Importar JSON
              </button>
              <button
                onClick={() => {
                  const restored = restoreSampleProjects();
                  setProjects(restored);
                  audioEngine.playSfx('chime');
                }}
                className="px-4 py-2 text-xs font-semibold text-amber-300 bg-amber-950/50 hover:bg-amber-900/50 border border-amber-700/60 rounded-xl transition-colors"
              >
                Restaurar Projetos de Exemplo
              </button>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((proj) => {
            const thumbnail = proj.thumbnail || proj.titleScreen?.background || ASSET_MANSION;

            return (
              <div
                key={proj.id}
                className="group bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  {/* Thumbnail / Header */}
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                    <img
                      src={thumbnail}
                      alt={proj.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 filter brightness-85"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = ASSET_MANSION;
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent" />

                    {/* Quick Play Float Button */}
                    <button
                      onClick={() => onPlayProject(proj)}
                      className="absolute bottom-3 right-3 p-2.5 rounded-full bg-amber-400 text-slate-950 hover:bg-amber-300 transition-transform hover:scale-110 shadow-lg flex items-center justify-center"
                      title="Testar Jogo Agora"
                    >
                      <Play className="w-4 h-4 fill-slate-950" />
                    </button>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-white group-hover:text-amber-400 transition-colors truncate">
                        {proj.title}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1 font-light leading-relaxed">
                        {proj.description || proj.titleScreen?.subtitle || 'Sem descrição cadastrada.'}
                      </p>
                    </div>

                    {/* Stats badges */}
                    <div className="flex items-center gap-3 pt-2 text-[11px] text-slate-400 border-t border-slate-800/80">
                      <span className="flex items-center gap-1 font-mono">
                        <GitFork className="w-3 h-3 text-amber-400" />
                        <span>{proj.scenes.length} cenas</span>
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1 font-mono">
                        <BarChart3 className="w-3 h-3 text-sky-400" />
                        <span>{proj.variables.length} atributos</span>
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1 font-mono">
                        <Award className="w-3 h-3 text-purple-400" />
                        <span>{proj.endings.length} finais</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => onOpenProject(proj)}
                      className="flex-1 min-w-[78px] px-2.5 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Editar</span>
                    </button>

                    <button
                      onClick={() => onPlayProject(proj)}
                      className="flex-1 min-w-[78px] px-2.5 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center justify-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-slate-950 shrink-0" />
                      <span>Jogar</span>
                    </button>

                    <button
                      onClick={() => {
                        setExportProject(proj);
                        audioEngine.playSfx('choice');
                      }}
                      className="flex-1 min-w-[84px] px-2.5 py-1.5 text-xs font-semibold text-amber-400 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 rounded-lg transition-colors flex items-center justify-center gap-1"
                      title="Exportar para PC, Itch.io, YouTube Games e Steam"
                    >
                      <Package className="w-3.5 h-3.5 shrink-0" />
                      <span>Exportar</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        onClick={() => openImportModalForTarget(proj.id)}
                        className="px-2 py-1 hover:text-amber-300 rounded hover:bg-slate-800 transition-colors flex items-center gap-1"
                        title="Substituir / Atualizar JSON deste projeto"
                      >
                        <RefreshCw className="w-3 h-3 shrink-0" />
                        <span>Atualizar JSON</span>
                      </button>
                      <button
                        onClick={() => handleDuplicate(proj.id)}
                        className="px-2 py-1 hover:text-white rounded hover:bg-slate-800 transition-colors flex items-center gap-1"
                        title="Duplicar projeto"
                      >
                        <Copy className="w-3 h-3 shrink-0" />
                        <span>Duplicar</span>
                      </button>
                      <button
                        onClick={() => exportProjectToJson(proj)}
                        className="px-2 py-1 hover:text-white rounded hover:bg-slate-800 transition-colors flex items-center gap-1"
                        title="Baixar arquivo .json"
                      >
                        <Download className="w-3 h-3 shrink-0" />
                        <span>.json</span>
                      </button>
                    </div>

                    <button
                      onClick={() => handleRequestDelete(proj)}
                      className="px-2 py-1 text-rose-400 hover:text-rose-300 rounded hover:bg-rose-950/60 transition-colors flex items-center gap-1 shrink-0"
                      title="Excluir projeto"
                    >
                      <Trash2 className="w-3 h-3 shrink-0" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </main>

      {/* Feature Highlights Section */}
      <section id="recursos" className="border-t border-slate-800/80 bg-slate-900/30 px-8 py-14">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center max-w-xl mx-auto">
            <h3 className="text-xl font-bold font-serif-novel text-white">
              Arquitetura Robusta & Confiabilidade Offline
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Desenvolvido com tolerância a falhas para suportar histórias complexas e importações manuais.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold">
                <GitFork className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold text-white">Bifurcações & Múltiplos Finais</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Opções de diálogo ramificadas com condicionais. Os finais são ativados dinamicamente com base
                nas pontuações acumuladas nas variáveis.
              </p>
            </div>

            <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center font-bold">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold text-white">Injeção Inteligente de Fallbacks</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Detecta automaticamente imagens, sons ou referências ausentes em JSONs externos e injeta
                conteúdo default para garantir zero travamentos.
              </p>
            </div>

            <div className="p-6 bg-slate-900/70 border border-slate-800 rounded-2xl space-y-3">
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center font-bold">
                <FileCode className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold text-white">Story SDK & Padrão JSON Aberto</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Exporte JSON Schema Draft 2020-12, documentação de mecânicas e exemplos oficiais para
                editar roteiros em qualquer ferramenta externa 100% offline.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  )}

      {/* Footer */}
      <footer className="border-t border-slate-800 px-8 py-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>VN Studio · Engine de Jogos Visual Novel Offline</div>
        <div className="flex items-center gap-4">
          <span>Persistência Local (JSON)</span>
          <span>·</span>
          <span>Web Audio API Nativo</span>
        </div>
      </footer>

      {/* Modal: Create New Project */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Criar Novo Jogo Visual Novel</span>
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Título da História
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Segredos da Meia-Noite"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Modelo Inicial
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('misterio')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      selectedTemplate === 'misterio'
                        ? 'border-amber-400 bg-amber-950/20'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">Mistério & Investigação</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Mansão, pistas e tensão</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTemplate('romance')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      selectedTemplate === 'romance'
                        ? 'border-amber-400 bg-amber-950/20'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">Romance & Slice of Life</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Café, afinidade e diálogos</div>
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="px-5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-xl transition-colors shadow"
                >
                  Criar e Abrir no Estúdio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Import or Replace Project JSON */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                {replaceTargetProjectId ? (
                  <RefreshCw className="w-4 h-4 text-amber-400" />
                ) : (
                  <Upload className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {replaceTargetProjectId
                    ? 'Atualizar / Substituir JSON de Projeto'
                    : 'Importar Jogo em Formato JSON'}
                </span>
              </h3>
              <button
                onClick={() => {
                  setShowImportModal(false);
                  setReplaceTargetProjectId('');
                  setImportAnalysis(null);
                  setImportFeedback(null);
                }}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {projects.length > 0 && (
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Destino da Importação
                </label>
                <select
                  value={replaceTargetProjectId}
                  onChange={(e) => {
                    const nextTarget = e.target.value;
                    setReplaceTargetProjectId(nextTarget);
                    if (importJsonText.trim() && importAnalysis) {
                      handleAnalyzeImport(importJsonText, nextTarget);
                    } else {
                      setImportAnalysis(null);
                    }
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">Importar como projeto (detecção automática de colisão pelo ID)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Substituir JSON de: {p.title} (ID: {p.id})
                    </option>
                  ))}
                </select>
                {replaceTargetProjectId && (
                  <p className="text-[11px] text-amber-300/90">
                    O novo JSON substituirá diretamente o projeto selecionado mantendo seu ID original, mesmo que o arquivo importado tenha um ID diferente.
                  </p>
                )}
              </div>
            )}

            <p className="text-xs text-slate-400">
              Carregue um arquivo .json ou cole o conteúdo abaixo. O sistema exibe os erros de schema, diferenças de reparo estrutural e colisões de ID antes de gravar qualquer alteração.
            </p>

            <div className="flex items-center justify-center p-4 border-2 border-dashed border-slate-800 hover:border-amber-400/60 rounded-xl bg-slate-950/40 transition-colors">
              <label className="cursor-pointer text-center">
                <Upload className="w-6 h-6 text-amber-400 mx-auto mb-1" />
                <span className="text-xs font-semibold text-slate-200">Escolha um arquivo .json</span>
                <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Ou cole o JSON completo:
              </label>
              <textarea
                rows={5}
                value={importJsonText}
                onChange={(e) => {
                  setImportJsonText(e.target.value);
                  setImportAnalysis(null);
                }}
                placeholder='{"title": "...", "scenes": [...]}'
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              />
            </div>

            {/* Analysis / Diff / Collision Preview */}
            {importAnalysis && (
              <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5 text-xs">
                {!importAnalysis.parseOk ? (
                  <div className="text-rose-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{importAnalysis.syntaxError}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        {importAnalysis.targetProjectTitle
                          ? `Atualizando "${importAnalysis.targetProjectTitle}" ➔ Novo conteúdo: "${importAnalysis.candidateProject?.title}"`
                          : `Projeto: ${importAnalysis.candidateProject?.title} (ID: `}
                        {!importAnalysis.targetProjectTitle && (
                          <>
                            <code className="text-amber-300">{importAnalysis.candidateProject?.id}</code>)
                          </>
                        )}
                      </span>
                      {importAnalysis.strictReport && (
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                            importAnalysis.strictReport.summary.errors === 0
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/50'
                              : 'bg-rose-950 text-rose-300 border border-rose-700/50'
                          }`}
                        >
                          {importAnalysis.strictReport.summary.errors} erro(s) · {importAnalysis.strictReport.summary.warnings} alerta(s)
                        </span>
                      )}
                    </div>

                    {importAnalysis.collisionDetected && !replaceTargetProjectId && (
                      <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-700/50 text-amber-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          Colisão de ID detectada com &quot;{importAnalysis.existingProjectTitle}&quot;. Escolha importar como cópia para preservar o projeto existente ou substituir.
                        </span>
                      </div>
                    )}

                    {importAnalysis.repairDiff.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-sky-300">
                          Diferenças de normalização/reparo ({importAnalysis.repairDiff.length}):
                        </div>
                        <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-[11px] text-slate-300">
                          {importAnalysis.repairDiff.map((diff, idx) => (
                            <div key={idx} className="font-mono bg-slate-900/70 px-2 py-1 rounded border border-slate-800">
                              [{diff.kind}] <span className="text-amber-300">{diff.path}</span>: {diff.description}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {importAnalysis.validationReport && importAnalysis.validationReport.errors.length > 0 && (
                      <div className="space-y-1 max-h-28 overflow-y-auto text-[11px] text-rose-300">
                        {importAnalysis.validationReport.errors.map((errMsg, idx) => (
                          <div key={idx}>• {errMsg}</div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {importFeedback && (
              <div
                className={`p-3 rounded-xl text-xs border flex items-center gap-2 ${
                  importFeedback.type === 'success'
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700/50'
                    : 'bg-rose-950/50 text-rose-300 border-rose-700/50'
                }`}
              >
                {importFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{importFeedback.text}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setReplaceTargetProjectId('');
                  setImportAnalysis(null);
                  setImportFeedback(null);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
              >
                Fechar
              </button>

              {(!importAnalysis || !importAnalysis.parseOk) ? (
                <button
                  type="button"
                  onClick={() => handleAnalyzeImport()}
                  disabled={!importJsonText.trim()}
                  className="px-5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-xl transition-colors shadow"
                >
                  Analisar JSON
                </button>
              ) : replaceTargetProjectId ? (
                <button
                  type="button"
                  onClick={() => handleConfirmImport('overwrite')}
                  className="px-5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors shadow flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Substituir JSON do Projeto</span>
                </button>
              ) : importAnalysis.collisionDetected ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('overwrite')}
                    className="px-4 py-2 text-xs font-semibold text-amber-300 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-700/60 rounded-xl transition-colors"
                  >
                    Substituir Existente
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('copy')}
                    className="px-5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors shadow"
                  >
                    Importar como Cópia
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleConfirmImport('overwrite')}
                  className="px-5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors shadow"
                >
                  Confirmar Importação
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Project Confirmation */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-800/60 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>Excluir Projeto</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <p>
                Tem certeza que deseja excluir permanentemente o projeto{' '}
                <strong className="text-white">&quot;{deleteCandidate.title}&quot;</strong>?
              </p>
              <p className="text-[11px] text-slate-400">
                ID: <code className="text-amber-300">{deleteCandidate.id}</code> · {deleteCandidate.scenes.length} cenas · {deleteCandidate.endings.length} finais.
                Saves locais, galerias de finais e CGs deste projeto também serão removidos. Esta ação não pode ser desfeita.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-colors shadow flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Confirmar Exclusão</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Platform Export & Distribution Modal */}
      {exportProject && (
        <ExportDistributionModal
          project={exportProject}
          onClose={() => setExportProject(null)}
          onTestGame={() => onPlayProject(exportProject)}
        />
      )}
    </div>
  );
};
