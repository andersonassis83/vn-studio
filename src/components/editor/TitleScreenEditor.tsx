/**
 * VN Studio - Title Screen Builder & Settings Editor
 */

import React from 'react';
import { VNProject } from '../../types/vn';
import { PRESET_BACKGROUNDS, BGM_THEMES, ASSET_MANSION } from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';
import { Play, Volume2, Sparkles, Image, Palette } from 'lucide-react';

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
  };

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

            <div className="flex items-center gap-6 pt-2">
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
            </div>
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
    </div>
  );
};
