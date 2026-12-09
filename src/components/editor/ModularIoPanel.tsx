/**
 * VN Studio - Modular Import & Export Panel
 * Allows separate export and selective diff-previewed partial import
 * for Scenes, Characters, Choices, Variables, Inventory/Recipes, Assets, and Endings.
 */

import React, { useMemo, useState } from 'react';
import { VNProject } from '../../types/vn';
import {
  applyModularImport,
  buildModularExportPackage,
  ConflictResolutionStrategy,
  ModularCategory,
  ModularImportPreview,
  previewModularImport,
  validateModularSelectionDependencies,
} from '../../utils/modularIo';
import { sanitizeProjectSlug, triggerTextDownload } from '../../utils/gameExporter';
import { audioEngine } from '../../utils/audioEngine';
import {
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Check,
  GitMerge,
} from 'lucide-react';

interface ModularIoPanelProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

const MODULE_OPTIONS: Array<{
  key: ModularCategory;
  label: string;
  description: string;
}> = [
  { key: 'scenes', label: 'Cenas & Diálogos', description: 'Exporta ou mescla cenas inteiras com falas, palco e hotspots.' },
  { key: 'characters', label: 'Personagens & Expressões', description: 'Sprites por emoção e aparições em cena.' },
  { key: 'choices', label: 'Escolhas & Ramificações', description: 'Opções de decisão, travas e nextSceneId por cena.' },
  { key: 'variables', label: 'Variáveis & Condições', description: 'Atributos numéricos e regras de desbloqueio.' },
  { key: 'inventory', label: 'Inventário & Receitas', description: 'Itens colecionáveis e receitas de fusão.' },
  { key: 'assets', label: 'Banco de Assets', description: 'Biblioteca completa de personagens, cenários, efeitos e áudio.' },
  { key: 'endings', label: 'Finais', description: 'Desfechos da galeria e condições associadas.' },
];

export const ModularIoPanel: React.FC<ModularIoPanelProps> = ({
  project,
  onChange,
}) => {
  const [selectedExportCat, setSelectedExportCat] = useState<ModularCategory>('scenes');
  const [importCategoryOverride, setImportCategoryOverride] = useState<ModularCategory | 'auto'>('auto');
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [preview, setPreview] = useState<ModularImportPreview | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [conflictStrategy, setConflictStrategy] = useState<ConflictResolutionStrategy>('skip');
  const [notice, setNotice] = useState<string | null>(null);

  const handleExportModule = (cat: ModularCategory) => {
    const pkg = buildModularExportPackage(project, cat);
    const slug = sanitizeProjectSlug(project.title);
    triggerTextDownload(
      JSON.stringify(pkg, null, 2),
      `${slug}_modulo_${cat}.json`
    );
    audioEngine.playSfx('chime');
    setNotice(`Módulo "${MODULE_OPTIONS.find((m) => m.key === cat)?.label}" exportado com sucesso.`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleParsePreview = (textToParse?: string) => {
    const src = textToParse ?? rawJsonInput;
    if (!src.trim()) return;
    const override = importCategoryOverride === 'auto' ? undefined : importCategoryOverride;
    const res = previewModularImport(project, src, override);
    setPreview(res);
    if (res.valid) {
      // By default select non-conflicting entries automatically; conflicting ones stay unchecked unless user opts in
      const defaultSelected = new Set(
        res.entries.filter((e) => e.action === 'add').map((e) => e.key)
      );
      setSelectedKeys(defaultSelected);
      audioEngine.playSfx('choice');
    } else {
      setSelectedKeys(new Set());
      audioEngine.playSfx('warning');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setRawJsonInput(content);
      handleParsePreview(content);
    };
    reader.readAsText(file);
  };

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectionDependencies = useMemo(() => {
    if (!preview || !preview.valid) return [];
    return validateModularSelectionDependencies(
      project,
      preview,
      Array.from(selectedKeys),
      conflictStrategy
    );
  }, [project, preview, selectedKeys, conflictStrategy]);

  const handleApplySelected = () => {
    if (!preview || !preview.valid || selectedKeys.size === 0) return;
    const result = applyModularImport(
      project,
      preview,
      Array.from(selectedKeys),
      conflictStrategy
    );
    onChange(result.updatedProject);
    audioEngine.playSfx('chime');
    const renamedPairs = Object.entries(result.renamedMap);
    const renameSuffix =
      renamedPairs.length > 0
        ? ` Renomeações propagadas: ${renamedPairs.map(([a, b]) => `${a}→${b}`).join(', ')}.`
        : '';
    setNotice(
      `Importação parcial concluída: ${result.appliedCount} item(ns) aplicados, ${result.skippedCount} preservados/ignorados.${renameSuffix}`
    );
    setPreview(null);
    setRawJsonInput('');
    setTimeout(() => setNotice(null), 5500);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Modular Export (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="pb-3 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-amber-400" />
              <span>Exportação Modular Separada</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Exporte apenas a camada desejada mantendo exatamente a estrutura nativa do JSON do projeto.
            </p>
          </div>

          <div className="space-y-2">
            {MODULE_OPTIONS.map((opt) => (
              <div
                key={opt.key}
                onClick={() => setSelectedExportCat(opt.key)}
                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  selectedExportCat === opt.key
                    ? 'bg-amber-400/10 border-amber-400/40'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">{opt.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.description}</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExportModule(opt.key);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors shrink-0 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.json</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Partial Import with Diff Preview & Conflict Resolution (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GitMerge className="w-4 h-4 text-amber-400" />
                <span>Importação Parcial com Preview de Conflitos</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Aceita pacotes modulares ou um JSON completo de projeto para extrair somente os itens desejados sem sobrescrever o restante.
              </p>
            </div>
            <label className="cursor-pointer px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>Abrir .json</span>
              <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Extrair categoria:</span>
              <select
                value={importCategoryOverride}
                onChange={(e) => setImportCategoryOverride(e.target.value as any)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white text-xs focus:outline-none focus:border-amber-400"
              >
                <option value="auto">Detectar automaticamente (Pacote Modular)</option>
                {MODULE_OPTIONS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => handleParsePreview()}
              disabled={!rawJsonInput.trim()}
              className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-lg transition-colors"
            >
              Analisar Alterações
            </button>
          </div>

          <textarea
            rows={5}
            value={rawJsonInput}
            onChange={(e) => setRawJsonInput(e.target.value)}
            placeholder="Cole aqui o JSON modular exportado ou um projeto VN Studio completo para importação seletiva..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-400"
          />

          {/* Diff Preview Area */}
          {preview && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              {!preview.valid ? (
                <div className="text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{preview.error}</span>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                    <div className="text-xs">
                      <span className="font-bold text-white">Preview: {preview.sourceTitle}</span>
                      <span className="ml-2 text-slate-400 font-mono">
                        ({preview.totalAdd} novos · {preview.totalConflicts} conflitos)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Em conflitos:</span>
                      <select
                        value={conflictStrategy}
                        onChange={(e) =>
                          setConflictStrategy(e.target.value as ConflictResolutionStrategy)
                        }
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-amber-300 text-xs"
                      >
                        <option value="skip">Ignorar existentes (Preservar)</option>
                        <option value="rename">Renomear IDs importados</option>
                        <option value="overwrite">Sobrescrever selecionados</option>
                      </select>
                    </div>
                  </div>

                  {preview.entries.length === 0 ? (
                    <div className="text-xs text-slate-400 py-3">
                      Nenhum registro encontrado nesta categoria para o JSON informado.
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSelectedKeys(new Set(preview.entries.map((e) => e.key)))}
                          className="text-amber-400 hover:underline"
                        >
                          Selecionar todos
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedKeys(new Set())}
                          className="text-slate-400 hover:underline"
                        >
                          Limpar seleção
                        </button>
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {preview.entries.map((entry) => {
                          const checked = selectedKeys.has(entry.key);
                          return (
                            <label
                              key={entry.key}
                              className={`block p-2.5 rounded-xl border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-slate-900 border-amber-400/50'
                                  : 'bg-slate-900/40 border-slate-800 opacity-75'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleKey(entry.key)}
                                  className="mt-0.5 accent-amber-400"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-white truncate">
                                      {entry.label}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                        entry.action === 'conflict'
                                          ? 'bg-amber-950 text-amber-300 border border-amber-700/50'
                                          : 'bg-emerald-950 text-emerald-300 border border-emerald-700/50'
                                      }`}
                                    >
                                      {entry.action === 'conflict' ? 'Conflito ID' : 'Novo'}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    {entry.summary} · ID: <span className="font-mono">{entry.id}</span>
                                  </div>
                                  {entry.conflictDetail && (
                                    <div className="text-[10px] text-amber-300 mt-1">
                                      ⚠ {entry.conflictDetail}
                                    </div>
                                  )}
                                  {entry.referenceWarnings.map((rw, rIdx) => (
                                    <div key={rIdx} className="text-[10px] text-orange-300 mt-0.5">
                                      • {rw}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      {selectionDependencies.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-amber-950/35 border border-amber-700/50 space-y-1 text-[11px]">
                          <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Dependências da seleção efetiva ({selectionDependencies.length}):
                            </span>
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-0.5 pl-5">
                            {selectionDependencies.map((dep, dIdx) => (
                              <div
                                key={dIdx}
                                className={
                                  dep.severity === 'error' ? 'text-rose-300' : 'text-amber-200'
                                }
                              >
                                [{dep.entryLabel}] {dep.message}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 flex items-center justify-between border-t border-slate-800">
                        <span className="text-[11px] text-slate-400">
                          {selectedKeys.size} de {preview.entries.length} item(ns) selecionados
                        </span>
                        <button
                          type="button"
                          onClick={handleApplySelected}
                          disabled={selectedKeys.size === 0}
                          className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5"
                        >
                          <Check className="w-4 h-4" />
                          <span>Aplicar Selecionados</span>
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
