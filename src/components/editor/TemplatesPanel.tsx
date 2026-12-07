/**
 * VN Studio - Reusable Mechanics Templates Gallery & Editor Panel
 */

import React, { useState } from 'react';
import { VNProject } from '../../types/vn';
import { MechanicTemplate } from '../../data/mechanicTemplates';
import {
  applyTemplateToProject,
  deleteCustomTemplate,
  exportTemplateToJsonString,
  getAllMechanicTemplates,
  parseAndValidateTemplateJson,
  saveOrUpdateCustomTemplate,
} from '../../utils/templateManager';
import { sanitizeProjectSlug, triggerTextDownload } from '../../utils/gameExporter';
import { audioEngine } from '../../utils/audioEngine';
import {
  Sparkles,
  Download,
  Upload,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  X,
  Info,
} from 'lucide-react';

interface TemplatesPanelProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

const CATEGORY_LABELS: Record<MechanicTemplate['category'], string> = {
  investigation: 'Investigação & PAC',
  relationship: 'Relacionamento',
  inventory: 'Inventário & Fusão',
  exploration: 'Exploração',
  enigma: 'Enigmas',
  endings: 'Finais Condicionais',
};

export const TemplatesPanel: React.FC<TemplatesPanelProps> = ({
  project,
  onChange,
}) => {
  const [templates, setTemplates] = useState<MechanicTemplate[]>(() => getAllMechanicTemplates());
  const [editingTemplate, setEditingTemplate] = useState<MechanicTemplate | null>(null);
  const [idPrefix, setIdPrefix] = useState<string>('mod_');
  const [connectFromSceneId, setConnectFromSceneId] = useState<string>('');
  const [connectChoiceText, setConnectChoiceText] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  const handleImportTemplateFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      const res = parseAndValidateTemplateJson(content);
      if (res.valid && res.template) {
        const updatedList = saveOrUpdateCustomTemplate(res.template);
        setTemplates(updatedList);
        audioEngine.playSfx('chime');
        setNotice(`Template "${res.template.name}" importado e salvo na sua biblioteca!`);
        setTimeout(() => setNotice(null), 3500);
      } else {
        audioEngine.playSfx('warning');
        alert(res.error || 'Template inválido.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportTemplate = (tpl: MechanicTemplate) => {
    const json = exportTemplateToJsonString(tpl);
    triggerTextDownload(json, `${sanitizeProjectSlug(tpl.name)}_template.json`);
    audioEngine.playSfx('click');
  };

  const handleDeleteCustom = (tpl: MechanicTemplate) => {
    if (tpl.isBuiltIn) return;
    setTemplates(deleteCustomTemplate(tpl.id));
    audioEngine.playSfx('click');
  };

  const openApplyModal = (tpl: MechanicTemplate) => {
    setEditingTemplate(JSON.parse(JSON.stringify(tpl)));
    setIdPrefix(`t${Date.now().toString().slice(-3)}_`);
    setConnectFromSceneId('');
    setConnectChoiceText(`Seguir para: ${tpl.name}`);
    audioEngine.playSfx('click');
  };

  const handleSaveAsCustomTemplate = () => {
    if (!editingTemplate) return;
    const customCopy: MechanicTemplate = {
      ...editingTemplate,
      id: `tpl_custom_${Date.now()}`,
      isBuiltIn: false,
      author: project.author || 'Criador',
    };
    setTemplates(saveOrUpdateCustomTemplate(customCopy));
    audioEngine.playSfx('chime');
    setNotice(`Template "${customCopy.name}" salvo como preset customizado!`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleConfirmApply = () => {
    if (!editingTemplate) return;
    const result = applyTemplateToProject(project, editingTemplate, {
      idPrefix,
      connectFromSceneId: connectFromSceneId || undefined,
      connectChoiceText: connectChoiceText || undefined,
    });
    onChange(result.updatedProject);
    setEditingTemplate(null);
    audioEngine.playSfx('chime');
    setNotice(
      `Template aplicado! Adicionadas ${result.addedScenes} cena(s), ${result.addedVariables} variável(is), ${result.addedItems} item(ns) e ${result.addedEndings} final(is).`
    );
    setTimeout(() => setNotice(null), 4500);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Templates Reutilizáveis de Mecânicas</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Presets prontos e editáveis para mecânicas nativas suportadas pela engine (investigação PAC, afinidade, inventário + fusão, exploração, enigmas e finais condicionais).
          </p>
        </div>

        <label className="cursor-pointer px-4 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5 shrink-0">
          <Upload className="w-3.5 h-3.5" />
          <span>Importar Template (.json)</span>
          <input type="file" accept=".json" onChange={handleImportTemplateFile} className="hidden" />
        </label>
      </div>

      {/* Explicit Capability Note */}
      <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
        <Info className="w-4 h-4 text-sky-400 shrink-0" />
        <span>
          Nota de compatibilidade: todos os templates utilizam exclusivamente mecânicas determinísticas nativas (eventos aleatórios e temporizadores de escolha não fazem parte do runtime atual).
        </span>
      </div>

      {/* Grid of Templates */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-all"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-amber-400/10 text-amber-300 border border-amber-400/30 rounded-md">
                  {CATEGORY_LABELS[tpl.category]}
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  {tpl.isBuiltIn ? 'Nativo' : 'Customizado'}
                </span>
              </div>

              <h4 className="text-sm font-bold text-white">{tpl.name}</h4>
              <p className="text-xs text-slate-400 leading-relaxed">{tpl.description}</p>

              <div className="flex flex-wrap gap-2 text-[10px] text-slate-400 pt-1">
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                  {tpl.scenes.length} cena(s)
                </span>
                {tpl.variables.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {tpl.variables.length} variável(is)
                  </span>
                )}
                {tpl.items.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {tpl.items.length} item(ns)
                  </span>
                )}
                {tpl.itemRecipes.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {tpl.itemRecipes.length} receita(s)
                  </span>
                )}
                {tpl.endings.length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {tpl.endings.length} final(is)
                  </span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openApplyModal(tpl)}
                className="flex-1 px-3 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar & Inserir</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportTemplate(tpl)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700"
                title="Exportar Template (.json)"
              >
                <Download className="w-3.5 h-3.5" />
              </button>

              {!tpl.isBuiltIn && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustom(tpl)}
                  className="p-2 bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 rounded-xl border border-slate-700"
                  title="Remover template customizado"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Edit & Apply Modal */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-white">Configurar & Inserir Template</h4>
                <p className="text-xs text-slate-400">Personalize títulos, prefixo de IDs e conexão antes de aplicar ao projeto.</p>
              </div>
              <button
                onClick={() => setEditingTemplate(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Nome do Template</label>
                  <input
                    type="text"
                    value={editingTemplate.name}
                    onChange={(e) =>
                      setEditingTemplate({ ...editingTemplate, name: e.target.value })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Prefixo de IDs (evita colisão)</label>
                  <input
                    type="text"
                    value={idPrefix}
                    onChange={(e) => setIdPrefix(e.target.value)}
                    placeholder="ex: cap2_"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="font-semibold text-slate-200">Conectar automaticamente a partir de uma cena existente (Opcional)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={connectFromSceneId}
                    onChange={(e) => setConnectFromSceneId(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">Não conectar automaticamente</option>
                    {project.scenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.title} ({sc.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    disabled={!connectFromSceneId}
                    value={connectChoiceText}
                    onChange={(e) => setConnectChoiceText(e.target.value)}
                    placeholder="Texto do botão de escolha"
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-40"
                  />
                </div>
              </div>

              {/* Editable Scenes Titles & First Dialogue */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-300">Cenas do Template ({editingTemplate.scenes.length})</div>
                {editingTemplate.scenes.map((sc, sIdx) => (
                  <div key={sc.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-500">#{sIdx + 1}</span>
                      <input
                        type="text"
                        value={sc.title}
                        onChange={(e) => {
                          const nextScenes = [...editingTemplate.scenes];
                          nextScenes[sIdx] = { ...sc, title: e.target.value };
                          setEditingTemplate({ ...editingTemplate, scenes: nextScenes });
                        }}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-semibold"
                      />
                    </div>
                    {sc.dialogues[0] && (
                      <input
                        type="text"
                        value={sc.dialogues[0].text}
                        onChange={(e) => {
                          const nextScenes = [...editingTemplate.scenes];
                          const nextDials = [...sc.dialogues];
                          nextDials[0] = { ...nextDials[0], text: e.target.value };
                          nextScenes[sIdx] = { ...sc, dialogues: nextDials };
                          setEditingTemplate({ ...editingTemplate, scenes: nextScenes });
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-300 text-[11px]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSaveAsCustomTemplate}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700"
              >
                Salvar como Novo Preset
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 text-slate-400 hover:text-white text-xs rounded-xl hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md"
                >
                  <Plus className="w-4 h-4" />
                  <span>Inserir no Projeto</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
