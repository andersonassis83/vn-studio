/**
 * VN Studio - Modal de Exportação e Distribuição Multiplataforma
 * Permite gerar e baixar builds certificadas para:
 * - Instalador e Executável Local para PC (com atalho no Desktop)
 * - Lojas de Jogos Indie (Itch.io, Click Jogos, Game Jolt)
 * - YouTube Games (YouTube Playables SDK)
 * - Steam & Desktop Indie (Steamworks / Electron Scaffold)
 * - Arquivo Único HTML5 e Super Pacote com todas as builds
 */

import React, { useState } from 'react';
import {
  VNProject,
  VNValidationReport,
} from '../../types/vn';
import {
  exportForLocalPc,
  exportForWebStores,
  exportForYouTubePlayables,
  exportForSteamDesktop,
  exportAllPackagesSuperZip,
  generateStandaloneGameHtml,
  auditProjectPortability,
  materializeProjectMediaAsDataUris,
  PortabilityAuditReport,
  triggerFileDownload,
  triggerTextDownload,
  sanitizeProjectSlug,
} from '../../utils/gameExporter';
import { validateAndRepairVNProject } from '../../utils/fallbackRegistry';
import { validateProjectStrict } from '../../utils/projectValidator';
import { downloadStorySdkZip } from '../../utils/storySdk';
import { audioEngine } from '../../utils/audioEngine';
import {
  Download,
  Package,
  Monitor,
  Globe,
  Youtube,
  Gamepad2,
  FileCode,
  CheckCircle2,
  AlertTriangle,
  X,
  ShieldCheck,
  FileCheck,
  Play,
  Sparkles,
} from 'lucide-react';

interface ExportDistributionModalProps {
  project: VNProject;
  onClose: () => void;
  onTestGame?: () => void;
}

export const ExportDistributionModal: React.FC<ExportDistributionModalProps> = ({
  project,
  onClose,
  onTestGame,
}) => {
  const [activeTab, setActiveTab] = useState<'BUILDS' | 'VALIDATION' | 'GUIDES'>('BUILDS');
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [exportWarningMessage, setExportWarningMessage] = useState<string | null>(null);
  const [exportErrorMessage, setExportErrorMessage] = useState<string | null>(null);

  // Validation & Portability reports (do NOT silently mutate broken choice targets in preview)
  const validation: VNValidationReport = validateAndRepairVNProject(project, {
    repairBrokenChoiceTargets: false,
  });
  const strictValidation = validateProjectStrict(project);
  const portability: PortabilityAuditReport = auditProjectPortability(project);
  const slug = sanitizeProjectSlug(project.title);

  // Handle Export Actions
  const handleExport = async (
    type: 'local' | 'itch' | 'youtube' | 'steam' | 'html' | 'super'
  ) => {
    try {
      setIsExporting(type);
      setExportErrorMessage(null);
      setExportWarningMessage(null);
      setExportSuccessMessage(null);
      audioEngine.playSfx('choice');

      let filename = '';
      if (type === 'local') {
        filename = `${slug}_instalador_pc_local.zip`;
        const blob = await exportForLocalPc(project);
        triggerFileDownload(blob, filename);
        setExportSuccessMessage('Build de Instalador PC Local gerada com sucesso!');
      } else if (type === 'itch') {
        filename = `${slug}_itch_clickjogos_web.zip`;
        const blob = await exportForWebStores(project, 'itch');
        triggerFileDownload(blob, filename);
        setExportSuccessMessage('Build certificada para Itch.io & Click Jogos gerada!');
      } else if (type === 'youtube') {
        filename = `${slug}_youtube_playables.zip`;
        const blob = await exportForYouTubePlayables(project);
        triggerFileDownload(blob, filename);
        setExportSuccessMessage('Build YouTube Games (Playables SDK) gerada com sucesso!');
      } else if (type === 'steam') {
        filename = `${slug}_steam_desktop_scaffold.zip`;
        const blob = await exportForSteamDesktop(project);
        triggerFileDownload(blob, filename);
        setExportSuccessMessage('Projeto Steam / Electron gerado com sucesso!');
      } else if (type === 'html') {
        filename = `${slug}_jogo_offline.html`;
        const materialized = await materializeProjectMediaAsDataUris(project);
        const html = generateStandaloneGameHtml(materialized.project, 'generic', {
          characterExpressions: materialized.characterExpressions,
        });
        triggerTextDownload(html, filename);
        setExportSuccessMessage(
          `Arquivo HTML executável baixado (${materialized.inlinedCount} mídia(s) locais embutidas).`
        );
        if (materialized.failedUrls.length > 0 || portability.externalUrls.length > 0) {
          const notes: string[] = [];
          if (materialized.failedUrls.length > 0) {
            notes.push(`${materialized.failedUrls.length} mídia(s) local(is) não puderam ser embutidas`);
          }
          if (portability.externalUrls.length > 0) {
            notes.push(`${portability.externalUrls.length} URL(s) externa(s) dependem de internet`);
          }
          setExportWarningMessage(`Atenção de portabilidade: ${notes.join(' · ')}.`);
        }
      } else if (type === 'super') {
        filename = `${slug}_SUPER_PACOTE_DISTRIBUICAO.zip`;
        const blob = await exportAllPackagesSuperZip(project);
        triggerFileDownload(blob, filename);
        setExportSuccessMessage('Super Pacote com TODAS as builds baixado com sucesso!');
      }

      if (type !== 'html' && portability.externalUrls.length > 0) {
        setExportWarningMessage(
          `Aviso: o projeto referencia ${portability.externalUrls.length} URL(s) externa(s) (http/https), que requerem internet do jogador.`
        );
      }

      audioEngine.playSfx('chime');
    } catch (err) {
      console.error('Erro na exportação:', err);
      setExportErrorMessage(
        `Houve um erro ao gerar a build${err instanceof Error && err.message ? `: ${err.message}` : '. Tente novamente.'}`
      );
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white">Central de Exportação & Distribuição</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-400/10 text-amber-400 border border-amber-400/30 rounded-full">
                  Pronto para Lojas
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Jogo: <span className="text-slate-200 font-semibold">{project.title}</span> (v{project.version || '1.0.0'})
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              audioEngine.playSfx('click');
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center gap-2 py-2">
            <button
              onClick={() => {
                audioEngine.playSfx('click');
                setActiveTab('BUILDS');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                activeTab === 'BUILDS'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Opções de Builds</span>
            </button>

            <button
              onClick={() => {
                audioEngine.playSfx('click');
                setActiveTab('VALIDATION');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                activeTab === 'VALIDATION'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Diagnóstico de Integridade</span>
              {(validation.errors.length > 0 || strictValidation.summary.errors > 0) && (
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              )}
            </button>

            <button
              onClick={() => {
                audioEngine.playSfx('click');
                setActiveTab('GUIDES');
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                activeTab === 'GUIDES'
                  ? 'bg-amber-400 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <FileCheck className="w-3.5 h-3.5" />
              <span>Diretrizes de Publicação</span>
            </button>
          </div>

          {onTestGame && (
            <button
              onClick={() => {
                onClose();
                onTestGame();
              }}
              className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Play className="w-3 h-3 text-emerald-400 fill-emerald-400" />
              <span>Testar Antes de Exportar</span>
            </button>
          )}
        </div>

        {/* Success / Warning / Error Alert Banners */}
        {exportSuccessMessage && (
          <div className="px-6 py-2.5 bg-emerald-500/10 border-b border-emerald-500/20 text-emerald-400 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{exportSuccessMessage}</span>
            </div>
            <button
              onClick={() => setExportSuccessMessage(null)}
              className="text-emerald-400 hover:text-emerald-300 font-bold"
            >
              &times;
            </button>
          </div>
        )}
        {exportWarningMessage && (
          <div className="px-6 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{exportWarningMessage}</span>
            </div>
            <button
              onClick={() => setExportWarningMessage(null)}
              className="text-amber-300 hover:text-amber-200 font-bold"
            >
              &times;
            </button>
          </div>
        )}
        {exportErrorMessage && (
          <div className="px-6 py-2.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-300 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{exportErrorMessage}</span>
            </div>
            <button
              onClick={() => setExportErrorMessage(null)}
              className="text-rose-300 hover:text-rose-200 font-bold"
            >
              &times;
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'BUILDS' && (
            <>
              {/* Quick Summary Pill */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-amber-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white">Builds Autocontidas & Auditoria Offline</h3>
                    <p className="text-[11px] text-slate-400">
                      Roteiro, sprites com expressões, sons procedurais e assets locais empacotados nos pacotes ZIP e materializados no HTML único.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    disabled={isExporting !== null}
                    onClick={async () => {
                      try {
                        setIsExporting('sdk');
                        setExportErrorMessage(null);
                        audioEngine.playSfx('choice');
                        await downloadStorySdkZip(project);
                        setExportSuccessMessage('Pacote Story SDK (.zip) baixado com sucesso!');
                        audioEngine.playSfx('chime');
                      } catch (err) {
                        setExportErrorMessage(
                          `Erro ao gerar Story SDK${err instanceof Error ? `: ${err.message}` : ''}`
                        );
                      } finally {
                        setIsExporting(null);
                      }
                    }}
                    className="px-3.5 py-2.5 text-xs font-semibold text-amber-300 bg-slate-900 hover:bg-slate-800 border border-amber-400/30 rounded-xl transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Package className="w-4 h-4" />
                    <span>{isExporting === 'sdk' ? 'Gerando SDK...' : 'Story SDK (.zip)'}</span>
                  </button>

                  {/* Master Super Pack Button */}
                  <button
                    disabled={isExporting !== null}
                    onClick={() => handleExport('super')}
                    className="px-4 py-2.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-300 hover:brightness-110 rounded-xl transition-all shadow-lg hover:shadow-amber-400/20 flex items-center gap-2 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isExporting === 'super' ? 'Empacotando Tudo...' : 'Baixar Todas as Builds (.zip)'}</span>
                  </button>
                </div>
              </div>

              {(portability.externalUrls.length > 0 || portability.localAssetsToBundle.length > 0) && (
                <div className="bg-amber-950/25 border border-amber-700/40 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Auditoria de Portabilidade: </span>
                      {portability.externalUrls.length > 0 && (
                        <span>
                          {portability.externalUrls.length} URL(s) externa(s) exigirão acesso à internet do jogador.{' '}
                        </span>
                      )}
                      {portability.localAssetsToBundle.length > 0 && (
                        <span>
                          {portability.localAssetsToBundle.length} mídia(s) local(is) serão empacotadas nos ZIPs ou convertidas inline ao baixar o HTML único.
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('VALIDATION')}
                    className="text-[11px] font-semibold text-amber-300 hover:underline shrink-0"
                  >
                    Ver detalhes
                  </button>
                </div>
              )}

              {/* Build Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. PC Local Installer */}
                <div className="bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition-all group">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                        <Monitor className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        Windows / Mac / Linux
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                        Instalador & Executável PC Local
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Pacote para jogar direto no computador sem internet. Inclui inicializador Windows (<code className="text-slate-300">.bat</code>), Mac/Linux (<code className="text-slate-300">.sh</code>) e script que cria o atalho no Desktop do jogador.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">100% Offline</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Atalho na Área de Trabalho</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Scaffold Electron</span>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <button
                      disabled={isExporting !== null}
                      onClick={() => handleExport('local')}
                      className="w-full py-2.5 px-3 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isExporting === 'local' ? 'Gerando...' : 'Baixar Instalador PC (.zip)'}</span>
                    </button>
                  </div>
                </div>

                {/* 2. Indie Web Stores (Itch.io & Click Jogos) */}
                <div className="bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition-all group">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                        <Globe className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        Itch.io / Click Jogos / Web
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                        Lojas de Jogos Indie (Itch.io & Click Jogos)
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Fechado estritamente nos padrões de portais web: raiz com <code className="text-slate-300">index.html</code>, manifesto <code className="text-slate-300">itch.json</code> (1280x720, tela cheia) e desbloqueio sonoro de iframes.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">itch.json configurado</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Fullscreen API</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Iframe Safe Audio</span>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <button
                      disabled={isExporting !== null}
                      onClick={() => handleExport('itch')}
                      className="w-full py-2.5 px-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isExporting === 'itch' ? 'Gerando...' : 'Baixar Pacote Itch.io (.zip)'}</span>
                    </button>
                  </div>
                </div>

                {/* 3. YouTube Games (YouTube Playables) */}
                <div className="bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition-all group">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
                        <Youtube className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        YouTube Playables
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                        YouTube Games (YouTube Playables)
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Certificado com o SDK oficial do YouTube Playables (<code className="text-slate-300">ytgame.sdk</code>): ciclo de vida <code className="text-slate-300">firstFrameReady()</code>, <code className="text-slate-300">gameReady()</code> e sincronização de mudo.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">ytgame.sdk Hooks</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Pausa/Retomada Sync</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Mobile & TV Friendly</span>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <button
                      disabled={isExporting !== null}
                      onClick={() => handleExport('youtube')}
                      className="w-full py-2.5 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isExporting === 'youtube' ? 'Gerando...' : 'Baixar Pacote YouTube (.zip)'}</span>
                    </button>
                  </div>
                </div>

                {/* 4. Steam & Desktop Indie (Steamworks / Electron) */}
                <div className="bg-slate-950/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between transition-all group">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                        <Gamepad2 className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        Steamworks / Electron
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                        Steam & Desktop Indie (Scaffold)
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Projeto pronto para compilar em binários nativos (<code className="text-slate-300">.exe</code>, <code className="text-slate-300">.dmg</code>, <code className="text-slate-300">.AppImage</code>) via electron-builder com guia do Steamworks.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5 text-[10px] text-slate-400">
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">npm run build:win</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Steam Cloud Ready</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">Checklist Steamworks</span>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                    <button
                      disabled={isExporting !== null}
                      onClick={() => handleExport('steam')}
                      className="w-full py-2.5 px-3 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isExporting === 'steam' ? 'Gerando...' : 'Baixar Scaffold Steam (.zip)'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Single File HTML Runner */}
              <div className="bg-slate-950/40 border border-slate-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400">
                    <FileCode className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-white">Arquivo Único Standalone (.html)</h5>
                    <p className="text-[11px] text-slate-400">
                      1 arquivo autocontido com duplo-clique. Perfeito para testes rápidos, Discord ou envio a amigos.
                    </p>
                  </div>
                </div>

                <button
                  disabled={isExporting !== null}
                  onClick={() => handleExport('html')}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Baixar Arquivo HTML</span>
                </button>
              </div>
            </>
          )}

          {activeTab === 'VALIDATION' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Relatório de Integridade Pré-Exportação</span>
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      validation.valid
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {validation.valid ? 'PROJETO ÍNTEGRO & SEGURO' : 'AVISOS DETECTADOS'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <div className="text-lg font-bold font-mono text-amber-400">{project.scenes.length}</div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Cenas</div>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <div className="text-lg font-bold font-mono text-sky-400">{project.variables.length}</div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Atributos</div>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <div className="text-lg font-bold font-mono text-emerald-400">{project.endings.length}</div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Finais</div>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <div className="text-lg font-bold font-mono text-purple-400">
                      {project.scenes.reduce((acc, s) => acc + (s.dialogues?.length || 0), 0)}
                    </div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Linhas de Diálogo</div>
                  </div>
                </div>
              </div>

              {strictValidation.issues.length > 0 && (
                <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Validador Determinístico ({strictValidation.summary.errors} erro(s), {strictValidation.summary.warnings} alerta(s))
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      Schema v{strictValidation.schemaVersion}
                    </span>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto text-[11px]">
                    {strictValidation.issues.slice(0, 12).map((iss) => (
                      <div
                        key={iss.id}
                        className={
                          iss.severity === 'error'
                            ? 'text-rose-300'
                            : iss.severity === 'warning'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }
                      >
                        [{iss.severity.toUpperCase()}] {iss.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {portability.issues.length > 0 && (
                <div className="p-4 bg-slate-950/80 border border-amber-800/40 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-300">
                      Portabilidade de Mídias & Offline ({portability.issues.length} item(ns))
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {portability.externalUrls.length} externa(s) · {portability.localAssetsToBundle.length} local(is)
                    </span>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
                    {portability.issues.slice(0, 12).map((iss, pIdx) => (
                      <div key={pIdx} className="text-amber-200/90">
                        [{iss.kind}] {iss.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings / Fallbacks list */}
              {validation.fallbacksApplied.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-300">
                    Fallbacks Inteligentes Aplicados Automaticamente ({validation.fallbacksApplied.length}):
                  </h4>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {validation.fallbacksApplied.map((fb, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-xs flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-white">{fb.item} ({fb.field})</div>
                          <div className="text-[11px] text-slate-400">{fb.reason}</div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 bg-amber-400/10 text-amber-300 rounded font-mono">
                          {fb.appliedFallback}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                strictValidation.summary.errors === 0 && (
                  <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Todos os links, cenas, personagens e sons estão 100% validados sem necessidade de reparo.</span>
                  </div>
                )
              )}
            </div>
          )}

          {activeTab === 'GUIDES' && (
            <div className="space-y-4 text-xs text-slate-300">
              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2 text-rose-400">
                  <Globe className="w-4 h-4" />
                  <span>Itch.io & Portais Web Indie</span>
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-400">
                  <li>Envie o arquivo ZIP gerado diretamente na página de novo projeto do Itch.io.</li>
                  <li>Marque a opção <b>&quot;This file will be played in the browser&quot;</b>.</li>
                  <li>Defina as dimensões da janela para <b>1280 x 720</b> px com botão de tela cheia ativo.</li>
                  <li>O arquivo <code className="text-slate-200">index.html</code> já está posicionado na raiz conforme as exigências do portal.</li>
                </ul>
              </div>

              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2 text-red-500">
                  <Youtube className="w-4 h-4" />
                  <span>YouTube Games (YouTube Playables)</span>
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-400">
                  <li>O pacote inclui integração automática com a biblioteca <code className="text-slate-200">ytgame.sdk</code>.</li>
                  <li>Dispara <code className="text-slate-200">firstFrameReady()</code> e <code className="text-slate-200">gameReady()</code> no ciclo de vida correto.</li>
                  <li>Responde imediatamente a eventos de mudo e minimização do YouTube em dispositivos móveis e navegadores de TV.</li>
                </ul>
              </div>

              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2 text-emerald-400">
                  <Gamepad2 className="w-4 h-4" />
                  <span>Steam & Compilação Executável (.exe)</span>
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-400">
                  <li>Extraia o arquivo do Scaffold Steam em uma pasta no seu computador.</li>
                  <li>Abra o terminal e execute <code className="text-slate-200">npm install</code> seguido de <code className="text-slate-200">npm run build:win</code>.</li>
                  <li>O executável portátil ou instalador final será gerado na pasta <code className="text-slate-200">steam_dist/</code> pronto para o SteamPipe!</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
            <span>Motor de Exportação VN Studio v2.0 · Certificado Multiplataforma</span>
          </div>

          <button
            onClick={() => {
              audioEngine.playSfx('click');
              onClose();
            }}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
