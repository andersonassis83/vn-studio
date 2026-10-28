/**
 * VN Studio - Multiple Endings Editor (Galeria & Condições de Finais)
 */

import React, { useState } from 'react';
import { VNProject, VNEnding, VNVariableCondition } from '../../types/vn';
import { Award, Plus, Trash2, Sparkles, Image, CheckCircle, ShieldAlert } from 'lucide-react';
import { PRESET_BACKGROUNDS, ASSET_MANSION } from '../../utils/fallbackRegistry';
import { audioEngine } from '../../utils/audioEngine';

interface EndingsEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

export const EndingsEditor: React.FC<EndingsEditorProps> = ({ project, onChange }) => {
  const [newTitle, setNewTitle] = useState('');

  const handleAddEnding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newEnd: VNEnding = {
      id: `fim_${Date.now().toString().slice(-4)}`,
      title: newTitle.trim(),
      type: 'good',
      description: 'Desfecho alcançado após suas decisões cruciais.',
      image: ASSET_MANSION,
      requiredConditions: [],
    };

    onChange({
      ...project,
      endings: [...project.endings, newEnd],
    });
    setNewTitle('');
    audioEngine.playSfx('choice');
  };

  const handleUpdateEnding = (index: number, fields: Partial<VNEnding>) => {
    const copy = [...project.endings];
    copy[index] = { ...copy[index], ...fields };
    onChange({ ...project, endings: copy });
  };

  const handleDeleteEnding = (index: number) => {
    if (project.endings.length <= 1) {
      alert('O jogo deve possuir ao menos 1 final cadastrado.');
      return;
    }
    const target = project.endings[index];
    if (!window.confirm(`Excluir o final "${target.title}"?`)) return;

    const copy = project.endings.filter((_, i) => i !== index);
    onChange({ ...project, endings: copy });
    audioEngine.playSfx('click');
  };

  // Add condition to an ending
  const handleAddCondition = (endingIndex: number) => {
    if (project.variables.length === 0) {
      alert('Crie pelo menos uma variável antes de adicionar condições a um final.');
      return;
    }
    const currentEnding = project.endings[endingIndex];
    const newCond: VNVariableCondition = {
      variableKey: project.variables[0].key,
      operator: '>=',
      value: 3,
    };
    handleUpdateEnding(endingIndex, {
      requiredConditions: [...(currentEnding.requiredConditions || []), newCond],
    });
  };

  const handleRemoveCondition = (endingIndex: number, condIndex: number) => {
    const currentEnding = project.endings[endingIndex];
    const updated = (currentEnding.requiredConditions || []).filter((_, i) => i !== condIndex);
    handleUpdateEnding(endingIndex, { requiredConditions: updated });
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span>Múltiplos Finais da Narrativa ({project.endings.length})</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Estruture desfechos alternativos (Finais Bons, Trágicos, Secretos ou Verdadeiros). Defina
            as exigências de pontuação dos atributos para alcançar cada um e crie ilustrações de encerramento.
          </p>
        </div>

        <form onSubmit={handleAddEnding} className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Título do Final (ex: Triunfo da Mente)"
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 w-56"
          />
          <button
            type="submit"
            className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </form>
      </div>

      {/* Endings Cards */}
      <div className="space-y-4">
        {project.endings.map((ending, idx) => (
          <div
            key={ending.id || idx}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-400/10 text-amber-400 border border-amber-400/30">
                  FINAL 0{idx + 1}
                </span>
                <input
                  type="text"
                  value={ending.title}
                  onChange={(e) => handleUpdateEnding(idx, { title: e.target.value })}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-base font-semibold text-white focus:outline-none focus:border-amber-400 w-64 sm:w-80"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={ending.type}
                  onChange={(e) =>
                    handleUpdateEnding(idx, { type: e.target.value as VNEnding['type'] })
                  }
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-200"
                >
                  <option value="true">Final Verdadeiro (True Ending)</option>
                  <option value="good">Final Bom (Good Ending)</option>
                  <option value="bad">Final Trágico (Bad Ending)</option>
                  <option value="neutral">Final Neutro (Neutral)</option>
                  <option value="secret">Final Secreto (Secret)</option>
                </select>

                <button
                  onClick={() => handleDeleteEnding(idx)}
                  className="p-2 text-slate-500 hover:text-rose-400 rounded-xl hover:bg-slate-800 transition-colors"
                  title="Excluir final"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Description & Image */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8 space-y-3">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">
                    Texto Descritivo / Epílogo Exibido ao Jogador
                  </label>
                  <textarea
                    rows={3}
                    value={ending.description}
                    onChange={(e) => handleUpdateEnding(idx, { description: e.target.value })}
                    placeholder="Descreva o impacto das escolhas do jogador neste encerramento..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-amber-400 leading-relaxed"
                  />
                </div>

                {/* Conditions Requirement */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-slate-300">
                      Requisitos de Atributos para Desbloqueio:
                    </label>
                    <button
                      type="button"
                      onClick={() => handleAddCondition(idx)}
                      className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Adicionar Regra</span>
                    </button>
                  </div>

                  {(!ending.requiredConditions || ending.requiredConditions.length === 0) ? (
                    <div className="text-xs text-slate-500 italic p-2 bg-slate-950/40 rounded-lg">
                      Sem requisitos de atributos (desbloqueável por fluxo direto do roteiro).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {ending.requiredConditions.map((cond, cIdx) => (
                        <div
                          key={cIdx}
                          className="flex items-center gap-2 p-2 bg-slate-950/80 rounded-xl border border-slate-800 text-xs"
                        >
                          <span className="text-slate-400">Atributo:</span>
                          <select
                            value={cond.variableKey}
                            onChange={(e) => {
                              const copy = [...ending.requiredConditions!];
                              copy[cIdx] = { ...copy[cIdx], variableKey: e.target.value };
                              handleUpdateEnding(idx, { requiredConditions: copy });
                            }}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white"
                          >
                            {project.variables.map((v) => (
                              <option key={v.key} value={v.key}>
                                {v.name} ({v.key})
                              </option>
                            ))}
                          </select>

                          <select
                            value={cond.operator}
                            onChange={(e) => {
                              const copy = [...ending.requiredConditions!];
                              copy[cIdx] = {
                                ...copy[cIdx],
                                operator: e.target.value as VNVariableCondition['operator'],
                              };
                              handleUpdateEnding(idx, { requiredConditions: copy });
                            }}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-amber-400"
                          >
                            <option value=">=">&gt;= (Maior ou igual a)</option>
                            <option value="<=">&lt;= (Menor ou igual a)</option>
                            <option value="==">== (Exatamente igual a)</option>
                            <option value=">">&gt; (Maior que)</option>
                          </select>

                          <input
                            type="number"
                            value={cond.value}
                            onChange={(e) => {
                              const copy = [...ending.requiredConditions!];
                              copy[cIdx] = { ...copy[cIdx], value: Number(e.target.value) };
                              handleUpdateEnding(idx, { requiredConditions: copy });
                            }}
                            className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-center font-mono text-amber-300"
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveCondition(idx, cIdx)}
                            className="p-1 text-slate-500 hover:text-rose-400 ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Background Preset or Image */}
              <div className="sm:col-span-4">
                <label className="block text-[10px] text-slate-400 mb-1">
                  Ilustração de Fundo do Final
                </label>
                <select
                  value={ending.image || ''}
                  onChange={(e) => handleUpdateEnding(idx, { image: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white mb-2"
                >
                  <option value="">Padrão da Tela Inicial</option>
                  {PRESET_BACKGROUNDS.map((bg) => (
                    <option key={bg.id} value={bg.url}>
                      {bg.name}
                    </option>
                  ))}
                </select>

                <div className="aspect-video rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <img
                    src={ending.image || ASSET_MANSION}
                    alt={ending.title}
                    className="w-full h-full object-cover filter brightness-75"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = ASSET_MANSION;
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
