/**
 * VN Studio - Rodapé de Inventário & Atributos (Inventory Footer HUD)
 * Barra inferior interativa com suporte a:
 * 1. Atributos selecionados pelo admin (showInFooter: true) com contadores em tempo real
 * 2. Itens colhidos com artes gráficas e ícones nos slots
 * 3. Fusão de itens via Drag and Drop nativo (Item A + Item B = Item C)
 * 4. Inspeção detalhada, uso de consumíveis e mochila completa
 */

import React, { useState } from 'react';
import {
  VNProject,
  VNInventoryItem,
  VNItemCategory,
  VNVariable,
} from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
import { resolveItemGraphicUrl } from '../../utils/itemArtwork';
import {
  getItemLifecycle,
  isItemActionableForUse,
  isVariableShownInFooter,
  itemHasAnyRecipe,
} from '../../utils/storyUtils';
import {
  Package,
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
  ChevronUp,
  ChevronDown,
  X,
  Flame,
  Eye,
  Heart,
  Brain,
  Zap,
  Award,
  Sliders,
  Combine,
  ArrowRight,
} from 'lucide-react';

interface InventoryFooterProps {
  project: VNProject;
  inventory: string[]; // List of item IDs currently held by player
  variables: Record<string, number>; // Current variable values in game
  onUseItem?: (item: VNInventoryItem) => { used: boolean; message?: string } | boolean | void;
  onCombineItems?: (itemAId: string, itemBId: string) => void;
  onOpenAttributesModal?: () => void;
}

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  Key,
  BookOpen,
  Search,
  FlaskConical,
  Gem,
  FileText,
  Compass,
  Coins,
  Shield,
  Sword,
  Sparkles,
  Flame,
  Eye,
  Heart,
  Brain,
  Zap,
  Award,
};

export const InventoryFooter: React.FC<InventoryFooterProps> = ({
  project,
  inventory,
  variables,
  onUseItem,
  onCombineItems,
  onOpenAttributesModal,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedItemForInspect, setSelectedItemForInspect] = useState<VNInventoryItem | null>(null);
  const [inspectBlockedMessage, setInspectBlockedMessage] = useState<string | null>(null);
  const [showFullBackpackModal, setShowFullBackpackModal] = useState(false);
  const [combiningWithItem, setCombiningWithItem] = useState<VNInventoryItem | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | VNItemCategory>('all');

  // Drag and Drop State
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  // Filter variables that admin chose to show in footer (must also be visibleToPlayer)
  const footerVariables: VNVariable[] = (project.variables || []).filter(
    (v) => isVariableShownInFooter(v)
  );

  // Map inventory IDs to project items
  const catalog = project.items || [];
  const heldItems: VNInventoryItem[] = inventory
    .map((id) => catalog.find((i) => i.id === id))
    .filter((i): i is VNInventoryItem => Boolean(i));

  // Render icon helper
  const renderIcon = (iconKey?: string, defaultKey = 'Package', sizeClass = 'w-4 h-4') => {
    const key = iconKey || defaultKey;
    const IconComp = ICON_MAP[key] || Package;
    return <IconComp className={sizeClass} />;
  };

  // Render item graphic or icon
  const renderItemVisual = (item: VNInventoryItem, sizeClass = 'w-5 h-5') => {
    const graphicUrl = resolveItemGraphicUrl(item);
    if (graphicUrl) {
      return (
        <img
          src={graphicUrl}
          alt={item.name}
          className={`${sizeClass} object-contain filter drop-shadow`}
        />
      );
    }
    return renderIcon(item.icon, 'Package', sizeClass);
  };

  // Inspect an item
  const handleInspectItem = (item: VNInventoryItem) => {
    audioEngine.playSfx('choice');
    setInspectBlockedMessage(null);
    setSelectedItemForInspect(item);
  };

  // Use an item from inspect modal (only closes when runtime confirms application)
  const handleUse = (item: VNInventoryItem) => {
    if (!onUseItem) return;
    const outcome = onUseItem(item);
    if (outcome === false) {
      setInspectBlockedMessage('Não foi possível usar este item neste contexto. O item e o estado da partida foram preservados.');
      return;
    }
    if (outcome && typeof outcome === 'object' && outcome.used === false) {
      setInspectBlockedMessage(outcome.message || 'Não foi possível usar este item neste contexto.');
      return;
    }
    setInspectBlockedMessage(null);
    setSelectedItemForInspect(null);
  };

  // Neutral property lookup (never reveals recipe partner or result prematurely)
  const isItemCombinable = (itemId: string): boolean =>
    itemHasAnyRecipe(itemId, project.itemRecipes);

  const CATEGORY_LABELS: Record<'all' | VNItemCategory, string> = {
    all: 'Todos',
    key: 'Chaves',
    clue: 'Pistas',
    document: 'Documentos',
    consumable: 'Consumíveis',
    tool: 'Ferramentas',
    collectible: 'Colecionáveis',
  };

  const filteredHeldItems =
    categoryFilter === 'all'
      ? heldItems
      : heldItems.filter((item) => item.category === categoryFilter);

  // Handle Drag Start
  const handleDragStart = (e: React.DragEvent, item: VNInventoryItem) => {
    e.dataTransfer.setData('text/plain', item.id);
    e.dataTransfer.effectAllowed = 'copyMove';
    setDraggedItemId(item.id);
  };

  const handleDragEnd = () => {
    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  const handleDragOver = (e: React.DragEvent, item: VNInventoryItem) => {
    e.preventDefault();
    if (draggedItemId && draggedItemId !== item.id) {
      e.dataTransfer.dropEffect = 'copy';
      if (dragOverItemId !== item.id) {
        setDragOverItemId(item.id);
      }
    }
  };

  const handleDragLeave = () => {
    setDragOverItemId(null);
  };

  const handleDrop = (e: React.DragEvent, targetItem: VNInventoryItem) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggedItemId;
    if (sourceId && sourceId !== targetItem.id) {
      if (onCombineItems) {
        onCombineItems(sourceId, targetItem.id);
      }
    }
    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  // Manual Click-based combination (Mobile/Accessibility friendly)
  const handleManualCombineSelect = (targetItem: VNInventoryItem) => {
    if (!combiningWithItem) return;
    if (combiningWithItem.id === targetItem.id) return;

    if (onCombineItems) {
      onCombineItems(combiningWithItem.id, targetItem.id);
    }
    setCombiningWithItem(null);
    setSelectedItemForInspect(null);
    setShowFullBackpackModal(false);
  };

  // Collapsed Minimalist Pill
  if (isCollapsed) {
    return (
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 max-w-[95vw]">
        <button
          onClick={() => {
            setIsCollapsed(false);
            audioEngine.playSfx('click');
          }}
          className="px-3.5 py-1.5 bg-slate-950/92 hover:bg-slate-900 border border-amber-400/40 text-amber-300 hover:text-white rounded-full text-[11px] font-semibold backdrop-blur-md shadow-2xl flex items-center gap-2 transition-all group whitespace-nowrap"
          title="Expandir rodapé de inventário e atributos"
        >
          <Package className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
          <span>Inventário ({heldItems.length})</span>
          {footerVariables.length > 0 && (
            <span className="text-slate-400 font-mono hidden xs:inline">
              · {footerVariables.length} Atributos
            </span>
          )}
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Pinned Bottom Footer Bar (globally accessible across ADV, NVL, PAC & Choices) */}
      <footer className="relative w-full shrink-0 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 z-40 shadow-2xl transition-all duration-300 select-none">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* Left Side: Pinned Attributes Selected by Admin */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 uppercase font-bold tracking-wider shrink-0 mr-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              <span>Atributos:</span>
            </div>

            {footerVariables.length === 0 ? (
              <span className="text-[11px] text-slate-500 italic">
                Nenhum atributo fixado no rodapé
              </span>
            ) : (
              footerVariables.map((v) => {
                const currentVal = variables[v.key] ?? v.initialValue;
                const color = v.color || '#f59e0b';

                return (
                  <div
                    key={v.id || v.key}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold shadow-sm transition-all duration-300 hover:scale-105"
                    style={{
                      backgroundColor: `${color}15`,
                      color: color,
                      border: `1px solid ${color}40`,
                    }}
                    title={`${v.name}: ${v.description || 'Métrica do jogador'}`}
                  >
                    <span className="opacity-90">{renderIcon(v.icon, 'Shield', 'w-3.5 h-3.5')}</span>
                    <span className="font-medium text-slate-200">{v.name}:</span>
                    <span className="font-mono font-bold text-white tracking-wide">{currentVal}</span>
                  </div>
                );
              })
            )}

            {onOpenAttributesModal && (
              <button
                onClick={onOpenAttributesModal}
                className="p-1 text-slate-500 hover:text-slate-300 rounded hover:bg-slate-900 transition-colors"
                title="Ver detalhes de todos os atributos"
              >
                <Sliders className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Side: Inventory Item Slots with Drag & Drop Fusion */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0 ml-auto">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
              <Package className="w-3.5 h-3.5 text-amber-400" />
              <span>Itens ({heldItems.length}):</span>
            </div>

            {/* Quick Item Slots in Footer */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {heldItems.length === 0 ? (
                <div className="text-[11px] text-slate-500 italic bg-slate-900/60 border border-slate-800/80 px-3 py-1 rounded-xl">
                  Mochila vazia
                </div>
              ) : (
                heldItems.slice(0, 4).map((item) => {
                  const isDragged = draggedItemId === item.id;
                  const isDragOver = dragOverItemId === item.id;

                  return (
                    <div
                      key={item.id}
                      draggable={true}
                      onDragStart={(e) => handleDragStart(e, item)}
                      onDragEnd={handleDragEnd}
                      onDragOver={(e) => handleDragOver(e, item)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, item)}
                      onClick={() => handleInspectItem(item)}
                      className={`group relative flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs text-slate-200 transition-all cursor-grab active:cursor-grabbing select-none ${
                        isDragged ? 'opacity-40 scale-95 border-amber-400' : ''
                      } ${
                        isDragOver
                          ? 'bg-amber-950/80 border-2 border-amber-400 scale-105 shadow-md'
                          : 'bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-amber-400/60'
                      }`}
                      title={`${item.name} · Arraste sobre outro item para tentar combinar`}
                    >
                      <span className="shrink-0 flex items-center justify-center">
                        {renderItemVisual(item, 'w-4 h-4')}
                      </span>
                      <span className="max-w-[85px] sm:max-w-[110px] truncate font-medium text-[11px]">
                        {item.name}
                      </span>

                      {/* Neutral drag-over drop cue (does not reveal valid recipe partners prematurely) */}
                      {isDragOver && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-400 text-slate-950 font-bold text-[9px] px-1.5 py-0.2 rounded-full uppercase shadow">
                          Soltar
                        </span>
                      )}

                      {isItemActionableForUse(item) && !isDragOver && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Item Usável" />
                      )}
                    </div>
                  );
                })
              )}

              {/* View all items button if more than 4 */}
              {heldItems.length > 4 && (
                <button
                  onClick={() => setShowFullBackpackModal(true)}
                  className="px-2 py-1 bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 border border-amber-400/30 rounded-xl text-[11px] font-bold transition-colors"
                >
                  +{heldItems.length - 4} mais
                </button>
              )}

              {/* Open Full Backpack Modal */}
              <button
                onClick={() => {
                  setShowFullBackpackModal(true);
                  audioEngine.playSfx('click');
                }}
                className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 rounded-xl transition-colors ml-1"
                title="Abrir Mochila Completa & Fusão"
              >
                <Package className="w-4 h-4" />
              </button>
            </div>

            {/* Collapse Button */}
            <button
              onClick={() => {
                setIsCollapsed(true);
                audioEngine.playSfx('click');
              }}
              className="p-1.5 text-slate-500 hover:text-slate-300 rounded-lg hover:bg-slate-900 transition-colors"
              title="Recolher rodapé (Modo Cinema)"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      {/* ============================================================== */}
      {/* ITEM DETAIL / INSPECT MODAL */}
      {/* ============================================================== */}
      {selectedItemForInspect && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setSelectedItemForInspect(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Item Artwork / Graphic */}
            <div className="flex flex-col items-center justify-center pt-2">
              <div className="w-24 h-24 rounded-3xl bg-slate-950 border border-amber-400/40 p-3 flex items-center justify-center text-amber-400 shadow-2xl mb-3">
                {renderItemVisual(selectedItemForInspect, 'w-16 h-16')}
              </div>
              <h3 className="text-base font-bold text-white text-center">
                {selectedItemForInspect.name}
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-400 font-semibold uppercase tracking-wider font-mono">
                  {CATEGORY_LABELS[selectedItemForInspect.category] || selectedItemForInspect.category}
                </span>
                {getItemLifecycle(selectedItemForInspect) === 'disposable' ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-950/70 text-rose-300 border border-rose-500/40 font-semibold">
                    Descartável
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-950/70 text-sky-300 border border-sky-500/40 font-semibold">
                    Permanente
                  </span>
                )}
                {isItemActionableForUse(selectedItemForInspect) && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-950/70 text-amber-300 border border-amber-500/40 font-semibold">
                    Usável
                  </span>
                )}
                {isItemCombinable(selectedItemForInspect.id) && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 font-semibold">
                    Combinável
                  </span>
                )}
              </div>
            </div>

            {/* Description / Lore */}
            <div className="p-4 bg-slate-950/80 rounded-2xl border border-slate-800/80">
              <p className="text-xs text-slate-300 leading-relaxed italic">
                &quot;{selectedItemForInspect.description}&quot;
              </p>
            </div>

            {/* Variable Effects Preview */}
            {selectedItemForInspect.variableEffectsOnUse && (
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Efeito ao usar:</span>
                <div className="flex gap-2">
                  {Object.entries(selectedItemForInspect.variableEffectsOnUse).map(([k, val]) => (
                    <span key={k} className="text-amber-400 font-mono font-bold">
                      {val >= 0 ? `+${val}` : val} {k}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Hint about Drag & Drop fusion */}
            <div className="p-2.5 bg-amber-400/5 rounded-xl border border-amber-400/20 flex items-center gap-2 text-[11px] text-amber-300">
              <Combine className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Dica: Arraste este item sobre outro na barra inferior ou na mochila para fundi-los!</span>
            </div>

            {/* Blocked / Impediment Notice */}
            {inspectBlockedMessage && (
              <div
                role="alert"
                className="p-3 bg-rose-950/70 rounded-xl border border-rose-500/50 text-xs text-rose-200 leading-relaxed"
              >
                {inspectBlockedMessage}
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                onClick={() => {
                  setInspectBlockedMessage(null);
                  setSelectedItemForInspect(null);
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Guardar
              </button>

              {/* Combine helper button for touch devices */}
              {heldItems.length > 1 && (
                <button
                  onClick={() => {
                    setCombiningWithItem(selectedItemForInspect);
                    setInspectBlockedMessage(null);
                    setSelectedItemForInspect(null);
                    setShowFullBackpackModal(true);
                  }}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5"
                >
                  <Combine className="w-3.5 h-3.5" />
                  <span>Combinar com...</span>
                </button>
              )}

              {onUseItem && isItemActionableForUse(selectedItemForInspect) && (
                <button
                  onClick={() => handleUse(selectedItemForInspect)}
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Usar Item</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* FULL BACKPACK GRID MODAL WITH DRAG & DROP FUSION */}
      {/* ============================================================== */}
      {showFullBackpackModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Mochila do Jogador</h3>
                  <p className="text-[11px] text-slate-400">
                    {combiningWithItem ? (
                      <span className="text-amber-400 font-bold">
                        Selecione outro item para combinar com &quot;{combiningWithItem.name}&quot;
                      </span>
                    ) : (
                      'Arraste e solte um item sobre outro para fundir ou clique para inspecionar'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {combiningWithItem && (
                  <button
                    onClick={() => setCombiningWithItem(null)}
                    className="px-2.5 py-1 text-[11px] bg-slate-800 text-slate-300 hover:text-white rounded-lg"
                  >
                    Cancelar Fusão
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowFullBackpackModal(false);
                    setCombiningWithItem(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Category Filter Bar */}
            {heldItems.length > 0 && (
              <div className="px-5 py-2.5 border-b border-slate-800/70 bg-slate-950/40 flex flex-wrap items-center gap-1.5">
                {(['all', 'key', 'clue', 'document', 'consumable', 'tool', 'collectible'] as Array<'all' | VNItemCategory>).map((cat) => {
                  const count =
                    cat === 'all'
                      ? heldItems.length
                      : heldItems.filter((i) => i.category === cat).length;
                  if (cat !== 'all' && count === 0) return null;
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors border ${
                        active
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Grid */}
            <div className="p-6 overflow-y-auto flex-1">
              {heldItems.length === 0 ? (
                <div className="p-12 text-center text-slate-500">
                  <Package className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p className="text-xs">Você ainda não coletou nenhum item.</p>
                </div>
              ) : filteredHeldItems.length === 0 ? (
                <div className="p-10 text-center text-slate-500">
                  <p className="text-xs">Nenhum item nesta categoria.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredHeldItems.map((item) => {
                    const isSourceCombining = combiningWithItem?.id === item.id;
                    const isDragged = draggedItemId === item.id;
                    const isDragOver = dragOverItemId === item.id;
                    const lifecycle = getItemLifecycle(item);
                    const combinable = isItemCombinable(item.id);

                    return (
                      <div
                        key={item.id}
                        draggable={!combiningWithItem}
                        onDragStart={(e) => handleDragStart(e, item)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleDragOver(e, item)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, item)}
                        onClick={() => {
                          if (combiningWithItem) {
                            handleManualCombineSelect(item);
                          } else {
                            setShowFullBackpackModal(false);
                            handleInspectItem(item);
                          }
                        }}
                        className={`p-3.5 rounded-2xl flex items-center gap-3.5 cursor-pointer transition-all relative select-none ${
                          isSourceCombining
                            ? 'bg-amber-950/40 border-2 border-amber-400 shadow-md ring-2 ring-amber-400/20'
                            : isDragOver
                            ? 'bg-amber-950/80 border-2 border-amber-400 scale-[1.02]'
                            : 'bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-amber-400/50'
                        } ${isDragged ? 'opacity-40' : ''}`}
                      >
                        <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 p-1">
                          {renderItemVisual(item, 'w-8 h-8')}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors truncate">
                            {item.name}
                          </h4>
                          <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {item.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 font-mono">
                              {CATEGORY_LABELS[item.category] || item.category}
                            </span>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                                lifecycle === 'disposable'
                                  ? 'bg-rose-950/70 text-rose-300 border border-rose-500/30'
                                  : 'bg-sky-950/70 text-sky-300 border border-sky-500/30'
                              }`}
                            >
                              {lifecycle === 'disposable' ? 'Descartável' : 'Permanente'}
                            </span>
                            {isItemActionableForUse(item) && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-950/70 text-amber-300 border border-amber-500/30 font-semibold">
                                Usável
                              </span>
                            )}
                            {combinable && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-500/30 font-semibold">
                                Combinável
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Arraste um item sobre outro para fundir, ou clique para inspecionar.
              </span>
              <button
                onClick={() => {
                  setShowFullBackpackModal(false);
                  setCombiningWithItem(null);
                }}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
