/**
 * VN Studio - Title Screen Builder & Settings Editor
 */

import React, { useState } from 'react';
import { VNProject, DEFAULT_STUDIO_INTRO_VIDEO, VNStudioIntroConfig, VNDialogueBoxStyle } from '../../types/vn';
import { PRESET_BACKGROUNDS, BGM_THEMES, ASSET_MANSION } from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';
import { Play, Volume2, Sparkles, Image, Palette, Gauge, ShieldAlert, Tv, Video, RefreshCw, Zap } from 'lucide-react';
import { StudioIntroScreen } from '../player/StudioIntroScreen';

interface TitleScreenEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

export const TitleScreenEditor: React.FC<TitleScreenEditorProps> = ({ project, onChange }) => {
  const titleScreen = project.titleScreen || {
    title: project.title,
    subtitle: project.description,
    background: ASSET_MANSION,
    bgmTheme: 'theme_mystery',
    startButtonText: 'Iniciar Jogo',
    continueButtonText: 'Continuar',
    showEndingsGallery: true,
    showSettings: true,
    themeColor: '#f59e0b',
    studioIntro: {
      enabled: true,
      videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
      allowSkip: true,
      fallbackDuration: 3800,
    },
  };

  const [previewIntroMode, setPreviewIntroMode] = useState<'none' | 'video' | 'fallback'>('none');

  const updateTitleScreen = (fields: Partial<typeof titleScreen>) => {
    onChange({
      ...project,
      titleScreen: {
        ...titleScreen,
        ...fields,
      },
    });
  };

  const previewBgm = (themeId: string) => {
    audioEngine.playSfx('click');
    audioEngine.playBgm(themeId);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Configuration Form (Left 7 Cols) */}
      <div className="lg:col-span-7 space-y-6">
        {/* Project Basic Info */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Identidade do Jogo</span>
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Título do Projeto
              </label>
              <input
                type="text"
                value={project.title}
                onChange={(e) => {
                  onChange({
                    ...project,
                    title: e.target.value,
                    titleScreen: { ...titleScreen, title: e.target.value },
                  });
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                placeholder="Ex: O Enigma da Mansão Vesper"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Subtítulo ou Sinopse Curta
              </label>
              <textarea
                rows={2}
                value={titleScreen.subtitle}
                onChange={(e) => updateTitleScreen({ subtitle: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                placeholder="Uma breve frase impactante para a abertura do jogo..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Autor / Roteirista
                </label>
                <input
                  type="text"
                  value={project.author}
                  onChange={(e) => onChange({ ...project, author: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Cena de Início
                </label>
                <select
                  value={project.initialSceneId}
                  onChange={(e) => onChange({ ...project, initialSceneId: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                >
                  {project.scenes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Title Screen Visuals & Background */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Image className="w-4 h-4 text-amber-400" />
            <span>Plano de Fundo da Abertura (com Fallback Automático)</span>
          </h3>

          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PRESET_BACKGROUNDS.map((preset) => {
                const isSelected = titleScreen.background === preset.id || titleScreen.background === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateTitleScreen({ background: preset.url })}
                    className={`relative rounded-xl overflow-hidden border text-left transition-all group ${
                      isSelected
                        ? 'border-amber-400 ring-2 ring-amber-400/30'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="h-20 w-full overflow-hidden bg-slate-950">
                      <img
                        src={preset.url}
                        alt={preset.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-2 bg-slate-950/90 text-left">
                      <div className="text-xs font-semibold text-slate-200 truncate">{preset.name}</div>
                      <div className="text-[10px] text-slate-500 capitalize">{preset.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Ou URL de Imagem Customizada / Base64
              </label>
              <input
                type="text"
                value={titleScreen.background}
                onChange={(e) => updateTitleScreen({ background: e.target.value })}
                placeholder="https://... ou data:image/..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                * Caso a imagem falhe ao carregar ou seja offline, o sistema ativa o fallback padrão sem travar o jogo.
              </p>
            </div>
          </div>
        </div>

        {/* Audio Theme & Menu Buttons */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-amber-400" />
            <span>Música de Abertura & Botões do Menu</span>
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Tema Musical (Web Audio Offline)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BGM_THEMES.map((theme) => {
                  const isSelected = titleScreen.bgmTheme === theme.id;
                  return (
                    <div
                      key={theme.id}
                      className={`p-3 rounded-xl border flex items-center justify-between transition-colors ${
                        isSelected
                          ? 'border-amber-400 bg-amber-950/20'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateTitleScreen({ bgmTheme: theme.id })}
                        className="text-left flex-1"
                      >
                        <div className="text-xs font-semibold text-slate-200">{theme.name}</div>
                        <div className="text-[10px] text-slate-500">{theme.mood}</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => previewBgm(theme.id)}
                        className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 transition-colors"
                        title="Ouvir prévia"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Texto do Botão Iniciar
                </label>
                <input
                  type="text"
                  value={titleScreen.startButtonText}
                  onChange={(e) => updateTitleScreen({ startButtonText: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Texto do Botão Continuar
                </label>
                <input
                  type="text"
                  value={titleScreen.continueButtonText}
                  onChange={(e) => updateTitleScreen({ continueButtonText: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={titleScreen.showEndingsGallery}
                  onChange={(e) => updateTitleScreen({ showEndingsGallery: e.target.checked })}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>Exibir Botão da Galeria de Finais</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={titleScreen.showSettings}
                  onChange={(e) => updateTitleScreen({ showSettings: e.target.checked })}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>Exibir Botão de Configurações</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.settings?.showInventoryFooter !== false}
                  onChange={(e) =>
                    onChange({
                      ...project,
                      settings: {
                        ...(project.settings || {
                          textSpeed: 25,
                          autoSpeed: 1800,
                          soundEnabled: true,
                          bgmVolume: 0.4,
                          sfxVolume: 0.5,
                        }),
                        showInventoryFooter: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>Exibir Rodapé de Mochila & Atributos (Necessário para Uso/Fusão de Itens)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.settings?.autosaveEnabled !== false}
                  onChange={(e) =>
                    onChange({
                      ...project,
                      settings: {
                        ...(project.settings || {
                          textSpeed: 25,
                          autoSpeed: 1800,
                          soundEnabled: true,
                          bgmVolume: 0.4,
                          sfxVolume: 0.5,
                        }),
                        autosaveEnabled: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>Ativar Autosave Automático (Slot Independente)</span>
              </label>
            </div>

            {/* In-game Dialogue Box Visual Theme */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-white">
                  Estilo Visual da Caixa de Diálogo In-Game
                </label>
                <span className="text-[11px] font-mono text-amber-400">
                  {titleScreen.uiStyle || 'glass'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'glass', label: 'Glass Moderno', desc: 'Translúcido escuro' },
                    { id: 'classic', label: 'Clássico RPG', desc: 'Borda dourada nítida' },
                    { id: 'cyber', label: 'Cyber Neon', desc: 'Linhas ciano tech' },
                    { id: 'minimal', label: 'Minimalista', desc: 'Faixa limpa inferior' },
                  ] as Array<{ id: VNDialogueBoxStyle; label: string; desc: string }>
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateTitleScreen({ uiStyle: preset.id })}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      (titleScreen.uiStyle || 'glass') === preset.id
                        ? 'border-amber-400 bg-amber-950/25 ring-1 ring-amber-400/40'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white">{preset.label}</div>
                    <div className="text-[10px] text-slate-400">{preset.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty System Configuration */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-amber-400" />
                    <span>Seletor de Dificuldade da Apresentação</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Permite ao jogador escolher entre Modo Fácil ou Difícil antes de iniciar a história.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={titleScreen.showDifficultySelector !== false}
                    onChange={(e) => updateTitleScreen({ showDifficultySelector: e.target.checked })}
                    className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                  />
                  <span>Habilitar no Menu</span>
                </label>
              </div>

              {titleScreen.showDifficultySelector !== false && (
                <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-medium text-slate-300">
                    Dificuldade Padrão Pré-selecionada:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => updateTitleScreen({ defaultDifficulty: 'easy' })}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        (titleScreen.defaultDifficulty || 'easy') === 'easy'
                          ? 'border-emerald-500/80 bg-emerald-950/30 ring-1 ring-emerald-500/50'
                          : 'border-slate-800 bg-slate-900/60 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-emerald-300 mb-1">
                        <span>🟢 Modo Fácil (Normal)</span>
                        {(titleScreen.defaultDifficulty || 'easy') === 'easy' && (
                          <span className="text-[10px] bg-emerald-500/20 px-1.5 py-0.2 rounded font-mono">Padrão</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Círculos brilhantes visíveis no Point & Click e notificações de atributos ganhos/perdidos.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateTitleScreen({ defaultDifficulty: 'hard' })}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        titleScreen.defaultDifficulty === 'hard'
                          ? 'border-rose-500/80 bg-rose-950/30 ring-1 ring-rose-500/50'
                          : 'border-slate-800 bg-slate-900/60 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-rose-300 mb-1">
                        <span>🔴 Modo Difícil (Hardcore)</span>
                        {titleScreen.defaultDifficulty === 'hard' && (
                          <span className="text-[10px] bg-rose-500/20 px-1.5 py-0.2 rounded font-mono">Padrão</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        Círculos brilhantes suprimidos no Point & Click e prévia/notificação de atributos ocultada.
                      </p>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Studio Presentation (Splash Intro) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Tv className="w-4 h-4 text-cyan-400" />
              <span>Apresentação do Estúdio (a-brain GAMES)</span>
            </h3>
            <span className="text-[10px] bg-cyan-950/60 text-cyan-300 border border-cyan-800/40 px-2 py-0.5 rounded-full font-mono">
              Splash Intro
            </span>
          </div>

          <p className="text-xs text-slate-300 mb-4 leading-relaxed">
            Ao criar ou executar um jogo, uma vinheta cinematográfica do estúdio <strong>a-brain GAMES</strong> é exibida antes da tela principal. Caso o vídeo falhe ou seja bloqueado pelo navegador, uma apresentação padrão estilizada é acionada instantaneamente.
          </p>

          <div className="space-y-4">
            <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
              <input
                type="checkbox"
                checked={titleScreen.studioIntro?.enabled !== false}
                onChange={(e) =>
                  updateTitleScreen({
                    studioIntro: {
                      ...(titleScreen.studioIntro || {
                        videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
                        allowSkip: true,
                        fallbackDuration: 3800,
                      }),
                      enabled: e.target.checked,
                    },
                  })
                }
                className="mt-0.5 rounded border-slate-700 text-cyan-500 focus:ring-cyan-500 bg-slate-900"
              />
              <div>
                <span className="text-xs font-semibold text-white">
                  Exibir Apresentação do Estúdio antes da Tela Inicial
                </span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Requisito oficial do estúdio: vinheta introdutória reproduzida automaticamente antes do menu principal.
                </p>
              </div>
            </label>

            {titleScreen.studioIntro?.enabled !== false && (
              <div className="space-y-3 pt-2 pl-1">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Arquivo de Vídeo da Apresentação
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateTitleScreen({
                          studioIntro: {
                            ...(titleScreen.studioIntro || {}),
                            enabled: true,
                            videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
                          },
                        })
                      }
                      className="text-[10px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Restaurar Padrão</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={titleScreen.studioIntro?.videoUrl || DEFAULT_STUDIO_INTRO_VIDEO}
                    onChange={(e) =>
                      updateTitleScreen({
                        studioIntro: {
                          ...(titleScreen.studioIntro || {}),
                          enabled: true,
                          videoUrl: e.target.value,
                        },
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-400"
                    placeholder="/assets/aistudio/abrain-presentation_a83c4ce6.mp4"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={titleScreen.studioIntro?.allowSkip !== false}
                    onChange={(e) =>
                      updateTitleScreen({
                        studioIntro: {
                          ...(titleScreen.studioIntro || {}),
                          enabled: true,
                          allowSkip: e.target.checked,
                        },
                      })
                    }
                    className="rounded border-slate-700 text-cyan-500 focus:ring-cyan-500 bg-slate-900"
                  />
                  <span className="text-xs text-slate-300">
                    Permitir pular a apresentação (Botão Skip, Tecla Espaço, Enter ou Esc)
                  </span>
                </label>

                {/* Preview and Testing Buttons */}
                <div className="pt-2 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewIntroMode('video')}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium bg-cyan-950/70 hover:bg-cyan-900/90 text-cyan-300 border border-cyan-800/60 shadow-sm flex items-center gap-2 transition-all hover:scale-[1.02]"
                  >
                    <Video className="w-3.5 h-3.5 text-cyan-400" />
                    <span>▶ Testar Vídeo da Apresentação</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewIntroMode('fallback')}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium bg-amber-950/50 hover:bg-amber-900/70 text-amber-300 border border-amber-800/50 shadow-sm flex items-center gap-2 transition-all hover:scale-[1.02]"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>⚡ Testar Apresentação Padrão (Fallback)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Preview Card (Right 5 Cols) */}
      <div className="lg:col-span-5 sticky top-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800 text-xs font-semibold text-slate-400">
            <span className="flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-amber-400" />
              <span>Pré-visualização da Tela Inicial</span>
            </span>
            <span className="text-[10px] text-amber-400 bg-amber-950/40 border border-amber-800/40 px-2 py-0.5 rounded">
              Resolução Visual Novel
            </span>
          </div>

          {/* Simulated Title Screen Box */}
          <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner flex flex-col justify-between p-4 text-center select-none">
            {/* Background */}
            <div className="absolute inset-0 z-0">
              <img
                src={titleScreen.background || ASSET_MANSION}
                alt="Preview"
                className="w-full h-full object-cover filter brightness-70 contrast-105"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = ASSET_MANSION;
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-slate-950/50" />
            </div>

            {/* Header Mini */}
            <div className="relative z-10 flex items-center justify-between text-[10px] text-amber-400 font-serif-novel">
              <span>VN STUDIO</span>
              <span className="text-slate-400 font-sans">100% Offline</span>
            </div>

            {/* Center Brand */}
            <div className="relative z-10 my-auto">
              <h2 className="text-lg sm:text-xl font-bold font-serif-novel text-white drop-shadow-md">
                {titleScreen.title || 'Título do Jogo'}
              </h2>
              <p className="text-[11px] text-slate-300 font-light mt-1 max-w-xs mx-auto truncate">
                {titleScreen.subtitle || 'Subtítulo da história'}
              </p>

              {/* Simulated Buttons */}
              <div className="mt-3 flex flex-col gap-1.5 w-36 mx-auto">
                {titleScreen.showDifficultySelector !== false && (
                  <div className="inline-flex items-center justify-center gap-1 bg-slate-900/90 border border-slate-700/80 rounded-full px-2 py-0.5 text-[9px] font-mono text-slate-300 mb-0.5">
                    <span className="text-amber-400">Dificuldade:</span>
                    <span>{titleScreen.defaultDifficulty === 'hard' ? '🔴 Difícil' : '🟢 Fácil'}</span>
                  </div>
                )}
                <div
                  className="py-1 px-3 rounded-md text-[11px] font-semibold text-white shadow"
                  style={{ backgroundColor: titleScreen.themeColor || '#f59e0b' }}
                >
                  {titleScreen.startButtonText || 'Novo Jogo'}
                </div>
                <div className="py-1 px-3 rounded-md text-[10px] font-medium text-slate-200 bg-slate-900/80 border border-slate-700">
                  {titleScreen.continueButtonText || 'Continuar'}
                </div>
              </div>
            </div>

            {/* Footer Mini */}
            <div className="relative z-10 text-[9px] text-slate-400 text-left">
              Por {project.author || 'VN Studio'}
            </div>
          </div>

          <div className="mt-4 p-3 bg-slate-950/50 rounded-xl border border-slate-800/80 text-[11px] text-slate-400 space-y-1">
            <div className="font-semibold text-slate-300">Garantia de Fallback:</div>
            <div>
              Caso este jogo seja exportado ou importado via JSON e qualquer mídia falhe, o sistema carrega
              automaticamente paletas e ilustrações seguras.
            </div>
          </div>
        </div>
      </div>

      {/* Intro Testing Modal Preview */}
      {previewIntroMode !== 'none' && (
        <StudioIntroScreen
          studioIntro={titleScreen.studioIntro}
          forceFallbackPreview={previewIntroMode === 'fallback'}
          onComplete={() => setPreviewIntroMode('none')}
        />
      )}
    </div>
  );
};
