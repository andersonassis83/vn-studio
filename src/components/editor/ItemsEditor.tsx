/**
 * VN Studio - Editor de Itens & Sistema de Fusão (Crafting)
 * Permite ao criador cadastrar itens com artes gráficas e ícones,
 * gerenciar usabilidade, efeitos e configurar receitas de fusão (Item A + Item B = Item C).
 */

import React, { useState, useRef } from 'react';
import {
  VNProject,
  VNInventoryItem,
  VNItemRecipe,
  VNItemCategory,
  VNItemLifecycle,
} from '../../types/vn';
import { getItemLifecycle, shouldConsumeRecipeIngredient } from '../../utils/storyUtils';
import { audioEngine } from '../../utils/audioEngine';
import { PRESET_ITEMS, PRESET_ITEM_RECIPES } from '../../utils/fallbackRegistry';
import { ITEM_ARTWORKS, resolveItemGraphicUrl } from '../../utils/itemArtwork';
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
  Image as ImageIcon,
  Upload,
  Link as LinkIcon,
  Combine,
  Wand2,
  AlertTriangle,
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
  { key: 'FlaskConical', label: 'Poção/Frasco', Icon: FlaskConical },
  { key: 'Gem', label: 'Jóia/Relíquia', Icon: Gem },
  { key: 'FileText', label: 'Documento', Icon: FileText },
  { key: 'Compass', label: 'Bússola', Icon: Compass },
  { key: 'Coins', label: 'Moedas', Icon: Coins },
  { key: 'Shield', label: 'Escudo', Icon: Shield },
  { key: 'Sword', label: 'Espada', Icon: Sword },
  { key: 'Sparkles', label: 'Mágico', Icon: Sparkles },
];

export const ItemsEditor: React.FC<ItemsEditorProps> = ({ project, onChange }) => {
  const items = project.items || [];
  const recipes = project.itemRecipes || [];

  const [activeTab, setActiveTab] = useState<'items' | 'recipes'>('items');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [editingItem, setEditingItem] = useState<VNInventoryItem | null>(null);
  const [isCreatingItem, setIsCreatingItem] = useState<boolean>(false);
  const [showArtworkPickerModal, setShowArtworkPickerModal] = useState<boolean>(false);

  // Recipe Modal State
  const [isCreatingRecipe, setIsCreatingRecipe] = useState<boolean>(false);
  const [editingRecipe, setEditingRecipe] = useState<VNItemRecipe | null>(null);
  const [formRecipeA, setFormRecipeA] = useState<string>('');
  const [formRecipeB, setFormRecipeB] = useState<string>('');
  const [formRecipeResult, setFormRecipeResult] = useState<string>('');
  const [formRecipeMessage, setFormRecipeMessage] = useState<string>('');
  const [formRecipeConsume, setFormRecipeConsume] = useState<boolean>(true);
  const [formRecipeConsumeA, setFormRecipeConsumeA] = useState<boolean>(true);
  const [formRecipeConsumeB, setFormRecipeConsumeB] = useState<boolean>(true);
  const [formRecipeSfx, setFormRecipeSfx] = useState<string>('sparkle');

  // Item Form State
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState<VNItemCategory>('key');
  const [formLifecycle, setFormLifecycle] = useState<VNItemLifecycle>('permanent');
  const [formIcon, setFormIcon] = useState('Key');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formUsable, setFormUsable] = useState(false);
  const [formConsumeOnUse, setFormConsumeOnUse] = useState(false);
  const [formUseMessage, setFormUseMessage] = useState('');
  const [formVariableKey, setFormVariableKey] = useState('');
  const [formVariableDelta, setFormVariableDelta] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle local image upload -> Base64
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Por favor, selecione um arquivo de imagem válido (PNG, JPG, SVG, GIF, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setFormImageUrl(base64);
      audioEngine.playSfx('choice');
    };
    reader.readAsDataURL(file);
  };

  // Open item creation modal
  const handleStartCreateItem = () => {
    setFormId(`item_${Date.now()}`);
    setFormName('');
    setFormDesc('');
    setFormCategory('key');
    setFormLifecycle('permanent');
    setFormIcon('Key');
    setFormImageUrl(ITEM_ARTWORKS[0].svg);
    setFormUsable(false);
    setFormConsumeOnUse(false);
    setFormUseMessage('');
    setFormVariableKey(project.variables[0]?.key || '');
    setFormVariableDelta(1);
    setEditingItem(null);
    setIsCreatingItem(true);
    audioEngine.playSfx('click');
  };

  // Open item edit modal
  const handleStartEditItem = (item: VNInventoryItem) => {
    setFormId(item.id);
    setFormName(item.name);
    setFormDesc(item.description);
    setFormCategory(item.category);
    setFormLifecycle(getItemLifecycle(item));
    setFormIcon(item.icon);
    setFormImageUrl(item.imageUrl || resolveItemGraphicUrl(item) || '');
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
    setIsCreatingItem(true);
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
      lifecycle: formLifecycle,
      icon: formIcon,
      imageUrl: formImageUrl.trim() || undefined,
      usable: formUsable,
      consumeOnUse: formConsumeOnUse || formLifecycle === 'disposable',
      useMessage: formUseMessage.trim() || undefined,
      variableEffectsOnUse: Object.keys(effects).length > 0 ? effects : undefined,
    };

    let updatedItems: VNInventoryItem[];
    if (editingItem) {
      updatedItems = items.map((it) => (it.id === editingItem.id ? newItem : it));
    } else {
      updatedItems = [...items, newItem];
    }

    onChange({
      ...project,
      items: updatedItems,
    });

    audioEngine.playSfx('choice');
    setIsCreatingItem(false);
    setEditingItem(null);
  };

  // Delete Item
  const handleDeleteItem = (id: string) => {
    if (confirm('Deseja realmente excluir este item? Receitas de fusão que utilizam este item também serão afetadas.')) {
      audioEngine.playSfx('click');
      const updatedItems = items.filter((it) => it.id !== id);
      const updatedRecipes = recipes.filter((r) => r.itemAId !== id && r.itemBId !== id && r.resultItemId !== id);
      onChange({
        ...project,
        items: updatedItems,
        itemRecipes: updatedRecipes,
      });
    }
  };

  // Open Recipe Modal
  const handleStartCreateRecipe = () => {
    if (items.length < 2) {
      alert('Você precisa de pelo menos 2 itens cadastrados para criar uma receita de fusão!');
      return;
    }
    setEditingRecipe(null);
    setFormRecipeA(items[0]?.id || '');
    setFormRecipeB(items[1]?.id || items[0]?.id || '');
    setFormRecipeResult(items[2]?.id || items[0]?.id || '');
    setFormRecipeMessage('');
    setFormRecipeConsume(true);
    setFormRecipeConsumeA(true);
    setFormRecipeConsumeB(true);
    setFormRecipeSfx('sparkle');
    setIsCreatingRecipe(true);
    audioEngine.playSfx('click');
  };

  const handleStartEditRecipe = (recipe: VNItemRecipe) => {
    setEditingRecipe(recipe);
    setFormRecipeA(recipe.itemAId);
    setFormRecipeB(recipe.itemBId);
    setFormRecipeResult(recipe.resultItemId);
    setFormRecipeMessage(recipe.message || '');
    const consumeA = shouldConsumeRecipeIngredient(recipe, 'A');
    const consumeB = shouldConsumeRecipeIngredient(recipe, 'B');
    setFormRecipeConsume(consumeA && consumeB);
    setFormRecipeConsumeA(consumeA);
    setFormRecipeConsumeB(consumeB);
    setFormRecipeSfx(recipe.sfx || 'sparkle');
    setIsCreatingRecipe(true);
    audioEngine.playSfx('click');
  };

  const handleSaveRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRecipeA || !formRecipeB || !formRecipeResult) {
      alert('Por favor, selecione os dois itens para fundir e o item resultante.');
      return;
    }

    if (formRecipeA === formRecipeB) {
      if (!confirm('Você selecionou o mesmo item nos dois lados da fusão (ex: Item A + Item A = Item C). Deseja continuar?')) {
        return;
      }
    }

    const itemA = items.find((i) => i.id === formRecipeA);
    const itemB = items.find((i) => i.id === formRecipeB);
    const itemRes = items.find((i) => i.id === formRecipeResult);

    const defaultMsg = `Você combinou ${itemA?.name || 'Item 1'} com ${itemB?.name || 'Item 2'} e obteve ${itemRes?.name || 'Novo Item'}!`;

    const newRecipe: VNItemRecipe = {
      id: editingRecipe?.id || `recipe_${Date.now()}`,
      itemAId: formRecipeA,
      itemBId: formRecipeB,
      resultItemId: formRecipeResult,
      message: formRecipeMessage.trim() || defaultMsg,
      consumeIngredients: formRecipeConsumeA && formRecipeConsumeB,
      consumeItemA: formRecipeConsumeA,
      consumeItemB: formRecipeConsumeB,
      sfx: formRecipeSfx,
    };

    let updatedRecipes: VNItemRecipe[];
    if (editingRecipe) {
      updatedRecipes = recipes.map((r) => (r.id === editingRecipe.id ? newRecipe : r));
    } else {
      updatedRecipes = [...recipes, newRecipe];
    }

    onChange({
      ...project,
      itemRecipes: updatedRecipes,
    });

    audioEngine.playSfx('chime');
    setIsCreatingRecipe(false);
    setEditingRecipe(null);
  };

  const handleDeleteRecipe = (id: string) => {
    if (confirm('Deseja realmente remover esta receita de fusão?')) {
      audioEngine.playSfx('click');
      const updated = recipes.filter((r) => r.id !== id);
      onChange({
        ...project,
        itemRecipes: updated,
      });
    }
  };

  // Load Preset Items
  const handleLoadPresetItems = () => {
    audioEngine.playSfx('choice');
    const existingIds = new Set(items.map((i) => i.id));
    const newItems = PRESET_ITEMS.filter((p) => !existingIds.has(p.id));
    if (newItems.length === 0) {
      alert('Todos os itens de exemplo já estão cadastrados!');
      return;
    }
    onChange({
      ...project,
      items: [...items, ...newItems],
    });
  };

  // Load Preset Recipes
  const handleLoadPresetRecipes = () => {
    audioEngine.playSfx('choice');
    // Ensure required preset items exist
    const currentItemIds = new Set(items.map((i) => i.id));
    const missingPresetItems = PRESET_ITEMS.filter((p) => !currentItemIds.has(p.id));

    const existingRecipeIds = new Set(recipes.map((r) => r.id));
    const newRecipes = PRESET_ITEM_RECIPES.filter((r) => !existingRecipeIds.has(r.id));

    onChange({
      ...project,
      items: [...items, ...missingPresetItems],
      itemRecipes: [...recipes, ...newRecipes],
    });
  };

  // Filter items
  const filteredItems = items.filter((item) => {
    const matchesCat = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.id.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Render Icon / Graphic
  const renderItemGraphic = (item: { imageUrl?: string; icon?: string; name: string }, sizeClass = 'w-10 h-10') => {
    const graphicUrl = resolveItemGraphicUrl(item);
    if (graphicUrl) {
      return (
        <img
          src={graphicUrl}
          alt={item.name}
          className={`${sizeClass} object-contain filter drop-shadow-md`}
        />
      );
    }
    const iconObj = AVAILABLE_ICONS.find((ic) => ic.key === item.icon);
    const IconComp = iconObj?.Icon || Package;
    return <IconComp className="w-5 h-5 text-amber-400" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-amber-400" />
            <span>Sistema de Itens & Fusão (Crafting)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Cadastre itens únicos por ID (o runtime controla posse por ID exclusivo), defina gráficos e configure fusões via drag and drop no rodapé.
          </p>
        </div>

        {/* Top Actions */}
        <div className="flex items-center gap-2">
          {activeTab === 'items' ? (
            <>
              <button
                onClick={handleLoadPresetItems}
                className="px-3 py-1.5 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
                title="Carregar itens padrão de exemplo"
              >
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>Presets</span>
              </button>
              <button
                onClick={handleStartCreateItem}
                className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Item</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleLoadPresetRecipes}
                className="px-3 py-1.5 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors flex items-center gap-1.5"
                title="Carregar receitas de fusão de exemplo"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Carregar Receitas Exemplo</span>
              </button>
              <button
                onClick={handleStartCreateRecipe}
                className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Fusão (A + B = C)</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
        <button
          onClick={() => {
            setActiveTab('items');
            audioEngine.playSfx('click');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'items'
              ? 'bg-amber-400 text-slate-950 shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Catálogo de Itens ({items.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('recipes');
            audioEngine.playSfx('click');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'recipes'
              ? 'bg-amber-400 text-slate-950 shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Combine className="w-4 h-4" />
          <span>Fusão & Combinações ({recipes.length})</span>
          {recipes.length > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === 'recipes' ? 'bg-slate-950 text-amber-400' : 'bg-slate-800 text-amber-400'
              }`}
            >
              {recipes.length}
            </span>
          )}
        </button>
      </div>

      {/* Footer HUD dependency notice */}
      {project.settings?.showInventoryFooter === false &&
        (items.some((i) => i.usable) || recipes.length > 0) && (
          <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-700/60 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                O <strong>Rodapé de Mochila & Atributos</strong> está oculto nas configurações do projeto. Jogadores não conseguirão abrir a mochila para usar itens ou fundir receitas até que ele seja reativado.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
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
                    showInventoryFooter: true,
                  },
                })
              }
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] shrink-0"
            >
              Reativar Rodapé HUD
            </button>
          </div>
        )}

      {/* ============================================================== */}
      {/* TAB 1: ITEM CATALOG */}
      {/* ============================================================== */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all ${
                  selectedCategory === 'all'
                    ? 'border-amber-400 bg-amber-400/10 text-amber-400'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                }`}
              >
                Todos ({items.length})
              </button>
              {(Object.keys(CATEGORY_LABELS) as VNItemCategory[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'border-amber-400 bg-amber-400/10 text-amber-400'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {CATEGORY_LABELS[cat].label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar itens..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-800 rounded-2xl bg-slate-950/40">
              <Package className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-white mb-1">Nenhum item encontrado</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mb-4">
                Cadastre chaves, pistas, poções, diários e relíquias para enriquecer as escolhas do jogo e o footer de inventário.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={handleLoadPresetItems}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors"
                >
                  Carregar Itens Padrão
                </button>
                <button
                  onClick={handleStartCreateItem}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md"
                >
                  Cadastrar Primeiro Item
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => {
                const badge = CATEGORY_LABELS[item.category] || CATEGORY_LABELS.key;
                const graphicUrl = resolveItemGraphicUrl(item);

                return (
                  <div
                    key={item.id}
                    className="p-4 bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all shadow-sm flex flex-col justify-between group"
                  >
                    <div>
                      {/* Top info & Badge */}
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-slate-950 border border-slate-800 group-hover:border-amber-400/40 flex items-center justify-center shrink-0 p-1.5 shadow-inner">
                            {renderItemGraphic(item, 'w-10 h-10')}
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                              {item.name}
                            </h4>
                            <span className="text-[10px] font-mono text-slate-500">ID: {item.id}</span>
                          </div>
                        </div>

                        <span
                          className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-full border ${badge.color}`}
                        >
                          {badge.label.split('/')[0]}
                        </span>
                      </div>

                      {/* Description */}
                      <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed mb-3">
                        {item.description}
                      </p>

                      {/* Graphic status pill */}
                      {item.imageUrl && (
                        <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded-md mb-2 w-fit">
                          <ImageIcon className="w-3 h-3" />
                          <span>Arte Gráfica Personalizada</span>
                        </div>
                      )}

                      {/* Usage / Effects tags */}
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800/60">
                        {item.usable ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 font-semibold flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Usável {item.consumeOnUse ? '(Consumível)' : ''}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-950 text-slate-500 border border-slate-800">
                            Apenas Colecionável
                          </span>
                        )}

                        {item.variableEffectsOnUse && (
                          <div className="flex gap-1">
                            {Object.entries(item.variableEffectsOnUse).map(([k, d]) => (
                              <span
                                key={k}
                                className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400 border border-amber-400/30 font-mono font-bold"
                              >
                                {d >= 0 ? `+${d}` : d} {k}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleStartEditItem(item)}
                        className="px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 rounded-xl transition-colors"
                        title="Excluir item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: FUSION / RECIPES (ITEM A + ITEM B = ITEM C) */}
      {/* ============================================================== */}
      {activeTab === 'recipes' && (
        <div className="space-y-4">
          <div className="p-4 bg-amber-400/5 border border-amber-400/20 rounded-2xl flex items-start gap-3">
            <Combine className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white block font-semibold mb-0.5">
                Como funciona a Fusão de Itens no VN Studio:
              </strong>
              No inventário durante o jogo, o jogador pode <span className="text-amber-400 font-bold">arrastar e soltar (Drag and Drop)</span> um item sobre outro. Se houver uma regra cadastrada abaixo (independente da ordem: A+B ou B+A), os itens originais são combinados para forjar o <strong>Item C</strong>, tocando efeitos visuais e sonoros na tela!
            </div>
          </div>

          {recipes.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-800 rounded-2xl bg-slate-950/40">
              <Combine className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-white mb-1">Nenhuma receita de fusão configurada</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mb-4">
                Crie combinações como: <strong>Lupa + Diário Rasgado = Diário Decifrado</strong> ou <strong>Chave Antiga + Óleo = Chave Mestra</strong>.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={handleLoadPresetRecipes}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors"
                >
                  Carregar Receitas Exemplo
                </button>
                <button
                  onClick={handleStartCreateRecipe}
                  className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md"
                >
                  Criar Nova Receita
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {recipes.map((recipe) => {
                const itemA = items.find((i) => i.id === recipe.itemAId);
                const itemB = items.find((i) => i.id === recipe.itemBId);
                const itemResult = items.find((i) => i.id === recipe.resultItemId);

                return (
                  <div
                    key={recipe.id}
                    className="p-4 bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-2xl transition-all shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    {/* Visual Fusion Equation: Item A + Item B = Item C */}
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {/* Ingredient A */}
                      <div className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800">
                        <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                          {itemA ? renderItemGraphic(itemA, 'w-6 h-6') : <Package className="w-4 h-4 text-slate-600" />}
                        </div>
                        <span className="text-xs font-bold text-white max-w-[120px] truncate">
                          {itemA?.name || recipe.itemAId}
                        </span>
                      </div>

                      <span className="text-base font-bold text-amber-400 px-1">+</span>

                      {/* Ingredient B */}
                      <div className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800">
                        <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                          {itemB ? renderItemGraphic(itemB, 'w-6 h-6') : <Package className="w-4 h-4 text-slate-600" />}
                        </div>
                        <span className="text-xs font-bold text-white max-w-[120px] truncate">
                          {itemB?.name || recipe.itemBId}
                        </span>
                      </div>

                      <ArrowRight className="w-4 h-4 text-amber-400 mx-1 shrink-0" />

                      {/* Result Item C */}
                      <div className="flex items-center gap-2 p-2 bg-amber-400/10 rounded-xl border border-amber-400/40 shadow-sm">
                        <div className="w-8 h-8 rounded-lg bg-slate-950 flex items-center justify-center shrink-0">
                          {itemResult ? renderItemGraphic(itemResult, 'w-6 h-6') : <Sparkles className="w-4 h-4 text-amber-400" />}
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-amber-300 max-w-[150px] truncate block">
                            {itemResult?.name || recipe.resultItemId}
                          </span>
                          <span className="text-[9px] text-amber-400/70 font-mono">Resultado da Fusão</span>
                        </div>
                      </div>
                    </div>

                    {/* Details & Actions */}
                    <div className="flex items-center justify-between md:justify-end gap-3 w-full md:w-auto pt-2 md:pt-0 border-t md:border-t-0 border-slate-800">
                      <div className="text-left md:text-right">
                        <span className="text-[10px] text-slate-400 block max-w-xs truncate italic">
                          &quot;{recipe.message}&quot;
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono">
                          {recipe.consumeIngredients ? 'Consome ingredientes originais' : 'Mantém ingredientes no inventário'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleStartEditRecipe(recipe)}
                          className="p-2 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
                          title="Editar receita"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteRecipe(recipe.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 rounded-xl transition-colors"
                          title="Excluir receita"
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
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ITEM CREATION / EDITING */}
      {/* ============================================================== */}
      {isCreatingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">
                  {editingItem ? 'Editar Item do Jogo' : 'Cadastrar Novo Item'}
                </h3>
              </div>
              <button
                onClick={() => setIsCreatingItem(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveItem} className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Nome do Item *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Chave Antiga de Bronze"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1">ID Único (Script / JSON)</label>
                  <input
                    type="text"
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    placeholder="Ex: chave_portao_principal"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Graphic Representation Section */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                      <span>Arte Gráfica Representativa no Inventário</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Você pode usar um gráfico vetorial integrado, carregar imagem do seu PC ou colar um link.
                    </p>
                  </div>

                  {/* Thumbnail Preview */}
                  <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-amber-400/40 p-1 flex items-center justify-center shrink-0 shadow-lg">
                    {formImageUrl ? (
                      <img
                        src={formImageUrl}
                        alt="Preview"
                        className="w-full h-full object-contain filter drop-shadow"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-slate-600" />
                    )}
                  </div>
                </div>

                {/* Upload or Preset Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowArtworkPickerModal(true)}
                    className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>Escolher Arte da Biblioteca ({ITEM_ARTWORKS.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 border border-slate-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    <span>Upload do Computador (PNG/SVG/JPG)</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  {formImageUrl && (
                    <button
                      type="button"
                      onClick={() => setFormImageUrl('')}
                      className="px-2.5 py-1.5 text-slate-500 hover:text-rose-400 text-xs transition-colors"
                    >
                      Limpar Arte
                    </button>
                  )}
                </div>

                {/* Direct Image URL input */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Ou cole uma URL externa / Base64</label>
                  <input
                    type="text"
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://... ou data:image/..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono text-[11px] placeholder-slate-600"
                  />
                </div>
              </div>

              {/* Category */}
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

              {/* Explicit Item Lifecycle */}
              <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <label className="block text-slate-300 font-semibold">Ciclo de Vida do Item</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormLifecycle('permanent')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formLifecycle === 'permanent'
                        ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-bold text-xs">Permanente</div>
                    <div className="text-[10px] opacity-80">Ferramentas, chaves e pistas reutilizáveis</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormLifecycle('disposable')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      formLifecycle === 'disposable'
                        ? 'border-rose-400 bg-rose-500/15 text-rose-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-bold text-xs">Descartável</div>
                    <div className="text-[10px] opacity-80">Desaparece após cumprir sua função</div>
                  </button>
                </div>
              </div>

              {/* Fallback Lucide Icon */}
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Ícone Simbólico (Fallback)</label>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {AVAILABLE_ICONS.map((ic) => {
                    const IconComp = ic.Icon;
                    const isSel = formIcon === ic.key;
                    return (
                      <button
                        type="button"
                        key={ic.key}
                        onClick={() => setFormIcon(ic.key)}
                        className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                          isSel
                            ? 'border-amber-400 bg-amber-400/10 text-amber-400 shadow-md scale-105'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                        <span className="text-[10px]">{ic.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description */}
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

              {/* Usability & Attributes */}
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
                  onClick={() => setIsCreatingItem(false)}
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

      {/* ============================================================== */}
      {/* MODAL: PRESET ARTWORK PICKER */}
      {/* ============================================================== */}
      {showArtworkPickerModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Galeria de Artes Gráficas de Itens</h3>
              </div>
              <button
                onClick={() => setShowArtworkPickerModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[60vh] overflow-y-auto p-1">
              {ITEM_ARTWORKS.map((art) => (
                <button
                  type="button"
                  key={art.id}
                  onClick={() => {
                    setFormImageUrl(art.svg);
                    setShowArtworkPickerModal(false);
                    audioEngine.playSfx('choice');
                  }}
                  className="p-3 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-amber-400/60 rounded-2xl flex flex-col items-center justify-center gap-2 transition-all group text-center"
                >
                  <div className="w-16 h-16 rounded-xl bg-slate-900 flex items-center justify-center p-2 group-hover:scale-105 transition-transform">
                    <img src={art.svg} alt={art.name} className="w-full h-full object-contain filter drop-shadow" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-200 group-hover:text-amber-400 transition-colors line-clamp-1">
                    {art.name}
                  </span>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowArtworkPickerModal(false)}
                className="px-4 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-white rounded-xl"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: RECIPE (FUSION) CREATION / EDITING */}
      {/* ============================================================== */}
      {isCreatingRecipe && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in duration-150">
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2">
                <Combine className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">
                  {editingRecipe ? 'Editar Receita de Fusão' : 'Nova Receita de Fusão (A + B = C)'}
                </h3>
              </div>
              <button
                onClick={() => setIsCreatingRecipe(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveRecipe} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-slate-300 leading-relaxed text-[11px]">
                Defina os dois itens que, quando combinados (arrastando um sobre o outro no inventário), resultarão na criação de um terceiro item.
              </div>

              {/* Ingredients and Result Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                {/* Item A */}
                <div className="space-y-1.5">
                  <label className="block text-slate-400 font-bold">1º Ingrediente (Item A) *</label>
                  <select
                    value={formRecipeA}
                    onChange={(e) => setFormRecipeA(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-medium text-xs focus:border-amber-400"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  {/* Item A preview */}
                  {items.find((i) => i.id === formRecipeA) && (
                    <div className="p-2 bg-slate-950 rounded-xl border border-slate-800 flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-900 p-1 flex items-center justify-center shrink-0">
                        {renderItemGraphic(items.find((i) => i.id === formRecipeA)!, 'w-6 h-6')}
                      </div>
                      <span className="text-[11px] text-slate-300 truncate">
                        {items.find((i) => i.id === formRecipeA)?.name}
                      </span>
                    </div>
                  )}
                </div>

                {/* Item B */}
                <div className="space-y-1.5">
                  <label className="block text-slate-400 font-bold">2º Ingrediente (Item B) *</label>
                  <select
                    value={formRecipeB}
                    onChange={(e) => setFormRecipeB(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-medium text-xs focus:border-amber-400"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  {/* Item B preview */}
                  {items.find((i) => i.id === formRecipeB) && (
                    <div className="p-2 bg-slate-950 rounded-xl border border-slate-800 flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-900 p-1 flex items-center justify-center shrink-0">
                        {renderItemGraphic(items.find((i) => i.id === formRecipeB)!, 'w-6 h-6')}
                      </div>
                      <span className="text-[11px] text-slate-300 truncate">
                        {items.find((i) => i.id === formRecipeB)?.name}
                      </span>
                    </div>
                  )}
                </div>

                {/* Item Result */}
                <div className="space-y-1.5">
                  <label className="block text-amber-400 font-bold">Item Criado (Item C) *</label>
                  <select
                    value={formRecipeResult}
                    onChange={(e) => setFormRecipeResult(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-amber-400/60 rounded-xl px-2.5 py-2 text-amber-300 font-medium text-xs focus:border-amber-400"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </select>
                  {/* Result preview */}
                  {items.find((i) => i.id === formRecipeResult) && (
                    <div className="p-2 bg-amber-400/10 rounded-xl border border-amber-400/40 flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-950 p-1 flex items-center justify-center shrink-0">
                        {renderItemGraphic(items.find((i) => i.id === formRecipeResult)!, 'w-6 h-6')}
                      </div>
                      <span className="text-[11px] text-amber-300 font-bold truncate">
                        {items.find((i) => i.id === formRecipeResult)?.name}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Message */}
              <div>
                <label className="block text-slate-400 font-semibold mb-1">
                  Mensagem de Sucesso ao Fundir
                </label>
                <textarea
                  rows={2}
                  value={formRecipeMessage}
                  onChange={(e) => setFormRecipeMessage(e.target.value)}
                  placeholder="Ex: Ao usar a lupa sobre o fragmento do diário, letras brilhantes em tinta invisível foram reveladas!"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Options */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <div className="text-[11px] font-semibold text-white">Consumo Individual dos Ingredientes</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 p-2.5 bg-slate-900 border border-slate-800 rounded-xl cursor-pointer">
                    <span className="text-[11px] text-slate-300 truncate">
                      Consumir A ({items.find((i) => i.id === formRecipeA)?.name || 'Item A'})
                    </span>
                    <input
                      type="checkbox"
                      checked={formRecipeConsumeA}
                      onChange={(e) => {
                        setFormRecipeConsumeA(e.target.checked);
                        setFormRecipeConsume(e.target.checked && formRecipeConsumeB);
                      }}
                      className="w-4 h-4 accent-amber-400 rounded cursor-pointer shrink-0"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 bg-slate-900 border border-slate-800 rounded-xl cursor-pointer">
                    <span className="text-[11px] text-slate-300 truncate">
                      Consumir B ({items.find((i) => i.id === formRecipeB)?.name || 'Item B'})
                    </span>
                    <input
                      type="checkbox"
                      checked={formRecipeConsumeB}
                      onChange={(e) => {
                        setFormRecipeConsumeB(e.target.checked);
                        setFormRecipeConsume(formRecipeConsumeA && e.target.checked);
                      }}
                      className="w-4 h-4 accent-amber-400 rounded cursor-pointer shrink-0"
                    />
                  </label>
                </div>
                <p className="text-[10px] text-slate-500">
                  Desmarque ferramentas permanentes (ex: Lupa) e marque materiais descartáveis (ex: Óleo, Selo). Compatível com qualquer ordem (A+B ou B+A).
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <span className="text-slate-400 font-semibold">Efeito Sonoro (SFX) ao Fundir</span>
                  <select
                    value={formRecipeSfx}
                    onChange={(e) => {
                      setFormRecipeSfx(e.target.value);
                      audioEngine.playSfx(e.target.value as any);
                    }}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white"
                  >
                    <option value="sparkle">sparkle (Mágico / Descoberta)</option>
                    <option value="chime">chime (Sino de Conquista)</option>
                    <option value="choice">choice (Clique Sutil)</option>
                    <option value="dramatic">dramatic (Impacto Dramático)</option>
                  </select>
                </div>
              </div>

              {/* Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingRecipe(false)}
                  className="px-4 py-2 text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md"
                >
                  {editingRecipe ? 'Salvar Receita' : 'Criar Receita de Fusão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
