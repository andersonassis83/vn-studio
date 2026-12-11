/**
 * VN Studio - Game Variables & Attributes Editor
 */

import React, { useState } from 'react';
import { VNProject, VNVariable } from '../../types/vn';
import {
  BarChart3,
  Plus,
  Trash2,
  Sparkles,
  HelpCircle,
  PanelBottom,
  Shield,
  Flame,
  Eye,
  Heart,
  Brain,
  Coins,
  Zap,
  Award,
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';

interface VariablesEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

export const VariablesEditor: React.FC<VariablesEditorProps> = ({ project, onChange }) => {
  const [newKey, setNewKey] = useState('');
  const [newName, setNewName] = useState('');

  const handleAddVariable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newName.trim()) return;

    const safeKey = newKey.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (project.variables.some((v) => v.key === safeKey)) {
      alert('Já existe uma variável com esta chave.');
      return;
    }

    const newVar: VNVariable = {
      id: `var_${Date.now()}`,
      key: safeKey,
      name: newName.trim(),
      initialValue: 0,
      min: -10,
      max: 20,
      description: 'Atributo configurado pelo criador.',
      visibleToPlayer: true,
      showInFooter: true,
      category: 'stat',
      color: '#f59e0b',
    };

    onChange({
      ...project,
      variables: [...project.variables, newVar],
    });

    setNewKey('');
    setNewName('');
    audioEngine.playSfx('choice');
  };

  const handleUpdateVariable = (index: number, fields: Partial<VNVariable>) => {
    const copy = [...project.variables];
    copy[index] = { ...copy[index], ...fields };
    onChange({ ...project, variables: copy });
  };

  const handleDeleteVariable = (index: number) => {
    const target = project.variables[index];
    if (!window.confirm(`Tem certeza que deseja excluir o atributo "${target.name}"?`)) return;

    const copy = project.variables.filter((_, i) => i !== index);
    onChange({ ...project, variables: copy });
    audioEngine.playSfx('click');
  };

  // Count choices affecting each variable
  const getUsageCount = (varKey: string) => {
    let count = 0;
    project.scenes.forEach((s) => {
      s.choices.forEach((c) => {
        if (c.variableEffects && c.variableEffects[varKey] !== undefined) {
          count++;
        }
      });
    });
    return count;
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            <span>Sistema de Variáveis & Atributos</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">
            Crie métricas dinâmicas (ex: Coragem, Afinidade, Sanidade, Dedução). As respostas do jogador
            aumentam ou diminuem essas pontuações ao longo da história, desbloqueando escolhas exclusivas e
            definindo os múltiplos finais.
          </p>
        </div>

        {/* Quick Add Form */}
        <form onSubmit={handleAddVariable} className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (!newKey) {
                setNewKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
              }
            }}
            placeholder="Nome (ex: Carisma)"
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
          />
          <input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
            placeholder="Chave (ex: carisma)"
            className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Criar</span>
          </button>
        </form>
      </div>

      {/* Variables Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {project.variables.map((variable, idx) => {
          const usageCount = getUsageCount(variable.key);

          return (
            <div
              key={variable.id || variable.key}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: variable.color || '#f59e0b' }}
                  />
                  <input
                    type="text"
                    value={variable.name}
                    onChange={(e) => handleUpdateVariable(idx, { name: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-sm font-semibold text-white focus:outline-none focus:border-amber-400"
                  />
                  <span className="text-xs font-mono text-slate-400">({variable.key})</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">
                    {usageCount} bifurcações
                  </span>
                  <button
                    onClick={() => handleDeleteVariable(idx)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                    title="Excluir atributo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Descrição para o Jogador</label>
                <input
                  type="text"
                  value={variable.description || ''}
                  onChange={(e) => handleUpdateVariable(idx, { description: e.target.value })}
                  placeholder="Explique o impacto deste atributo..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Numerical Parameters: Initial, Min, Max */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Valor Inicial</label>
                  <input
                    type="number"
                    value={variable.initialValue}
                    onChange={(e) => handleUpdateVariable(idx, { initialValue: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-amber-400 font-mono text-center focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Mínimo</label>
                  <input
                    type="number"
                    value={variable.min ?? -10}
                    onChange={(e) => handleUpdateVariable(idx, { min: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 font-mono text-center focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Máximo</label>
                  <input
                    type="number"
                    value={variable.max ?? 20}
                    onChange={(e) => handleUpdateVariable(idx, { max: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 font-mono text-center focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Footer HUD Integration (Requisito do Admin) */}
              <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PanelBottom className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Exibir no Footer do Jogo (HUD)</div>
                      <div className="text-[10px] text-slate-400">
                        {variable.visibleToPlayer === false
                          ? 'Desativado enquanto a variável estiver marcada como interna (apenas Debug).'
                          : 'Fixa este atributo na barra inferior do jogador durante toda a narrativa.'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={variable.visibleToPlayer === false}
                    checked={variable.visibleToPlayer !== false && variable.showInFooter !== false}
                    onChange={(e) => {
                      handleUpdateVariable(idx, { showInFooter: e.target.checked });
                      audioEngine.playSfx('click');
                    }}
                    className="w-4 h-4 accent-amber-400 rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                </div>

                {/* Icon Selector for Footer */}
                {variable.visibleToPlayer !== false && variable.showInFooter !== false && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                    <label className="block text-[10px] text-slate-400">Ícone no Footer HUD:</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { key: 'Shield', label: 'Escudo', Icon: Shield },
                        { key: 'Flame', label: 'Chama', Icon: Flame },
                        { key: 'Eye', label: 'Olho', Icon: Eye },
                        { key: 'Heart', label: 'Coração', Icon: Heart },
                        { key: 'Brain', label: 'Mente', Icon: Brain },
                        { key: 'Coins', label: 'Moedas', Icon: Coins },
                        { key: 'Zap', label: 'Energia', Icon: Zap },
                        { key: 'Award', label: 'Troféu', Icon: Award },
                      ].map((item) => {
                        const IconComp = item.Icon;
                        const isSelected = (variable.icon || 'Shield') === item.key;
                        return (
                          <button
                            type="button"
                            key={item.key}
                            onClick={() => handleUpdateVariable(idx, { icon: item.key })}
                            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition-all ${
                              isSelected
                                ? 'border-amber-400 bg-amber-400/20 text-amber-400 shadow'
                                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                            title={item.label}
                          >
                            <IconComp className="w-3.5 h-3.5" />
                            <span className="text-[9px]">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Footer Chip Preview */}
                    <div className="mt-2 p-2 bg-slate-900/80 rounded-lg border border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 text-[10px]">Prévia no Footer:</span>
                      <div
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold font-mono shadow-sm"
                        style={{
                          backgroundColor: `${variable.color || '#f59e0b'}15`,
                          color: variable.color || '#f59e0b',
                          border: `1px solid ${variable.color || '#f59e0b'}35`,
                        }}
                      >
                        <span className="font-sans font-bold">{variable.name}:</span>
                        <span>{variable.initialValue}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Options & Visibility */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60 text-xs">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={variable.visibleToPlayer !== false}
                    onChange={(e) =>
                      handleUpdateVariable(idx, {
                        visibleToPlayer: e.target.checked,
                        ...(e.target.checked ? {} : { showInFooter: false }),
                      })
                    }
                    className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                  />
                  <span>
                    {variable.visibleToPlayer !== false
                      ? 'Visível ao jogador (Aba de Atributos)'
                      : 'Variável interna (exclusiva do Debug HUD)'}
                  </span>
                </label>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-400">Cor:</span>
                  <input
                    type="color"
                    value={variable.color || '#f59e0b'}
                    onChange={(e) => handleUpdateVariable(idx, { color: e.target.value })}
                    className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
