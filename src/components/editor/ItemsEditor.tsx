/**
 * VN Studio - Editor de Itens & Sistema de Inventário
 * Permite ao criador gerenciar os itens coletáveis do jogo,
 * definir propriedades (chaves, pistas, consumíveis), efeitos sobre atributos e usabilidade.
 */

import React, { useState } from 'react';
import {
  VNProject,
  VNInventoryItem,
  VNItemCategory,
} from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
import { PRESET_ITEMS } from '../../utils/fallbackRegistry';
import {
  Package,
  Plus,
  Trash2,
  Edit2,
  Key,
  BookOpen,
  Search,
  FlaskConical,
  Gem,
  FileText,
  Shield,
  Coins,
  Sparkles,
  Sword,
  Compass,
  Check,
  X,
  Layers,
  ArrowRight,
  Info,
} from 'lucide-react';

interface ItemsEditorProps {
  project: VNProject;
  onChange: (updated: VNProject) => void;
}

const CATEGORY_LABELS: Record<VNItemCategory, { label: string; color: string }> = {
  key: { label: 'Chave / Acesso', color: 'bg-amber-400/10 text-amber-400 border-amber-400/30' },
  clue: { label: 'Pista / Investigação', color: 'bg-sky-400/10 text-sky-400 border-sky-400/30' },
  document: { label: 'Documento / Livro', color: 'bg-indigo-400/10 text-indigo-400 border-indigo-400/30' },
  consumable: { label: 'Consumível / Poção', color: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/30' },
  tool: { label: 'Ferramenta / Utilitário', color: 'bg-orange-400/10 text-orange-400 border-orange-400/30' },
  collectible: { label: 'Colecionável / Relíquia', color: 'bg-purple-400/10 text-purple-400 border-purple-400/30' },
};

const AVAILABLE_ICONS = [
  { key: 'Key', label: 'Chave', Icon: Key },
  { key: 'BookOpen', label: 'Diário', Icon: BookOpen },
  { key: 'Search', label: 'Lupa', Icon: Search },
  { key: 'FlaskConical', label: 'Poção', Icon: FlaskConical },
  { key: 'Gem', label: 'Jóia', Icon: Gem },
  { key: 'FileText', label: 'Documento', Icon: FileText },
  { key: 'Compass', label: 'Bússola', Icon: Compass },
  { key: 'Coins', label: 'Moedas', Icon: Coins },
  { key: 'Shield', label: 'Escudo', Icon: Shield },
  { key: 'Sword', label: 'Espada', Icon: Sword },
  { key: 'Sparkles', label: 'Mágico', Icon: Sparkles },
];

export const ItemsEditor: React.FC<ItemsEditorProps> = ({ project, onChange }) => {
  const items = project.items || [];
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [editingItem, setEditingItem] = useState<VNInventoryItem | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Form State
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState<VNItemCategory>('key');
  const [formIcon, setFormIcon] = useState('Key');
  const [formUsable, setFormUsable] = useState(false);
  const [formConsumeOnUse, setFormConsumeOnUse] = useState(false);
  const [formUseMessage, setFormUseMessage] = useState('');
  const [formVariableKey, setFormVariableKey] = useState('');
  const [formVariableDelta, setFormVariableDelta] = useState(0);

  // Open creation modal
  const handleStartCreate = () => {
    setFormId(`item_${Date.now()}`);
    setFormName('');
    setFormDesc('');
    setFormCategory('key');
    setFormIcon('Key');
    setFormUsable(false);
    setFormConsumeOnUse(false);
    setFormUseMessage('');
    setFormVariableKey(project.variables[0]?.key || '');
    setFormVariableDelta(1);
    setEditingItem(null);
    setIsCreating(true);
    audioEngine.playSfx('click');
  };

  // Open edit modal
  const handleStartEdit = (item: VNInventoryItem) => {
    setFormId(item.id);
    setFormName(item.name);
    setFormDesc(item.description);
    setFormCategory(item.category);
    setFormIcon(item.icon);
    setFormUsable(Boolean(item.usable));
    setFormConsumeOnUse(Boolean(item.consumeOnUse));
    setFormUseMessage(item.useMessage || '');

    const varKeys = Object.keys(item.variableEffectsOnUse || {});
    if (varKeys.length > 0) {
      setFormVariableKey(varKeys[0]);
      setFormVariableDelta(item.variableEffectsOnUse![varKeys[0]] || 0);
    } else {
      setFormVariableKey(project.variables[0]?.key || '');
      setFormVariableDelta(1);
    }

    setEditingItem(item);
    setIsCreating(true);
    audioEngine.playSfx('click');
  };

  // Save Item
  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const safeId = formId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') || `item_${Date.now()}`;

    const effects: Record<string, number> = {};
    if (formUsable && formVariableKey && formVariableDelta !== 0) {
      effects[formVariableKey] = formVariableDelta;
    }

    const newItem: VNInventoryItem = {
      id: safeId,
      name: formName.trim(),
      description: formDesc.trim() || 'Item do inventário.',
      category: formCategory,
      icon: formIcon,
      usable: formUsable,
      consumeOnUse: formConsumeOnUse,
      useMessage: formUseMessage.trim() || undefined,
      variableEffectsOnUse: Object.keys(effects).length > 0 ? effects : undefined,
    };

    let updatedList: VNInventoryItem[];
    if (editingItem) {
      updatedList = items.map((it) => (it.id === editingItem.id ? newItem : it));
    } else {
      updatedList = [...items, newItem];
    }

    onChange({
      ...project,
      items: updatedList,
    });

    setIsCreating(false);
    setEditingItem(null);
    audioEngine.playSfx('choice');
  };

  // Delete Item
  const handleDeleteItem = (id: string, name: string) => {
    if (!window.confirm(`Tem certeza que deseja excluir o item "${name}"?`)) return;
    const filtered = items.filter((it) => it.id !== id);
    onChange({
      ...project,
      items: filtered,
    });
    audioEngine.playSfx('click');
  };

  // Add Pre-configured preset items
  const handleAddPresets = () => {
    const existingIds = new Set(items.map((it) => it.id));
    const toAdd = PRESET_ITEMS.filter((p) => !existingIds.has(p.id));
    if (toAdd.length === 0) {
      alert('Todos os itens predefinidos já foram adicionados!');
      return;
    }
    onChange({
      ...project,
      items: [...items, ...toAdd],
    });
    audioEngine.playSfx('chime');
  };

  // Find item usage in scenes
  const getItemUsage = (itemId: string) => {
    let rewardedIn = 0;
    let requiredIn = 0;

    project.scenes.forEach((s) => {
      s.dialogues.forEach((d) => {
        if (d.itemRewardId === itemId) rewardedIn++;
      });
      s.choices.forEach((c) => {
        if (c.itemRewards?.includes(itemId)) rewardedIn++;
        if (c.requiredItemId === itemId) requiredIn++;
      });
    });

    return { rewardedIn, requiredIn };
  };

  // Filtered items
  const filteredItems = items.filter((it) => {
    const matchesCat = selectedCategory === 'all' || it.category === selectedCategory;
    const matchesSearch =
      it.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      it.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      it.id.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Render Icon helper
  const renderItemIcon = (iconKey: string, sizeClass = 'w-5 h-5') => {
    const found = AVAILABLE_ICONS.find((i) => i.key === iconKey);
    if (found) {
      const Comp = found.Icon;
      return <Comp className={sizeClass} />;
    }
    if (iconKey.startsWith('http') || iconKey.startsWith('data:image')) {
      return <img src={iconKey} alt="icon" className={`${sizeClass} object-cover rounded`} />;
    }
    return <Package className={sizeClass} />;
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-400/10 text-amber-400 border border-amber-400/20">
              <Package className="w-5 h-5" />
            </span>
            <h3 className="text-base font-bold text-white">Catálogo de Itens do Inventário</h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-400 font-mono font-bold">
              {items.length} Itens Cadastrados
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Cadastre chaves, relíquias, documentos, ferramentas e poções. Os itens coletados pelos jogadores
            aparecerão automaticamente no <b>Footer (HUD Inferior)</b> durante a jogatina, permitindo
            inspeção, uso interativo e desbloqueio de caminhos secretos.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleAddPresets}
            className="px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
            title="Importar catálogo com 5 itens prontos (chave, lupa, diário, tônico)"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Adicionar Predefinições</span>
          </button>

          <button
            onClick={handleStartCreate}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md hover:shadow-amber-400/20 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Item</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
            }`}
          >
            Todos ({items.length})
          </button>
          {(Object.keys(CATEGORY_LABELS) as VNItemCategory[]).map((cat) => {
            const count = items.filter((i) => i.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  selectedCategory === cat
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white bg-slate-900 border border-slate-800'
                }`}
              >
                <span>{CATEGORY_LABELS[cat].label}</span>
                <span className="text-[10px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome ou ID..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 pl-9 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-500 mx-auto">
            <Package className="w-7 h-7" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Nenhum item encontrado</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {searchTerm || selectedCategory !== 'all'
                ? 'Nenhum item corresponde aos filtros selecionados.'
                : 'Crie seu primeiro item coletável ou adicione as predefinições recomendadas.'}
            </p>
          </div>
          <button
            onClick={handleStartCreate}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Criar Primeiro Item</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const usage = getItemUsage(item.id);
            const catInfo = CATEGORY_LABELS[item.category] || CATEGORY_LABELS.tool;

            return (
              <div
                key={item.id}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-4 flex flex-col justify-between transition-all group shadow-sm hover:shadow-xl"
              >
                <div className="space-y-3">
                  {/* Item Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-slate-950 border border-slate-800 group-hover:border-amber-400/50 flex items-center justify-center text-amber-400 shadow-inner shrink-0 transition-colors">
                        {renderItemIcon(item.icon, 'w-6 h-6')}
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors line-clamp-1">
                          {item.name}
                        </h4>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          ID: {item.id}
                        </div>
                      </div>
                    </div>

                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${catInfo.color}`}>
                      {catInfo.label.split(' / ')[0]}
                    </span>
                  </div>

                  {/* Lore Description */}
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  {/* Usability & Effects */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.usable ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>Usável no Footer</span>
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800">
                        Item Passivo
                      </span>
                    )}

                    {item.consumeOnUse && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        Consome ao Usar
                      </span>
                    )}

                    {item.variableEffectsOnUse &&
                      Object.entries(item.variableEffectsOnUse).map(([k, val]) => (
                        <span
                          key={k}
                          className="text-[10px] px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-mono"
                        >
                          {val >= 0 ? `+${val}` : val} {k}
                        </span>
                      ))}
                  </div>
                </div>

                {/* Footer and Usage Tracker */}
                <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <div className="text-[11px] text-slate-500 flex items-center gap-2">
                    <span title="Cenas/diálogos que recompensam este item">
                      🎁 {usage.rewardedIn} recompensas
                    </span>
                    <span className="text-slate-700">·</span>
                    <span title="Escolhas que exigem este item">
                      🔒 {usage.requiredIn} requisitos
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleStartEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                      title="Editar item"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteItem(item.id, item.name)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                      title="Excluir item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {editingItem ? 'Editar Item do Inventário' : 'Novo Item Coletável'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Configure os dados que aparecerão na mochila e no footer do jogador.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsCreating(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveItem} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Nome do Item *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Chave de Bronze Antiga"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Identificador Único (ID) *</label>
                  <input
                    type="text"
                    required
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    placeholder="Ex: item_chave_bronze"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Categoria do Item</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(CATEGORY_LABELS) as VNItemCategory[]).map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => setFormCategory(cat)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        formCategory === cat
                          ? 'border-amber-400 bg-amber-400/10 text-white font-bold'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs">{CATEGORY_LABELS[cat].label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Ícone Visual do Item</label>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {AVAILABLE_ICONS.map((ic) => {
                    const IconComp = ic.Icon;
                    const isSel = formIcon === ic.key;
                    return (
                      <button
                        type="button"
                        key={ic.key}
                        onClick={() => setFormIcon(ic.key)}
                        className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                          isSel
                            ? 'border-amber-400 bg-amber-400/10 text-amber-400 shadow-md scale-105'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <IconComp className="w-5 h-5" />
                        <span className="text-[10px]">{ic.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-semibold mb-1">Descrição & Lore</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Descreva detalhes, aparência e pistas sobre o que este item destranca..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Usability from Footer */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-white">Item Interativo / Usável</div>
                    <div className="text-[11px] text-slate-400">
                      Permite ao jogador clicar no item no Footer para inspecionar e usar.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={formUsable}
                    onChange={(e) => setFormUsable(e.target.checked)}
                    className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                  />
                </div>

                {formUsable && (
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Mensagem exibida ao usar</label>
                      <input
                        type="text"
                        value={formUseMessage}
                        onChange={(e) => setFormUseMessage(e.target.value)}
                        placeholder="Ex: Você bebe o tônico e recupera o fôlego..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Consumir e remover do inventário ao usar?</span>
                      <input
                        type="checkbox"
                        checked={formConsumeOnUse}
                        onChange={(e) => setFormConsumeOnUse(e.target.checked)}
                        className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                      />
                    </div>

                    {project.variables.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <div>
                          <label className="block text-slate-400 mb-1">Efeito em Atributo</label>
                          <select
                            value={formVariableKey}
                            onChange={(e) => setFormVariableKey(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white"
                          >
                            <option value="">Nenhum</option>
                            {project.variables.map((v) => (
                              <option key={v.id} value={v.key}>
                                {v.name} ({v.key})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-slate-400 mb-1">Valor do Ajuste (+ / -)</label>
                          <input
                            type="number"
                            value={formVariableDelta}
                            onChange={(e) => setFormVariableDelta(parseInt(e.target.value) || 0)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-amber-400 font-mono text-center"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-4 py-2 text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md"
                >
                  {editingItem ? 'Salvar Alterações' : 'Criar Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
