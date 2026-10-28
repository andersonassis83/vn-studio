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
  saveOrUpdateProject,
} from '../../utils/storage';
import {
  createMinimalFallbackProject,
  ASSET_MANSION,
  ASSET_CAFE,
} from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';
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
  Bot,
  ShieldCheck,
} from 'lucide-react';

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
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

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
        },
      };
    }

    saveOrUpdateProject(newProj);
    refreshProjects();
    setShowCreateModal(false);
    setNewTitle('');
    audioEngine.playSfx('choice');
    onOpenProject(newProj);
  };

  // Handle Duplication
  const handleDuplicate = (projectId: string) => {
    audioEngine.playSfx('click');
    const cloned = duplicateProject(projectId);
    if (cloned) {
      refreshProjects();
    }
  };

  // Handle Deletion
  const handleDelete = (projectId: string, title: string) => {
    if (projects.length <= 1) {
      alert('Você deve manter pelo menos um projeto salvo.');
      return;
    }
    if (!window.confirm(`Tem certeza que deseja excluir o projeto "${title}"?`)) {
      return;
    }
    audioEngine.playSfx('click');
    deleteProject(projectId);
    refreshProjects();
  };

  // Handle Direct JSON Import
  const handleImportSubmit = () => {
    if (!importJsonText.trim()) return;

    const result = importProjectFromJson(importJsonText);
    if (result.fixedProject) {
      refreshProjects();
      audioEngine.playSfx('chime');
      setImportFeedback(`Sucesso! "${result.fixedProject.title}" importado.`);
      setTimeout(() => {
        setShowImportModal(false);
        setImportJsonText('');
        setImportFeedback(null);
        onOpenProject(result.fixedProject);
      }, 1200);
    } else {
      audioEngine.playSfx('warning');
      setImportFeedback(result.errors.join(' ') || 'Erro ao validar JSON.');
    }
  };

  // Handle File Input upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setImportJsonText(content);
      const result = importProjectFromJson(content);
      if (result.fixedProject) {
        refreshProjects();
        audioEngine.playSfx('chime');
        setShowImportModal(false);
        onOpenProject(result.fixedProject);
      } else {
        setImportFeedback(result.errors.join(' '));
      }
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

        {/* Zone 2: Concise text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
          <a href="#projetos" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Meus Jogos
          </a>
          <a href="#recursos" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Recursos da Engine
          </a>
          <a href="#offline" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Armazenamento Offline
          </a>
          <a href="#ia" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
            Central de IA
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              setShowImportModal(true);
              audioEngine.playSfx('click');
            }}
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

      {/* Hero Strip */}
      <section className="border-b border-slate-800/60 bg-gradient-to-b from-slate-900/50 via-slate-950 to-slate-950 px-8 py-10 md:py-14">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 bg-amber-950/40 border border-amber-800/40 px-3 py-1 rounded-md">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Engine Offline de Visual Novels</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-serif-novel text-white tracking-tight leading-tight">
              Crie Narrativas Interativas com Bifurcações e Múltiplos Finais
            </h1>

            <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed">
              O VN Studio roda totalmente offline sem dependências de rede. Defina escolhas com ramificações,
              variáveis de atributos para o protagonista, monte a tela inicial personalizada e importe
              roteiros gerados por IA com validação e fallback automático.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-3 w-full md:w-auto shrink-0">
            <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl min-w-[130px] text-center">
              <div className="text-2xl font-bold font-mono text-amber-400">{projects.length}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Jogos Criados</div>
            </div>
            <div className="p-4 bg-slate-900/80 border border-slate-800 rounded-2xl min-w-[130px] text-center">
              <div className="text-2xl font-bold font-mono text-emerald-400">100%</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Offline & JSON</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Projects Section */}
      <main id="projetos" className="flex-1 max-w-6xl w-full mx-auto px-8 py-10 space-y-8">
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

        {/* Project Cards Grid */}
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
                <div className="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onOpenProject(proj)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      onClick={() => onPlayProject(proj)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-slate-950" />
                      <span>Jogar</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 text-slate-400">
                    <button
                      onClick={() => handleDuplicate(proj.id)}
                      className="p-1.5 hover:text-white rounded hover:bg-slate-800 transition-colors"
                      title="Duplicar projeto"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => exportProjectToJson(proj)}
                      className="p-1.5 hover:text-white rounded hover:bg-slate-800 transition-colors"
                      title="Exportar arquivo .json"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(proj.id, proj.title)}
                      className="p-1.5 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors"
                      title="Excluir projeto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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
                <Bot className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold text-white">Pronto para IAs Externas</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Copie o prompt estruturado pronto para ChatGPT ou Claude gerar roteiros completos e
                interativos em JSON que rodam no VN Studio com 1 clique.
              </p>
            </div>
          </div>
        </div>
      </section>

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

      {/* Modal: Import JSON */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-400" />
                <span>Importar Jogo em Formato JSON</span>
              </h3>
              <button
                onClick={() => {
                  setShowImportModal(false);
                  setImportFeedback(null);
                }}
                className="p-1 text-slate-400 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Faça upload do arquivo .json ou cole o conteúdo gerado por IA abaixo. A integridade será
              validada e mídias ausentes receberão fallbacks automaticamente.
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
                rows={6}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='{"title": "...", "scenes": [...]}'
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              />
            </div>

            {importFeedback && (
              <div className="p-3 bg-slate-950 rounded-xl text-xs text-amber-400 border border-slate-800">
                {importFeedback}
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportFeedback(null);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={!importJsonText.trim()}
                className="px-5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-xl transition-colors shadow"
              >
                Validar & Carregar Jogo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
