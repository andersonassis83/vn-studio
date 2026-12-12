/**
 * Fallback Media Registry & Intelligent JSON Validator for VN Studio
 * Guarantees zero runtime crashes when importing custom or AI-generated JSONs.
 */

import {
  VNProject,
  VNValidationReport,
  VNScene,
  VNDialogue,
  VNChoice,
  VNEnding,
  VNVariable,
  VNInventoryItem,
  VNCharacterOnStage,
  StagePosition,
  VNStageLayer,
  VNWeatherEffect,
  VNItemRecipe,
  VNHotspot,
  VNHotspotAction,
  VNStudioIntroConfig,
  DEFAULT_STUDIO_INTRO_VIDEO,
  VNSceneTransition,
  VNDialogueMode,
  VNDialogueBoxStyle,
  VNVariableCondition,
  VNItemLifecycle,
  VNLightingPreset,
  VNFxDirective,
  VNConditionalTarget,
  VNDialogueRole,
  VNPacSceneStates,
  CURRENT_SCHEMA_VERSION,
} from '../types/vn';
import { ITEM_ARTWORKS } from './itemArtwork';

export { DEFAULT_STUDIO_INTRO_VIDEO };

// Categorized image asset directories in src/images/
export const DIR_CHARACTERS = '/src/images/characters';
export const DIR_ENVIRONMENTS = '/src/images/environments';

// High-fidelity image assets generated for VN Studio
// Characters use background-removed transparent PNGs
export const ASSET_MANSION = '/src/images/environments/vn_mystery_mansion_1793207565747.jpg';
export const ASSET_CAFE = '/src/images/environments/vn_cafe_evening_1793207566384.jpg';
export const ASSET_DETECTIVE = '/src/images/characters/vn_character_detective_1793207566680.png';
export const ASSET_HELENA = '/src/images/characters/vn_character_helena_1793207567285.png';

/**
 * Normalizes legacy asset paths to the categorized directory structure:
 * - Characters -> /src/images/characters/ (Transparent PNG)
 * - Environments -> /src/images/environments/
 */
export function normalizeAssetPath(url?: string): string {
  if (!url) return '';
  if (url.includes('vn_character_detective')) return ASSET_DETECTIVE;
  if (url.includes('vn_character_helena')) return ASSET_HELENA;
  if (url.includes('vn_mystery_mansion')) return ASSET_MANSION;
  if (url.includes('vn_cafe_evening')) return ASSET_CAFE;
  return url;
}

// Preset Inventory Items Library
export const PRESET_ITEMS: VNInventoryItem[] = [
  {
    id: 'item_chave_bronze',
    name: 'Chave Antiga de Bronze',
    description: 'Chave pesada e ornamentada com dentes assimétricos. Encaixa em fechaduras de ferro forjado.',
    icon: 'Key',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_key_bronze')?.svg,
    category: 'key',
    usable: true,
    useMessage: 'Você examina a chave de bronze. Há um brasão gravado na haste.',
  },
  {
    id: 'item_diario_antigo',
    name: 'Página de Diário Rasgada',
    description: 'Um relato amarelado pelo tempo: "...as respostas repousam onde o ponteiro das horas nunca alcança."',
    icon: 'BookOpen',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_diary_torn')?.svg,
    category: 'document',
    usable: true,
    useMessage: 'Você relê o fragmento com atenção. Uma pista crucial parece se destacar nas entrelinhas.',
  },
  {
    id: 'item_lupa_investigador',
    name: 'Lupa de Investigação',
    description: 'Lente de aumento com moldura de latão escovado. Revela marcas, impressões e arranhões discretos.',
    icon: 'Search',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_lupa_investigacao')?.svg,
    category: 'tool',
    usable: true,
    useMessage: 'Você ergue a lupa e vasculha os arredores em busca de pistas microscópicas.',
  },
  {
    id: 'item_oleo_mecanico',
    name: 'Óleo Lubrificante',
    description: 'Frasco de óleo fino com aplicador longo, usado para destravar mecanismos envelhecidos e engrenagens oxidadas.',
    icon: 'FlaskConical',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_oleo_lubrificante')?.svg,
    category: 'tool',
    usable: true,
    useMessage: 'Você confere o bico aplicador do óleo. Ideal para dissolver ferrugem ou destravar trancas.',
  },
  {
    id: 'item_diario_decifrado',
    name: 'Diário Decifrado (Tinta Invisível)',
    category: 'clue',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_diario_decifrado')?.svg,
    icon: 'BookOpen',
    description: 'A lente revelou anotações secretas fluorescentes: "A combinação do cofre é 1892".',
    usable: true,
    useMessage: 'Você lê as anotações secretas iluminadas: O enigma da biblioteca está completamente solucionado!',
  },
  {
    id: 'item_chave_mestra',
    name: 'Chave Mestra Polida',
    category: 'key',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_chave_mestra')?.svg,
    icon: 'Key',
    description: 'A chave de bronze foi restaurada e lubrificada, girando suavemente em qualquer tranca dos Vesper.',
    usable: true,
    useMessage: 'A chave reluz pronta para abrir qualquer porta trancada da mansão sem esforço.',
  },
  {
    id: 'item_tonico_calmante',
    name: 'Tônico Calmante',
    description: 'Elixir aromático de ervas silvestres. Dissipa o pânico e restaura o autocontrole do protagonista.',
    icon: 'FlaskConical',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_pocao_vitalidade')?.svg,
    category: 'consumable',
    usable: true,
    consumeOnUse: true,
    variableEffectsOnUse: { coragem: 2 },
    useMessage: 'Você bebe o tônico calmante. O coração desacelera e uma sensação de calma renova seus pensamentos (+2 Coragem)!',
  },
  {
    id: 'item_pingente_prata',
    name: 'Pingente de Prata',
    description: 'Relíquia de família com brilho prateado suave. Pode ser oferecida para fortalecer laços ou abrir baús secretos.',
    icon: 'Gem',
    imageUrl: ITEM_ARTWORKS.find((a) => a.id === 'art_pingente_prata')?.svg,
    category: 'collectible',
    usable: false,
  },
];

// Preset Item Recipes / Fusions Library (Item A + Item B = Item C)
export const PRESET_ITEM_RECIPES: VNItemRecipe[] = [
  {
    id: 'recipe_diario_lupa',
    itemAId: 'item_diario_antigo',
    itemBId: 'item_lupa_investigador',
    resultItemId: 'item_diario_decifrado',
    message: 'Ao focar a Lupa de Investigação sobre o Diário, você revela caracteres em tinta invisível: "A combinação é 1892"!',
    consumeIngredients: false,
    sfx: 'sparkle',
  },
  {
    id: 'recipe_chave_oleo',
    itemAId: 'item_chave_bronze',
    itemBId: 'item_oleo_mecanico',
    resultItemId: 'item_chave_mestra',
    message: 'Você aplicou o Óleo Lubrificante na Chave de Bronze, removendo a crosta de ferrugem e criando a Chave Mestra Polida!',
    consumeIngredients: true,
    sfx: 'chime',
  },
];

// Preset Background Library
export interface PresetBackground {
  id: string;
  name: string;
  url: string;
  description: string;
  category: 'misterio' | 'cotidiano' | 'fantasia' | 'scifi' | 'ambiente';
}

export const PRESET_BACKGROUNDS: PresetBackground[] = [
  {
    id: 'mansion',
    name: 'Mansão Vitoriana Crepúsculo',
    url: ASSET_MANSION,
    description: 'Mansão gótica com janelas iluminadas e névoa noturna',
    category: 'misterio',
  },
  {
    id: 'cafe',
    name: 'Café Aconchegante Pôr do Sol',
    url: ASSET_CAFE,
    description: 'Interior de cafeteria rústica com luz dourada e mesas de madeira',
    category: 'cotidiano',
  },
  {
    id: 'classroom',
    name: 'Sala de Aula Clássica',
    url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="%231e293b"/><stop offset="100%" stop-color="%230f172a"/></linearGradient><linearGradient id="window" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="%2338bdf8" stop-opacity="0.3"/><stop offset="100%" stop-color="%23818cf8" stop-opacity="0.1"/></linearGradient></defs><rect width="1280" height="720" fill="url(%23bg)"/><rect x="80" y="80" width="300" height="400" rx="8" fill="url(%23window)" stroke="%2364748b" stroke-width="6"/><line x1="80" y1="280" x2="380" y2="280" stroke="%2364748b" stroke-width="4"/><line x1="230" y1="80" x2="230" y2="480" stroke="%2364748b" stroke-width="4"/><rect x="440" y="100" width="760" height="340" rx="4" fill="%23064e3b" stroke="%2378350f" stroke-width="12"/><text x="500" y="240" fill="%23a7f3d0" font-family="sans-serif" font-size="28" opacity="0.8">Sala 3B · Quadro Negro</text><rect x="0" y="520" width="1280" height="200" fill="%23475569"/><rect x="420" y="500" width="440" height="20" fill="%2392400e"/></svg>',
    description: 'Sala de aula japonesa estilizada com janelas e quadro negro',
    category: 'cotidiano',
  },
  {
    id: 'library',
    name: 'Biblioteca Antiga e Arquivos',
    url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="lib" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="%2326160c"/><stop offset="100%" stop-color="%230c0806"/></linearGradient></defs><rect width="1280" height="720" fill="url(%23lib)"/><rect x="60" y="60" width="220" height="580" fill="%233e2114" stroke="%2356301d" stroke-width="6"/><rect x="340" y="60" width="220" height="580" fill="%233e2114" stroke="%2356301d" stroke-width="6"/><rect x="620" y="60" width="580" height="380" fill="%232b170c"/><circle cx="910" cy="200" r="100" fill="%23f59e0b" fill-opacity="0.1"/><text x="680" y="250" fill="%23fbbf24" font-family="serif" font-size="32" opacity="0.6">Arquivos Confidenciais</text><rect x="0" y="620" width="1280" height="100" fill="%231a0e08"/></svg>',
    description: 'Estantes de madeira nobre e volumes históricos',
    category: 'misterio',
  },
  {
    id: 'cyberpunk_street',
    name: 'Distrito Neon Noturno',
    url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="%2309090b"/><stop offset="100%" stop-color="%2318181b"/></linearGradient></defs><rect width="1280" height="720" fill="url(%23sky)"/><rect x="80" y="140" width="180" height="500" fill="%231e1b4b" stroke="%236366f1" stroke-width="2"/><rect x="300" y="80" width="240" height="560" fill="%23030712" stroke="%2306b6d4" stroke-width="2"/><text x="340" y="260" fill="%2306b6d4" font-family="monospace" font-size="28" font-weight="bold">NEO-SECTOR 7</text><circle cx="950" cy="240" r="180" fill="%23ec4899" fill-opacity="0.15"/><rect x="0" y="600" width="1280" height="120" fill="%23020617"/></svg>',
    description: 'Arranha-céus com letreiros holográficos e asfalto molhado',
    category: 'scifi',
  },
  {
    id: 'forest',
    name: 'Floresta Nebulosa Encantada',
    url: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="for" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="%23064e3b"/><stop offset="100%" stop-color="%23022c22"/></linearGradient></defs><rect width="1280" height="720" fill="url(%23for)"/><circle cx="640" cy="180" r="140" fill="%23ecfdf5" fill-opacity="0.2"/><path d="M 0,720 L 160,340 L 320,720 Z" fill="%23022c22" opacity="0.9"/><path d="M 280,720 L 460,280 L 640,720 Z" fill="%23034e3f" opacity="0.8"/><path d="M 600,720 L 780,240 L 960,720 Z" fill="%23065f46" opacity="0.9"/><path d="M 900,720 L 1100,320 L 1280,720 Z" fill="%23022c22" opacity="0.9"/></svg>',
    description: 'Trilha mística entre árvores ancestrais e névoa mágica',
    category: 'fantasia',
  },
];

// Preset Character Sprites & Fallbacks
export interface PresetCharacter {
  id: string;
  name: string;
  role: string;
  avatar: string;
  color: string;
}

export const PRESET_CHARACTERS: PresetCharacter[] = [
  {
    id: 'detective',
    name: 'Detetive Arthur',
    role: 'Investigador Principal',
    avatar: ASSET_DETECTIVE,
    color: '#38bdf8',
  },
  {
    id: 'helena',
    name: 'Helena Ribeiro',
    role: 'Estudante & Companheira',
    avatar: ASSET_HELENA,
    color: '#fb7185',
  },
  {
    id: 'misterioso',
    name: 'Figura Encapuzada',
    role: 'Testemunha / Antagonista',
    avatar: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" rx="16" fill="%230f172a"/><path d="M 200,80 C 130,80 120,190 120,240 C 120,310 130,340 100,480 L 300,480 C 270,340 280,310 280,240 C 280,190 270,80 200,80 Z" fill="%23334155"/><circle cx="165" cy="200" r="10" fill="%23f59e0b"/><circle cx="235" cy="200" r="10" fill="%23f59e0b"/></svg>',
    color: '#f59e0b',
  },
  {
    id: 'narrador',
    name: 'Narrador',
    role: 'Voz da História',
    avatar: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" rx="16" fill="%231e293b"/><circle cx="200" cy="180" r="60" fill="%23475569"/><path d="M 100,420 C 100,320 140,280 200,280 C 260,280 300,320 300,420 Z" fill="%23475569"/><text x="200" y="470" fill="%2394a3b8" font-family="sans-serif" font-size="20" text-anchor="middle">Narrativa</text></svg>',
    color: '#94a3b8',
  },
];

// Audio Presets
export const BGM_THEMES = [
  { id: 'theme_mystery', name: 'Mistério & Tensão', mood: 'Gótico, suspense, eco suave' },
  { id: 'theme_cafe', name: 'Café & Nostalgia', mood: 'Lo-fi relaxante, acordes quentes' },
  { id: 'theme_dramatic', name: 'Confronto Dramático', mood: 'Pulso de tensão, perigo iminente' },
  { id: 'theme_peaceful', name: 'Tranquilo & Lúdico', mood: 'Sinos suaves, harmonia calma' },
  { id: 'theme_adventure', name: 'Jornada & Ação', mood: 'Ritmo ascendente, esperança' },
];

export interface ValidateAndRepairOptions {
  repairBrokenChoiceTargets?: boolean;
}

export interface ProjectRepairDiffItem {
  kind: 'added' | 'updated' | 'removed';
  path: string;
  before?: unknown;
  after?: unknown;
  description: string;
}

/**
 * Intelligent JSON Validator and Structural Repairer for Visual Novel Projects.
 * Preserves existing narrative targets by default unless repairBrokenChoiceTargets is explicitly true.
 */
export function validateAndRepairVNProject(
  raw: unknown,
  options?: ValidateAndRepairOptions
): VNValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fallbacksApplied: VNValidationReport['fallbacksApplied'] = [];
  const shouldRepairBrokenTargets = options?.repairBrokenChoiceTargets === true;

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ['O arquivo fornecido não é um objeto JSON válido.'],
      warnings: [],
      fallbacksApplied: [],
      fixedProject: createMinimalFallbackProject('Projeto Recuperado'),
    };
  }

  const obj = raw as Record<string, unknown>;

  // 1. Basic Metadata validation & repair
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id : `vn_${Date.now()}`;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title : 'Minha Visual Novel';
  const description = typeof obj.description === 'string' ? obj.description : 'História interativa criada no VN Studio.';
  const author = typeof obj.author === 'string' ? obj.author : 'Criador Anônimo';
  const schemaVersion =
    typeof obj.schemaVersion === 'number' && Number.isFinite(obj.schemaVersion)
      ? Math.max(CURRENT_SCHEMA_VERSION, obj.schemaVersion)
      : CURRENT_SCHEMA_VERSION;
  const version = typeof obj.version === 'string' ? obj.version : '1.0.0';
  const createdAt = typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now();
  const updatedAt = Date.now();

  // 2. Title screen validation & fallback
  const rawTitleScreen =
    obj.titleScreen && typeof obj.titleScreen === 'object' && !Array.isArray(obj.titleScreen)
      ? (obj.titleScreen as Record<string, unknown>)
      : {};
  let titleScreenBg = typeof rawTitleScreen.background === 'string' && rawTitleScreen.background.trim()
    ? normalizeAssetPath(rawTitleScreen.background)
    : '';

  if (!titleScreenBg) {
    titleScreenBg = ASSET_MANSION;
    fallbacksApplied.push({
      field: 'titleScreen.background',
      item: 'Tela Inicial',
      reason: 'Plano de fundo não especificado ou vazio no JSON.',
      appliedFallback: 'Mansão Vitoriana Crepúsculo (Imagem Padrão)',
    });
  }

  let titleScreenBgm = typeof rawTitleScreen.bgmTheme === 'string' && rawTitleScreen.bgmTheme.trim()
    ? rawTitleScreen.bgmTheme
    : 'theme_mystery';

  if (!titleScreenBgm) {
    titleScreenBgm = 'theme_mystery';
    fallbacksApplied.push({
      field: 'titleScreen.bgmTheme',
      item: 'Tela Inicial',
      reason: 'Tema musical da tela inicial ausente.',
      appliedFallback: 'theme_mystery (Sintetizador Web Audio)',
    });
  }

  const rawStudioIntro =
    rawTitleScreen.studioIntro &&
    typeof rawTitleScreen.studioIntro === 'object' &&
    !Array.isArray(rawTitleScreen.studioIntro)
      ? (rawTitleScreen.studioIntro as Partial<VNStudioIntroConfig>)
      : {};

  const titleScreen = {
    title: typeof rawTitleScreen.title === 'string' && rawTitleScreen.title.trim() ? rawTitleScreen.title : title,
    subtitle: typeof rawTitleScreen.subtitle === 'string' ? rawTitleScreen.subtitle : 'Uma experiência interativa criada no VN Studio',
    background: titleScreenBg,
    bgmTheme: titleScreenBgm,
    startButtonText: typeof rawTitleScreen.startButtonText === 'string' ? rawTitleScreen.startButtonText : 'Iniciar História',
    continueButtonText: typeof rawTitleScreen.continueButtonText === 'string' ? rawTitleScreen.continueButtonText : 'Continuar Jogo',
    showEndingsGallery: rawTitleScreen.showEndingsGallery !== false,
    showSettings: rawTitleScreen.showSettings !== false,
    showDifficultySelector: rawTitleScreen.showDifficultySelector !== false,
    defaultDifficulty: (rawTitleScreen.defaultDifficulty === 'hard' ? 'hard' : 'easy') as 'easy' | 'hard',
    themeColor: typeof rawTitleScreen.themeColor === 'string' ? rawTitleScreen.themeColor : '#f59e0b',
    uiStyle: (['glass', 'classic', 'cyber', 'minimal'].includes(String(rawTitleScreen.uiStyle))
      ? rawTitleScreen.uiStyle
      : 'glass') as VNDialogueBoxStyle,
    studioIntro: {
      enabled: rawStudioIntro.enabled !== false,
      videoUrl:
        typeof rawStudioIntro.videoUrl === 'string' && rawStudioIntro.videoUrl.trim()
          ? rawStudioIntro.videoUrl
          : DEFAULT_STUDIO_INTRO_VIDEO,
      fallbackDuration:
        typeof rawStudioIntro.fallbackDuration === 'number' && Number.isFinite(rawStudioIntro.fallbackDuration)
          ? rawStudioIntro.fallbackDuration
          : 3800,
      allowSkip: rawStudioIntro.allowSkip !== false,
    },
  };

  // 3. Settings validation (preserve showInventoryFooter & autosaveEnabled)
  const rawSettings =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Record<string, unknown>)
      : {};
  const settings = {
    textSpeed: typeof rawSettings.textSpeed === 'number' && Number.isFinite(rawSettings.textSpeed) ? rawSettings.textSpeed : 25,
    autoSpeed: typeof rawSettings.autoSpeed === 'number' && Number.isFinite(rawSettings.autoSpeed) ? rawSettings.autoSpeed : 1800,
    soundEnabled: rawSettings.soundEnabled !== false,
    bgmVolume: typeof rawSettings.bgmVolume === 'number' && Number.isFinite(rawSettings.bgmVolume) ? rawSettings.bgmVolume : 0.4,
    sfxVolume: typeof rawSettings.sfxVolume === 'number' && Number.isFinite(rawSettings.sfxVolume) ? rawSettings.sfxVolume : 0.5,
    ...(typeof rawSettings.showInventoryFooter === 'boolean'
      ? { showInventoryFooter: rawSettings.showInventoryFooter }
      : {}),
    ...(typeof rawSettings.autosaveEnabled === 'boolean'
      ? { autosaveEnabled: rawSettings.autosaveEnabled }
      : {}),
  };

  // 4. Variables validation
  const variables: VNVariable[] = [];
  const variableKeys = new Set<string>();

  if (Array.isArray(obj.variables)) {
    obj.variables.forEach((v: unknown, idx: number) => {
      if (typeof v === 'object' && v !== null) {
        const vObj = v as Record<string, unknown>;
        const key = typeof vObj.key === 'string' && vObj.key.trim() ? vObj.key.toLowerCase().replace(/[^a-z0-9_]/g, '_') : `var_${idx}`;
        if (!variableKeys.has(key)) {
          variableKeys.add(key);
          variables.push({
            id: typeof vObj.id === 'string' ? vObj.id : `var_${key}`,
            key,
            name: typeof vObj.name === 'string' && vObj.name.trim() ? vObj.name : `Atributo ${key}`,
            initialValue: typeof vObj.initialValue === 'number' ? vObj.initialValue : 0,
            min: typeof vObj.min === 'number' ? vObj.min : -100,
            max: typeof vObj.max === 'number' ? vObj.max : 100,
            description: typeof vObj.description === 'string' ? vObj.description : '',
            visibleToPlayer: vObj.visibleToPlayer !== false,
            showInFooter: typeof vObj.showInFooter === 'boolean' ? vObj.showInFooter : idx < 3,
            icon: typeof vObj.icon === 'string' ? vObj.icon : undefined,
            category: (vObj.category as VNVariable['category']) || 'stat',
            color: typeof vObj.color === 'string' ? vObj.color : '#38bdf8',
          });
        }
      }
    });
  }

  // 4b. Inventory Items validation
  const items: VNInventoryItem[] = [];
  const itemIds = new Set<string>();
  if (Array.isArray(obj.items)) {
    obj.items.forEach((it: unknown, idx: number) => {
      if (typeof it === 'object' && it !== null) {
        const itObj = it as Record<string, unknown>;
        const itId = typeof itObj.id === 'string' && itObj.id.trim() ? itObj.id : `item_${idx + 1}`;
        if (!itemIds.has(itId)) {
          itemIds.add(itId);
          items.push({
            id: itId,
            name: typeof itObj.name === 'string' && itObj.name.trim() ? itObj.name : `Item ${idx + 1}`,
            description: typeof itObj.description === 'string' ? itObj.description : 'Item do inventário.',
            icon: typeof itObj.icon === 'string' ? itObj.icon : 'Key',
            imageUrl: typeof itObj.imageUrl === 'string' && itObj.imageUrl.trim() ? itObj.imageUrl : undefined,
            category: (itObj.category as VNInventoryItem['category']) || 'tool',
            ...(itObj.lifecycle === 'permanent' || itObj.lifecycle === 'disposable'
              ? { lifecycle: itObj.lifecycle as VNItemLifecycle }
              : {}),
            usable: Boolean(itObj.usable),
            useMessage: typeof itObj.useMessage === 'string' ? itObj.useMessage : undefined,
            consumeOnUse: Boolean(itObj.consumeOnUse),
            variableEffectsOnUse: (itObj.variableEffectsOnUse as Record<string, number>) || undefined,
          });
        }
      }
    });
  }

  // 4c. Item Fusion Recipes validation (Item A + Item B = Item C)
  const itemRecipes: VNItemRecipe[] = [];
  const recipeIds = new Set<string>();
  if (Array.isArray(obj.itemRecipes)) {
    obj.itemRecipes.forEach((r: unknown, rIdx: number) => {
      if (typeof r === 'object' && r !== null) {
        const rObj = r as Record<string, unknown>;
        const rId = typeof rObj.id === 'string' && rObj.id.trim() ? rObj.id : `recipe_${rIdx + 1}`;
        const itemAId = typeof rObj.itemAId === 'string' ? rObj.itemAId.trim() : '';
        const itemBId = typeof rObj.itemBId === 'string' ? rObj.itemBId.trim() : '';
        const resultItemId = typeof rObj.resultItemId === 'string' ? rObj.resultItemId.trim() : '';

        if (itemAId && itemBId && resultItemId && !recipeIds.has(rId)) {
          recipeIds.add(rId);
          itemRecipes.push({
            id: rId,
            itemAId,
            itemBId,
            resultItemId,
            message: typeof rObj.message === 'string' ? rObj.message : undefined,
            consumeIngredients: rObj.consumeIngredients !== false,
            ...(typeof rObj.consumeItemA === 'boolean' ? { consumeItemA: rObj.consumeItemA } : {}),
            ...(typeof rObj.consumeItemB === 'boolean' ? { consumeItemB: rObj.consumeItemB } : {}),
            sfx: typeof rObj.sfx === 'string' ? rObj.sfx : 'chime',
          });
        }
      }
    });
  }

  // 5. Scenes validation
  const scenes: VNScene[] = [];
  const sceneIds = new Set<string>();

  if (Array.isArray(obj.scenes) && obj.scenes.length > 0) {
    obj.scenes.forEach((s: unknown, sIdx: number) => {
      if (typeof s === 'object' && s !== null) {
        const sObj = s as Record<string, unknown>;
        const sId = typeof sObj.id === 'string' && sObj.id.trim() ? sObj.id : `cena_${sIdx + 1}`;
        sceneIds.add(sId);

        // Fallback for background
        let bg = typeof sObj.background === 'string' && sObj.background.trim() ? normalizeAssetPath(sObj.background) : '';
        if (!bg) {
          bg = sIdx % 2 === 0 ? ASSET_MANSION : ASSET_CAFE;
          fallbacksApplied.push({
            field: `scenes[${sId}].background`,
            item: `Cena "${sId}"`,
            reason: 'Cena não possuía imagem de fundo.',
            appliedFallback: 'Injetado cenário padrão de alta resolução',
          });
        }

        // Dialogues validation
        const dialogues: VNDialogue[] = [];
        if (Array.isArray(sObj.dialogues) && sObj.dialogues.length > 0) {
          sObj.dialogues.forEach((d: unknown, dIdx: number) => {
            if (typeof d === 'object' && d !== null) {
              const dObj = d as Record<string, unknown>;
              let speaker = typeof dObj.speaker === 'string' && dObj.speaker.trim() ? dObj.speaker : 'Narrador';
              const text = typeof dObj.text === 'string' && dObj.text.trim() ? dObj.text : '...';

              let characterImage = typeof dObj.characterImage === 'string' ? normalizeAssetPath(dObj.characterImage) : undefined;
              let characterId = typeof dObj.characterId === 'string' ? dObj.characterId : undefined;

              // Auto-assign character portrait fallback if characterId known
              if (speaker.toLowerCase().includes('arthur') || speaker.toLowerCase().includes('detetive')) {
                characterId = 'detective';
                characterImage = characterImage || ASSET_DETECTIVE;
              } else if (speaker.toLowerCase().includes('helena') || speaker.toLowerCase().includes('garota')) {
                characterId = 'helena';
                characterImage = characterImage || ASSET_HELENA;
              }

              dialogues.push({
                id: typeof dObj.id === 'string' ? dObj.id : `dial_${sId}_${dIdx}`,
                speaker,
                text,
                ...(typeof dObj.role === 'string' ? { role: dObj.role as VNDialogueRole } : {}),
                ...(typeof dObj.once === 'boolean' ? { once: dObj.once } : {}),
                characterId,
                characterImage,
                expression: (dObj.expression as VNDialogue['expression']) || 'neutral',
                position: (dObj.position as VNDialogue['position']) || 'center',
                activeCharacterId: typeof dObj.activeCharacterId === 'string' ? dObj.activeCharacterId : undefined,
                sfx: (dObj.sfx as VNDialogue['sfx']) || 'none',
                customSfxUrl: typeof dObj.customSfxUrl === 'string' ? dObj.customSfxUrl : undefined,
                textSpeedMultiplier: typeof dObj.textSpeedMultiplier === 'number' ? dObj.textSpeedMultiplier : undefined,
                cameraEffect: (dObj.cameraEffect as VNDialogue['cameraEffect']) || 'none',
                characterAction: (dObj.characterAction as VNDialogue['characterAction']) || undefined,
                backgroundOverride:
                  typeof dObj.backgroundOverride === 'string' && dObj.backgroundOverride.trim()
                    ? normalizeAssetPath(dObj.backgroundOverride)
                    : undefined,
                bgmOverride:
                  typeof dObj.bgmOverride === 'string' && dObj.bgmOverride.trim()
                    ? dObj.bgmOverride
                    : undefined,
                condition:
                  dObj.condition && typeof dObj.condition === 'object'
                    ? (dObj.condition as VNVariableCondition)
                    : undefined,
                ...(Array.isArray(dObj.conditions) ? { conditions: dObj.conditions as VNVariableCondition[] } : {}),
                ...(dObj.conditionLogic === 'any' || dObj.conditionLogic === 'all'
                  ? { conditionLogic: dObj.conditionLogic }
                  : {}),
                requiredItemId:
                  typeof dObj.requiredItemId === 'string' && dObj.requiredItemId.trim()
                    ? dObj.requiredItemId
                    : undefined,
                ...(Array.isArray(dObj.requiredItemIds) ? { requiredItemIds: dObj.requiredItemIds as string[] } : {}),
                ...(Array.isArray(dObj.requiredHotspotIds) ? { requiredHotspotIds: dObj.requiredHotspotIds as string[] } : {}),
                variableEffects:
                  dObj.variableEffects && typeof dObj.variableEffects === 'object'
                    ? (dObj.variableEffects as Record<string, number>)
                    : undefined,
                itemRewardId: typeof dObj.itemRewardId === 'string' ? dObj.itemRewardId : undefined,
                ...(Array.isArray(dObj.itemRemovals) ? { itemRemovals: dObj.itemRemovals as string[] } : {}),
                ...(dObj.fxEffects && typeof dObj.fxEffects === 'object' && !Array.isArray(dObj.fxEffects)
                  ? { fxEffects: dObj.fxEffects as VNFxDirective }
                  : {}),
              });
            }
          });
        } else {
          // If scene has no dialogues, inject fallback dialogue
          dialogues.push({
            id: `dial_${sId}_fallback`,
            speaker: 'Narrador',
            text: `[Cena ${sId}] O ambiente permanece silencioso enquanto os eventos se desenrolam.`,
            expression: 'neutral',
            position: 'center',
            sfx: 'none',
            cameraEffect: 'none',
          });
          fallbacksApplied.push({
            field: `scenes[${sId}].dialogues`,
            item: `Cena "${sId}"`,
            reason: 'Nenhuma linha de diálogo encontrada na cena.',
            appliedFallback: 'Adicionado monólogo narrativo default.',
          });
        }

        // Choices validation
        const choices: VNChoice[] = [];
        if (Array.isArray(sObj.choices)) {
          sObj.choices.forEach((c: unknown, cIdx: number) => {
            if (typeof c === 'object' && c !== null) {
              const cObj = c as Record<string, unknown>;
              const targetSceneId = typeof cObj.targetSceneId === 'string' ? cObj.targetSceneId : '';
              choices.push({
                id: typeof cObj.id === 'string' ? cObj.id : `choice_${sId}_${cIdx}`,
                text: typeof cObj.text === 'string' && cObj.text.trim() ? cObj.text : `Opção ${cIdx + 1}`,
                targetSceneId,
                variableEffects: (cObj.variableEffects as Record<string, number>) || {},
                condition: cObj.condition as VNChoice['condition'],
                conditions: Array.isArray(cObj.conditions) ? (cObj.conditions as VNVariableCondition[]) : undefined,
                conditionLogic: cObj.conditionLogic === 'any' ? 'any' : cObj.conditionLogic === 'all' ? 'all' : undefined,
                conditionFailedMessage: typeof cObj.conditionFailedMessage === 'string' ? cObj.conditionFailedMessage : undefined,
                previewEffectText: typeof cObj.previewEffectText === 'string' ? cObj.previewEffectText : undefined,
                itemRewards: Array.isArray(cObj.itemRewards) ? (cObj.itemRewards as string[]) : undefined,
                itemRemovals: Array.isArray(cObj.itemRemovals) ? (cObj.itemRemovals as string[]) : undefined,
                requiredItemId: typeof cObj.requiredItemId === 'string' && cObj.requiredItemId.trim() ? cObj.requiredItemId : undefined,
                ...(Array.isArray(cObj.requiredItemIds) ? { requiredItemIds: cObj.requiredItemIds as string[] } : {}),
                ...(Array.isArray(cObj.requiredHotspotIds) ? { requiredHotspotIds: cObj.requiredHotspotIds as string[] } : {}),
                ...(typeof cObj.consumeRequiredItem === 'boolean' ? { consumeRequiredItem: cObj.consumeRequiredItem } : {}),
                requiredItemFailedMessage: typeof cObj.requiredItemFailedMessage === 'string' ? cObj.requiredItemFailedMessage : undefined,
                ...(typeof cObj.showWhenLocked === 'boolean' ? { showWhenLocked: cObj.showWhenLocked } : {}),
                ...(cObj.fxEffects && typeof cObj.fxEffects === 'object' && !Array.isArray(cObj.fxEffects)
                  ? { fxEffects: cObj.fxEffects as VNFxDirective }
                  : {}),
              });
            }
          });
        }

        // Multi-characters on stage validation
        const charactersOnStage: VNCharacterOnStage[] = [];
        if (Array.isArray(sObj.charactersOnStage)) {
          sObj.charactersOnStage.forEach((charItem: unknown, cIdx: number) => {
            if (typeof charItem === 'object' && charItem !== null) {
              const cObj = charItem as Record<string, unknown>;
              const cId = typeof cObj.characterId === 'string' ? cObj.characterId : `char_${cIdx}`;
              let cImg = typeof cObj.characterImage === 'string' ? normalizeAssetPath(cObj.characterImage) : undefined;
              if (!cImg && cId) {
                const preset = PRESET_CHARACTERS.find((p) => p.id === cId);
                if (preset) cImg = preset.avatar;
              }
              charactersOnStage.push({
                id: typeof cObj.id === 'string' ? cObj.id : `stage_char_${cIdx}`,
                characterId: cId,
                name: typeof cObj.name === 'string' ? cObj.name : 'Personagem',
                characterImage: cImg,
                position: (cObj.position as StagePosition) || 'center',
                customX: typeof cObj.customX === 'number' ? cObj.customX : undefined,
                customY: typeof cObj.customY === 'number' ? cObj.customY : undefined,
                expression: (cObj.expression as VNCharacterOnStage['expression']) || 'neutral',
                isFlipped: Boolean(cObj.isFlipped),
                scale: typeof cObj.scale === 'number' ? cObj.scale : 1,
                opacity: typeof cObj.opacity === 'number' ? cObj.opacity : 1,
              });
            }
          });
        }

        // Custom alpha layers validation
        const customLayers: VNStageLayer[] = [];
        if (Array.isArray(sObj.customLayers)) {
          sObj.customLayers.forEach((layerItem: unknown, lIdx: number) => {
            if (typeof layerItem === 'object' && layerItem !== null) {
              const lObj = layerItem as Record<string, unknown>;
              customLayers.push({
                id: typeof lObj.id === 'string' ? lObj.id : `layer_${lIdx}`,
                name: typeof lObj.name === 'string' ? lObj.name : `Camada ${lIdx + 1}`,
                type: (lObj.type as VNStageLayer['type']) || 'image',
                url: typeof lObj.url === 'string' ? lObj.url : '',
                opacity: typeof lObj.opacity === 'number' ? lObj.opacity : 0.8,
                blendMode: (lObj.blendMode as VNStageLayer['blendMode']) || 'normal',
                zIndex: typeof lObj.zIndex === 'number' ? lObj.zIndex : 12,
                enabled: lObj.enabled !== false,
                loop: lObj.loop !== false,
              });
            }
          });
        }

        // Point and Click (PAC) mode & hotspots validation
        const sceneMode: 'novel' | 'point_and_click' = sObj.mode === 'point_and_click' ? 'point_and_click' : 'novel';
        const hotspots: VNHotspot[] = [];
        if (Array.isArray(sObj.hotspots)) {
          sObj.hotspots.forEach((hItem: unknown, hIdx: number) => {
            if (typeof hItem === 'object' && hItem !== null) {
              const hObj = hItem as Record<string, unknown>;
              const hId = typeof hObj.id === 'string' && hObj.id.trim() ? hObj.id : `hotspot_${sId}_${hIdx + 1}`;
              hotspots.push({
                id: hId,
                title: typeof hObj.title === 'string' && hObj.title.trim() ? hObj.title : `Ponto ${hIdx + 1}`,
                x: typeof hObj.x === 'number' ? Math.max(0, Math.min(100, hObj.x)) : 50,
                y: typeof hObj.y === 'number' ? Math.max(0, Math.min(100, hObj.y)) : 50,
                radius: typeof hObj.radius === 'number' ? hObj.radius : 36,
                actionType: (hObj.actionType as VNHotspotAction) || 'inspect_dialogue',
                customDialogueText: typeof hObj.customDialogueText === 'string' ? hObj.customDialogueText : undefined,
                speaker: typeof hObj.speaker === 'string' ? hObj.speaker : undefined,
                targetSceneId: typeof hObj.targetSceneId === 'string' ? hObj.targetSceneId : undefined,
                ...(Array.isArray(hObj.conditionalTargets)
                  ? { conditionalTargets: hObj.conditionalTargets as VNConditionalTarget[] }
                  : {}),
                itemRewardId: typeof hObj.itemRewardId === 'string' ? hObj.itemRewardId : undefined,
                ...(typeof hObj.consumeRequiredItem === 'boolean' ? { consumeRequiredItem: hObj.consumeRequiredItem } : {}),
                ...(Array.isArray(hObj.itemRemovals) ? { itemRemovals: hObj.itemRemovals as string[] } : {}),
                consumedOnce: Boolean(hObj.consumedOnce),
                variableEffects: (hObj.variableEffects as Record<string, number>) || undefined,
                ...(hObj.condition && typeof hObj.condition === 'object' ? { condition: hObj.condition as VNVariableCondition } : {}),
                ...(Array.isArray(hObj.conditions) ? { conditions: hObj.conditions as VNVariableCondition[] } : {}),
                ...(hObj.conditionLogic === 'any' || hObj.conditionLogic === 'all' ? { conditionLogic: hObj.conditionLogic } : {}),
                ...(typeof hObj.conditionFailedMessage === 'string' ? { conditionFailedMessage: hObj.conditionFailedMessage } : {}),
                requiredItemId: typeof hObj.requiredItemId === 'string' && hObj.requiredItemId.trim() ? hObj.requiredItemId : undefined,
                ...(Array.isArray(hObj.requiredItemIds) ? { requiredItemIds: hObj.requiredItemIds as string[] } : {}),
                ...(Array.isArray(hObj.requiredHotspotIds) ? { requiredHotspotIds: hObj.requiredHotspotIds as string[] } : {}),
                requiredItemFailedMessage: typeof hObj.requiredItemFailedMessage === 'string' ? hObj.requiredItemFailedMessage : undefined,
                ...(typeof hObj.showWhenLocked === 'boolean' ? { showWhenLocked: hObj.showWhenLocked } : {}),
                ...(hObj.fxEffects && typeof hObj.fxEffects === 'object' && !Array.isArray(hObj.fxEffects)
                  ? { fxEffects: hObj.fxEffects as VNFxDirective }
                  : {}),
                sfx: typeof hObj.sfx === 'string' ? hObj.sfx : undefined,
                hintIcon: typeof hObj.hintIcon === 'string' ? hObj.hintIcon : undefined,
              });
            }
          });
        }

        scenes.push({
          id: sId,
          title: typeof sObj.title === 'string' && sObj.title.trim() ? sObj.title : `Cena ${sIdx + 1}`,
          mode: sceneMode,
          dialogueMode: sObj.dialogueMode === 'nvl' ? 'nvl' : ('adv' as VNDialogueMode),
          transition: (['none', 'fade', 'dissolve', 'slide-left', 'slide-right', 'zoom'].includes(
            String(sObj.transition)
          )
            ? sObj.transition
            : 'fade') as VNSceneTransition,
          isCollectibleCG: Boolean(sObj.isCollectibleCG),
          cgTitle: typeof sObj.cgTitle === 'string' ? sObj.cgTitle : undefined,
          background: bg,
          backgroundType: (sObj.backgroundType as VNScene['backgroundType']) || 'image',
          bgmTheme: typeof sObj.bgmTheme === 'string' ? sObj.bgmTheme : 'theme_mystery',
          weatherEffect: (sObj.weatherEffect as VNWeatherEffect) || 'none',
          ...(typeof sObj.lighting === 'string' ? { lighting: sObj.lighting as VNLightingPreset } : {}),
          ...(typeof sObj.lightingColor === 'string' ? { lightingColor: sObj.lightingColor } : {}),
          ...(typeof sObj.lightingOpacity === 'number' ? { lightingOpacity: sObj.lightingOpacity } : {}),
          charactersOnStage,
          customLayers,
          hotspots,
          ...(sObj.pacStates && typeof sObj.pacStates === 'object' && !Array.isArray(sObj.pacStates)
            ? { pacStates: sObj.pacStates as VNPacSceneStates }
            : {}),
          dialogues,
          choices,
          nextSceneId: typeof sObj.nextSceneId === 'string' ? sObj.nextSceneId : undefined,
          isEnding: Boolean(sObj.isEnding),
          endingId: typeof sObj.endingId === 'string' ? sObj.endingId : undefined,
          canvasPosition:
            sObj.canvasPosition &&
            typeof sObj.canvasPosition === 'object' &&
            typeof (sObj.canvasPosition as { x?: unknown; y?: unknown }).x === 'number' &&
            typeof (sObj.canvasPosition as { x?: unknown; y?: unknown }).y === 'number'
              ? {
                  x: (sObj.canvasPosition as { x: number; y: number }).x,
                  y: (sObj.canvasPosition as { x: number; y: number }).y,
                }
              : undefined,
        });
      }
    });
  }

  // If no scenes were found at all, create an introductory scene
  if (scenes.length === 0) {
    warnings.push('O arquivo JSON não possuía cenas definidas. Foi criada uma cena inicial padrão.');
    scenes.push({
      id: 'inicio',
      title: 'Prólogo: O Ponto de Partida',
      background: ASSET_MANSION,
      bgmTheme: 'theme_mystery',
      dialogues: [
        {
          id: 'dial_1',
          speaker: 'Narrador',
          text: 'Esta história foi importada sem cenas registradas. Você está no início da sua jornada no VN Studio.',
          expression: 'neutral',
          position: 'center',
          sfx: 'chime',
        },
      ],
      choices: [],
      isEnding: true,
      endingId: 'fim_padrao',
    });
    sceneIds.add('inicio');
    fallbacksApplied.push({
      field: 'scenes',
      item: 'Geral',
      reason: 'Ausência total de cenas no JSON importado.',
      appliedFallback: 'Cena prólogo criada automaticamente.',
    });
  }

  // 6. Cross-reference validation: only repair broken choice targets if explicitly opted in
  scenes.forEach((scene) => {
    scene.choices.forEach((choice, cIdx) => {
      if (!choice.targetSceneId || !sceneIds.has(choice.targetSceneId)) {
        const reason = `Opção "${choice.text}" em "${scene.id}" aponta para cena inexistente "${choice.targetSceneId || '(vazio)'}".`;
        if (shouldRepairBrokenTargets) {
          const fallbackTarget = scenes.find((s) => s.id !== scene.id)?.id || scenes[0].id;
          fallbacksApplied.push({
            field: `scenes[${scene.id}].choices[${cIdx}].targetSceneId`,
            item: `Opção "${choice.text}" em ${scene.id}`,
            reason,
            appliedFallback: `Redirecionado para a cena existente "${fallbackTarget}".`,
          });
          choice.targetSceneId = fallbackTarget;
        } else {
          errors.push(reason);
        }
      }
    });

    if (scene.nextSceneId && !sceneIds.has(scene.nextSceneId)) {
      const reason = `Cena "${scene.id}" define nextSceneId inexistente "${scene.nextSceneId}".`;
      if (shouldRepairBrokenTargets) {
        fallbacksApplied.push({
          field: `scenes[${scene.id}].nextSceneId`,
          item: `Cena "${scene.id}"`,
          reason,
          appliedFallback: 'Campo nextSceneId inválido removido.',
        });
        scene.nextSceneId = undefined;
      } else {
        errors.push(reason);
      }
    }
  });

  // 7. Initial scene validation
  let initialSceneId = typeof obj.initialSceneId === 'string' ? obj.initialSceneId : '';
  if (!initialSceneId || !sceneIds.has(initialSceneId)) {
    initialSceneId = scenes[0].id;
    fallbacksApplied.push({
      field: 'initialSceneId',
      item: 'Configuração de Início',
      reason: 'Cena inicial não especificada ou inexistente no roteiro.',
      appliedFallback: `Definida para a primeira cena disponível ("${initialSceneId}").`,
    });
  }

  // 8. Endings validation
  const endings: VNEnding[] = [];
  if (Array.isArray(obj.endings)) {
    obj.endings.forEach((e: unknown, eIdx: number) => {
      if (typeof e === 'object' && e !== null) {
        const eObj = e as Record<string, unknown>;
        endings.push({
          id: typeof eObj.id === 'string' && eObj.id.trim() ? eObj.id : `final_${eIdx + 1}`,
          title: typeof eObj.title === 'string' && eObj.title.trim() ? eObj.title : `Final ${eIdx + 1}`,
          type: (eObj.type as VNEnding['type']) || 'good',
          description: typeof eObj.description === 'string' ? eObj.description : 'Desfecho alcançado pelas suas escolhas.',
          image: typeof eObj.image === 'string' ? normalizeAssetPath(eObj.image) : ASSET_MANSION,
          requiredConditions: Array.isArray(eObj.requiredConditions) ? (eObj.requiredConditions as VNEnding['requiredConditions']) : undefined,
        });
      }
    });
  }

  // Ensure at least one ending exists if any scene marks isEnding
  if (endings.length === 0) {
    endings.push({
      id: 'fim_padrao',
      title: 'Desfecho da História',
      type: 'good',
      description: 'Você concluiu a jornada nesta Visual Novel.',
      image: ASSET_MANSION,
    });
  }

  const fixedProject: VNProject = {
    id,
    schemaVersion,
    title,
    description,
    author,
    version,
    createdAt,
    updatedAt,
    thumbnail: titleScreenBg,
    initialSceneId,
    titleScreen,
    variables,
    items,
    itemRecipes,
    scenes,
    endings,
    settings,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    fallbacksApplied,
    fixedProject,
  };
}

/**
 * Computes explicit structural diffs between a raw JSON input and a repaired VNProject
 * so users can review every mutation before confirming import or repair.
 */
export function computeProjectRepairDiff(
  beforeRaw: unknown,
  afterProject: VNProject
): ProjectRepairDiffItem[] {
  const diffs: ProjectRepairDiffItem[] = [];
  if (!beforeRaw || typeof beforeRaw !== 'object' || Array.isArray(beforeRaw)) {
    diffs.push({
      kind: 'added',
      path: '$',
      before: beforeRaw,
      after: `Projeto "${afterProject.title}"`,
      description: 'Raiz inválida substituída por estrutura de projeto recuperada.',
    });
    return diffs;
  }

  const raw = beforeRaw as Record<string, unknown>;
  const checkScalar = (path: string, rawVal: unknown, afterVal: unknown, label: string) => {
    if (rawVal === undefined || rawVal === null || rawVal === '') {
      if (afterVal !== undefined && afterVal !== '') {
        diffs.push({
          kind: 'added',
          path,
          before: rawVal ?? null,
          after: afterVal,
          description: `${label} preenchido automaticamente.`,
        });
      }
    } else if (rawVal !== afterVal) {
      diffs.push({
        kind: 'updated',
        path,
        before: rawVal,
        after: afterVal,
        description: `${label} ajustado durante normalização/reparo.`,
      });
    }
  };

  checkScalar('id', raw.id, afterProject.id, 'ID do projeto');
  checkScalar('schemaVersion', raw.schemaVersion, afterProject.schemaVersion, 'Versão do schema');
  checkScalar('title', raw.title, afterProject.title, 'Título do projeto');
  checkScalar('initialSceneId', raw.initialSceneId, afterProject.initialSceneId, 'Cena inicial');

  const rawTs =
    raw.titleScreen && typeof raw.titleScreen === 'object' && !Array.isArray(raw.titleScreen)
      ? (raw.titleScreen as Record<string, unknown>)
      : undefined;
  if (!rawTs) {
    diffs.push({
      kind: 'added',
      path: 'titleScreen',
      before: null,
      after: afterProject.titleScreen.title,
      description: 'Configuração de tela inicial criada com padrões.',
    });
  } else {
    checkScalar(
      'titleScreen.background',
      rawTs.background,
      afterProject.titleScreen.background,
      'Fundo da tela inicial'
    );
    if (!rawTs.studioIntro) {
      diffs.push({
        kind: 'added',
        path: 'titleScreen.studioIntro',
        before: null,
        after: afterProject.titleScreen.studioIntro?.videoUrl,
        description: 'Configuração padrão de vinheta do estúdio adicionada.',
      });
    }
  }

  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0 && afterProject.scenes.length > 0) {
    diffs.push({
      kind: 'added',
      path: 'scenes',
      before: [],
      after: afterProject.scenes.map((s) => s.id),
      description: 'Cena inicial padrão adicionada por ausência de cenas.',
    });
  } else {
    const rawById = new Map<string, Record<string, unknown>>();
    rawScenes.forEach((s) => {
      if (s && typeof s === 'object' && typeof (s as Record<string, unknown>).id === 'string') {
        rawById.set((s as Record<string, unknown>).id as string, s as Record<string, unknown>);
      }
    });

    afterProject.scenes.forEach((sc, idx) => {
      const orig = rawById.get(sc.id);
      if (!orig) {
        diffs.push({
          kind: 'added',
          path: `scenes[${idx}]`,
          before: null,
          after: sc.id,
          description: `Cena "${sc.id}" adicionada/recuperada.`,
        });
        return;
      }
      if (orig.background !== sc.background) {
        diffs.push({
          kind: 'updated',
          path: `scenes[${sc.id}].background`,
          before: orig.background ?? '',
          after: sc.background,
          description: `Fundo da cena "${sc.id}" normalizado ou preenchido com fallback.`,
        });
      }
      const origDials = Array.isArray(orig.dialogues) ? orig.dialogues : [];
      if (origDials.length === 0 && sc.dialogues.length > 0) {
        diffs.push({
          kind: 'added',
          path: `scenes[${sc.id}].dialogues`,
          before: [],
          after: sc.dialogues.length,
          description: `Diálogo fallback inserido em "${sc.id}".`,
        });
      }
      const origChoices = Array.isArray(orig.choices) ? orig.choices : [];
      sc.choices.forEach((ch, cIdx) => {
        const rawCh = origChoices[cIdx] as Record<string, unknown> | undefined;
        if (rawCh && rawCh.targetSceneId !== ch.targetSceneId) {
          diffs.push({
            kind: 'updated',
            path: `scenes[${sc.id}].choices[${cIdx}].targetSceneId`,
            before: rawCh.targetSceneId ?? '',
            after: ch.targetSceneId,
            description: `Destino da escolha "${ch.text}" alterado.`,
          });
        }
      });
      if (orig.nextSceneId && orig.nextSceneId !== sc.nextSceneId) {
        diffs.push({
          kind: sc.nextSceneId ? 'updated' : 'removed',
          path: `scenes[${sc.id}].nextSceneId`,
          before: orig.nextSceneId,
          after: sc.nextSceneId ?? null,
          description: `nextSceneId da cena "${sc.id}" alterado.`,
        });
      }
    });
  }

  const rawEndings = Array.isArray(raw.endings) ? raw.endings : [];
  if (rawEndings.length === 0 && afterProject.endings.length > 0) {
    diffs.push({
      kind: 'added',
      path: 'endings',
      before: [],
      after: afterProject.endings.map((e) => e.id),
      description: 'Final padrão criado por ausência de endings[].',
    });
  }

  return diffs;
}

export function createMinimalFallbackProject(title: string): VNProject {
  return {
    id: `vn_${Date.now()}`,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    title,
    description: 'Novo projeto criado no VN Studio.',
    author: 'Criador',
    version: '1.0.0',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    thumbnail: ASSET_MANSION,
    initialSceneId: 'cena_1',
    titleScreen: {
      title,
      subtitle: 'Uma narrativa interativa estilo Visual Novel',
      background: ASSET_MANSION,
      bgmTheme: 'theme_mystery',
      startButtonText: 'Iniciar Jogo',
      continueButtonText: 'Continuar',
      showEndingsGallery: true,
      showSettings: true,
      showDifficultySelector: true,
      defaultDifficulty: 'easy',
      themeColor: '#f59e0b',
      studioIntro: {
        enabled: true,
        videoUrl: DEFAULT_STUDIO_INTRO_VIDEO,
        allowSkip: true,
        fallbackDuration: 3800,
      },
    },
    variables: [
      {
        id: 'var_coragem',
        key: 'coragem',
        name: 'Coragem',
        initialValue: 0,
        min: -10,
        max: 20,
        description: 'Determina a ousadia do protagonista em momentos críticos',
        visibleToPlayer: true,
        showInFooter: true,
        icon: 'Flame',
        category: 'stat',
        color: '#f97316',
      },
    ],
    items: PRESET_ITEMS.slice(0, 4),
    itemRecipes: PRESET_ITEM_RECIPES.slice(0, 1),
    scenes: [
      {
        id: 'cena_1',
        title: 'O Encontro',
        background: ASSET_MANSION,
        bgmTheme: 'theme_mystery',
        dialogues: [
          {
            id: 'd_1',
            speaker: 'Narrador',
            text: 'A noite cai pesada sobre a cidade. Diante dos seus olhos, as portas se abrem para o desconhecido.',
            position: 'center',
            sfx: 'page_turn',
          },
        ],
        choices: [],
        isEnding: true,
        endingId: 'fim_1',
      },
    ],
    endings: [
      {
        id: 'fim_1',
        title: 'O Primeiro Passo',
        type: 'good',
        description: 'Você deu seus primeiros passos no universo das Visual Novels.',
        image: ASSET_MANSION,
      },
    ],
    settings: {
      textSpeed: 25,
      autoSpeed: 1800,
      soundEnabled: true,
      bgmVolume: 0.4,
      sfxVolume: 0.5,
    },
  };
}

/**
 * Returns a ready-to-copy AI Prompt for ChatGPT, Claude, Gemini or any LLM,
 * specifying the exact JSON schema and format so creators can generate stories with 1 click.
 */
export function getExternalAIPromptTemplate(): string {
  return `Você é um roteirista especializado em jogos Visual Novel interativos. Crie um roteiro completo em formato JSON compatível com a engine VN Studio.

A história deve ter:
1. Múltiplos caminhos e escolhas ramificadas (bifurcações com consequências).
2. Pelo menos 2 variáveis numéricas que aumentam ou diminuem com as escolhas (ex: afinidade, coragem, dedução).
3. Pelo menos 2 a 3 finais distintos (ex: Final Bom, Final Trágico, Final Verdadeiro).
4. Uma tela inicial configurada.

IMPORTANTE: Responda APENAS com o código JSON puro, sem blocos de texto antes ou depois.

Estrutura JSON esperada:
{
  "id": "meu_jogo_vn",
  "title": "Título da Visual Novel",
  "description": "Sinopse em 2 frases",
  "author": "Nome do Autor",
  "version": "1.0.0",
  "initialSceneId": "cena_prologo",
  "titleScreen": {
    "title": "Título do Jogo",
    "subtitle": "Subtítulo envolvente",
    "background": "mansion",
    "bgmTheme": "theme_mystery",
    "startButtonText": "Iniciar História",
    "continueButtonText": "Continuar Jogo"
  },
  "variables": [
    {
      "key": "coragem",
      "name": "Coragem",
      "initialValue": 0,
      "min": -10,
      "max": 20,
      "visibleToPlayer": true,
      "description": "Mede a bravura do herói"
    },
    {
      "key": "afinidade",
      "name": "Afinidade",
      "initialValue": 0,
      "min": 0,
      "max": 10,
      "visibleToPlayer": true,
      "description": "Nível de conexão com o parceiro"
    }
  ],
  "scenes": [
    {
      "id": "cena_prologo",
      "title": "Prólogo",
      "background": "mansion",
      "bgmTheme": "theme_mystery",
      "dialogues": [
        {
          "speaker": "Narrador",
          "text": "A chuva batia forte contra as janelas de vidro.",
          "sfx": "page_turn"
        },
        {
          "speaker": "Arthur",
          "text": "Precisamos tomar uma decisão antes que o relógio soe meia-noite.",
          "expression": "serious",
          "characterId": "detective",
          "position": "center"
        }
      ],
      "choices": [
        {
          "text": "Investigar a biblioteca silenciosamente",
          "targetSceneId": "cena_biblioteca",
          "variableEffects": { "coragem": 1 }
        },
        {
          "text": "Confrontar quem está na porta dos fundos",
          "targetSceneId": "cena_porta",
          "variableEffects": { "coragem": 2 }
        }
      ]
    }
  ],
  "endings": [
    {
      "id": "fim_triunfo",
      "title": "Triunfo da Verdade",
      "type": "good",
      "description": "Você decifrou todos os enigmas e salvou seus companheiros."
    },
    {
      "id": "fim_sombra",
      "title": "Perdido na Escuridão",
      "type": "bad",
      "description": "O mistério permaneceu sem solução nas sombras."
    }
  ]
}

Fundos disponíveis no VN Studio: 'mansion', 'cafe', 'classroom', 'library', 'cyberpunk_street', 'forest'.
Músicas de fundo disponíveis: 'theme_mystery', 'theme_cafe', 'theme_dramatic', 'theme_peaceful', 'theme_adventure'.
Personagens e avatares padrão: 'detective', 'helena', 'misterioso', 'narrador'.`;
}
