/**
 * VN Studio - Centralized Asset Manager Utilities
 * Stable ID tracking, cross-scene usage mapping, global asset replacement,
 * deterministic SVG auto-mockups for missing assets, and JSON Asset Manifest export.
 */

import {
  CURRENT_SCHEMA_VERSION,
  EditorLocateTarget,
  ENGINE_VERSION,
  VNProject,
} from '../types/vn';
import { VNAssetLibrary } from '../types/assets';
import { PRESET_BACKGROUNDS, PRESET_CHARACTERS } from './fallbackRegistry';

export type AssetCategoryKey = 'character' | 'background' | 'effect' | 'audio' | 'sfx' | 'item';
export type AssetHealthStatus = 'ok' | 'missing' | 'mockup' | 'external';

export interface AssetUsageReference {
  locationType:
    | 'titleScreen'
    | 'scene_background'
    | 'dialogue_override'
    | 'dialogue_avatar'
    | 'stage_character'
    | 'stage_layer'
    | 'item_image'
    | 'ending_image';
  sceneId?: string;
  sceneTitle?: string;
  detail: string;
  target: EditorLocateTarget;
}

export interface ProjectAssetAuditItem {
  refValue: string;
  category: AssetCategoryKey;
  status: AssetHealthStatus;
  label: string;
  usages: AssetUsageReference[];
}

export interface AssetManifestEntry {
  id: string;
  category: AssetCategoryKey;
  name: string;
  description: string;
  specs: {
    sourceType: 'preset' | 'local' | 'external' | 'unresolved' | 'mockup';
    mediaType: string;
    urlOrToken: string;
    recommendedDimensions?: string;
    hasAlphaChannel?: boolean;
    blendMode?: string;
    expressionsDefined?: string[];
  };
  status: AssetHealthStatus;
  usages: AssetUsageReference[];
}

export interface AssetManifestReport {
  engine: string;
  engineVersion: string;
  schemaVersion: number;
  projectId: string;
  projectTitle: string;
  generatedAt: string;
  summary: {
    totalRegisteredAssets: number;
    totalReferencedInProject: number;
    pendingOrMissingAssets: number;
    mockupAssets: number;
  };
  assets: AssetManifestEntry[];
}

const KNOWN_BG_IDS = new Set(PRESET_BACKGROUNDS.map((b) => b.id));
const KNOWN_CHAR_IDS = new Set(PRESET_CHARACTERS.map((c) => c.id));
const KNOWN_WEATHER = new Set(['none', 'rain', 'snow', 'fog', 'embers', 'vignette']);
const KNOWN_BGM = new Set([
  'theme_mystery',
  'theme_cafe',
  'theme_dramatic',
  'theme_peaceful',
  'theme_adventure',
]);

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a deterministic, self-contained offline SVG Data URI mockup
 * for missing or placeholder assets (characters, backgrounds, effects, items).
 */
export function generateAssetMockupDataUrl(
  category: AssetCategoryKey,
  label: string,
  assetId = 'asset'
): string {
  const safeLabel = escapeXml((label || 'Asset Sem Mídia').slice(0, 32));
  const safeId = escapeXml(assetId.slice(0, 28));

  if (category === 'character') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="680" viewBox="0 0 512 680">
      <rect width="512" height="680" fill="none"/>
      <g opacity="0.92">
        <circle cx="256" cy="185" r="78" fill="#1e293b" stroke="#f59e0b" stroke-width="4" stroke-dasharray="10 6"/>
        <path d="M126 590 C126 410 185 320 256 320 C327 320 386 410 386 590 Z" fill="#0f172a" stroke="#f59e0b" stroke-width="4" stroke-dasharray="10 6"/>
      </g>
      <rect x="56" y="540" width="400" height="96" rx="16" fill="#020617" fill-opacity="0.92" stroke="#f59e0b" stroke-width="2"/>
      <text x="256" y="578" text-anchor="middle" fill="#fbbf24" font-family="sans-serif" font-size="18" font-weight="bold">MOCKUP · PERSONAGEM</text>
      <text x="256" y="604" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="16">${safeLabel}</text>
      <text x="256" y="624" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="12">#${safeId}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const badge =
    category === 'background'
      ? 'MOCKUP · CENÁRIO 16:9'
      : category === 'effect'
      ? 'MOCKUP · CAMADA ALPHA'
      : 'MOCKUP · RECURSO';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
      <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
        <path d="M 64 0 L 0 0 0 64" fill="none" stroke="#334155" stroke-width="1" stroke-opacity="0.45"/>
      </pattern>
    </defs>
    <rect width="1280" height="720" fill="url(#bg)"/>
    <rect width="1280" height="720" fill="url(#grid)"/>
    <rect x="40" y="40" width="1200" height="640" rx="24" fill="none" stroke="#f59e0b" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="14 10"/>
    <text x="640" y="325" text-anchor="middle" fill="#fbbf24" font-family="sans-serif" font-size="28" font-weight="bold">${badge}</text>
    <text x="640" y="375" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="34" font-weight="bold">${safeLabel}</text>
    <text x="640" y="420" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="18">ID: ${safeId} · Substitua no Banco de Mídias</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Determines whether a media value is missing, mockup, external, or valid local/preset.
 */
export function classifyAssetReferenceStatus(
  value: string | undefined,
  category: AssetCategoryKey,
  library?: VNAssetLibrary
): AssetHealthStatus {
  if (!value || !value.trim()) return 'missing';
  const v = value.trim();

  if (v.startsWith('data:image/svg+xml') && v.includes('MOCKUP')) {
    return 'mockup';
  }

  if (v.startsWith('data:')) return 'ok';
  if (v.startsWith('/src/') || v.startsWith('/assets/')) return 'ok';
  if (v.startsWith('http://') || v.startsWith('https://')) return 'external';

  if (category === 'background' && KNOWN_BG_IDS.has(v)) return 'ok';
  if (category === 'character' && KNOWN_CHAR_IDS.has(v)) return 'ok';
  if (category === 'effect' && KNOWN_WEATHER.has(v)) return 'ok';
  if (category === 'audio' && KNOWN_BGM.has(v)) return 'ok';

  if (library) {
    if (
      library.characters.some((c) => c.id === v || c.avatar === v) ||
      library.backgrounds.some((b) => b.id === v || b.url === v) ||
      library.effects.some((e) => e.id === v || e.url === v) ||
      library.audio.some((a) => a.id === v || a.url === v) ||
      library.sfx.some((s) => s.id === v || s.url === v)
    ) {
      return 'ok';
    }
  }

  // Preset file names without slash or missing paths
  if (v.includes('missing') || v.includes('placeholder') || !v.includes('.')) {
    return 'missing';
  }

  return 'ok';
}

/**
 * Audits all asset references used inside a VNProject, tracking exact usage locations.
 */
export function scanProjectAssetUsages(
  project: VNProject,
  library?: VNAssetLibrary
): ProjectAssetAuditItem[] {
  const byKey = new Map<string, ProjectAssetAuditItem>();

  const register = (
    category: AssetCategoryKey,
    rawVal: string | undefined,
    fallbackLabel: string,
    usage: AssetUsageReference
  ) => {
    const val = (rawVal || '').trim();
    const mapKey = `${category}::${val || '__MISSING__'}`;
    const existing = byKey.get(mapKey);
    if (existing) {
      existing.usages.push(usage);
      return;
    }
    byKey.set(mapKey, {
      refValue: val,
      category,
      status: classifyAssetReferenceStatus(val, category, library),
      label: fallbackLabel,
      usages: [usage],
    });
  };

  if (project.titleScreen && typeof project.titleScreen === 'object') {
    register('background', project.titleScreen.background, 'Fundo da Tela Inicial', {
      locationType: 'titleScreen',
      detail: 'Tela Inicial · Background',
      target: { tab: 'TITLE_SCREEN' },
    });
  }

  (Array.isArray(project.scenes) ? project.scenes : []).forEach((scene) => {
    if (!scene || typeof scene !== 'object') return;
    register('background', scene.background, `Fundo: ${scene.title || scene.id || 'Cena'}`, {
      locationType: 'scene_background',
      sceneId: scene.id,
      sceneTitle: scene.title,
      detail: `Cena "${scene.title || scene.id || 'Sem título'}" · Fundo`,
      target: { tab: 'SCRIPT', sceneId: scene.id },
    });

    (Array.isArray(scene.charactersOnStage) ? scene.charactersOnStage : []).forEach((ch) => {
      if (!ch || typeof ch !== 'object') return;
      register(
        'character',
        ch.characterImage || ch.characterId,
        ch.name || ch.characterId,
        {
          locationType: 'stage_character',
          sceneId: scene.id,
          sceneTitle: scene.title,
          detail: `Cena "${scene.title || scene.id}" · Palco (${ch.name || ch.characterId})`,
          target: { tab: 'SCRIPT', sceneId: scene.id },
        }
      );
    });

    (Array.isArray(scene.customLayers) ? scene.customLayers : []).forEach((layer) => {
      if (!layer || typeof layer !== 'object') return;
      register('effect', layer.url, layer.name, {
        locationType: 'stage_layer',
        sceneId: scene.id,
        sceneTitle: scene.title,
        detail: `Cena "${scene.title || scene.id}" · Camada "${layer.name || layer.id}"`,
        target: { tab: 'SCRIPT', sceneId: scene.id },
      });
    });

    (Array.isArray(scene.dialogues) ? scene.dialogues : []).forEach((dial, idx) => {
      if (!dial || typeof dial !== 'object') return;
      if (dial.characterImage || dial.characterId) {
        register(
          'character',
          dial.characterImage || dial.characterId,
          dial.speaker || dial.characterId || 'Personagem',
          {
            locationType: 'dialogue_avatar',
            sceneId: scene.id,
            sceneTitle: scene.title,
            detail: `Cena "${scene.title || scene.id}" · Fala #${idx + 1} (${dial.speaker || 'Narrador'})`,
            target: { tab: 'SCRIPT', sceneId: scene.id, dialogueId: dial.id },
          }
        );
      }
      if (dial.backgroundOverride) {
        register('background', dial.backgroundOverride, `Override de fundo (${scene.title || scene.id})`, {
          locationType: 'dialogue_override',
          sceneId: scene.id,
          sceneTitle: scene.title,
          detail: `Cena "${scene.title || scene.id}" · Fala #${idx + 1} (bgOverride)`,
          target: { tab: 'SCRIPT', sceneId: scene.id, dialogueId: dial.id },
        });
      }
    });
  });

  (Array.isArray(project.items) ? project.items : []).forEach((item) => {
    if (!item || typeof item !== 'object') return;
    if (item.imageUrl) {
      register('item', item.imageUrl, item.name, {
        locationType: 'item_image',
        detail: `Inventário · Item "${item.name}"`,
        target: { tab: 'ITEMS', itemId: item.id },
      });
    }
  });

  (Array.isArray(project.endings) ? project.endings : []).forEach((ending) => {
    if (!ending || typeof ending !== 'object') return;
    if (ending.image) {
      register('background', ending.image, `Imagem do Final: ${ending.title}`, {
        locationType: 'ending_image',
        detail: `Final "${ending.title}"`,
        target: { tab: 'ENDINGS', endingId: ending.id },
      });
    }
  });

  return Array.from(byKey.values());
}

/**
 * Globally replaces an asset URL or ID across all project scenes, dialogues, layers, title screen, items, and endings.
 */
export function replaceAssetGloballyInProject(
  project: VNProject,
  oldRefOrUrl: string,
  newRefOrUrl: string,
  categoryFilter: AssetCategoryKey | 'all' = 'all'
): { updatedProject: VNProject; replacementsCount: number } {
  if (!oldRefOrUrl || oldRefOrUrl === newRefOrUrl) {
    return { updatedProject: project, replacementsCount: 0 };
  }

  let replacementsCount = 0;
  const clone = JSON.parse(JSON.stringify(project)) as VNProject;

  const swap = (val: string | undefined): string | undefined => {
    if (val === oldRefOrUrl) {
      replacementsCount++;
      return newRefOrUrl;
    }
    return val;
  };

  if (categoryFilter === 'all' || categoryFilter === 'background') {
    if (clone.thumbnail === oldRefOrUrl) {
      clone.thumbnail = newRefOrUrl;
      replacementsCount++;
    }
    if (clone.titleScreen?.background === oldRefOrUrl) {
      clone.titleScreen.background = newRefOrUrl;
      replacementsCount++;
    }
    (clone.endings || []).forEach((e) => {
      e.image = swap(e.image);
    });
  }

  (clone.scenes || []).forEach((scene) => {
    if (categoryFilter === 'all' || categoryFilter === 'background') {
      if (scene.background === oldRefOrUrl) {
        scene.background = newRefOrUrl;
        replacementsCount++;
      }
    }
    if (categoryFilter === 'all' || categoryFilter === 'audio') {
      scene.bgmTheme = swap(scene.bgmTheme);
    }

    if (categoryFilter === 'all' || categoryFilter === 'character') {
      (scene.charactersOnStage || []).forEach((ch) => {
        if (ch.characterImage === oldRefOrUrl) {
          ch.characterImage = newRefOrUrl;
          replacementsCount++;
        } else if (ch.characterId === oldRefOrUrl && !ch.characterImage) {
          ch.characterImage = newRefOrUrl;
          replacementsCount++;
        }
      });
    }

    if (categoryFilter === 'all' || categoryFilter === 'effect') {
      (scene.customLayers || []).forEach((layer) => {
        if (layer.url === oldRefOrUrl) {
          layer.url = newRefOrUrl;
          replacementsCount++;
        }
      });
    }

    (scene.dialogues || []).forEach((dial) => {
      if (categoryFilter === 'all' || categoryFilter === 'character') {
        if (dial.characterImage === oldRefOrUrl) {
          dial.characterImage = newRefOrUrl;
          replacementsCount++;
        } else if (dial.characterId === oldRefOrUrl && !dial.characterImage) {
          dial.characterImage = newRefOrUrl;
          replacementsCount++;
        }
      }
      if (categoryFilter === 'all' || categoryFilter === 'background') {
        dial.backgroundOverride = swap(dial.backgroundOverride);
      }
      if (categoryFilter === 'all' || categoryFilter === 'audio') {
        dial.bgmOverride = swap(dial.bgmOverride);
      }
      if (categoryFilter === 'all' || categoryFilter === 'sfx') {
        dial.customSfxUrl = swap(dial.customSfxUrl);
      }
    });
  });

  if (categoryFilter === 'all' || categoryFilter === 'item') {
    (clone.items || []).forEach((item) => {
      item.imageUrl = swap(item.imageUrl);
    });
  }

  if (replacementsCount > 0) {
    clone.updatedAt = Date.now();
  }

  return { updatedProject: clone, replacementsCount };
}

/**
 * Generates and applies deterministic SVG mockups for any missing/broken image references in a project.
 */
export function applyAutoMockupsToProject(
  project: VNProject,
  library?: VNAssetLibrary
): { updatedProject: VNProject; appliedCount: number } {
  const clone = JSON.parse(JSON.stringify(project)) as VNProject;
  let appliedCount = 0;

  if (
    clone.titleScreen &&
    classifyAssetReferenceStatus(clone.titleScreen.background, 'background', library) === 'missing'
  ) {
    clone.titleScreen.background = generateAssetMockupDataUrl(
      'background',
      clone.titleScreen.title || 'Tela Inicial',
      'title_bg'
    );
    appliedCount++;
  }

  (clone.scenes || []).forEach((scene) => {
    if (classifyAssetReferenceStatus(scene.background, 'background', library) === 'missing') {
      scene.background = generateAssetMockupDataUrl('background', scene.title, scene.id);
      appliedCount++;
    }
    (scene.charactersOnStage || []).forEach((ch) => {
      const ref = ch.characterImage || ch.characterId;
      if (classifyAssetReferenceStatus(ref, 'character', library) === 'missing') {
        ch.characterImage = generateAssetMockupDataUrl(
          'character',
          ch.name || ch.characterId,
          ch.characterId
        );
        appliedCount++;
      }
    });
    (scene.customLayers || []).forEach((layer) => {
      if (classifyAssetReferenceStatus(layer.url, 'effect', library) === 'missing') {
        layer.url = generateAssetMockupDataUrl('effect', layer.name, layer.id);
        appliedCount++;
      }
    });
  });

  if (appliedCount > 0) {
    clone.updatedAt = Date.now();
  }
  return { updatedProject: clone, appliedCount };
}

/**
 * Builds the complete JSON Asset Manifest linking Asset Library IDs with live project usages.
 */
export function buildAssetManifest(
  library: VNAssetLibrary,
  project?: VNProject
): AssetManifestReport {
  const usages = project ? scanProjectAssetUsages(project, library) : [];

  const findUsagesFor = (id: string, url?: string): AssetUsageReference[] => {
    const matched: AssetUsageReference[] = [];
    usages.forEach((u) => {
      if (u.refValue === id || (url && u.refValue === url)) {
        matched.push(...u.usages);
      }
    });
    return matched;
  };

  const entries: AssetManifestEntry[] = [];
  const coveredRefs = new Set<string>();

  library.characters.forEach((c) => {
    coveredRefs.add(c.id);
    coveredRefs.add(c.avatar);
    const assetUsages = findUsagesFor(c.id, c.avatar);
    const status = classifyAssetReferenceStatus(c.avatar, 'character', library);
    entries.push({
      id: c.id,
      category: 'character',
      name: c.name,
      description: c.role,
      specs: {
        sourceType: status === 'mockup' ? 'mockup' : c.sourceType,
        mediaType: 'image/png',
        urlOrToken: c.avatar,
        recommendedDimensions: '768x1024 (3:4 alpha)',
        hasAlphaChannel: true,
        expressionsDefined: Object.keys(c.expressions || {}).filter(
          (k) => Boolean((c.expressions as Record<string, string | undefined>)?.[k])
        ),
      },
      status,
      usages: assetUsages,
    });
  });

  library.backgrounds.forEach((b) => {
    coveredRefs.add(b.id);
    coveredRefs.add(b.url);
    const assetUsages = findUsagesFor(b.id, b.url);
    const status = classifyAssetReferenceStatus(b.url, 'background', library);
    entries.push({
      id: b.id,
      category: 'background',
      name: b.name,
      description: b.description || b.category,
      specs: {
        sourceType: status === 'mockup' ? 'mockup' : b.sourceType,
        mediaType: b.type === 'video' ? 'video/mp4' : b.type === 'gif' ? 'image/gif' : 'image/jpeg',
        urlOrToken: b.url,
        recommendedDimensions: '1280x720 (16:9)',
      },
      status,
      usages: assetUsages,
    });
  });

  library.effects.forEach((e) => {
    coveredRefs.add(e.id);
    coveredRefs.add(e.url);
    const assetUsages = findUsagesFor(e.id, e.url);
    const status = classifyAssetReferenceStatus(e.url, 'effect', library);
    entries.push({
      id: e.id,
      category: 'effect',
      name: e.name,
      description: e.description || e.type,
      specs: {
        sourceType: status === 'mockup' ? 'mockup' : e.sourceType,
        mediaType: e.type,
        urlOrToken: e.url,
        hasAlphaChannel: true,
        blendMode: e.blendMode,
      },
      status,
      usages: assetUsages,
    });
  });

  library.audio.forEach((a) => {
    coveredRefs.add(a.id);
    coveredRefs.add(a.url);
    const assetUsages = findUsagesFor(a.id, a.url);
    entries.push({
      id: a.id,
      category: 'audio',
      name: a.name,
      description: a.mood || a.category,
      specs: {
        sourceType: a.sourceType,
        mediaType: a.type === 'synth' ? 'audio/webaudio-synth' : 'audio/mpeg',
        urlOrToken: a.url,
      },
      status: a.url ? 'ok' : 'missing',
      usages: assetUsages,
    });
  });

  library.sfx.forEach((s) => {
    coveredRefs.add(s.id);
    coveredRefs.add(s.url);
    const assetUsages = findUsagesFor(s.id, s.url);
    entries.push({
      id: s.id,
      category: 'sfx',
      name: s.name,
      description: s.description || s.category,
      specs: {
        sourceType: s.sourceType,
        mediaType: s.type === 'synth' ? 'audio/webaudio-sfx' : 'audio/wav',
        urlOrToken: s.url,
      },
      status: s.url ? 'ok' : 'missing',
      usages: assetUsages,
    });
  });

  // Also include unresolved or inline project references not registered in the library
  usages.forEach((u, idx) => {
    if (!coveredRefs.has(u.refValue)) {
      entries.push({
        id: u.refValue || `unresolved_${u.category}_${idx + 1}`,
        category: u.category,
        name: u.label,
        description:
          u.status === 'missing'
            ? 'Recurso ausente ou pendente de vinculação no projeto'
            : 'Referência inline utilizada diretamente no projeto',
        specs: {
          sourceType: u.status === 'missing' ? 'unresolved' : u.status === 'mockup' ? 'mockup' : 'local',
          mediaType: u.category === 'character' ? 'image/png' : 'image/*',
          urlOrToken: u.refValue,
        },
        status: u.status,
        usages: u.usages,
      });
    }
  });

  const pendingOrMissingAssets = entries.filter((e) => e.status === 'missing').length;
  const mockupAssets = entries.filter((e) => e.status === 'mockup').length;

  return {
    engine: 'VN Studio',
    engineVersion: ENGINE_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    projectId: project?.id || 'global_library',
    projectTitle: project?.title || 'Banco Global de Mídias',
    generatedAt: new Date().toISOString(),
    summary: {
      totalRegisteredAssets:
        library.characters.length +
        library.backgrounds.length +
        library.effects.length +
        library.audio.length +
        library.sfx.length,
      totalReferencedInProject: usages.length,
      pendingOrMissingAssets,
      mockupAssets,
    },
    assets: entries,
  };
}
