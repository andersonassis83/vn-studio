/**
 * VN Studio - Master Asset Library & Media Banks Manager
 * Comprehensive visual management of Characters, Backgrounds, Visual Effects, BGMs, and SFX.
 * Supports local file uploads (Base64) and external links (GitHub raw, CDNs).
 */

import React, { useState, useRef, useMemo } from 'react';
import {
  VNAssetLibrary,
  AssetCharacter,
  AssetBackground,
  AssetEffect,
  AssetAudio,
  AssetSfx,
  AssetSourceType,
} from '../../types/assets';
import { EditorLocateTarget, VNProject } from '../../types/vn';
import {
  getAssetLibrary,
  saveAssetLibrary,
  addAssetToBank,
  removeAssetFromBank,
  resetAssetLibrary,
  readFileAsDataUrl,
  exportAssetLibraryToJson,
  importAssetLibraryFromJson,
} from '../../utils/assetLibraryStorage';
import {
  applyAutoMockupsToProject,
  buildAssetManifest,
  generateAssetMockupDataUrl,
  replaceAssetGloballyInProject,
  scanProjectAssetUsages,
} from '../../utils/assetManager';
import { sanitizeProjectSlug, triggerTextDownload } from '../../utils/gameExporter';
import { audioEngine } from '../../utils/audioEngine';
import {
  Users,
  Image as ImageIcon,
  Sparkles,
  Music,
  Volume2,
  Plus,
  Upload,
  Download,
  Trash2,
  Play,
  Square,
  Search,
  ExternalLink,
  RotateCcw,
  Check,
  Tag,
  Eye,
  X,
  FileAudio,
  FileImage,
  Layers,
  HelpCircle,
  Copy,
  FileJson,
  Wand2,
  RefreshCw,
  MapPin,
} from 'lucide-react';

interface AssetLibraryManagerProps {
  onClose?: () => void;
  onSelectAsset?: (type: 'character' | 'background' | 'effect' | 'audio' | 'sfx', asset: any) => void;
  project?: VNProject;
  onProjectChange?: (updated: VNProject) => void;
  onLocateElement?: (target: EditorLocateTarget) => void;
}

export const AssetLibraryManager: React.FC<AssetLibraryManagerProps> = ({
  onClose,
  onSelectAsset,
  project,
  onProjectChange,
  onLocateElement,
}) => {
  const [library, setLibrary] = useState<VNAssetLibrary>(() => getAssetLibrary());
  const [activeTab, setActiveTab] = useState<
    'characters' | 'backgrounds' | 'effects' | 'audio' | 'sfx' | 'audit'
  >('characters');
  const [replaceModal, setReplaceModal] = useState<{
    oldRef: string;
    label: string;
    newRef: string;
  } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // New / Edit Asset Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<'upload' | 'url'>('upload');
  const [formData, setFormData] = useState({
    name: '',
    roleOrCategory: '',
    description: '',
    url: '',
    color: '#38bdf8',
    blendMode: 'normal' as AssetEffect['blendMode'],
    effectType: 'image' as AssetEffect['type'],
    tags: '',
    expressions: {} as NonNullable<AssetCharacter['expressions']>,
  });
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonImportRef = useRef<HTMLInputElement>(null);

  const refreshLibrary = () => {
    setLibrary(getAssetLibrary());
  };

  // Audio preview handler
  const handleTogglePlayAudio = (item: AssetAudio | AssetSfx) => {
    if (playingAudioId === item.id) {
      audioEngine.stopBgm();
      setPlayingAudioId(null);
    } else {
      audioEngine.stopBgm();
      if (item.type === 'synth') {
        if ('mood' in item) {
          audioEngine.playBgm(item.url);
        } else {
          audioEngine.playSfx(item.url as any);
        }
      } else {
        if ('mood' in item) {
          audioEngine.playBgm(item.url);
        } else {
          audioEngine.playSfx(item.url);
        }
      }
      setPlayingAudioId(item.id);
    }
  };

  // Local File Upload Handler for Form
  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFilePreview(dataUrl);
      setFormData((prev) => ({
        ...prev,
        url: dataUrl,
        name: prev.name || file.name.replace(/\.[^/.]+$/, ''),
      }));
    } catch {
      alert('Erro ao carregar arquivo local.');
    }
  };

  const openEditCharacterModal = (char: AssetCharacter) => {
    setActiveTab('characters');
    setEditingCharacterId(char.id);
    setAddMode(char.sourceType === 'external' ? 'url' : 'upload');
    setFormData({
      name: char.name,
      roleOrCategory: char.role,
      description: '',
      url: char.avatar,
      color: char.color || '#38bdf8',
      blendMode: 'normal',
      effectType: 'image',
      tags: (char.tags || []).join(', '),
      expressions: { ...(char.expressions || {}) },
    });
    setFilePreview(char.avatar);
    setShowAddModal(true);
  };

  const handleExpressionUpload = async (
    exprKey: keyof NonNullable<AssetCharacter['expressions']>,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormData((prev) => ({
        ...prev,
        expressions: { ...prev.expressions, [exprKey]: dataUrl },
      }));
    } catch {
      alert('Erro ao carregar sprite da expressão.');
    }
  };

  // Submit New or Edited Asset to Bank
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.url.trim()) {
      alert('Preencha o nome e selecione um arquivo ou insira uma URL.');
      return;
    }

    const tagsArray = formData.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const isLocal = formData.url.startsWith('data:');
    const sourceType: AssetSourceType = isLocal ? 'local' : 'external';
    const timestamp = Date.now();

    if (activeTab === 'characters') {
      const existingChar = editingCharacterId
        ? library.characters.find((c) => c.id === editingCharacterId)
        : undefined;
      const newChar: AssetCharacter = {
        id: editingCharacterId || `char_custom_${timestamp}`,
        name: formData.name.trim(),
        role: formData.roleOrCategory.trim() || 'Personagem Customizado',
        avatar: formData.url,
        sourceType: existingChar?.sourceType || sourceType,
        color: formData.color,
        expressions: formData.expressions,
        tags: tagsArray.length > 0 ? tagsArray : ['custom'],
        createdAt: existingChar?.createdAt || timestamp,
      };
      addAssetToBank('characters', newChar);
    } else if (activeTab === 'backgrounds') {
      const newBg: AssetBackground = {
        id: `bg_custom_${timestamp}`,
        name: formData.name.trim(),
        category: (formData.roleOrCategory as any) || 'personalizado',
        url: formData.url,
        type: formData.effectType === 'video' ? 'video' : 'image',
        sourceType,
        description: formData.description.trim() || 'Cenário adicionado pelo criador',
        tags: tagsArray.length > 0 ? tagsArray : ['custom'],
        createdAt: timestamp,
      };
      addAssetToBank('backgrounds', newBg);
    } else if (activeTab === 'effects') {
      const newEff: AssetEffect = {
        id: `eff_custom_${timestamp}`,
        name: formData.name.trim(),
        type: formData.effectType,
        url: formData.url,
        sourceType,
        blendMode: formData.blendMode,
        opacity: 0.85,
        loop: true,
        description: formData.description.trim() || 'Efeito visual com transparência alpha',
        tags: tagsArray.length > 0 ? tagsArray : ['efeito'],
        createdAt: timestamp,
      };
      addAssetToBank('effects', newEff);
    } else if (activeTab === 'audio') {
      const newAud: AssetAudio = {
        id: `bgm_custom_${timestamp}`,
        name: formData.name.trim(),
        category: (formData.roleOrCategory as any) || 'personalizado',
        type: 'url',
        url: formData.url,
        sourceType,
        mood: formData.description.trim() || 'Trilha sonora personalizada',
        tags: tagsArray.length > 0 ? tagsArray : ['musica'],
        createdAt: timestamp,
      };
      addAssetToBank('audio', newAud);
    } else if (activeTab === 'sfx') {
      const newSfx: AssetSfx = {
        id: `sfx_custom_${timestamp}`,
        name: formData.name.trim(),
        category: (formData.roleOrCategory as any) || 'personalizado',
        type: 'url',
        url: formData.url,
        sourceType,
        description: formData.description.trim() || 'Efeito sonoro personalizado',
        tags: tagsArray.length > 0 ? tagsArray : ['sfx'],
        createdAt: timestamp,
      };
      addAssetToBank('sfx', newSfx);
    }

    refreshLibrary();
    audioEngine.playSfx('choice');
    setShowAddModal(false);
    setEditingCharacterId(null);
    setFormData({
      name: '',
      roleOrCategory: '',
      description: '',
      url: '',
      color: '#38bdf8',
      blendMode: 'normal',
      effectType: 'image',
      tags: '',
      expressions: {},
    });
    setFilePreview(null);
  };

  // Delete asset handler
  const handleDeleteAsset = (id: string, name: string) => {
    if (activeTab === 'audit') return;
    if (confirm(`Deseja remover "${name}" do banco de dados de mídias?`)) {
      removeAssetFromBank(activeTab, id);
      refreshLibrary();
      audioEngine.playSfx('page_turn');
    }
  };

  const projectAssetAudit = useMemo(() => {
    if (!project) return [];
    return scanProjectAssetUsages(project, library);
  }, [project, library]);

  const missingAssetsCount = useMemo(
    () => projectAssetAudit.filter((a) => a.status === 'missing').length,
    [projectAssetAudit]
  );

  const countUsagesFor = (id: string, url?: string): number => {
    let total = 0;
    projectAssetAudit.forEach((a) => {
      if (a.refValue === id || (url && a.refValue === url)) {
        total += a.usages.length;
      }
    });
    return total;
  };

  const handleExportManifest = () => {
    const manifest = buildAssetManifest(library, project);
    const slug = project ? sanitizeProjectSlug(project.title) : 'banco_global';
    triggerTextDownload(
      JSON.stringify(manifest, null, 2),
      `${slug}_asset_manifest.json`
    );
    audioEngine.playSfx('chime');
    setFeedbackMsg('Manifesto JSON de recursos exportado com sucesso!');
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const handleApplyAutoMockups = () => {
    if (!project || !onProjectChange) return;
    const res = applyAutoMockupsToProject(project, library);
    if (res.appliedCount === 0) {
      setFeedbackMsg('Nenhum recurso ausente ou pendente encontrado no projeto ativo.');
      setTimeout(() => setFeedbackMsg(null), 3000);
      return;
    }
    onProjectChange(res.updatedProject);
    audioEngine.playSfx('chime');
    setFeedbackMsg(`${res.appliedCount} mockup(s) SVG automático(s) aplicados aos recursos pendentes.`);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handleConfirmGlobalReplace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !onProjectChange || !replaceModal || !replaceModal.newRef.trim()) return;
    const res = replaceAssetGloballyInProject(
      project,
      replaceModal.oldRef,
      replaceModal.newRef.trim()
    );
    onProjectChange(res.updatedProject);
    setReplaceModal(null);
    audioEngine.playSfx('chime');
    setFeedbackMsg(`Substituição global concluída em ${res.replacementsCount} referência(s) do projeto!`);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Import JSON library
  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const res = importAssetLibraryFromJson(content);
      if (res.success) {
        refreshLibrary();
        audioEngine.playSfx('chime');
        setFeedbackMsg(`Biblioteca importada com sucesso (${res.totalImported} itens mesclados).`);
        setTimeout(() => setFeedbackMsg(null), 3500);
      } else {
        alert(res.error || 'Erro ao importar arquivo JSON de mídias.');
      }
    };
    reader.readAsText(file);
  };

  // Filter items in active bank
  const items = activeTab === 'audit' ? [] : library[activeTab];
  const filteredItems = items.filter((item: any) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const nameMatch = item.name?.toLowerCase().includes(term);
    const descMatch = (item.description || item.role || item.mood)?.toLowerCase().includes(term);
    const tagMatch = item.tags?.some((t: string) => t.toLowerCase().includes(term));
    return nameMatch || descMatch || tagMatch;
  });

  return (
    <div className="w-full bg-slate-950 text-slate-100 flex flex-col rounded-3xl border border-slate-800 shadow-2xl overflow-hidden min-h-[640px]">
      {/* Top Header */}
      <div className="px-6 py-5 border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-serif-novel text-xs tracking-wider text-amber-400 font-bold">
              VN STUDIO
            </span>
            <span className="text-slate-600">/</span>
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-400" />
              <span>Banco de Recursos & Mídias</span>
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Gerencie sua biblioteca de personagens, cenários, efeitos alpha e áudios locais ou via link.
          </p>
        </div>

        {/* Global Bank Actions */}
        <div className="flex items-center gap-2.5">
          <input
            type="file"
            ref={jsonImportRef}
            onChange={handleImportJsonFile}
            accept=".json"
            className="hidden"
          />

          <button
            onClick={handleExportManifest}
            className="px-3 py-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 bg-amber-950/30 hover:bg-amber-900/40 border border-amber-700/40 rounded-xl transition-colors flex items-center gap-1.5"
            title="Exportar manifesto JSON completo com IDs, specs, status e referências de uso"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Manifesto (.json)</span>
          </button>

          <button
            onClick={() => jsonImportRef.current?.click()}
            className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors flex items-center gap-1.5"
            title="Importar biblioteca em formato .json"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Importar JSON</span>
          </button>

          <button
            onClick={() => exportAssetLibraryToJson()}
            className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors flex items-center gap-1.5"
            title="Exportar biblioteca de mídias como arquivo .json"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exportar JSON</span>
          </button>

          <button
            onClick={() => {
              setEditingCharacterId(null);
              setFormData({
                name: '',
                roleOrCategory: '',
                description: '',
                url: '',
                color: '#38bdf8',
                blendMode: 'normal',
                effectType: 'image',
                tags: '',
                expressions: {},
              });
              setFilePreview(null);
              setShowAddModal(true);
              audioEngine.playSfx('click');
            }}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md hover:shadow-amber-400/20 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar ao Banco</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 ml-2"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Notification banner */}
      {feedbackMsg && (
        <div className="bg-emerald-950/80 border-b border-emerald-800/80 px-6 py-2 text-xs text-emerald-300 flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Tab Navigation & Search */}
      <div className="px-6 py-3 border-b border-slate-800/80 bg-slate-900/40 flex flex-wrap items-center justify-between gap-4">
        {/* Bank Selection Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto py-1">
          <button
            onClick={() => {
              setActiveTab('characters');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'characters'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Personagens ({library.characters.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('backgrounds');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'backgrounds'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Cenários ({library.backgrounds.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('effects');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'effects'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Efeitos & Camadas Alpha ({library.effects.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('audio');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'audio'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Músicas & BGM ({library.audio.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('sfx');
              audioEngine.playSfx('click');
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
              activeTab === 'sfx'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Efeitos Sonoros SFX ({library.sfx.length})</span>
          </button>

          {project && (
            <button
              onClick={() => {
                setActiveTab('audit');
                audioEngine.playSfx('click');
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === 'audit'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Usos & Substituição ({projectAssetAudit.length})</span>
              {missingAssetsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-rose-500 text-white text-[10px] font-bold">
                  {missingAssetsCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Buscar em ${activeTab}...`}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Main Bank Grid Content */}
      <div className="flex-1 p-6 overflow-y-auto max-h-[calc(100vh-280px)]">
        {activeTab === 'audit' && project ? (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Auditoria de Mídias no Projeto "{project.title}"
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Rastreie onde cada recurso é utilizado, substitua URLs/IDs globalmente ou aplique mockups SVG automáticos em recursos pendentes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onProjectChange && (
                  <button
                    onClick={handleApplyAutoMockups}
                    className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Gerar Mockups Pendentes ({missingAssetsCount})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {projectAssetAudit.map((item, idx) => (
                <div
                  key={`${item.category}_${item.refValue}_${idx}`}
                  className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-950 border border-slate-700 text-slate-300">
                        {item.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          item.status === 'missing'
                            ? 'bg-rose-950 text-rose-300 border border-rose-700/50'
                            : item.status === 'mockup'
                            ? 'bg-amber-950 text-amber-300 border border-amber-700/50'
                            : 'bg-emerald-950 text-emerald-300 border border-emerald-700/50'
                        }`}
                      >
                        {item.status === 'missing'
                          ? 'Pendente/Ausente'
                          : item.status === 'mockup'
                          ? 'Mockup SVG'
                          : item.status === 'external'
                          ? 'URL Externa'
                          : 'OK'}
                      </span>
                      <span className="text-xs font-bold text-white truncate">{item.label}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      Ref: {item.refValue || '(vazio)'}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.usages.map((u, uIdx) => (
                        <button
                          key={uIdx}
                          type="button"
                          onClick={() => onLocateElement?.(u.target)}
                          className="px-2 py-0.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 flex items-center gap-1"
                        >
                          <MapPin className="w-2.5 h-2.5 text-amber-400" />
                          <span>{u.detail}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {onProjectChange && item.refValue && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setReplaceModal({
                            oldRef: item.refValue,
                            label: item.label,
                            newRef: generateAssetMockupDataUrl(item.category, item.label, item.refValue),
                          })
                        }
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Substituir Global</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 mx-auto flex items-center justify-center">
              <Search className="w-6 h-6" />
            </div>
            <p className="text-sm text-slate-400">Nenhum recurso encontrado no banco ativo.</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 text-xs font-semibold text-amber-400 bg-amber-950/40 border border-amber-800/40 rounded-xl hover:bg-amber-900/40 transition-colors"
            >
              Adicionar primeira mídia agora
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {/* --- CHARACTERS BANK --- */}
            {activeTab === 'characters' &&
              (filteredItems as AssetCharacter[]).map((char) => (
                <div
                  key={char.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition-all group shadow-md"
                >
                  <div className="space-y-3">
                    <div className="relative h-44 rounded-xl overflow-hidden bg-slate-950 border border-slate-800/80 flex items-center justify-center">
                      <img
                        src={char.avatar}
                        alt={char.name}
                        className="h-full w-full object-contain pointer-events-none select-none"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = generateAssetMockupDataUrl(
                            'character',
                            char.name,
                            char.id
                          );
                        }}
                      />
                      <span
                        className="absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-900/90 text-slate-300 border border-slate-700"
                        style={{ color: char.color }}
                      >
                        {char.sourceType}
                      </span>
                      {project && countUsagesFor(char.id, char.avatar) > 0 && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-700/60">
                          {countUsagesFor(char.id, char.avatar)} uso(s)
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-white truncate">{char.name}</h3>
                      <p className="text-xs text-slate-400 truncate">{char.role}</p>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">#{char.id}</div>
                    </div>

                    {char.tags && char.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {char.tags.map((tag, tIdx) => (
                          <span
                            key={tIdx}
                            className="px-1.5 py-0.5 text-[9px] bg-slate-950 text-slate-400 rounded border border-slate-800"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 mt-3">
                    {onSelectAsset ? (
                      <button
                        onClick={() => onSelectAsset('character', char)}
                        className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs"
                      >
                        Selecionar
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(char.id);
                            alert(`ID "${char.id}" copiado!`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                          title="Copiar ID do personagem"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditCharacterModal(char)}
                          className="px-2 py-1 text-[10px] font-semibold text-amber-300 bg-amber-950/50 hover:bg-amber-900/50 border border-amber-700/40 rounded-lg"
                          title="Configurar sprites por expressão (Feliz, Sério, Chocado, Triste, Corado)"
                        >
                          Expressões ({Object.values(char.expressions || {}).filter(Boolean).length})
                        </button>
                      </div>
                    )}

                    {char.sourceType !== 'preset' && (
                      <button
                        onClick={() => handleDeleteAsset(char.id, char.name)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800"
                        title="Remover do banco"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

            {/* --- BACKGROUNDS BANK --- */}
            {activeTab === 'backgrounds' &&
              (filteredItems as AssetBackground[]).map((bg) => (
                <div
                  key={bg.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition-all group shadow-md"
                >
                  <div className="space-y-3">
                    <div className="relative h-36 rounded-xl overflow-hidden bg-slate-950 border border-slate-800/80">
                      {bg.type === 'video' ? (
                        <video
                          src={bg.url}
                          muted
                          loop
                          autoPlay
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={bg.url}
                          alt={bg.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = generateAssetMockupDataUrl(
                              'background',
                              bg.name,
                              bg.id
                            );
                          }}
                        />
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-900/90 text-slate-300 border border-slate-700">
                        {bg.category} · {bg.sourceType}
                      </span>
                      {project && countUsagesFor(bg.id, bg.url) > 0 && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-700/60">
                          {countUsagesFor(bg.id, bg.url)} uso(s)
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-white truncate">{bg.name}</h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                        {bg.description || bg.category}
                      </p>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">#{bg.id}</div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 mt-3">
                    {onSelectAsset ? (
                      <button
                        onClick={() => onSelectAsset('background', bg)}
                        className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs"
                      >
                        Usar Cenário
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(bg.url);
                          alert('URL/Token do cenário copiado!');
                        }}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                        title="Copiar URL"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {bg.sourceType !== 'preset' && (
                      <button
                        onClick={() => handleDeleteAsset(bg.id, bg.name)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800"
                        title="Remover do banco"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

            {/* --- EFFECTS & ALPHA LAYERS BANK --- */}
            {activeTab === 'effects' &&
              (filteredItems as AssetEffect[]).map((eff) => (
                <div
                  key={eff.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition-all group shadow-md"
                >
                  <div className="space-y-3">
                    <div className="relative h-28 rounded-xl overflow-hidden bg-slate-950 border border-slate-800/80 flex items-center justify-center p-3">
                      {eff.type === 'particles' ? (
                        <div className="text-center space-y-1">
                          <Sparkles className="w-6 h-6 text-amber-400 mx-auto animate-pulse" />
                          <span className="text-xs text-slate-300 font-mono">
                            Partículas: {eff.url}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={eff.url}
                          alt={eff.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-900/90 text-slate-300 border border-slate-700">
                        {eff.type} · blend: {eff.blendMode}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-white truncate">{eff.name}</h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                        {eff.description || 'Efeito visual com canal alpha'}
                      </p>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">#{eff.id}</div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 mt-3">
                    {onSelectAsset ? (
                      <button
                        onClick={() => onSelectAsset('effect', eff)}
                        className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs"
                      >
                        Aplicar Efeito
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(eff.url);
                          alert('Identificador do efeito copiado!');
                        }}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                        title="Copiar referência"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {eff.sourceType !== 'preset' && (
                      <button
                        onClick={() => handleDeleteAsset(eff.id, eff.name)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800"
                        title="Remover do banco"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

            {/* --- AUDIO (BGM) BANK --- */}
            {activeTab === 'audio' &&
              (filteredItems as AssetAudio[]).map((aud) => {
                const isPlaying = playingAudioId === aud.id;
                return (
                  <div
                    key={aud.id}
                    className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition-all group shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleTogglePlayAudio(aud)}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                              isPlaying
                                ? 'bg-amber-400 text-slate-950 scale-105 shadow-lg shadow-amber-400/30'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                            }`}
                            title={isPlaying ? 'Parar áudio' : 'Ouvir prévia'}
                          >
                            {isPlaying ? (
                              <Square className="w-4 h-4 fill-slate-950" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </button>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-amber-400/90 tracking-wider">
                              {aud.category}
                            </span>
                            <div className="text-xs font-semibold text-white truncate max-w-[140px]">
                              {aud.name}
                            </div>
                          </div>
                        </div>

                        <span className="text-[9px] uppercase font-bold px-2 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                          {aud.type}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 italic">
                        {aud.mood || 'Trilha de ambientação para a narrativa'}
                      </p>
                      <div className="text-[10px] text-slate-500 font-mono">#{aud.id}</div>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 mt-3">
                      {onSelectAsset ? (
                        <button
                          onClick={() => onSelectAsset('audio', aud)}
                          className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs"
                        >
                          Usar Trilha
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(aud.url);
                            alert('Identificador de BGM copiado!');
                          }}
                          className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                          title="Copiar ID/URL"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {aud.sourceType !== 'preset' && (
                        <button
                          onClick={() => handleDeleteAsset(aud.id, aud.name)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800"
                          title="Remover do banco"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* --- SFX BANK --- */}
            {activeTab === 'sfx' &&
              (filteredItems as AssetSfx[]).map((sound) => {
                const isPlaying = playingAudioId === sound.id;
                return (
                  <div
                    key={sound.id}
                    className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition-all group shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleTogglePlayAudio(sound)}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                              isPlaying
                                ? 'bg-emerald-400 text-slate-950 scale-105 shadow-lg shadow-emerald-400/30'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                            }`}
                            title="Disparar SFX"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-emerald-400/90 tracking-wider">
                              {sound.category}
                            </span>
                            <div className="text-xs font-semibold text-white truncate max-w-[140px]">
                              {sound.name}
                            </div>
                          </div>
                        </div>

                        <span className="text-[9px] uppercase font-bold px-2 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                          {sound.type}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 italic">
                        {sound.description || 'Efeito de áudio para falas e transições'}
                      </p>
                      <div className="text-[10px] text-slate-500 font-mono">#{sound.id}</div>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 mt-3">
                      {onSelectAsset ? (
                        <button
                          onClick={() => onSelectAsset('sfx', sound)}
                          className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs"
                        >
                          Usar SFX
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(sound.url);
                            alert('Identificador de SFX copiado!');
                          }}
                          className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                          title="Copiar ID/URL"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {sound.sourceType !== 'preset' && (
                        <button
                          onClick={() => handleDeleteAsset(sound.id, sound.name)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800"
                          title="Remover do banco"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* --- ADD ASSET MODAL --- */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-400" />
                  <span>
                    Adicionar ao Banco de{' '}
                    {activeTab === 'characters'
                      ? 'Personagens'
                      : activeTab === 'backgrounds'
                      ? 'Cenários'
                      : activeTab === 'effects'
                      ? 'Efeitos Alpha'
                      : activeTab === 'audio'
                      ? 'Músicas'
                      : 'SFX'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Preencha via upload do seu computador ou via link de repositório externo.
                </p>
              </div>

              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ingestion Mode Toggle */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setAddMode('upload')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                  addMode === 'upload'
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Local (PC)</span>
              </button>

              <button
                type="button"
                onClick={() => setAddMode('url')}
                className={`py-2 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                  addMode === 'url'
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Link Externo / GitHub Raw</span>
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
              {/* Asset Name */}
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Nome / Título da Mídia *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ex: Detetive Sombra, Mansão Neblina, etc."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Source Input (Upload vs URL) */}
              {addMode === 'upload' ? (
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-300">
                    Selecione o Arquivo do seu Computador *
                  </label>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChosen}
                    accept={
                      activeTab === 'audio' || activeTab === 'sfx'
                        ? 'audio/mp3,audio/wav,audio/ogg,audio/mpeg'
                        : 'image/png,image/jpeg,image/webp,image/gif,video/webm,video/mp4'
                    }
                    className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-400 file:text-slate-950 hover:file:bg-amber-300 cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500">
                    O arquivo será convertido em Data URL offline e salvo localmente no seu
                    navegador.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">
                    URL Externa / Raw GitHub / Imgur *
                  </label>
                  <input
                    type="url"
                    required
                    value={formData.url}
                    onChange={(e) => {
                      setFormData({ ...formData, url: e.target.value });
                      setFilePreview(e.target.value);
                    }}
                    placeholder="https://raw.githubusercontent.com/usuario/repo/main/arte.png"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono text-[11px]"
                  />
                </div>
              )}

              {/* Preview Thumbnail if image */}
              {filePreview && (activeTab === 'characters' || activeTab === 'backgrounds' || activeTab === 'effects') && (
                <div className="h-28 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center p-2">
                  <img
                    src={filePreview}
                    alt="Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              )}

              {/* Category / Role depending on active bank */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">
                    {activeTab === 'characters' ? 'Papel / Função' : 'Categoria'}
                  </label>
                  <input
                    type="text"
                    value={formData.roleOrCategory}
                    onChange={(e) => setFormData({ ...formData, roleOrCategory: e.target.value })}
                    placeholder={
                      activeTab === 'characters'
                        ? 'Investigador, Vilão, etc.'
                        : 'Misterio, Lofi, etc.'
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Tags (separadas por vírgula)</label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    placeholder="anime, noite, suspense"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Character Expression Variants (Ren'Py / VNM Sprite Sets) */}
              {activeTab === 'characters' && (
                <div className="space-y-2 p-3 bg-slate-950/90 border border-slate-800 rounded-2xl">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300 text-[11px]">
                      Sprites por Expressão Emocional (Opcional)
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Troca automática durante a fala
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { key: 'happy', label: 'Feliz' },
                        { key: 'serious', label: 'Sério' },
                        { key: 'shocked', label: 'Chocado' },
                        { key: 'sad', label: 'Triste' },
                        { key: 'blush', label: 'Corado' },
                        { key: 'neutral', label: 'Neutro (Alt)' },
                      ] as const
                    ).map((exp) => {
                      const val = formData.expressions[exp.key] || '';
                      return (
                        <div
                          key={exp.key}
                          className="p-2 bg-slate-900 border border-slate-800 rounded-xl space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-300">
                              {exp.label}
                            </span>
                            {val && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    expressions: { ...prev.expressions, [exp.key]: '' },
                                  }))
                                }
                                className="text-[9px] text-rose-400 hover:underline"
                              >
                                Limpar
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={val.startsWith('data:') ? '[Imagem Local Carregada]' : val}
                              onChange={(e) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  expressions: {
                                    ...prev.expressions,
                                    [exp.key]: e.target.value,
                                  },
                                }))
                              }
                              placeholder="URL PNG ou envie arquivo"
                              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-white"
                            />
                            <label className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[10px] cursor-pointer shrink-0">
                              PNG
                              <input
                                type="file"
                                accept="image/png,image/webp,image/gif"
                                className="hidden"
                                onChange={(e) => handleExpressionUpload(exp.key, e)}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Effects Specific Blend Mode */}
              {activeTab === 'effects' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-300">Tipo da Camada</label>
                    <select
                      value={formData.effectType}
                      onChange={(e) => setFormData({ ...formData, effectType: e.target.value as any })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="image">PNG Transparente</option>
                      <option value="gif">GIF Animado com Alpha</option>
                      <option value="video">Vídeo WebM/MP4 em Loop</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-300">Modo de Mesclagem (Blend)</label>
                    <select
                      value={formData.blendMode}
                      onChange={(e) => setFormData({ ...formData, blendMode: e.target.value as any })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="normal">Normal</option>
                      <option value="screen">Screen (Clarear)</option>
                      <option value="overlay">Overlay (Sobreposição)</option>
                      <option value="multiply">Multiply (Multiplicar)</option>
                      <option value="soft-light">Soft-Light</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingCharacterId(null);
                  }}
                  className="px-4 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-md"
                >
                  {editingCharacterId ? 'Atualizar Personagem' : 'Salvar no Banco'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Asset Replacement Modal */}
      {replaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
          <form
            onSubmit={handleConfirmGlobalReplace}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h4 className="text-base font-bold text-white">Substituição Global no Projeto</h4>
                <p className="text-[11px] text-slate-400">
                  Atualiza todas as cenas, falas, camadas e finais que apontam para este recurso.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplaceModal(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-slate-400 font-semibold">Referência atual ({replaceModal.label}):</label>
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-300 truncate">
                {replaceModal.oldRef}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-slate-300 font-semibold">Nova URL, Token ou SVG Mockup:</label>
              <input
                type="text"
                value={replaceModal.newRef}
                onChange={(e) => setReplaceModal({ ...replaceModal, newRef: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-[11px]"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setReplaceModal(null)}
                className="px-4 py-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl"
              >
                Substituir em Todo o Projeto
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
