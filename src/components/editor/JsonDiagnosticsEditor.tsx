/**
 * VN Studio - Offline Story SDK, Strict Project Validator, Route Simulator,
 * Modular Import/Export, Reusable Templates & JSON Diagnostics Hub
 */

import React, { useMemo, useState } from 'react';
import {
  EditorLocateTarget,
  VNProject,
  VNValidationReport,
} from '../../types/vn';
import {
  validateAndRepairVNProject,
  computeProjectRepairDiff,
  ProjectRepairDiffItem,
} from '../../utils/fallbackRegistry';
import { exportProjectToJson } from '../../utils/storage';
import { downloadStorySdkZip } from '../../utils/storySdk';
import { migrateVNProject } from '../../utils/schemaMigration';
import {
  StrictValidationReport,
  validateProjectStrict,
  ValidatorSeverity,
} from '../../utils/projectValidator';
import { getAssetLibrary } from '../../utils/assetLibraryStorage';
import { sanitizeProjectSlug, triggerTextDownload } from '../../utils/gameExporter';
import { RouteSimulatorPanel } from './RouteSimulatorPanel';
import { ModularIoPanel } from './ModularIoPanel';
import { TemplatesPanel } from './TemplatesPanel';
import {
  FileCode,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Copy,
  Check,
  Download,
  Upload,
  RefreshCw,
  GitBranch,
  Package,
  MapPin,
  Info,
  XCircle,
  GitMerge,
  Sparkles,
  FileJson,
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';

interface JsonDiagnosticsEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
  onLocateElement?: (target: EditorLocateTarget) => void;
}

type HubSection = 'VALIDATOR_JSON' | 'SIMULATOR' | 'MODULAR_IO' | 'TEMPLATES';

export const JsonDiagnosticsEditor: React.FC<JsonDiagnosticsEditorProps> = ({
  project,
  onChange,
  onLocateElement,
}) => {
  const [activeSection, setActiveSection] = useState<HubSection>('VALIDATOR_JSON');
  const [severityFilter, setSeverityFilter] = useState<'all' | ValidatorSeverity>('all');
  const [isExportingSdk, setIsExportingSdk] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [importStrictReport, setImportStrictReport] = useState<StrictValidationReport | null>(null);
  const [importRepairReport, setImportRepairReport] = useState<VNValidationReport | null>(null);
  const [importRepairDiff, setImportRepairDiff] = useState<ProjectRepairDiffItem[]>([]);
  const [importMigratedObj, setImportMigratedObj] = useState<VNProject | null>(null);
  const [repairChoiceTargetsOptIn, setRepairChoiceTargetsOptIn] = useState(false);
  const [preserveActiveProjectId, setPreserveActiveProjectId] = useState(true);
  const [hubError, setHubError] = useState<string | null>(null);
  const [hubSuccess, setHubSuccess] = useState<string | null>(null);

  const assetLibrary = useMemo(() => getAssetLibrary(), []);

  // Deterministic non-mutating validation of the active project
  const strictReport = useMemo(
    () => validateProjectStrict(project, { assetLibrary }),
    [project, assetLibrary]
  );

  const filteredIssues = useMemo(() => {
    if (severityFilter === 'all') return strictReport.issues;
    return strictReport.issues.filter((i) => i.severity === severityFilter);
  }, [strictReport, severityFilter]);

  const handleDownloadStorySdk = async () => {
    try {
      setHubError(null);
      setIsExportingSdk(true);
      audioEngine.playSfx('choice');
      await downloadStorySdkZip(project);
      audioEngine.playSfx('chime');
    } catch (err) {
      console.error('Erro ao gerar Story SDK:', err);
      setHubError(
        `Não foi possível gerar o pacote Story SDK: ${err instanceof Error ? err.message : 'erro desconhecido'}.`
      );
    } finally {
      setIsExportingSdk(false);
    }
  };

  const handleExportValidationReport = () => {
    const slug = sanitizeProjectSlug(project.title);
    triggerTextDownload(
      JSON.stringify(strictReport, null, 2),
      `${slug}_validacao_relatorio.json`
    );
    audioEngine.playSfx('chime');
  };

  const handleCopyCurrentJson = async () => {
    try {
      setHubError(null);
      await navigator.clipboard.writeText(JSON.stringify(project, null, 2));
      setCopiedJson(true);
      audioEngine.playSfx('click');
      setTimeout(() => setCopiedJson(false), 2500);
    } catch {
      setHubError('Falha ao copiar JSON para a área de transferência.');
    }
  };

  // Validate pasted or uploaded JSON WITHOUT silently altering narrative logic
  const analyzeIncomingJson = (text: string, allowTargetRepair = repairChoiceTargetsOptIn) => {
    if (!text.trim()) return;
    try {
      setHubError(null);
      const parsed = JSON.parse(text);
      const migrated = migrateVNProject(parsed);
      const strict = validateProjectStrict(migrated.project, { assetLibrary });
      const repaired = validateAndRepairVNProject(migrated.project, {
        repairBrokenChoiceTargets: allowTargetRepair,
      });
      const diffs = computeProjectRepairDiff(parsed, repaired.fixedProject);

      setImportStrictReport(strict);
      setImportRepairReport(repaired);
      setImportRepairDiff(diffs);
      setImportMigratedObj(strict.valid ? (migrated.project as unknown as VNProject) : null);

      if (strict.valid) {
        audioEngine.playSfx('chime');
      } else {
        audioEngine.playSfx('warning');
      }
    } catch (err) {
      setImportStrictReport({
        valid: false,
        engineVersion: strictReport.engineVersion,
        schemaVersion: strictReport.schemaVersion,
        detectedSchemaVersion: 0,
        migrationsNeeded: [],
        generatedAt: new Date().toISOString(),
        summary: { errors: 1, warnings: 0, info: 0, totalIssues: 1 },
        metrics: {
          totalScenes: 0,
          reachableScenes: 0,
          totalDialogues: 0,
          totalChoices: 0,
          totalHotspots: 0,
          totalVariables: 0,
          totalItems: 0,
          totalEndings: 0,
          trapLoops: 0,
          exitableCycles: 0,
        },
        issues: [
          {
            id: 'json_syntax_err',
            severity: 'error',
            code: 'JSON_SYNTAX_ERROR',
            category: 'schema',
            message: `Erro de sintaxe JSON: ${(err as Error).message}`,
          },
        ],
      });
      setImportRepairReport(null);
      setImportRepairDiff([]);
      setImportMigratedObj(null);
      audioEngine.playSfx('warning');
    }
  };

  const applyUpdatedProjectJson = (candidate: VNProject) => {
    const nextProject: VNProject = preserveActiveProjectId
      ? {
          ...candidate,
          id: project.id,
          createdAt: project.createdAt,
          updatedAt: Date.now(),
        }
      : {
          ...candidate,
          updatedAt: Date.now(),
        };
    onChange(nextProject);
    setPasteJsonText('');
    setImportStrictReport(null);
    setImportRepairReport(null);
    setImportRepairDiff([]);
    setImportMigratedObj(null);
    setHubSuccess(
      preserveActiveProjectId
        ? `JSON de "${nextProject.title}" atualizado neste projeto (ID ${nextProject.id} preservado).`
        : `Projeto "${nextProject.title}" atualizado a partir do JSON importado.`
    );
    audioEngine.playSfx('chime');
  };

  const handleConfirmStrictImport = () => {
    if (!importMigratedObj) return;
    applyUpdatedProjectJson(importMigratedObj);
  };

  const handleConfirmWithSafeFallback = () => {
    if (!importRepairReport?.fixedProject) return;
    applyUpdatedProjectJson(importRepairReport.fixedProject);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '');
      setPasteJsonText(content);
      analyzeIncomingJson(content);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Offline Story SDK & File-Based Automation */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950/20 to-slate-900 border border-amber-500/30 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-amber-300 bg-amber-950/50 border border-amber-800/60 mb-2">
            <Package className="w-3.5 h-3.5 text-amber-400" />
            <span>Story SDK Oficial · Automação 100% Offline via Arquivos</span>
          </div>
          <h3 className="text-lg font-semibold text-white">
            SDK do Formato Nativo, Validador Estrito & Simulador Headless
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl mt-1 leading-relaxed">
            Exporte o pacote <code className="text-amber-300">Story SDK (.zip)</code> contendo{' '}
            <code className="text-slate-200">project.schema.json</code>,{' '}
            <code className="text-slate-200">capabilities.json</code>,{' '}
            <code className="text-slate-200">project.template.json</code>, guias Markdown e exemplos válidos para criar ou automatizar projetos externamente sem depender de APIs.
          </p>
        </div>

        <button
          onClick={handleDownloadStorySdk}
          disabled={isExportingSdk}
          className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all shadow-md hover:shadow-lg flex items-center gap-2 shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{isExportingSdk ? 'Gerando SDK...' : 'Exportar Story SDK (.zip)'}</span>
        </button>
      </div>

      {hubSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-700/60 text-emerald-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{hubSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setHubSuccess(null)}
            className="text-emerald-300 hover:text-white underline text-[11px]"
          >
            Fechar
          </button>
        </div>
      )}

      {hubError && (
        <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{hubError}</span>
          </div>
          <button
            type="button"
            onClick={() => setHubError(null)}
            className="text-rose-300 hover:text-white underline text-[11px]"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Hub Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl">
        <button
          onClick={() => {
            setActiveSection('VALIDATOR_JSON');
            audioEngine.playSfx('click');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
            activeSection === 'VALIDATOR_JSON'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Validador & JSON</span>
          {strictReport.summary.errors > 0 && (
            <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[10px] font-bold">
              {strictReport.summary.errors}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveSection('SIMULATOR');
            audioEngine.playSfx('click');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
            activeSection === 'SIMULATOR'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Simulador de Rotas</span>
        </button>

        <button
          onClick={() => {
            setActiveSection('MODULAR_IO');
            audioEngine.playSfx('click');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
            activeSection === 'MODULAR_IO'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <GitMerge className="w-3.5 h-3.5" />
          <span>Importação & Exportação Modular</span>
        </button>

        <button
          onClick={() => {
            setActiveSection('TEMPLATES');
            audioEngine.playSfx('click');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 ${
            activeSection === 'TEMPLATES'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Templates Reutilizáveis</span>
        </button>
      </div>

      {/* SECTION 1: STRICT VALIDATOR & JSON IMPORT/EXPORT */}
      {activeSection === 'VALIDATOR_JSON' && (
        <div className="space-y-6">
          {/* Deterministic Strict Validator */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-800">
              <div>
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>Validador Determinístico do Projeto (Sem Mutação Silenciosa)</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verifica schema v{strictReport.schemaVersion}, IDs duplicados, referências inválidas, loops sem saída, condições contraditórias, finais inalcançáveis e assets pendentes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-xl border text-xs font-bold font-mono ${
                    strictReport.summary.errors === 0
                      ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                      : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
                  }`}
                >
                  {strictReport.summary.errors} Erro(s) · {strictReport.summary.warnings} Alerta(s) · {strictReport.summary.info} Info
                </span>

                <button
                  onClick={handleExportValidationReport}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5"
                >
                  <FileJson className="w-3.5 h-3.5 text-amber-400" />
                  <span>Exportar Relatório (.json)</span>
                </button>
              </div>
            </div>

            {/* Filter Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs">
                {(
                  [
                    { key: 'all', label: `Todos (${strictReport.summary.totalIssues})` },
                    { key: 'error', label: `Erros (${strictReport.summary.errors})` },
                    { key: 'warning', label: `Alertas (${strictReport.summary.warnings})` },
                    { key: 'info', label: `Info (${strictReport.summary.info})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setSeverityFilter(f.key)}
                    className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                      severityFilter === f.key
                        ? 'bg-slate-800 text-amber-300 border border-amber-400/40'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="text-[11px] font-mono text-slate-400">
                {strictReport.metrics.reachableScenes}/{strictReport.metrics.totalScenes} cenas alcançáveis · {strictReport.metrics.trapLoops} loop(s) sem saída
              </div>
            </div>

            {/* Issues List */}
            {filteredIssues.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-700/40 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Nenhuma ocorrência encontrada para o filtro selecionado.</span>
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      issue.severity === 'error'
                        ? 'bg-rose-950/25 border-rose-800/50 text-rose-200'
                        : issue.severity === 'warning'
                        ? 'bg-amber-950/25 border-amber-800/50 text-amber-200'
                        : 'bg-sky-950/25 border-sky-800/50 text-sky-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {issue.severity === 'error' ? (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : issue.severity === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Info className="w-4 h-4 text-sky-400 shrink-0" />
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 font-mono text-[10px]">
                          {issue.code}
                        </span>
                        <span className="font-semibold text-white">{issue.message}</span>
                      </div>
                      {issue.suggestion && (
                        <div className="text-[11px] text-slate-300/80 pl-6">
                          Sugestão: {issue.suggestion}
                        </div>
                      )}
                    </div>

                    {issue.target && onLocateElement && (
                      <button
                        type="button"
                        onClick={() => onLocateElement(issue.target!)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Localizar no Editor</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Grid: Manual/External JSON Import & Active JSON Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: JSON Import / Paste Tool */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-amber-400" />
                  <span>Validar e Importar JSON de Projeto</span>
                </h4>
                <label className="cursor-pointer text-xs font-medium text-amber-400 hover:underline flex items-center gap-1">
                  <span>Carregar Arquivo .json</span>
                  <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>

              <p className="text-xs text-slate-400">
                Projetos manuais ou gerados externamente via Story SDK passam pelo validador determinístico antes da importação. Erros de lógica narrativa são apontados explicitamente sem alteração silenciosa.
              </p>

              <textarea
                rows={9}
                value={pasteJsonText}
                onChange={(e) => setPasteJsonText(e.target.value)}
                placeholder="Cole aqui o JSON do projeto compatível com project.schema.json..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-400 leading-relaxed"
              />

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={preserveActiveProjectId}
                    onChange={(e) => setPreserveActiveProjectId(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>
                    Manter o ID atual (<code className="text-amber-300">{project.id}</code>) para atualizar este projeto sem criar duplicata
                  </span>
                </label>

                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={repairChoiceTargetsOptIn}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRepairChoiceTargetsOptIn(checked);
                      if (pasteJsonText.trim() && importStrictReport) {
                        analyzeIncomingJson(pasteJsonText, checked);
                      }
                    }}
                    className="accent-amber-400"
                  />
                  <span>
                    Permitir redirecionamento de destinos inválidos (se desmarcado, preserva destinos quebrados como erro explícito)
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  onClick={() => analyzeIncomingJson(pasteJsonText)}
                  disabled={!pasteJsonText.trim()}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold text-xs rounded-xl transition-colors border border-slate-700 flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Validar JSON</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {importStrictReport?.valid && importMigratedObj && (
                    <button
                      onClick={handleConfirmStrictImport}
                      className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-colors shadow-md flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Substituir JSON Neste Projeto</span>
                    </button>
                  )}

                  {importStrictReport && !importStrictReport.valid && importRepairReport?.fixedProject && (
                    <button
                      onClick={handleConfirmWithSafeFallback}
                      className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-colors shadow-md flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Aplicar Reparos e Atualizar ({importRepairDiff.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {importStrictReport && (
                <div className="mt-3 p-4 rounded-xl border bg-slate-950/80 border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {importStrictReport.valid ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-400" />
                      )}
                      <span className="text-xs font-semibold text-white">
                        {importStrictReport.valid
                          ? 'Schema & Lógica Validados Sem Erros!'
                          : `${importStrictReport.summary.errors} erro(s) bloqueante(s) encontrado(s)`}
                      </span>
                    </div>
                    {importStrictReport.migrationsNeeded.length > 0 && (
                      <span className="text-[10px] font-mono text-sky-300">
                        Migração v{importStrictReport.detectedSchemaVersion}&rarr;v{importStrictReport.schemaVersion}
                      </span>
                    )}
                  </div>

                  {importStrictReport.issues.length > 0 && (
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-1 text-[11px]">
                      {importStrictReport.issues.map((iss) => (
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
                  )}

                  {importRepairDiff.length > 0 && (
                    <div className="pt-2 border-t border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-semibold text-amber-300">
                        Diferenças que serão aplicadas pelo reparo estrutural ({importRepairDiff.length}):
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1 text-[11px] font-mono">
                        {importRepairDiff.map((diff, idx) => (
                          <div key={idx} className="p-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                            [{diff.kind}] <span className="text-amber-300">{diff.path}</span> — {diff.description}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Current Project Live JSON */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-amber-400" />
                  <span>JSON Nativo do Projeto Ativo</span>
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

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 bg-slate-950/60 rounded-xl border border-slate-800">
                  <div className="text-base font-bold text-amber-400 font-mono">v{project.schemaVersion || 2}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Schema</div>
                </div>
                <div className="p-2.5 bg-slate-950/60 rounded-xl border border-slate-800">
                  <div className="text-base font-bold text-white font-mono">{project.scenes.length}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Cenas</div>
                </div>
                <div className="p-2.5 bg-slate-950/60 rounded-xl border border-slate-800">
                  <div className="text-base font-bold text-sky-400 font-mono">{project.variables.length}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Variáveis</div>
                </div>
                <div className="p-2.5 bg-slate-950/60 rounded-xl border border-slate-800">
                  <div className="text-base font-bold text-purple-400 font-mono">{project.endings.length}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Finais</div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  JSON Serializado (100% compatível com project.schema.json)
                </label>
                <pre className="max-h-72 overflow-y-auto p-3.5 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-400 selection:bg-amber-400 selection:text-black">
                  {JSON.stringify(project, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: HEADLESS ROUTE SIMULATOR */}
      {activeSection === 'SIMULATOR' && (
        <RouteSimulatorPanel project={project} onLocateElement={onLocateElement} />
      )}

      {/* SECTION 3: MODULAR IMPORT & EXPORT */}
      {activeSection === 'MODULAR_IO' && (
        <ModularIoPanel project={project} onChange={onChange} />
      )}

      {/* SECTION 4: REUSABLE TEMPLATES */}
      {activeSection === 'TEMPLATES' && (
        <TemplatesPanel project={project} onChange={onChange} />
      )}
    </div>
  );
};
