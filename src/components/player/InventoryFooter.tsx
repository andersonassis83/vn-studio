/**
 * VN Studio - Rodapé de Inventário & Atributos (Inventory Footer HUD)
 * Barra inferior interativa que exibe:
 * 1. Atributos selecionados pelo admin (showInFooter: true) com contadores em tempo real
 * 2. Itens colhidos durante a história com slots interativos, inspeção detalhada e uso direto
 * 3. Atalhos para abrir mochila completa, recolher/expandir footer e visualizar atributos detalhados
 */

import React, { useState } from 'react';
import {
  VNProject,
  VNInventoryItem,
  VNVariable,
} from '../../types/vn';
import { audioEngine } from '../../utils/audioEngine';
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
  Sparkle,
  Sliders,
  Check,
} from 'lucide-react';

interface InventoryFooterProps {
  project: VNProject;
  inventory: string[]; // List of item IDs currently held by player
  variables: Record<string, number>; // Current variable values in game
  onUseItem?: (item: VNInventoryItem) => void;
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
  onOpenAttributesModal,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedItemForInspect, setSelectedItemForInspect] = useState<VNInventoryItem | null>(null);
  const [showFullBackpackModal, setShowFullBackpackModal] = useState(false);

  // Filter variables that admin chose to show in footer
  const footerVariables: VNVariable[] = (project.variables || []).filter(
    (v) => v.showInFooter !== false && v.visibleToPlayer !== false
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

  // Inspect an item
  const handleInspectItem = (item: VNInventoryItem) => {
    audioEngine.playSfx('choice');
    setSelectedItemForInspect(item);
  };

  // Use an item from inspect modal
  const handleUse = (item: VNInventoryItem) => {
    if (onUseItem) {
      onUseItem(item);
      setSelectedItemForInspect(null);
    }
  };

  // Collapsed Minimalist Pill
  if (isCollapsed) {
    return (
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-25 flex items-center gap-2">
        <button
          onClick={() => {
            setIsCollapsed(false);
            audioEngine.playSfx('click');
          }}
          className="px-3 py-1.5 bg-slate-950/90 hover:bg-slate-900 border border-amber-400/30 text-amber-300 hover:text-white rounded-full text-[11px] font-semibold backdrop-blur-md shadow-2xl flex items-center gap-2 transition-all group"
          title="Expandir rodapé de inventário e atributos"
        >
          <Package className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
          <span>Inventário ({heldItems.length})</span>
          {footerVariables.length > 0 && (
            <span className="text-slate-400 font-mono">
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
      {/* Pinned Bottom Footer Bar */}
      <footer className="w-full bg-slate-950/92 backdrop-blur-xl border-t border-slate-800/90 z-20 shadow-2xl transition-all duration-300 select-none">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          {/* Left Side: Pinned Attributes Selected by Admin */}
          <div className="flex items-center gap-2 flex-wrap min-w-0">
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

          {/* Right Side: Inventory Item Slots */}
          <div className="flex items-center gap-3 shrink-0 ml-auto">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 uppercase font-bold tracking-wider shrink-0">
              <Package className="w-3.5 h-3.5 text-amber-400" />
              <span>Itens ({heldItems.length}):</span>
            </div>

            {/* Quick Item Slots in Footer */}
            <div className="flex items-center gap-1.5">
              {heldItems.length === 0 ? (
                <div className="text-[11px] text-slate-500 italic bg-slate-900/60 border border-slate-800/80 px-3 py-1 rounded-xl">
                  Mochila vazia
                </div>
              ) : (
                heldItems.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleInspectItem(item)}
                    className="group relative flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-amber-400/60 rounded-xl text-xs text-slate-200 transition-all shadow-sm hover:shadow-amber-400/10 hover:scale-105"
                    title={`Clique para inspecionar ${item.name}`}
                  >
                    <span className="text-amber-400 group-hover:scale-110 transition-transform">
                      {renderIcon(item.icon, 'Package', 'w-3.5 h-3.5')}
                    </span>
                    <span className="max-w-[100px] truncate font-medium text-[11px]">{item.name}</span>
                    {item.usable && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Item Usável" />
                    )}
                  </button>
                ))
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
                title="Abrir Mochila Completa"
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

      {/* Item Detail / Inspect Modal */}
      {selectedItemForInspect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setSelectedItemForInspect(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Item Artwork / Big Icon */}
            <div className="flex flex-col items-center justify-center pt-2">
              <div className="w-20 h-20 rounded-3xl bg-slate-950 border border-amber-400/40 flex items-center justify-center text-amber-400 shadow-xl mb-3">
                {renderIcon(selectedItemForInspect.icon, 'Package', 'w-10 h-10')}
              </div>
              <h3 className="text-base font-bold text-white text-center">
                {selectedItemForInspect.name}
              </h3>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-400 font-semibold mt-1 uppercase tracking-wider">
                {selectedItemForInspect.category}
              </span>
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

            {/* Actions */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setSelectedItemForInspect(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Guardar
              </button>

              {selectedItemForInspect.usable && (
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

      {/* Full Backpack Grid Modal */}
      {showFullBackpackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Mochila do Jogador</h3>
                  <p className="text-[11px] text-slate-400">
                    Todos os itens e pistas coletados durante a história ({heldItems.length} itens)
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowFullBackpackModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grid */}
            <div className="p-6 overflow-y-auto flex-1">
              {heldItems.length === 0 ? (
                <div className="p-12 text-center text-slate-500">
                  <Package className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p className="text-xs">Você ainda não coletou nenhum item.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {heldItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setShowFullBackpackModal(false);
                        handleInspectItem(item);
                      }}
                      className="p-3.5 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-amber-400/50 rounded-2xl flex items-center gap-3.5 cursor-pointer transition-all group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
                        {renderIcon(item.icon, 'Package', 'w-6 h-6')}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors truncate">
                          {item.name}
                        </h4>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-900 text-slate-400 font-mono mt-1 inline-block">
                          {item.category}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Clique em qualquer item para inspecionar detalhes ou usá-lo.
              </span>
              <button
                onClick={() => setShowFullBackpackModal(false)}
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
