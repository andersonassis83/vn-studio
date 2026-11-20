/**
 * VN Studio - JSON Center, AI Prompt Assistant & Intelligent Fallback Inspector
 */

import React, { useState } from 'react';
import { VNProject, VNValidationReport } from '../../types/vn';
import {
  validateAndRepairVNProject,
  getExternalAIPromptTemplate,
} from '../../utils/fallbackRegistry';
import { exportProjectToJson, importProjectFromJson } from '../../utils/storage';
import { analyzeStoryGraph } from '../../utils/storyAnalyzer';
import {
  FileCode,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Copy,
  Check,
  Download,
  Upload,
  Bot,
  RefreshCw,
  GitBranch,
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';

interface JsonDiagnosticsEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

export const JsonDiagnosticsEditor: React.FC<JsonDiagnosticsEditorProps> = ({
  project,
  onChange,
}) => {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [importReport, setImportReport] = useState<VNValidationReport | null>(null);

  // Run live validation & deterministic story graph QA
  const currentReport = validateAndRepairVNProject(project);
  const qaReport = React.useMemo(() => analyzeStoryGraph(project), [project]);

  // Copy AI prompt to clipboard
  const handleCopyAIPrompt = async () => {
    try {
      await navigator.clipboard.writeText(getExternalAIPromptTemplate());
      setCopiedPrompt(true);
      audioEngine.playSfx('choice');
      setTimeout(() => setCopiedPrompt(false), 3000);
    } catch {
      alert('Não foi possível copiar automaticamente para a área de transferência.');
    }
  };

  // Copy current project JSON
  const handleCopyCurrentJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(project, null, 2));
      setCopiedJson(true);
      audioEngine.playSfx('click');
      setTimeout(() => setCopiedJson(false), 2500);
    } catch {
      alert('Falha ao copiar JSON.');
    }
  };

  // Handle Paste / Import
  const handleValidateAndApplyPastedJson = () => {
    if (!pasteJsonText.trim()) return;

    try {
      const parsed = JSON.parse(pasteJsonText);
      const report = validateAndRepairVNProject(parsed);
      setImportReport(report);

      if (report.valid || report.fixedProject) {
        audioEngine.playSfx('chime');
      } else {
        audioEngine.playSfx('warning');
      }
    } catch (err) {
      setImportReport({
        valid: false,
        errors: [`Erro de Sintaxe JSON: ${(err as Error).message}`],
        warnings: [],
        fallbacksApplied: [],
        fixedProject: null as unknown as VNProject,
      });
      audioEngine.playSfx('warning');
    }
  };

  const handleConfirmImport = () => {
    if (!importReport?.fixedProject) return;
    onChange(importReport.fixedProject);
    setPasteJsonText('');
    setImportReport(null);
    audioEngine.playSfx('chime');
    alert('História importada e validada com sucesso! Todos os fallbacks de segurança foram garantidos.');
  };

  // Handle File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setPasteJsonText(content);
      const result = importProjectFromJson(content);
      if (result.fixedProject) {
        setImportReport(result as VNValidationReport);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8">
      {/* Top Banner: External AI Bridge */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950/20 to-slate-900 border border-amber-500/30 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-amber-300 bg-amber-950/50 border border-amber-800/60 mb-2">
            <Bot className="w-3.5 h-3.5 text-amber-400" />
            <span>Criador Assistido por IA Externa (ChatGPT, Claude, Gemini)</span>
          </div>
          <h3 className="text-lg font-semibold text-white">
            Gere Histórias e Roteiros com Inteligência Artificial
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl mt-1 leading-relaxed">
            Você pode pedir para uma IA externa escrever um roteiro completo em formato JSON com
            bifurcações, atributos e múltiplos finais. O VN Studio valida a estrutura, repara links quebrados
            e injeta fallbacks automáticos para garantir que o jogo nunca trave!
          </p>
        </div>

        <button
          onClick={handleCopyAIPrompt}
          className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition-all shadow-md hover:shadow-lg flex items-center gap-2 shrink-0"
        >
          {copiedPrompt ? <Check className="w-4 h-4 text-emerald-950" /> : <Copy className="w-4 h-4" />}
          <span>{copiedPrompt ? 'Prompt Mestre Copiado!' : 'Copiar Prompt para IA Externa'}</span>
        </button>
      </div>

      {/* Deterministic Story Graph QA & Reachability Simulator */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-amber-400" />
              <span>Auditoria & Simulador Narrativo (QA Automático)</span>
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Analisa alcançabilidade de cenas a partir do início, becos sem saída, travamentos de inventário e limites de variáveis para cada final.
            </p>
          </div>
          <div
            className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold font-mono ${
              qaReport.healthScore >= 90
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : qaReport.healthScore >= 60
                ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
            }`}
          >
            Saúde: {qaReport.healthScore}% · {qaReport.reachableSceneIds.size}/{qaReport.totalScenes} cenas alcançáveis
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Column 1: Structural Flow Alerts */}
          <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
            <div className="font-semibold text-slate-200">Integridade de Fluxo</div>
            {qaReport.brokenLinks.length === 0 &&
            qaReport.orphanScenes.length === 0 &&
            qaReport.deadEndScenes.length === 0 &&
            qaReport.itemSoftLocks.length === 0 ? (
              <div className="text-emerald-400 flex items-center gap-1.5 text-[11px]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Nenhum erro estrutural ou soft-lock detectado.</span>
              </div>
            ) : (
              <div className="space-y-1.5 text-[11px]">
                {qaReport.brokenLinks.map((b, i) => (
                  <div key={`b_${i}`} className="text-rose-300">
                    • Link quebrado em "{b.sourceSceneTitle}" &rarr; #{b.missingTargetId}
                  </div>
                ))}
                {qaReport.orphanScenes.map((o) => (
                  <div key={`o_${o.id}`} className="text-amber-300">
                    • Cena órfã (sem caminho de entrada): {o.title}
                  </div>
                ))}
                {qaReport.deadEndScenes.map((d) => (
                  <div key={`d_${d.id}`} className="text-amber-200">
                    • Cena sem continuação nem Final: {d.title}
                  </div>
                ))}
                {qaReport.itemSoftLocks.map((l, i) => (
                  <div key={`i_${i}`} className="text-orange-300">
                    • Item "{l.itemId}" exigido em {l.usedInSceneTitle}, mas nunca obtido.
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Simulated Variable Reach Bounds */}
          <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
            <div className="font-semibold text-slate-200">Alcance Matemático das Variáveis</div>
            {qaReport.variableBounds.length === 0 ? (
              <div className="text-[11px] text-slate-500">Nenhuma variável declarada.</div>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {qaReport.variableBounds.map((vb) => (
                  <div
                    key={vb.key}
                    className="flex items-center justify-between text-[11px] bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-800"
                  >
                    <span className="text-slate-300 truncate">{vb.name}</span>
                    <span className="font-mono text-amber-300 shrink-0">
                      [{vb.minPossible} .. {vb.maxPossible}]
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Column 3: Ending Reachability */}
          <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl space-y-2">
            <div className="font-semibold text-slate-200">Verificação dos Finais ({qaReport.endingReachability.length})</div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {qaReport.endingReachability.map((er) => (
                <div
                  key={er.endingId}
                  className="p-2 rounded-lg bg-slate-900/70 border border-slate-800 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200 truncate">{er.endingTitle}</span>
                    {er.unmetDetails.length === 0 ? (
                      <span className="text-emerald-400 font-semibold shrink-0">Alcançável</span>
                    ) : (
                      <span className="text-amber-400 font-semibold shrink-0">Atenção</span>
                    )}
                  </div>
                  {er.unmetDetails.map((msg, idx) => (
                    <div key={idx} className="text-[10px] text-amber-300/90 mt-0.5">
                      {msg}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Fallback Inspector & JSON Importer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: JSON Import / Paste Tool (6 Cols) */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-amber-400" />
              <span>Inserir ou Importar JSON de História</span>
            </h4>
            <label className="cursor-pointer text-xs font-medium text-amber-400 hover:underline flex items-center gap-1">
              <span>Carregar Arquivo .json</span>
              <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <p className="text-xs text-slate-400">
            Cole abaixo o JSON gerado pela IA ou importe seu arquivo. O validador corrigirá automaticamente
            mídias ausentes, conexões quebradas ou campos faltando.
          </p>

          <textarea
            rows={10}
            value={pasteJsonText}
            onChange={(e) => setPasteJsonText(e.target.value)}
            placeholder="Cole aqui o JSON gerado por IA ou exportado previamente..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-400 leading-relaxed"
          />

          <div className="flex items-center justify-between pt-2">
            <button
              onClick={handleValidateAndApplyPastedJson}
              disabled={!pasteJsonText.trim()}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold text-xs rounded-xl transition-colors border border-slate-700 flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Validar e Analisar Integridade</span>
            </button>

            {importReport && importReport.fixedProject && (
              <button
                onClick={handleConfirmImport}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-colors shadow-md flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Aplicar ao Projeto Ativo</span>
              </button>
            )}
          </div>

          {/* Import Diagnostic Report Box */}
          {importReport && (
            <div className="mt-4 p-4 rounded-xl border bg-slate-950/80 border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                {importReport.valid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                )}
                <span className="text-xs font-semibold text-white">
                  {importReport.valid
                    ? 'Estrutura Validada com Sucesso!'
                    : 'Atenção na Validação de Integridade'}
                </span>
              </div>

              {importReport.errors.length > 0 && (
                <div className="text-xs text-rose-300 space-y-1">
                  {importReport.errors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              {importReport.fallbacksApplied.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Fallbacks Injetados para Prevenir Falhas ({importReport.fallbacksApplied.length}):</span>
                  </span>
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                    {importReport.fallbacksApplied.map((fb, i) => (
                      <div key={i} className="text-[11px] text-slate-400 bg-slate-900/60 p-2 rounded-lg border border-slate-800">
                        <strong className="text-slate-200">{fb.item}:</strong> {fb.reason} &rarr;{' '}
                        <span className="text-amber-300">{fb.appliedFallback}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Current Project Live JSON & Fallback Status (6 Cols) */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileCode className="w-4 h-4 text-amber-400" />
              <span>Diagnóstico do Projeto Ativo</span>
            </h4>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyCurrentJson}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                title="Copiar JSON"
              >
                {copiedJson ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                onClick={() => exportProjectToJson(project)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar .json</span>
              </button>
            </div>
          </div>

          {/* Status summary */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <div className="text-lg font-bold text-amber-400 font-mono">{project.scenes.length}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Cenas</div>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <div className="text-lg font-bold text-sky-400 font-mono">{project.variables.length}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Variáveis</div>
            </div>
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <div className="text-lg font-bold text-purple-400 font-mono">{project.endings.length}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Finais</div>
            </div>
          </div>

          {/* Active Fallback Guard */}
          <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800 text-xs space-y-2">
            <div className="flex items-center gap-2 font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Garantia de Integridade Offline Ativa</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              O projeto conta com sintetizador Web Audio para execução 100% desconectada da internet
              e biblioteca de texturas/avatares pronta para contingência.
            </p>
          </div>

          {/* Readonly JSON Preview */}
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              JSON Serializado do Jogo (Pronto para Distribuição)
            </label>
            <pre className="max-h-60 overflow-y-auto p-3.5 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-400 selection:bg-amber-400 selection:text-black">
              {JSON.stringify(project, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
